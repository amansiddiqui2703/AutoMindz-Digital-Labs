import { Router } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import auth from '../middleware/auth.js';
import { crawlDomain, crawlDomains } from '../services/crawler.js';
import { crawlDomainStealth } from '../services/stealthCrawler.js';
import { parseCSV } from '../utils/csv.js';
import Contact from '../models/Contact.js';
import planLimits from '../middleware/planLimits.js';
import { isValidEmail } from '../utils/validators.js';

const router = Router();

// Rate limiter for public searches (supports scanning up to 100 websites sequentially)
const publicSearchLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 250,
    message: { error: 'Free search limit reached (250 queries / 15 min). Please wait a few minutes or sign up for higher volume!' },
    standardHeaders: true,
    legacyHeaders: false,
});

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const isCsv = file.mimetype === 'text/csv' || file.originalname.toLowerCase().endsWith('.csv');
        if (isCsv) {
            cb(null, true);
        } else {
            cb(new Error('Only CSV files are allowed'), false);
        }
    },
});

const normalizeDomainList = (rawDomains = [], maxCount = 100) => {
    const seen = new Set();
    const cleaned = [];
    for (const entry of rawDomains) {
        const val = String(entry || '').trim().replace(/^['"\(\[<]+|['"\)\]>.,;]+$/g, '');
        if (!val) continue;
        const key = val.toLowerCase().replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/+$/, '');
        if (!key || seen.has(key)) continue;
        seen.add(key);
        cleaned.push(val);
        if (cleaned.length >= maxCount) break;
    }
    return cleaned;
};

// Public single domain search (No login required, rate-limited for Free Tools)
router.post('/public-search', publicSearchLimiter, async (req, res) => {
    try {
        const { domain, advanced } = req.body;
        if (!domain || typeof domain !== 'string' || !domain.trim()) {
            return res.status(400).json({ error: 'Domain or website URL is required' });
        }

        const result = advanced
            ? await crawlDomainStealth(domain.trim())
            : await crawlDomain(domain.trim());

        res.json({ result });
    } catch (error) {
        res.status(500).json({ error: 'Search failed. Please verify the domain and try again.' });
    }
});

// Search single domain (authenticated dashboard user)
router.post('/search', auth, async (req, res) => {
    try {
        const { domain, advanced } = req.body;
        if (!domain || typeof domain !== 'string' || !domain.trim()) {
            return res.status(400).json({ error: 'Domain required' });
        }

        const result = advanced
            ? await crawlDomainStealth(domain.trim())
            : await crawlDomain(domain.trim());

        res.json({ result });
    } catch (error) {
        res.status(500).json({ error: 'Search failed' });
    }
});

// Search multiple domains (up to 100 websites)
router.post('/search-bulk', auth, async (req, res) => {
    try {
        const { domains } = req.body;
        if (!Array.isArray(domains) || !domains.length) {
            return res.status(400).json({ error: 'Domains array required' });
        }

        const targetDomains = normalizeDomainList(domains, 100);
        if (!targetDomains.length) {
            return res.status(400).json({ error: 'No valid domains provided' });
        }

        const results = await crawlDomains(targetDomains);
        res.json({ results, total: targetDomains.length });
    } catch (error) {
        res.status(500).json({ error: 'Bulk search failed' });
    }
});

// Search from CSV (up to 100 websites)
router.post('/search-csv', auth, upload.single('file'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

        const rows = await parseCSV(req.file.buffer);
        const rawDomains = rows
            .map(r => r.domain || r.Domain || r.website || r.Website || r.url || r.URL || '')
            .filter(Boolean);

        const targetDomains = normalizeDomainList(rawDomains, 100);
        if (!targetDomains.length) return res.status(400).json({ error: 'No domains found in CSV' });

        const results = await crawlDomains(targetDomains);
        res.json({ results, total: targetDomains.length });
    } catch (error) {
        res.status(500).json({ error: 'CSV search failed' });
    }
});

// Add found emails to contacts
router.post('/add-to-contacts', auth, planLimits, async (req, res) => {
    try {
        const { emails } = req.body; // array of { email, domain, ... }
        if (!Array.isArray(emails)) return res.status(400).json({ error: 'Emails array required' });

        const currentCount = await Contact.countDocuments({ userId: req.user.id });
        const maxContacts = req.planLimits.contacts;
        let remaining = maxContacts - currentCount;

        if (remaining <= 0) {
            return res.status(403).json({ error: `Contact limit reached (${maxContacts} on ${req.plan} plan). Please upgrade.` });
        }

        let added = 0;
        for (const item of emails) {
            if (remaining <= 0) break;
            const cleanEmail = String(item?.email || '').trim().toLowerCase();
            if (!isValidEmail(cleanEmail)) continue;

            try {
                const updateData = {
                    userId: req.user.id,
                    email: cleanEmail,
                    company: item.domain || '',
                    website: item.domain ? (item.domain.startsWith('http') ? item.domain : `https://${item.domain}`) : '',
                    source: 'finder',
                };

                if (item.phone) updateData.phone = item.phone;
                if (item.linkedin) updateData.linkedIn = item.linkedin;
                if (item.twitter) updateData.twitter = item.twitter;

                const customFields = {};
                if (item.facebook) customFields.facebook = item.facebook;
                if (item.instagram) customFields.instagram = item.instagram;
                if (item.title) customFields.websiteTitle = item.title;
                if (item.description) customFields.websiteDescription = item.description;

                if (Object.keys(customFields).length > 0) {
                    updateData.customFields = customFields;
                }

                await Contact.findOneAndUpdate(
                    { userId: req.user.id, email: cleanEmail },
                    { $set: updateData },
                    { upsert: true }
                );
                added++;
                remaining--;
            } catch { /* skip duplicates */ }
        }

        res.json({ added });
    } catch (error) {
        res.status(500).json({ error: 'Failed to add contacts' });
    }
});

export default router;
