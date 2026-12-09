import { Router } from 'express';
import auth from '../middleware/auth.js';
import Campaign from '../models/Campaign.js';
import EmailLog from '../models/EmailLog.js';
import TrackingEvent from '../models/TrackingEvent.js';
import Contact from '../models/Contact.js';
import { enqueueCampaign, pauseQueue, resumeQueue, getQueueStats } from '../services/queue.js';
import { isValidEmail } from '../utils/validators.js';
import { analyzeEmailDeliverability, checkDomainDnsHealth } from '../services/deliverability.js';
import GmailAccount from '../models/GmailAccount.js';

const router = Router();

// List campaigns
router.get('/', auth, async (req, res) => {
    try {
        const { status, isArchived } = req.query;
        const filter = { userId: req.user.id };
        if (status) filter.status = status;
        
        // Default to not showing archived unless requested
        filter.isArchived = isArchived === 'true';

        // BUG FIX: Cap pagination parameters to prevent DB dump
        const pageNum = Math.max(1, parseInt(req.query.page) || 1);
        const limitNum = Math.min(Math.max(1, parseInt(req.query.limit) || 20), 100);

        const campaigns = await Campaign.find(filter)
            .select('-recipients -htmlBody -plainBody')
            .sort({ updatedAt: -1 })
            .skip((pageNum - 1) * limitNum)
            .limit(limitNum);

        const total = await Campaign.countDocuments(filter);

        res.json({ campaigns, total, page: pageNum, pages: Math.ceil(total / limitNum) });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch campaigns' });
    }
});

// Get single campaign
router.get('/:id', auth, async (req, res) => {
    try {
        const campaign = await Campaign.findOne({ _id: req.params.id, userId: req.user.id });
        if (!campaign) return res.status(404).json({ error: 'Campaign not found' });
        res.json({ campaign });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch campaign' });
    }
});

// Allowed fields for campaign create/update
const CAMPAIGN_FIELDS = [
    'name', 'description', 'color', 'icon', 'pipelineStages', 'targetLists', 'isArchived',
    'subject', 'subjectB', 'htmlBody', 'plainBody', 'accountIds', 'recipients', 'followUps',
    'warmupMode', 'warmupDailyIncrease', 'delay', 'dailyLimit',
    'trackOpens', 'trackClicks', 'plainTextOnly', 'includeUnsubscribe', 'autoPauseBounceRate',
    'cc', 'bcc',
];

const pickFields = (body, fields) => {
    const picked = {};
    for (const f of fields) {
        if (body[f] !== undefined) picked[f] = body[f];
    }
    return picked;
};

// Create campaign
router.post('/', auth, async (req, res) => {
    try {
        const data = pickFields(req.body, CAMPAIGN_FIELDS);
        if (data.name && data.name.length > 200) return res.status(400).json({ error: 'Campaign name too long (max 200)' });
        if (data.subject && data.subject.length > 500) return res.status(400).json({ error: 'Subject too long (max 500)' });
        
        // BUG FIX [BUG-6]: Validate recipients on create
        if (data.recipients && Array.isArray(data.recipients)) {
            const invalidEmails = data.recipients.filter(r => r.email && !isValidEmail(r.email));
            if (invalidEmails.length > 0) {
                return res.status(400).json({ error: `Invalid email(s): ${invalidEmails.map(r => r.email).join(', ')}` });
            }
        }

        const campaign = new Campaign({ ...data, userId: req.user.id });
        // BUG FIX: Set stats.total to match recipients count on create
        if (campaign.recipients) {
            campaign.stats.total = campaign.recipients.length;
        }
        await campaign.save();
        res.status(201).json({ campaign });
    } catch (error) {
        res.status(500).json({ error: 'Failed to create campaign' });
    }
});

// Update campaign
router.put('/:id', auth, async (req, res) => {
    try {
        const campaign = await Campaign.findOne({ _id: req.params.id, userId: req.user.id });
        if (!campaign) return res.status(404).json({ error: 'Campaign not found' });
        if (campaign.status === 'running') return res.status(400).json({ error: 'Cannot edit a running campaign' });

        const data = pickFields(req.body, CAMPAIGN_FIELDS);
        if (data.name && data.name.length > 200) return res.status(400).json({ error: 'Campaign name too long (max 200)' });
        if (data.subject && data.subject.length > 500) return res.status(400).json({ error: 'Subject too long (max 500)' });

        // BUG FIX [BUG-6]: Validate recipients on update
        if (data.recipients && Array.isArray(data.recipients)) {
            const invalidEmails = data.recipients.filter(r => r.email && !isValidEmail(r.email));
            if (invalidEmails.length > 0) {
                return res.status(400).json({ error: `Invalid email(s): ${invalidEmails.map(r => r.email).join(', ')}` });
            }
        }

        Object.assign(campaign, data);

        // Keep stats.total in sync with actual recipients count
        if (campaign.recipients) {
            campaign.stats.total = campaign.recipients.length;
        }

        await campaign.save();
        res.json({ campaign });
    } catch (error) {
        res.status(500).json({ error: 'Failed to update campaign' });
    }
});

