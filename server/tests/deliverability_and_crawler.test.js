import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../..');

describe('Crawler & Email Extraction Suite', async () => {
    const crawler = await import('../src/services/crawler.js');

    it('decodes full numeric/hex HTML entities and JSON unicode escapes', () => {
        const html = `
            <p>&#105;&#110;&#102;&#111;&#64;&#97;&#99;&#109;&#101;&#46;&#99;&#111;&#109;</p>
            <script>window.__DATA__ = {"email":"editor\\u0040techblog.io","escaped":"\\u003epress@techblog.io"};</script>
        `;
        const { extracted } = crawler.extractPageSignals(html, 'https://acme.com', 'acme.com');
        assert.ok(extracted.has('info@acme.com'), 'Must decode decimal HTML entities');
        assert.ok(extracted.has('editor@techblog.io'), 'Must decode JSON \\u0040 escape');
        assert.ok(extracted.has('press@techblog.io'), 'Must cleanly strip \\u003e prefix');
    });

    it('decodes Cloudflare data-cfemail and obfuscated [at]/[dot] patterns without false positives', () => {
        // 'hello@brand.com' XOR encoded with key 0x2a
        const key = 0x2a;
        const raw = 'hello@brand.com';
        let cfHex = key.toString(16).padStart(2, '0');
        for (const ch of raw) {
            cfHex += (ch.charCodeAt(0) ^ key).toString(16).padStart(2, '0');
        }

        const html = `
            <a data-cfemail="${cfHex}">[email protected]</a>
            <p>Contact john [at] company [dot] org or meet us at brand.com today.</p>
            <p>Reach out to jane at acme dot io for press.</p>
        `;
        const { extracted } = crawler.extractPageSignals(html, 'https://brand.com', 'brand.com');
        assert.ok(extracted.has('hello@brand.com'), 'Must decode Cloudflare XOR email');
        assert.ok(extracted.has('john@company.org'), 'Must decode bracketed [at]/[dot]');
        assert.ok(extracted.has('jane@acme.io'), 'Must decode strict "at ... dot" pattern');
        assert.ok(!extracted.has('us@brand.com'), 'Must NOT turn normal English "us at brand.com" into bogus email');
    });

    it('prioritizes target domain emails and rejects image/junk emails', () => {
        const set = new Set([
            'hero@2x.png',
            'noreply@brand.com',
            'error@sentry.io',
            'support@zendesk.com',
            'contact@brand.com',
        ]);
        const { emails, flat } = crawler.categorizeEmails(set, 'brand.com');
        assert.equal(flat[0], 'contact@brand.com', 'Target domain email must sort first');
        assert.ok(!flat.includes('hero@2x.png'), 'Must filter image @2x pattern');
        assert.ok(!flat.includes('noreply@brand.com'), 'Must filter noreply');
        assert.ok(!flat.includes('error@sentry.io'), 'Must filter sentry.io');
        assert.deepEqual(emails.contact, ['contact@brand.com']);
    });

    it('discovers high-intent internal links cleanly', () => {
        const html = `
            <footer>
                <a href="/pages/contact-us">Contact Us</a>
                <a href="/editorial-guidelines">Write For Us</a>
                <a href="https://twitter.com/acme">Twitter</a>
            </footer>
        `;
        const { discoveredPaths } = crawler.extractPageSignals(html, 'https://acme.com', 'acme.com');
        assert.ok(discoveredPaths.includes('/pages/contact-us'));
        assert.ok(discoveredPaths.includes('/editorial-guidelines'));
    });
});

