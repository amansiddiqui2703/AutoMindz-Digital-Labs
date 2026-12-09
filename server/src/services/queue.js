import Queue from 'bull';
import env from '../config/env.js';
import { sendEmail } from './emailSender.js';
import { selectAccountWithAvailability } from './gmailScript.js';
import Campaign from '../models/Campaign.js';
import GmailAccount from '../models/GmailAccount.js';
import Suppression from '../models/Suppression.js';
import EmailLog from '../models/EmailLog.js';
import User from '../models/User.js';
import sse from './sse.js';
import logger from '../utils/logger.js';
import { getRedis, isRedisQuotaExceeded, handleQuotaExceeded, isQuotaError } from '../config/redis.js';

let emailQueue = null;

// Dedicated High-Performance In-Memory Queue (Used when Redis is down or Upstash quota exceeded)
class InMemoryQueueManager {
    constructor() {
        this.activeCount = 0;
        this.completedCount = 0;
        this.failedCount = 0;
        this.jobs = new Map(); // jobId -> { jobData, timer, status, campaignId }
        this.jobCounter = 1;
    }

    async add(jobData, { delay = 0 } = {}) {
        const jobId = `mem_${Date.now()}_${this.jobCounter++}`;
        const campaignIdStr = jobData.campaignId?.toString();

        const jobEntry = {
            id: jobId,
            campaignId: campaignIdStr,
            jobData,
            delay,
            status: delay > 0 ? 'delayed' : 'waiting',
            timer: null,
        };

        this.jobs.set(jobId, jobEntry);

        if (process.env.NODE_ENV === 'test') {
            return { id: jobId };
        }

        jobEntry.timer = setTimeout(async () => {
            jobEntry.status = 'active';
            this.activeCount++;
            try {
                if (campaignIdStr) {
                    const currentCampaign = await Campaign.findById(campaignIdStr).select('status');
                    if (currentCampaign && currentCampaign.status !== 'running') {
                        logger.info(`In-memory job skipped: Campaign ${campaignIdStr} status is ${currentCampaign.status}`);
                        return;
                    }
                }

                const result = await processEmailJob(jobData);
                this.completedCount++;
                logger.info(`✓ In-memory email job completed (${jobId})`, { sent: result?.success, email: jobData.recipient?.email });
            } catch (err) {
                this.failedCount++;
                logger.error(`❌ In-memory email job failed (${jobId}):`, err?.message || err);
            } finally {
                this.activeCount = Math.max(0, this.activeCount - 1);
                this.jobs.delete(jobId);
            }
        }, Math.max(0, delay));

        if (jobEntry.timer && typeof jobEntry.timer.unref === 'function') {
            jobEntry.timer.unref();
        }

        return { id: jobId };
    }

    hasPendingForCampaign(campaignId) {
        const idStr = campaignId?.toString();
        for (const entry of this.jobs.values()) {
            if (entry.campaignId === idStr) return true;
        }
        return false;
    }

    pause(campaignId) {
        const idStr = campaignId?.toString();
        let cleared = 0;
        for (const [jobId, entry] of this.jobs.entries()) {
            if (entry.campaignId === idStr) {
                if (entry.timer) clearTimeout(entry.timer);
                this.jobs.delete(jobId);
                cleared++;
            }
        }
        if (cleared > 0) {
            logger.info(`Cleared ${cleared} pending in-memory jobs for campaign ${idStr}`);
        }
    }

    getStats() {
        let waiting = 0;
        let delayed = 0;
        for (const entry of this.jobs.values()) {
            if (entry.status === 'delayed') delayed++;
            else if (entry.status === 'waiting') waiting++;
        }
        return {
            waiting,
            active: this.activeCount,
            completed: this.completedCount,
            failed: this.failedCount,
            delayed,
        };
    }
}

export const inMemoryQueue = new InMemoryQueueManager();

const _enqueuingCampaigns = new Set();

const userLocks = new Map();
const acquireLock = async (userId) => {
    const idStr = userId.toString();
    while (userLocks.get(idStr)) {
        await new Promise(resolve => setTimeout(resolve, 50));
    }
    userLocks.set(idStr, true);
};
const releaseLock = (userId) => {
    userLocks.delete(userId.toString());
};

