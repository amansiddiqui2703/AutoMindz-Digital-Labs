import cron from 'node-cron';
import Campaign from '../models/Campaign.js';
import GmailAccount from '../models/GmailAccount.js';
import { enqueueCampaign, isCampaignEnqueued, hasQueuedJobsForCampaign } from './queue.js';
import logger from '../utils/logger.js';

/**
 * Recover eligible interrupted campaigns after a server restart.
 */
export const recoverInterruptedCampaigns = async () => {
    try {
        logger.info('🔍 Checking for interrupted running campaigns to recover...');

        const runningCampaigns = await Campaign.find({
            status: 'running',
            isArchived: { $ne: true },
            'recipients.status': 'pending',
        });

        if (runningCampaigns.length === 0) {
            logger.info('✓ No interrupted running campaigns found');
            return 0;
        }

        let recoveredCount = 0;
        for (const campaign of runningCampaigns) {
            const campaignIdStr = campaign._id.toString();

            if (isCampaignEnqueued(campaignIdStr)) {
                logger.info(`Campaign "${campaign.name}" (${campaignIdStr}) already being processed — skipping`);
                continue;
            }

            const pendingCount = campaign.recipients.filter(r => r.status === 'pending').length;

            if (pendingCount === 0) {
                if (!campaign.followUps || campaign.followUps.length === 0) {
                    await Campaign.updateOne(
                        { _id: campaign._id, status: 'running' },
                        { $set: { status: 'completed' } }
                    );
                    logger.info(`✅ Campaign "${campaign.name}" had no pending recipients; auto-completed during recovery`);
                }
                continue;
            }

            try {
                console.log(`🔄 Auto-recovering interrupted campaign: "${campaign.name}" (${pendingCount} pending emails)`);
                await enqueueCampaign(campaign);
                recoveredCount++;
            } catch (err) {
                logger.error(`✗ Failed to recover campaign "${campaign.name}":`, err.message);
            }
        }

        logger.info(`✓ Campaign restart recovery completed (${recoveredCount} campaign(s) recovered)`);
        return recoveredCount;
    } catch (error) {
        logger.error('✗ Campaign restart recovery error:', error.message);
        return 0;
    }
};

/**
 * Check whether any selected account on a campaign has remaining daily quota today.
 */
const hasAvailableDailyQuota = async (campaign) => {
    if (!campaign.accountIds?.length) return false;
    const accounts = await GmailAccount.find({
        _id: { $in: campaign.accountIds },
        userId: campaign.userId,
        isActive: true,
        health: { $ne: 'critical' },
    });
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (const acc of accounts) {
        const lastReset = acc.lastResetDate ? new Date(acc.lastResetDate) : new Date(0);
        lastReset.setHours(0, 0, 0, 0);
        const usedToday = lastReset < today ? 0 : (acc.dailySentCount || 0);
        if (usedToday < (acc.dailyLimit || 50)) return true;
    }
    return false;
};

/**
 * Campaign scheduler — auto-launches scheduled campaigns and automatically continues
 * multi-day campaigns (like 1,000+ recipient campaigns) once daily inbox quotas reset.
 */
export const runCampaignScheduler = async () => {
    try {
        const now = new Date();

        // 1. Launch scheduled campaigns whose time has arrived
        const scheduledCampaigns = await Campaign.find({
            status: 'scheduled',
            scheduledAt: { $lte: now },
        });

        for (const item of scheduledCampaigns) {
            try {
                const campaign = await Campaign.findOneAndUpdate(
                    { _id: item._id, status: 'scheduled' },
                    { $set: { status: 'running' } },
                    { new: true }
                );

                if (!campaign) continue;

                console.log(`🚀 Auto-launching scheduled campaign: "${campaign.name}"`);
                await enqueueCampaign(campaign);
            } catch (error) {
                console.error(`✗ Failed to launch scheduled campaign "${item.name}":`, error.message);
                await Campaign.updateOne(
                    { _id: item._id, status: 'running' },
                    { $set: { status: 'scheduled' } }
                );
            }
        }

        // 2. Multi-day safe continuation (checked every 15 minutes):
        //    Continues running campaigns (warmup OR standard 1,000+ campaigns) when daily quotas reset
        //    and no pending jobs are already waiting in the queue for that campaign.
        if (now.getMinutes() % 15 === 0) {
            const pendingCampaigns = await Campaign.find({
                status: 'running',
                isArchived: { $ne: true },
                'recipients.status': 'pending',
            });

            for (const campaign of pendingCampaigns) {
                const campaignIdStr = campaign._id.toString();
                if (isCampaignEnqueued(campaignIdStr)) continue;

                const alreadyQueued = await hasQueuedJobsForCampaign(campaignIdStr);
                if (alreadyQueued) continue;

                const quotaReady = await hasAvailableDailyQuota(campaign);
                if (!quotaReady) continue;

                try {
                    const pendingCount = campaign.recipients.filter(r => r.status === 'pending').length;
                    console.log(`📅 Auto-continuing multi-day campaign "${campaign.name}" (${pendingCount} pending)`);
                    await enqueueCampaign(campaign);
                } catch (error) {
                    console.error(`✗ Multi-day continuation failed for "${campaign.name}":`, error.message);
                }
            }
        }
    } catch (error) {
        console.error('✗ Campaign scheduler error:', error.message);
    }
};

export const startCampaignScheduler = () => {
    cron.schedule('* * * * *', () => {
        runCampaignScheduler();
    });

    console.log('✓ Campaign scheduler started (checks every minute)');

    setTimeout(async () => {
        await recoverInterruptedCampaigns();
        await runCampaignScheduler();
    }, 2500);
};