// Delete campaign
router.delete('/:id', auth, async (req, res) => {
    try {
        await Campaign.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
        res.json({ message: 'Campaign deleted' });
    } catch (error) {
        res.status(500).json({ error: 'Failed to delete campaign' });
    }
});

// Duplicate campaign
router.post('/:id/duplicate', auth, async (req, res) => {
    try {
        const original = await Campaign.findOne({ _id: req.params.id, userId: req.user.id });
        if (!original) return res.status(404).json({ error: 'Campaign not found' });

        const duplicate = new Campaign({
            ...original.toObject(),
            _id: undefined,
            name: `${original.name} (Copy)`,
            status: 'draft',
            stats: { total: 0, sent: 0, failed: 0, bounced: 0, opened: 0, clicked: 0, replied: 0, unsubscribed: 0 },
            createdAt: undefined,
            updatedAt: undefined,
        });
        // Reset recipient statuses and sequence fields; strip _id to avoid subdoc conflicts
        duplicate.recipients = duplicate.recipients.map(r => ({
            ...r,
            _id: undefined,
            status: 'pending',
            sentAt: null,
            openedAt: null,
            clickedAt: null,
            repliedAt: null,
            currentStep: 0,
            nextFollowUpAt: null,
            sequenceStatus: 'active',
        }));
        await duplicate.save();
        res.status(201).json({ campaign: duplicate });
    } catch (error) {
        res.status(500).json({ error: 'Failed to duplicate campaign' });
    }
});

// Start / Send campaign
router.post('/:id/send', auth, async (req, res) => {
    try {
        const campaign = await Campaign.findOne({ _id: req.params.id, userId: req.user.id });
        if (!campaign) return res.status(404).json({ error: 'Campaign not found' });
        if (campaign.status === 'running') return res.status(400).json({ error: 'Campaign already running' });
        if (!campaign.recipients.length) return res.status(400).json({ error: 'No recipients in campaign' });
        if (!campaign.accountIds.length) return res.status(400).json({ error: 'No Gmail accounts selected' });

        // Bug #27 Fix: Verify that at least one selected Gmail account is actually active
        // This prevents a silent failure where emails appear queued but never send
        const GmailAccount = (await import('../models/GmailAccount.js')).default;
        const activeAccounts = await GmailAccount.find({
            _id: { $in: campaign.accountIds },
            userId: req.user.id,
            isActive: true,
            health: { $ne: 'critical' },
        });
        if (activeAccounts.length === 0) {
            return res.status(400).json({
                error: 'None of the selected Gmail accounts are active or healthy. Please reconnect your accounts.'
            });
        }

        const enqueueResult = await enqueueCampaign(campaign);
        res.json({
            message: enqueueResult?.remainingForNextDay > 0
                ? `Campaign started: ${enqueueResult.enqueued} emails queued safely for today, ${enqueueResult.remainingForNextDay} will automatically continue on subsequent days.`
                : `Campaign started: ${enqueueResult?.enqueued || campaign.recipients.length} emails queued safely across ${enqueueResult?.activeAccountCount || activeAccounts.length} inbox(es).`,
            status: campaign.status,
            ...enqueueResult,
        });
    } catch (error) {
        res.status(500).json({ error: error.message || 'Failed to start campaign' });
    }
});

// Pause campaign
router.post('/:id/pause', auth, async (req, res) => {
    try {
        const campaign = await Campaign.findOneAndUpdate(
            { _id: req.params.id, userId: req.user.id, status: 'running' },
            { status: 'paused' },
            { new: true }
        );
        if (!campaign) return res.status(404).json({ error: 'Running campaign not found' });
        await pauseQueue(req.params.id);
        res.json({ message: 'Campaign paused', campaign });
    } catch (error) {
        res.status(500).json({ error: 'Failed to pause campaign' });
    }
});

// Patch for archiving or updating specific small fields
router.patch('/:id/archive', auth, async (req, res) => {
    try {
        const campaign = await Campaign.findOne({ _id: req.params.id, userId: req.user.id });
        if (!campaign) return res.status(404).json({ error: 'Campaign not found' });
        
        campaign.isArchived = !campaign.isArchived;
        await campaign.save();
        
        res.json({ message: campaign.isArchived ? 'Campaign archived' : 'Campaign restored', campaign });
    } catch (error) {
        res.status(500).json({ error: 'Failed to toggle archive' });
    }
});