const dispatchSingleJob = async (jobData, delayMs = 0) => {
    if (emailQueue && !isRedisQuotaExceeded()) {
        try {
            await emailQueue.add(jobData, { delay: delayMs, priority: 10 });
            return;
        } catch (err) {
            if (isQuotaError(err.message)) {
                handleQuotaExceeded(err.message);
                emailQueue = null;
            }
        }
    }
    await inMemoryQueue.add(jobData, { delay: delayMs });
};

export const processEmailJob = async (data) => {
    const {
        campaignId,
        recipient,
        userId,
        accountIds,
        subject,
        htmlBody,
        plainBody,
        cc,
        bcc,
        attachments,
        abVariant,
        trackOpens = false,
        trackClicks = false,
        plainTextOnly = false,
        includeUnsubscribe = true,
        retryCount = 0,
    } = data;

    if (campaignId && recipient?.email) {
        const alreadySent = await EmailLog.findOne({
            campaignId,
            to: recipient.email.toLowerCase(),
            status: 'sent',
        });
        if (alreadySent) {
            logger.info(`Idempotency guard: Email already sent to ${recipient.email} for campaign ${campaignId}. Skipping.`);
            return { skipped: true, reason: 'already_sent', email: recipient.email };
        }
    }

    const suppressed = await Suppression.findOne({ userId, email: recipient.email.toLowerCase() });
    if (suppressed) {
        return { skipped: true, reason: 'suppressed', email: recipient.email };
    }

    const enforceCooldown = !env.DISABLE_SENDING_WINDOW && process.env.NODE_ENV !== 'test';

    await acquireLock(userId);
    let availability;
    try {
        availability = await selectAccountWithAvailability(userId, accountIds, { enforceCooldown });
    } finally {
        releaseLock(userId);
    }

    if (!availability.account) {
        // If accounts are only in hourly/cooldown pacing hold (daily quota still left), re-delay smoothly!
        if (availability.reason === 'rate_cooldown' && availability.retryAfterMs > 0 && retryCount < 12) {
            const waitMs = Math.min(availability.retryAfterMs + Math.floor(Math.random() * 15000), 65 * 60 * 1000);
            logger.info(`⏳ Pacing cooldown for ${recipient.email}: rescheduling in ${Math.round(waitMs / 1000)}s`);
            await dispatchSingleJob({ ...data, retryCount: retryCount + 1 }, waitMs);
            return { deferred: true, reason: 'rate_cooldown', email: recipient.email };
        }

        // Daily limits exhausted for today — keep recipient as 'pending' so campaignScheduler continues tomorrow
        if (availability.reason === 'daily_exhausted') {
            logger.info(`📅 Daily inbox quota reached — leaving ${recipient.email} pending for next day auto-continuation.`);
            return { deferred: true, reason: 'daily_exhausted', email: recipient.email };
        }

        logger.error(`❌ No available Gmail accounts for user ${userId} — all accounts inactive or critical`);
        throw new Error('No available Gmail accounts');
    }

    const account = availability.account;

    const contact = {
        _id: recipient.contactId,
        email: recipient.email,
        name: recipient.name || '',
        company: recipient.company || '',
        customFields: recipient.customFields || {},
    };

    const result = await sendEmail(account, {
        to: recipient.email,
        subject,
        htmlBody,
        plainBody,
        contact,
        campaignId,
        userId,
        cc,
        bcc,
        attachments,
        abVariant: abVariant || 'A',
        trackOpens,
        trackClicks,
        plainTextOnly,
        includeUnsubscribe,
    });

    if (result.success) {
        await Campaign.findByIdAndUpdate(campaignId, {
            $inc: { 'stats.sent': 1 },
        });

        await Campaign.updateOne(
            { _id: campaignId, 'recipients.email': recipient.email },
            { $set: { 'recipients.$.sentAt': new Date(), 'recipients.$.status': 'sent' } }
        );

        const campaign = await Campaign.findById(campaignId);
        if (campaign?.followUps?.length > 0) {
            const firstFollowUp = campaign.followUps
                .sort((a, b) => a.stepNumber - b.stepNumber)
                .find(f => f.stepNumber === 1);
            if (firstFollowUp) {
                const nextDate = new Date();
                nextDate.setDate(nextDate.getDate() + firstFollowUp.delayDays);
                await Campaign.updateOne(
                    { _id: campaignId, 'recipients.email': recipient.email },
                    {
                        $set: {
                            'recipients.$.nextFollowUpAt': nextDate,
                            'recipients.$.sequenceStatus': 'active',
                            'recipients.$.currentStep': 0,
                        },
                    }
                );
            }
        }

        if (campaign) {
            const pendingCount = campaign.recipients.filter(r => r.status === 'pending').length;
            if (pendingCount === 0 && campaign.followUps.length === 0) {
                campaign.status = 'completed';
                await campaign.save();
                console.log(`✅ Campaign "${campaign.name}" completed`);
            }
        }
    } else if (result.bounced) {
        await Campaign.findByIdAndUpdate(campaignId, {
            $inc: { 'stats.bounced': 1 },
        });
        await Campaign.updateOne(
            { _id: campaignId, 'recipients.email': recipient.email },
            { $set: { 'recipients.$.status': 'bounced' } }
        );

        // Bounce circuit breaker: protect sender reputation if bounces spike
        const campaign = await Campaign.findById(campaignId);
        if (campaign) {
            const attempted = (campaign.stats?.sent || 0) + (campaign.stats?.bounced || 0);
            const bounceThreshold = (campaign.autoPauseBounceRate || 8) / 100;
            if (attempted >= 20 && (campaign.stats.bounced / attempted) > bounceThreshold && campaign.status === 'running') {
                campaign.status = 'paused';
                await campaign.save();
                await pauseQueue(campaignId);
                try {
                    sse.sendEventToUser(userId.toString(), 'notification', {
                        title: '🛡️ Campaign Auto-Paused (Bounce Guard)',
                        message: `Campaign "${campaign.name}" paused automatically after bounce rate exceeded ${campaign.autoPauseBounceRate || 8}% to protect your domain from spam filters.`,
                        icon: 'Shield',
                        severity: 'warning',
                    });
                } catch {}
            }
        }
    } else {
        await Campaign.findByIdAndUpdate(campaignId, {
            $inc: { 'stats.failed': 1 },
        });

        await Campaign.updateOne(
            { _id: campaignId, 'recipients.email': recipient.email },
            { $set: { 'recipients.$.status': 'failed' } }
        );
    }

    return result;
};