describe('Anti-Spam Deliverability, Spintax & Analytics Config Suite', async () => {
    const mergetags = await import('../src/utils/mergetags.js');
    const deliverability = await import('../src/services/deliverability.js');

    it('parseSpintax resolves {Hi|Hello} without corrupting CSS blocks or {{merge_tags}}', () => {
        const html = '<style>p { margin: 0; color: #111; }</style><p>{Hi|Hello} {{first_name|there}}, from {{company}}!</p>';
        const out = mergetags.personalizeContent(html, { name: 'Aman Sharma', company: 'AutoMindz', email: 'aman@automindz.com' });
        assert.ok(out.includes('p { margin: 0; color: #111; }'), 'CSS rules must stay intact');
        assert.match(out, /(Hi|Hello) Aman, from AutoMindz!/, 'Spintax and merge tags must both resolve');
    });

    it('replaceMergeTags supports fallback values when contact name is empty', () => {
        const out = mergetags.replaceMergeTags('Hey {{first_name|there}}, quick question about {{company|your site}}', { email: 'a@b.com', name: '' });
        assert.equal(out, 'Hey there, quick question about your site');
    });

    it('analyzeEmailDeliverability flags spam triggers, tracking pixels, and missing spintax for 1,000 sends', () => {
        const risky = deliverability.analyzeEmailDeliverability({
            subject: 'URGENT!! 100% FREE OFFER!!!',
            htmlBody: '<p>Act now and click here: https://bit.ly/deal https://a.com https://b.com https://c.com</p>',
            recipientCount: 1000,
            accountCount: 1,
            trackOpens: true,
            trackClicks: true,
            plainTextOnly: false,
        });
        assert.equal(risky.riskLevel, 'high');
        assert.ok(risky.score < 50);
        assert.ok(risky.warnings.length >= 4);

        const safe = deliverability.analyzeEmailDeliverability({
            subject: '{Quick question|Idea} for {{company|your team}}',
            htmlBody: '<p>{Hi|Hello} {{first_name|there}}, noticed your team at {{company|your company}} is scaling outbound. Worth a 2-min look?</p>',
            recipientCount: 1000,
            accountCount: 22,
            trackOpens: false,
            trackClicks: false,
            plainTextOnly: true,
        });
        assert.equal(safe.riskLevel, 'low');
        assert.ok(safe.score >= 85, `Expected safe score >= 85, got ${safe.score}`);
    });

    it('server security headers allow Ahrefs Web Analytics and preserve Referrer-Policy for traffic attribution', () => {
        const serverIndex = fs.readFileSync(path.join(rootDir, 'server', 'src', 'index.js'), 'utf-8');
        assert.ok(serverIndex.includes("referrerPolicy: { policy: 'strict-origin-when-cross-origin' }"));
        assert.ok(serverIndex.includes('https://*.ahrefs.com'));
        assert.ok(serverIndex.includes('finderLimiter'));

        const robotsTxt = fs.readFileSync(path.join(rootDir, 'client', 'public', 'robots.txt'), 'utf-8');
        assert.ok(robotsTxt.includes('User-agent: AhrefsBot'));
        assert.ok(robotsTxt.includes('User-agent: AhrefsSiteAudit'));
    });

    it('gmailOAuth uses real sender domain in Message-ID and trackingId in List-Unsubscribe', () => {
        const oauthSrc = fs.readFileSync(path.join(rootDir, 'server', 'src', 'services', 'gmailOAuth.js'), 'utf-8');
        assert.ok(!oauthSrc.includes('@automindz.local'), 'Must not use .local fake Message-ID domain');
        assert.ok(oauthSrc.includes('trackingId || customMessageId'), 'List-Unsubscribe must use real trackingId when provided');
        assert.ok(oauthSrc.includes('Content-Transfer-Encoding: base64'), 'MIME body parts must use base64 line wrapping');
    });

    it('domainParser handles up to 100 unique websites cleanly', async () => {
        const parser = await import('../../client/src/utils/domainParser.js');
        const list = Array.from({ length: 120 }, (_, i) => `https://site${i}.com/contact`).concat(['https://site0.com/contact']);
        const parsed = parser.parseWebsiteList(list.join('\n'), 100);
        assert.equal(parsed.websites.length, 100);
        assert.equal(parsed.totalUnique, 120);
        assert.equal(parsed.duplicatesRemoved, 1);
        assert.equal(parsed.truncated, true);
    });
});
