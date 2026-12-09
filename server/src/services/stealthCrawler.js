import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import { existsSync } from 'fs';
import {
    crawlDomain,
    extractPageSignals,
    categorizeEmails,
    checkEmailDomainMx,
} from './crawler.js';

puppeteer.use(StealthPlugin());

// Detect system Chrome / Chromium / Edge across Linux and Windows hosts
const CHROME_PATHS = [
    '/usr/bin/google-chrome-stable',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];
const getSystemChromePath = () => CHROME_PATHS.find(p => existsSync(p)) || undefined;

// Shared singleton browser with idle timeout and concurrency cap to avoid OOM
let sharedBrowser = null;
let browserLaunchPromise = null;
let idleCloseTimer = null;
let activeTabs = 0;
const MAX_CONCURRENT_TABS = 2;
const tabWaiters = [];

const acquireTabSlot = async () => {
    if (activeTabs < MAX_CONCURRENT_TABS) {
        activeTabs++;
        return;
    }
    await new Promise(resolve => tabWaiters.push(resolve));
    activeTabs++;
};

const releaseTabSlot = () => {
    activeTabs = Math.max(0, activeTabs - 1);
    const next = tabWaiters.shift();
    if (next) next();
    scheduleIdleClose();
};

const scheduleIdleClose = () => {
    if (idleCloseTimer) clearTimeout(idleCloseTimer);
    if (activeTabs > 0) return;
    idleCloseTimer = setTimeout(async () => {
        if (activeTabs === 0 && sharedBrowser) {
            const b = sharedBrowser;
            sharedBrowser = null;
            try { await b.close(); } catch {}
        }
    }, 60000);
    if (idleCloseTimer.unref) idleCloseTimer.unref();
};

const getSharedBrowser = async () => {
    if (idleCloseTimer) {
        clearTimeout(idleCloseTimer);
        idleCloseTimer = null;
    }
    if (sharedBrowser && sharedBrowser.isConnected()) {
        return sharedBrowser;
    }
    if (browserLaunchPromise) {
        return browserLaunchPromise;
    }

    browserLaunchPromise = puppeteer.launch({
        headless: 'new',
        executablePath: getSystemChromePath(),
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-gpu',
            '--disable-blink-features=AutomationControlled',
        ],
    }).then((browser) => {
        sharedBrowser = browser;
        browser.on('disconnected', () => {
            if (sharedBrowser === browser) sharedBrowser = null;
        });
        browserLaunchPromise = null;
        return browser;
    }).catch((err) => {
        browserLaunchPromise = null;
        throw err;
    });

    return browserLaunchPromise;
};