export const initQueue = () => {
    if (isRedisQuotaExceeded() || env.USE_IN_MEMORY_QUEUE || process.env.NODE_ENV === 'test' || !env.REDIS_URL) {
        console.log('⚡ Running Email Queue in In-Memory Mode (No Redis quota used, zero limits)');
        emailQueue = null;
        return null;
    }

    try {
        const isUpstash = env.REDIS_URL.startsWith('rediss://');

        emailQueue = new Queue('emailQueue', env.REDIS_URL, {
            settings: {
                stalledInterval: 300000,
                guardInterval: 300000,
                drainDelay: 30,
            },
            redis: {
                maxRetriesPerRequest: null,
                enableReadyCheck: false,
                retryStrategy: (times) => {
                    if (isRedisQuotaExceeded()) return null;
                    return Math.min(times * 1000, 15000);
                },
                reconnectOnError: (err) => {
                    if (isQuotaError(err.message)) {
                        handleQuotaExceeded(err.message);
                        return false;
                    }
                    return false;
                },
                ...(isUpstash ? { tls: { rejectUnauthorized: false } } : {}),
            },
            defaultJobOptions: {
                removeOnComplete: 50,
                removeOnFail: 200,
                attempts: 3,
                backoff: {
                    type: 'exponential',
                    delay: 10000,
                },
            },
        });

        emailQueue.on('error', (err) => {
            if (isQuotaError(err.message)) {
                handleQuotaExceeded(err.message);
                try { emailQueue.close().catch(() => {}); } catch {}
                emailQueue = null;
                console.warn('⚠️ Bull Queue disabled due to Redis quota limit — switched to In-Memory Queue.');
            } else {
                logger.warn('Email queue error', { message: err.message });
            }
        });

        // Concurrency = 1 prevents simultaneous burst sends that trigger Gmail spam filters
        emailQueue.process(1, async (job) => {
            return processEmailJob(job.data);
        });

        emailQueue.on('completed', (job, result) => {
            logger.info(`Email job ${job.id} completed`, { sent: result?.success, skipped: result?.skipped });
        });

        emailQueue.on('failed', (job, err) => {
            logger.error(`Email job ${job.id} failed`, err, { email: job.data?.recipient?.email });
        });

        console.log('✓ Email queue initialized with Redis');
        return emailQueue;
    } catch (error) {
        if (isQuotaError(error.message)) {
            handleQuotaExceeded(error.message);
        }
        console.warn('⚠ Redis Queue initialization bypassed, using In-Memory Queue:', error.message);
        emailQueue = null;
        return null;
    }
};