// Resume campaign
router.post('/:id/resume', auth, async (req, res) => {
    try {
        const campaign = await Campaign.findOneAndUpdate(
            { _id: req.params.id, userId: req.user.id, status: 'paused' },
            { status: 'running' },
            { new: true }
        );
        if (!campaign) return res.status(404).json({ error: 'Paused campaign not found' });
        await resumeQueue(campaign._id);
        res.json({ message: 'Campaign resumed', campaign });
    } catch (error) {
        res.status(500).json({ error: 'Failed to resume campaign' });
    }
});

// Queue stats
router.get('/:id/queue-stats', auth, async (req, res) => {
    try {
        const stats = await getQueueStats();
        res.json({ stats });
    } catch (error) {
        res.status(500).json({ error: 'Failed to get queue stats' });
    }
});

// Sequence stats — per-recipient follow-up progress
router.get('/:id/sequence-stats', auth, async (req, res) => {
    try {
        const campaign = await Campaign.findOne({ _id: req.params.id, userId: req.user.id });
        if (!campaign) return res.status(404).json({ error: 'Campaign not found' });

        const totalSteps = campaign.followUps?.length || 0;
        const recipients = campaign.recipients.map(r => ({
            email: r.email,
            name: r.name,
            status: r.status,
            currentStep: r.currentStep || 0,
            totalSteps,
            sequenceStatus: r.sequenceStatus || 'active',
            nextFollowUpAt: r.nextFollowUpAt,
            sentAt: r.sentAt,
            openedAt: r.openedAt,
            clickedAt: r.clickedAt,
            repliedAt: r.repliedAt,
        }));

        const summary = {
            totalRecipients: recipients.length,
            activeSequences: recipients.filter(r => r.sequenceStatus === 'active').length,
            completedSequences: recipients.filter(r => r.sequenceStatus === 'completed').length,
            stoppedByReply: recipients.filter(r => r.sequenceStatus === 'stopped_reply').length,
            stoppedByUnsubscribe: recipients.filter(r => r.sequenceStatus === 'stopped_unsubscribe').length,
            totalSteps,
        };

        res.json({ recipients, summary });
    } catch (error) {
        res.status(500).json({ error: 'Failed to get sequence stats' });
    }
});

