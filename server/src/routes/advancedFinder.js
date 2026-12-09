import { Router } from 'express';
import auth from '../middleware/auth.js';
import { crawlDomainStealth } from '../services/stealthCrawler.js';

const router = Router();

// Search single domain using advanced stealth crawler
router.post('/search', auth, async (req, res) => {
    try {
        const { domain } = req.body;
        if (!domain || typeof domain !== 'string' || !domain.trim()) {
            return res.status(400).json({ error: 'Domain required' });
        }

        const result = await crawlDomainStealth(domain.trim());

        if (!result.emails) {
            result.emails = {
                contact: [],
                editorial: [],
                advertising: [],
                support: [],
                other: result.all_emails_flat || [],
            };
        }

        res.json({ result });
    } catch (error) {
        res.status(500).json({ error: 'Advanced Search failed' });
    }
});

export default router;