const randomDelayMs = (minSec = 10, maxSec = 25) => {
    const low = Math.max(0.2, minSec);
    const high = Math.max(low, maxSec);
    return Math.round((Math.random() * (high - low) + low) * 1000);
};

export const isCampaignEnqueued = (campaignId) => {
    return _enqueuingCampaigns.has(campaignId?.toString());
};

export const hasQueuedJobsForCampaign = async (campaignId) => {
    const idStr = campaignId?.toString();
    if (!idStr) return false;
    if (inMemoryQueue.hasPendingForCampaign(idStr)) return true;
    if (emailQueue && !isRedisQuotaExceeded()) {
        try {
            const jobs = await emailQueue.getJobs(['waiting', 'delayed', 'active']);
            return jobs.some(j => j.data?.campaignId?.toString() === idStr);
        } catch {
            return false;
        }
    }
    return false;
};

export const enqueueCampaign = async (campaign) => {
    const campaignIdStr = campaign._id.toString();

    if (_enqueuingCampaigns.has(campaignIdStr)) {
        logger.warn(`Campaign ${campaignIdStr} is already being enqueued — ignoring duplicate call`);
        return { enqueued: 0, remaining: 0 };
    }
    _enqueuingCampaigns.add(campaignIdStr);

    try {
        return await _enqueueCampaignInternal(campaign);
    } finally {
        _enqueuingCampaigns.delete(campaignIdStr);
    }
};