// A/B test stats — compare variant performance
router.get('/:id/ab-stats', auth, async (req, res) => {
    try {
        const campaign = await Campaign.findOne({ _id: req.params.id, userId: req.user.id });
        if (!campaign) return res.status(404).json({ error: 'Campaign not found' });
        if (!campaign.subjectB) return res.json({ abTest: false });

        const logs = await EmailLog.find({ campaignId: campaign._id }).lean();
        const variantA = logs.filter(l => l.abVariant === 'A' || !l.abVariant);
        const variantB = logs.filter(l => l.abVariant === 'B');

        const getStats = async (variantLogs) => {
            const sent = variantLogs.filter(l => l.status === 'sent').length;
            const trackingIds = variantLogs.map(l => l.trackingId).filter(Boolean);
            let opened = 0, clicked = 0, replied = 0;
            if (trackingIds.length > 0) {
                [opened, clicked, replied] = await Promise.all([
                    TrackingEvent.countDocuments({ trackingId: { $in: trackingIds }, type: 'open' }),
                    TrackingEvent.countDocuments({ trackingId: { $in: trackingIds }, type: 'click' }),
                    TrackingEvent.countDocuments({ trackingId: { $in: trackingIds }, type: 'reply' }),
                ]);
            }
            return {
                sent, opened, clicked, replied,
                openRate: sent ? ((opened / sent) * 100).toFixed(1) : '0',
                clickRate: sent ? ((clicked / sent) * 100).toFixed(1) : '0',
                replyRate: sent ? ((replied / sent) * 100).toFixed(1) : '0',
            };
        };

        const [statsA, statsB] = await Promise.all([getStats(variantA), getStats(variantB)]);

        res.json({
            abTest: true,
            subjectA: campaign.subject,
            subjectB: campaign.subjectB,
            variantA: statsA,
            variantB: statsB,
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to get A/B stats' });
    }
});

// Add new leads to an existing campaign
router.post('/:id/add-leads', auth, async (req, res) => {
    try {
        const { contactIds } = req.body;
        if (!Array.isArray(contactIds) || contactIds.length === 0) {
            return res.status(400).json({ error: 'contactIds array is required' });
        }

        const campaign = await Campaign.findOne({ _id: req.params.id, userId: req.user.id });
        if (!campaign) return res.status(404).json({ error: 'Campaign not found' });

        // Get existing recipient contact IDs and emails (check both for dedup)
        const existingIds = new Set(campaign.recipients.map(r => r.contactId?.toString()).filter(Boolean));
        const existingEmails = new Set(campaign.recipients.map(r => r.email?.toLowerCase()).filter(Boolean));

        // Note: we must dynamically import Contact here or at the top of the file
        // Wait, Contact is not imported in this file. Let me check the imports first.
        // I will just add the import to the top of the file in another chunk and use it here.

        const newContacts = await Contact.find({
            _id: { $in: contactIds },
            userId: req.user.id
        }).lean();

        let addedCount = 0;
        for (const c of newContacts) {
            if (!existingIds.has(c._id.toString()) && !existingEmails.has(c.email?.toLowerCase())) {
                campaign.recipients.push({
                    contactId: c._id,
                    email: c.email,
                    name: c.name || '',
                    status: 'pending',
                    currentStep: 0
                });
                addedCount++;
            }
        }

        if (addedCount > 0) {
            campaign.stats.total = campaign.recipients.length;
            await campaign.save();

            // If campaign is running, the queue processor will automatically 
            // pick up these new 'pending' recipients on its next cycle.
        }

        res.json({ message: `Added ${addedCount} new recipients`, campaign });
    } catch (error) {
        console.error('Failed to add leads:', error);
        res.status(500).json({ error: 'Failed to add leads to campaign' });
    }
});

// Schedule campaign for future send
router.post('/:id/schedule', auth, async (req, res) => {
    try {
        const { scheduledAt } = req.body;
        if (!scheduledAt) return res.status(400).json({ error: 'scheduledAt is required' });

        const campaign = await Campaign.findOne({ _id: req.params.id, userId: req.user.id });
        if (!campaign) return res.status(404).json({ error: 'Campaign not found' });
        if (campaign.status !== 'draft') return res.status(400).json({ error: 'Only draft campaigns can be scheduled' });
        if (!campaign.recipients.length) return res.status(400).json({ error: 'No recipients in campaign' });
        if (!campaign.accountIds.length) return res.status(400).json({ error: 'No Gmail accounts selected' });

        const scheduleDate = new Date(scheduledAt);
        if (scheduleDate <= new Date()) return res.status(400).json({ error: 'Schedule time must be in the future' });

        campaign.scheduledAt = scheduleDate;
        campaign.status = 'scheduled';
        await campaign.save();

        res.json({ message: `Campaign scheduled for ${scheduleDate.toISOString()}`, campaign });
    } catch (error) {
        res.status(500).json({ error: 'Failed to schedule campaign' });
    }
});

// Pre-flight deliverability & spam score check for campaign
router.post('/:id/deliverability-check', auth, async (req, res) => {
    try {
        const campaign = await Campaign.findOne({ _id: req.params.id, userId: req.user.id });
        if (!campaign) return res.status(404).json({ error: 'Campaign not found' });

        const {
            subject = campaign.subject,
            htmlBody = campaign.htmlBody,
            plainBody = campaign.plainBody,
            trackOpens = campaign.trackOpens,
            trackClicks = campaign.trackClicks,
            plainTextOnly = campaign.plainTextOnly,
            accountIds = campaign.accountIds,
        } = req.body || {};

        const activeAccounts = await GmailAccount.find({
            _id: { $in: accountIds || [] },
            userId: req.user.id,
            isActive: true,
            health: { $ne: 'critical' },
        }).select('email dailyLimit dailySentCount maxPerHour');

        const analysis = analyzeEmailDeliverability({
            subject,
            htmlBody,
            plainBody,
            recipientCount: campaign.recipients?.length || 1,
            accountCount: activeAccounts.length,
            trackOpens,
            trackClicks,
            plainTextOnly,
        });

        // Check DNS health across unique sender domains
        const uniqueSenderDomains = [...new Set(activeAccounts.map(a => a.email.split('@')[1]).filter(Boolean))];
        const dnsReports = await Promise.all(
            uniqueSenderDomains.slice(0, 5).map(d => checkDomainDnsHealth(d).catch(() => null))
        );

        const totalDailyCapacity = activeAccounts.reduce((sum, a) => sum + (a.dailyLimit || 50), 0);

        res.json({
            analysis,
            dnsReports: dnsReports.filter(Boolean),
            capacity: {
                activeAccounts: activeAccounts.length,
                totalDailyCapacity,
                recipientsCount: campaign.recipients?.length || 0,
                estimatedDaysToComplete: totalDailyCapacity > 0
                    ? Math.ceil((campaign.recipients?.length || 0) / totalDailyCapacity)
                    : null,
            },
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to analyze deliverability' });
    }
});

export default router;