export const crawlDomainStealth = async (domainObj, options = {}) => {
    const { skipHttpFallback = false } = options;
    const rawDomain = typeof domainObj === 'string' ? domainObj : (domainObj?.domain || domainObj?.url || '');
    let cleanInput = String(rawDomain || '').trim().replace(/^['"\(\[<]+|['"\)\]>.,;]+$/g, '');
    if (!cleanInput) {
        return {
            url: rawDomain,
            domain: rawDomain,
            status: 'error',
            error: 'Invalid domain',
            emails: { contact: [], editorial: [], advertising: [], support: [], other: [] },
            all_emails_flat: [],
            pages_checked: [],
        };
    }
    if (!/^https?:\/\//i.test(cleanInput)) {
        cleanInput = `https://${cleanInput}`;
    }

    let baseUrl = cleanInput;
    let rootDomain;
    let initialPath = '/';
    try {
        const u = new URL(baseUrl);
        rootDomain = u.hostname.replace(/^www\./i, '').toLowerCase();
        baseUrl = `${u.protocol}//${u.host}`;
        if (u.pathname && u.pathname !== '/') initialPath = u.pathname;
    } catch {
        return {
            url: cleanInput,
            domain: rawDomain,
            status: 'error',
            error: 'Invalid domain',
            emails: { contact: [], editorial: [], advertising: [], support: [], other: [] },
            all_emails_flat: [],
            pages_checked: [],
        };
    }

    const payload = {
        url: baseUrl,
        domain: rootDomain,
        status: 'scanning',
        emails: { contact: [], editorial: [], advertising: [], support: [], other: [] },
        all_emails_flat: [],
        contact_form_url: null,
        pages_checked: [],
        source: 'stealth_crawler',
        confidence: null,
        notes: '',
        phones: [],
        socials: { linkedin: '', twitter: '', facebook: '', instagram: '' },
        title: '',
        description: '',
    };

    let page = null;
    await acquireTabSlot();
    try {
        const browser = await getSharedBrowser();
        page = await browser.newPage();
        await page.setViewport({ width: 1280, height: 800 });
        await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36');

        // Block heavy images/fonts/media to speed up rendering across 100 websites
        await page.setRequestInterception(true);
        page.on('request', (req) => {
            const type = req.resourceType();
            if (type === 'image' || type === 'media' || type === 'font' || type === 'stylesheet') {
                req.abort().catch(() => {});
            } else {
                req.continue().catch(() => {});
            }
        });

        const allFoundEmails = new Set();
        let contactFormOnlyUrl = null;
        const visited = new Set();
        const candidatePaths = [initialPath];
        if (initialPath !== '/') candidatePaths.push('/');

        const visitUrl = async (targetPath) => {
            if (visited.has(targetPath)) return [];
            visited.add(targetPath);
            payload.pages_checked.push(targetPath);

            const targetUrl = targetPath.startsWith('http') ? targetPath : `${baseUrl}${targetPath.startsWith('/') ? '' : '/'}${targetPath}`;
            await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 18000 });
            await new Promise(r => setTimeout(r, 1200));

            const html = await page.content();
            const finalUrl = page.url() || targetUrl;
            const signals = extractPageSignals(html, finalUrl, rootDomain);

            if (!payload.title && signals.meta.title) payload.title = signals.meta.title;
            if (!payload.description && signals.meta.description) payload.description = signals.meta.description;

            for (const k of ['linkedin', 'twitter', 'facebook', 'instagram']) {
                if (!payload.socials[k] && signals.socials[k]) payload.socials[k] = signals.socials[k];
            }
            for (const p of signals.phones) {
                if (!payload.phones.includes(p) && payload.phones.length < 4) payload.phones.push(p);
            }
            if (!contactFormOnlyUrl && signals.hasForm) {
                contactFormOnlyUrl = finalUrl;
            }
            for (const em of signals.extracted) {
                allFoundEmails.add(em);
            }

            return signals.discoveredPaths;
        };

        // Visit homepage / initial URL
        const discovered = await visitUrl(candidatePaths.shift());
        for (const dp of discovered.slice(0, 4)) {
            if (!candidatePaths.includes(dp)) candidatePaths.push(dp);
        }
        for (const fallback of ['/contact', '/contact-us', '/about']) {
            if (!candidatePaths.includes(fallback)) candidatePaths.push(fallback);
        }

        // Visit up to 4 additional high-intent pages if emails still needed
        while (candidatePaths.length > 0 && payload.pages_checked.length < 5 && allFoundEmails.size < 5) {
            const nextPath = candidatePaths.shift();
            try {
                await visitUrl(nextPath);
            } catch {
                // Skip individual subpage timeout
            }
        }

        const uniqueDomains = [...new Set([...allFoundEmails].map(e => e.split('@')[1]).filter(Boolean))];
        const mxResults = await Promise.all(uniqueDomains.map(async d => [d, await checkEmailDomainMx(d)]));
        const validMxDomains = new Set(mxResults.filter(([, valid]) => valid).map(([d]) => d));
        const verifiedSet = new Set([...allFoundEmails].filter(e => validMxDomains.has(e.split('@')[1])));

        const { emails, flat } = categorizeEmails(verifiedSet, rootDomain);
        payload.emails = emails;
        payload.all_emails_flat = flat;

        if (flat.length > 0) {
            payload.status = 'found';
            const hasDomainMatch = flat.some(e => {
                const d = e.split('@')[1] || '';
                return d === rootDomain || d.endsWith('.' + rootDomain);
            });
            payload.confidence = hasDomainMatch ? 'high' : 'medium';
            payload.notes = `Stealth browser visited ${payload.pages_checked.length} page(s) and extracted ${flat.length} MX-verified email(s).`;
            return payload;
        }

        if (!skipHttpFallback) {
            const httpFallback = await crawlDomain(domainObj, { stealthFallback: false });
            if (httpFallback?.all_emails_flat?.length > 0 || httpFallback?.status === 'contact_form_only') {
                return httpFallback;
            }
        }

        if (contactFormOnlyUrl) {
            payload.status = 'contact_form_only';
            payload.contact_form_url = contactFormOnlyUrl;
            payload.confidence = 'medium';
            payload.notes = 'Stealth scan found no public email, but detected an active contact form.';
        } else {
            payload.status = 'not_found';
            payload.notes = `Stealth scan visited ${payload.pages_checked.length} page(s), no public emails found.`;
        }
        return payload;
    } catch (err) {
        if (!skipHttpFallback) {
            try {
                return await crawlDomain(domainObj, { stealthFallback: false });
            } catch {}
        }
        payload.status = 'error';
        payload.error = err.message;
        payload.notes = err.message;
        return payload;
    } finally {
        if (page) {
            try { await page.close(); } catch {}
        }
        releaseTabSlot();
    }
};