const _enqueueCampaignInternal = async (campaign) => {
    const hasABTest = !!campaign.subjectB;

    let userPlan = 'free';
    let userSignature = '';
    try {
        const user = await User.findById(campaign.userId).select('plan settings.signature');
        if (user?.plan) userPlan = user.plan;
        if (user?.settings?.signature) userSignature = user.settings.signature;
    } catch { /* use defaults */ }

    // Calculate live combined capacity across all active healthy accounts for today
    const activeAccounts = await GmailAccount.find({
        _id: { $in: campaign.accountIds || [] },
        userId: campaign.userId,
        isActive: true,
        health: { $ne: 'critical' },
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let combinedRemainingQuota = 0;
    for (const acc of activeAccounts) {
        const lastReset = acc.lastResetDate ? new Date(acc.lastResetDate) : new Date(0);
        lastReset.setHours(0, 0, 0, 0);
        const usedToday = lastReset < today ? 0 : (acc.dailySentCount || 0);
        combinedRemainingQuota += Math.max(0, (acc.dailyLimit || 50) - usedToday);
    }

    let maxToday = campaign.dailyLimit || 200;
    if (activeAccounts.length > 0) {
        maxToday = Math.min(maxToday, combinedRemainingQuota);
    }
    if (userPlan === 'pro' && campaign.dailyLimit === 200 && combinedRemainingQuota > 200) {
        maxToday = combinedRemainingQuota;
    }
    if (campaign.warmupMode && campaign.warmupDailyIncrease > 0) {
        const daysSinceCreation = Math.max(1, Math.ceil((Date.now() - new Date(campaign.createdAt).getTime()) / (1000 * 60 * 60 * 24)));
        const warmupCap = campaign.warmupDailyIncrease * daysSinceCreation * Math.max(1, activeAccounts.length);
        maxToday = Math.min(maxToday, warmupCap);
    }

    const alreadyContacted = new Set();
    const existingLogs = await EmailLog.find(
        { campaignId: campaign._id, status: { $in: ['sent', 'queued'] } },
        { to: 1 }
    ).lean();
    existingLogs.forEach(l => alreadyContacted.add(l.to.toLowerCase()));

    const activeAccountCount = Math.max(1, activeAccounts.length);
    const configuredPerMailboxDelay = Math.max(15, campaign.delay || 45);

    let enqueued = 0;
    let cumulativeDelay = 0;

    for (let i = 0; i < campaign.recipients.length; i++) {
        const recipient = campaign.recipients[i];
        if (recipient.status !== 'pending') continue;
        if (enqueued >= maxToday) break;

        if (alreadyContacted.has(recipient.email.toLowerCase())) {
            logger.info(`⏭ Skipping already-contacted: ${recipient.email}`);
            continue;
        }

        const useVariantB = hasABTest && Math.random() < 0.5;
        const selectedSubject = useVariantB ? campaign.subjectB : campaign.subject;

        const jobData = {
            campaignId: campaign._id,
            recipient: {
                contactId: recipient.contactId,
                email: recipient.email,
                name: recipient.name,
                company: recipient.company,
                customFields: recipient.customFields,
            },
            userId: campaign.userId,
            accountIds: campaign.accountIds,
            subject: selectedSubject,
            htmlBody: campaign.htmlBody + (userSignature ? `<p></p>${userSignature}` : ''),
            plainBody: campaign.plainBody,
            cc: campaign.cc,
            bcc: campaign.bcc,
            attachments: campaign.attachments,
            abVariant: useVariantB ? 'B' : 'A',
            trackOpens: Boolean(campaign.trackOpens),
            trackClicks: Boolean(campaign.trackClicks),
            plainTextOnly: Boolean(campaign.plainTextOnly),
            includeUnsubscribe: campaign.includeUnsubscribe !== false,
        };

        const thisDelay = enqueued === 0 ? 0 : cumulativeDelay;
        await dispatchSingleJob(jobData, thisDelay);

        // Spread pacing across rotated inboxes + randomized jitter + periodic human pause
        let stepDelayMs;
        if (env.DISABLE_SENDING_WINDOW || process.env.NODE_ENV === 'test') {
            stepDelayMs = randomDelayMs(0.4, 1.0);
        } else {
            const globalGapSec = Math.max(8, Math.round(configuredPerMailboxDelay / activeAccountCount));
            stepDelayMs = randomDelayMs(globalGapSec * 0.75, globalGapSec * 1.4);
            // Add a human micro-break every 25 sends
            if (enqueued > 0 && enqueued % 25 === 0) {
                stepDelayMs += randomDelayMs(45, 90);
            }
        }

        cumulativeDelay += stepDelayMs;
        enqueued++;
    }

    campaign.status = 'running';
    campaign.stats.total = campaign.recipients.length;
    await campaign.save();

    const pendingTotal = campaign.recipients.filter(r => r.status === 'pending').length;
    const remainingForNextDay = Math.max(0, pendingTotal - enqueued);

    console.log(`🚀 Campaign "${campaign.name}" launched: ${enqueued} queued today across ${activeAccountCount} inbox(es), ${remainingForNextDay} queued for subsequent day(s)`);
    return { enqueued, remainingForNextDay, activeAccountCount };
};

export const pauseQueue = async (campaignId) => {
    inMemoryQueue.pause(campaignId);

    if (emailQueue && !isRedisQuotaExceeded()) {
        try {
            const jobs = await emailQueue.getJobs(['waiting', 'delayed']);
            for (const job of jobs) {
                if (job.data.campaignId?.toString() === campaignId?.toString()) {
                    await job.remove();
                }
            }
        } catch {
            /* ignore */
        }
    }
};

export const resumeQueue = async (campaignId) => {
    const campaign = await Campaign.findById(campaignId);
    if (!campaign || campaign.status !== 'running') return;
    await enqueueCampaign(campaign);
};

export const getQueueStats = async () => {
    if (emailQueue && !isRedisQuotaExceeded()) {
        try {
            const [waiting, active, completed, failed, delayed] = await Promise.all([
                emailQueue.getWaitingCount(),
                emailQueue.getActiveCount(),
                emailQueue.getCompletedCount(),
                emailQueue.getFailedCount(),
                emailQueue.getDelayedCount(),
            ]);
            return { waiting, active, completed, failed, delayed };
        } catch {
            return inMemoryQueue.getStats();
        }
    }
    return inMemoryQueue.getStats();
};

export { emailQueue };
