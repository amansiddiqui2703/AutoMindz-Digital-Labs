import axios from 'axios';
import * as cheerio from 'cheerio';
import https from 'https';
import dns from 'dns';
import { promisify } from 'util';

const resolveMx = promisify(dns.resolveMx);
const lookupDns = promisify(dns.lookup);

// ─── Configuration ────────────────────────────────────────────────────────
const REQUEST_TIMEOUT = 10000;
const DELAY_BETWEEN_PAGES = 120;
const BATCH_SIZE = 5; // Safe parallel limit for bulk endpoint
const MAX_PAGES_PER_DOMAIN = 10;

const USER_AGENTS = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0',
];

const buildBrowserHeaders = (uaIndex = 0) => ({
    'User-Agent': USER_AGENTS[uaIndex % USER_AGENTS.length],
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'Accept-Encoding': 'gzip, deflate, br',
    'Cache-Control': 'no-cache',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
    'Sec-Fetch-User': '?1',
    'Upgrade-Insecure-Requests': '1',
});

// Googlebot Fallback Headers (handles sites that serve prerendered HTML to crawlers)
const GOOGLEBOT_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'Accept-Encoding': 'gzip, deflate, br',
};

const insecureHttpsAgent = new https.Agent({ rejectUnauthorized: false });

export const EMAIL_REGEX = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,24}/g;
const PHONE_REGEX = /(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/g;

const CATEGORY_MAP = {
    contact: ['contact', 'info', 'hello', 'hi', 'general', 'enquiry', 'enquiries', 'inquiries', 'inquiry', 'office', 'mail', 'founder', 'ceo', 'reach'],
    editorial: ['editorial', 'editor', 'editors', 'write', 'writeforus', 'guest', 'contribute', 'pitch', 'blog', 'content', 'submit', 'articles', 'newsroom', 'news'],
    advertising: ['advertising', 'ads', 'media', 'press', 'pr', 'marketing', 'partnership', 'partnerships', 'sponsor', 'sponsorship', 'collaborate', 'brand', 'sales', 'business', 'bizdev'],
    support: ['support', 'help', 'helpdesk', 'team', 'admin', 'service', 'care', 'cs', 'feedback'],
    other: ['connect', 'work', 'careers', 'jobs', 'hr', 'legal', 'privacy', 'dpo'],
};

const BAD_DOMAINS = new Set([
    'example.com', 'example.org', 'example.net', 'email.com', 'domain.com', 'domain.tld',
    'yourdomain.com', 'company.com', 'yoursite.com', 'website.com', 'test.com', 'mysite.com',
    'sample.com', 'placeholder.com', 'sentry.io', 'sentry-next.wixpress.com', 'wixpress.com',
    'wix.com', 'wordpress.org', 'gravatar.com', 'schema.org', 'w3.org', 'googleapis.com',
    'gstatic.com', 'cloudflare.com', 'automindz.local', 'localhost', 'email.tst',
]);

const BAD_DOMAIN_SUFFIXES = ['.wixpress.com', '.sentry.io', '.example.com'];

const BAD_EXTENSIONS = new Set([
    '.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.ico', '.bmp', '.avif',
    '.css', '.js', '.mjs', '.map', '.pdf', '.woff', '.woff2', '.ttf', '.eot',
    '.mp4', '.mp3', '.zip', '.json', '.xml',
]);

const BAD_LOCAL_PREFIXES = ['noreply', 'no-reply', 'donotreply', 'do-not-reply', 'mailer-daemon', 'u003e', 'u003c', 'u0022'];

// In-memory MX check cache: domain -> { valid: boolean, checkedAt: number }
const mxCache = new Map();
const MX_CACHE_TTL_MS = 10 * 60 * 1000;

export const checkEmailDomainMx = async (domain) => {
    const clean = String(domain || '').toLowerCase().trim();
    if (!clean) return false;

    const cached = mxCache.get(clean);
    if (cached && Date.now() - cached.checkedAt < MX_CACHE_TTL_MS) {
        return cached.valid;
    }

    try {
        const records = await Promise.race([
            resolveMx(clean),
            new Promise((_, reject) => setTimeout(() => reject(new Error('ETIMEOUT')), 2000)),
        ]);
        const valid = Array.isArray(records) && records.length > 0;
        mxCache.set(clean, { valid, checkedAt: Date.now() });
        return valid;
    } catch (err) {
        // Definitive DNS missing domain/MX -> invalid; transient network/timeout -> don't drop
        if (err.code === 'ENOTFOUND' || err.code === 'ENODATA') {
            mxCache.set(clean, { valid: false, checkedAt: Date.now() });
            return false;
        }
        return true;
    }
};

// Cloudflare Email Protection XOR Decryption
export const decodeCfEmail = (cfemail) => {
    if (!cfemail || cfemail.length < 4) return '';
    try {
        const k = parseInt(cfemail.substring(0, 2), 16);
        let email = '';
        for (let n = 2; n < cfemail.length; n += 2) {
            email += String.fromCharCode(parseInt(cfemail.substring(n, n + 2), 16) ^ k);
        }
        return email;
    } catch {
        return '';
    }
};

export const decodeHtmlAndEscapes = (rawText = '') => {
    if (!rawText || typeof rawText !== 'string') return '';
    let text = rawText;

    // Decode JS/JSON unicode & hex escapes (e.g. \u0040 -> @, \x40 -> @, \u003e -> >)
    text = text
        .replace(/\\+u([0-9a-fA-F]{4})/g, (_, hex) => {
            try { return String.fromCharCode(parseInt(hex, 16)); } catch { return ''; }
        })
        .replace(/\\+x([0-9a-fA-F]{2})/g, (_, hex) => {
            try { return String.fromCharCode(parseInt(hex, 16)); } catch { return ''; }
        })
        .replace(/\\\//g, '/');

    // Decode numeric & hex HTML entities (WordPress email obfuscators encode every character)
    text = text
        .replace(/&#(\d{2,5});?/g, (_, num) => {
            const code = parseInt(num, 10);
            return code >= 32 && code <= 126 ? String.fromCharCode(code) : ' ';
        })
        .replace(/&#x([0-9a-fA-F]{2,4});?/gi, (_, hex) => {
            const code = parseInt(hex, 16);
            return code >= 32 && code <= 126 ? String.fromCharCode(code) : ' ';
        })
        .replace(/&commat;/gi, '@')
        .replace(/&period;/gi, '.')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&apos;/gi, "'")
        .replace(/&nbsp;/gi, ' ');

    return text;
};

export const isValidEmail = (email) => {
    if (!email || typeof email !== 'string') return false;
    const clean = email.trim().toLowerCase().replace(/^[<("'`]+|[>)"'`,.;:!?]+$/g, '');
    if (clean.length < 5 || clean.length > 254) return false;

    const parts = clean.split('@');
    if (parts.length !== 2) return false;
    const [local, domain] = parts;

    if (!local || !domain || local.length > 64 || domain.length < 3 || !domain.includes('.')) return false;
    if (local.includes('..') || domain.includes('..')) return false;
    if (BAD_LOCAL_PREFIXES.some(p => local === p || local.startsWith(`${p}@`) || local.startsWith(`${p}.`) || local.startsWith('u003'))) return false;
    if (/^\d+\.\d+/.test(local)) return false;
    if (/^\d+x$/i.test(domain.split('.')[0])) return false; // e.g., image@2x.png

    for (const ext of BAD_EXTENSIONS) {
        if (clean.endsWith(ext)) return false;
    }

    const domainLabels = domain.split('.');
    const tld = domainLabels[domainLabels.length - 1];
    if (!tld || tld.length < 2 || tld.length > 24 || /^\d+$/.test(tld)) return false;

    if (BAD_DOMAINS.has(domain)) return false;
    if (BAD_DOMAIN_SUFFIXES.some(sfx => domain.endsWith(sfx))) return false;

    return /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,24}$/.test(clean);
};

// Safe text normalization to unmask obfuscated email patterns without false positives
export const extractEmailsFromText = (text) => {
    if (!text || typeof text !== 'string') return new Set();
    const emails = new Set();

    let cleaned = decodeHtmlAndEscapes(text);

    // Bracketed obfuscation like user [at] domain [dot] com or user(at)domain(dot)com
    cleaned = cleaned
        .replace(/\s*[\[\(\{]\s*(?:at|@)\s*[\]\)\}]\s*/gi, '@')
        .replace(/\s*[\[\(\{]\s*(?:dot|\.)\s*[\]\)\}]\s*/gi, '.');

    // Strict "user at domain dot com" pattern (only triggers when BOTH "at" and "dot" exist)
    cleaned = cleaned.replace(
        /\b([a-zA-Z0-9._%+\-]+)\s+at\s+([a-zA-Z0-9\-]+(?:\s+dot\s+[a-zA-Z0-9\-]+)+)\b/gi,
        (_, localPart, domainPart) => `${localPart}@${domainPart.replace(/\s+dot\s+/gi, '.')}`
    );

    try {
        cleaned = decodeURIComponent(cleaned);
    } catch {
        // Ignore malformed percent sequences in arbitrary HTML
    }

    const matches = cleaned.match(EMAIL_REGEX) || [];
    for (const rawEmail of matches) {
        const lower = rawEmail.toLowerCase();
        if (isValidEmail(lower)) {
            emails.add(lower);
        }
    }
    return emails;
};

export const extractPhonesFromText = (text) => {
    if (!text || typeof text !== 'string') return [];
    const phones = new Set();
    const matches = text.match(PHONE_REGEX) || [];
    for (const p of matches) {
        const digits = p.replace(/[^\d]/g, '');
        if (digits.length >= 10 && digits.length <= 15 && !/^(\d)\1+$/.test(digits)) {
            phones.add(p.trim());
        }
    }
    return Array.from(phones).slice(0, 4);
};

export const extractSocials = ($) => {
    const socials = { linkedin: '', twitter: '', facebook: '', instagram: '' };
    $('a[href]').each((_, el) => {
        const href = ($(el).attr('href') || '').trim();
        const lower = href.toLowerCase();
        if (!socials.linkedin && (lower.includes('linkedin.com/company/') || lower.includes('linkedin.com/in/'))) socials.linkedin = href;
        if (!socials.twitter && (lower.includes('twitter.com/') || lower.includes('x.com/')) && !lower.includes('/intent/') && !lower.includes('/share')) socials.twitter = href;
        if (!socials.facebook && lower.includes('facebook.com/') && !lower.includes('/sharer')) socials.facebook = href;
        if (!socials.instagram && lower.includes('instagram.com/') && !lower.includes('/p/')) socials.instagram = href;
    });
    return socials;
};

export const extractMeta = ($) => {
    const title = ($('title').first().text() || $('meta[property="og:title"]').attr('content') || '').trim().substring(0, 120);
    const description = ($('meta[name="description"]').attr('content') || $('meta[property="og:description"]').attr('content') || '').trim().substring(0, 250);
    return { title, description };
};

export const hasContactForm = ($) => {
    let hasForm = false;
    $('form').each((_, el) => {
        const formHtml = $(el).html() || '';
        const lower = formHtml.toLowerCase();
        if (
            $(el).find('textarea').length > 0 ||
            lower.includes('contact') ||
            lower.includes('message') ||
            lower.includes('inquiry') ||
            lower.includes('enquiry') ||
            lower.includes('get in touch')
        ) {
            hasForm = true;
        }
    });
    return hasForm;
};

export const categorizeEmails = (emailsSet, rootDomain = '') => {
    const result = {
        contact: [],
        editorial: [],
        advertising: [],
        support: [],
        other: [],
    };

    const uniqueValid = [];
    const seen = new Set();

    for (const email of emailsSet) {
        const normalized = String(email || '').trim().toLowerCase();
        if (!isValidEmail(normalized) || seen.has(normalized)) continue;
        seen.add(normalized);
        uniqueValid.push(normalized);
    }

    // Prioritize emails matching the target domain before external/personal addresses
    const cleanRoot = String(rootDomain || '').toLowerCase();
    uniqueValid.sort((a, b) => {
        const aDom = a.split('@')[1] || '';
        const bDom = b.split('@')[1] || '';
        const aMatch = cleanRoot && (aDom === cleanRoot || aDom.endsWith('.' + cleanRoot)) ? 0 : 1;
        const bMatch = cleanRoot && (bDom === cleanRoot || bDom.endsWith('.' + cleanRoot)) ? 0 : 1;
        return aMatch - bMatch;
    });

    for (const email of uniqueValid) {
        const prefix = email.split('@')[0].toLowerCase();
        let categorized = false;

        for (const [cat, prefixes] of Object.entries(CATEGORY_MAP)) {
            if (prefixes.some(p => prefix === p || prefix.startsWith(`${p}.`) || prefix.startsWith(`${p}-`) || prefix.startsWith(`${p}_`))) {
                result[cat].push(email);
                categorized = true;
                break;
            }
        }

        if (!categorized) {
            result.other.push(email);
        }
    }

    return { emails: result, flat: uniqueValid };
};

/**
 * Extract all emails, phones, metadata, socials, and candidate contact links from loaded HTML.
 * Shared between standard HTTP crawler and Puppeteer stealth crawler.
 */
export const extractPageSignals = (html, pageUrl, rootDomain) => {
    const $ = cheerio.load(html);
    const extracted = new Set();

    // 1. Cloudflare protected emails
    $('[data-cfemail]').each((_, el) => {
        const decoded = decodeCfEmail($(el).attr('data-cfemail'));
        if (decoded && isValidEmail(decoded)) extracted.add(decoded.toLowerCase());
    });

    $('a[href*="/cdn-cgi/l/email-protection#"]').each((_, el) => {
        const href = $(el).attr('href') || '';
        const hash = href.split('#')[1];
        if (hash) {
            const decoded = decodeCfEmail(hash);
            if (decoded && isValidEmail(decoded)) extracted.add(decoded.toLowerCase());
        }
    });

    const rawCfMatches = html.match(/data-cfemail=["']([a-f0-9]{4,})["']/gi) || [];
    for (const cfMatch of rawCfMatches) {
        const m = cfMatch.match(/data-cfemail=["']([a-f0-9]{4,})["']/i);
        if (m?.[1]) {
            const decoded = decodeCfEmail(m[1]);
            if (decoded && isValidEmail(decoded)) extracted.add(decoded.toLowerCase());
        }
    }

    // 2. mailto: links (decode entities and URI encoding)
    $('a[href^="mailto:" i], a[href*="mailto:" i]').each((_, el) => {
        let href = $(el).attr('href') || '';
        const idx = href.toLowerCase().indexOf('mailto:');
        if (idx === -1) return;
        href = href.slice(idx + 7).split('?')[0].split('#')[0].trim();
        href = decodeHtmlAndEscapes(href);
        try { href = decodeURIComponent(href); } catch {}
        for (const em of extractEmailsFromText(href)) {
            extracted.add(em);
        }
    });

    // 3. Split data-user / data-domain email attributes used by anti-scrape plugins
    $('[data-user][data-domain], [data-name][data-domain], [data-email-user][data-email-domain]').each((_, el) => {
        const u = $(el).attr('data-user') || $(el).attr('data-name') || $(el).attr('data-email-user') || '';
        const d = $(el).attr('data-domain') || $(el).attr('data-email-domain') || '';
        if (u && d) {
            const candidate = `${u.trim()}@${d.trim()}`.toLowerCase();
            if (isValidEmail(candidate)) extracted.add(candidate);
        }
    });

    // 4. data-email / data-mail / data-contact / meta attributes
    $('[data-email], [data-mail], [data-mailto], [data-contact], meta[name="reply-to"], meta[name="contact"], meta[name="author"]').each((_, el) => {
        const val =
            $(el).attr('data-email') ||
            $(el).attr('data-mail') ||
            $(el).attr('data-mailto') ||
            $(el).attr('data-contact') ||
            $(el).attr('content') ||
            '';
        for (const em of extractEmailsFromText(val)) {
            extracted.add(em);
        }
    });

    // 5. JSON-LD & embedded script payloads (Next.js __NEXT_DATA__, inline config)
    $('script[type="application/ld+json"], script#__NEXT_DATA__, script:not([src])').each((_, el) => {
        const scriptContent = $(el).html() || '';
        if (!scriptContent || scriptContent.length > 500000) return;
        for (const em of extractEmailsFromText(scriptContent)) {
            extracted.add(em);
        }
    });

    // 6. Visible text (including decoded entities) and full raw HTML
    const bodyText = $('body').text() || '';
    for (const em of extractEmailsFromText(bodyText)) {
        extracted.add(em);
    }
    for (const em of extractEmailsFromText(html)) {
        extracted.add(em);
    }

    // 7. Discover high-intent internal links (footer, nav, header)
    const discoveredLinks = [];
    const HIGH_INTENT_KEYWORDS = [
        'contact', 'about', 'team', 'staff', 'people', 'leadership', 'author', 'reach',
        'touch', 'impressum', 'write', 'contribute', 'editorial', 'advertise', 'advertising',
        'media', 'press', 'support', 'help', 'privacy', 'terms', 'legal', 'connect',
        'sales', 'inquiry', 'inquiries', 'partner', 'sponsor',
    ];
    const SKIP_EXT_RE = /\.(png|jpe?g|gif|svg|webp|ico|css|js|pdf|zip|mp4|mp3|woff2?|xml)$/i;

    $('a[href]').each((_, el) => {
        const href = ($(el).attr('href') || '').trim();
        if (!href || href.startsWith('javascript:') || href.startsWith('#') || href.startsWith('tel:') || href.startsWith('mailto:')) return;
        if (SKIP_EXT_RE.test(href.split('?')[0])) return;

        const linkText = $(el).text().trim().toLowerCase();
        const linkTitle = ($(el).attr('title') || '').toLowerCase();
        const ariaLabel = ($(el).attr('aria-label') || '').toLowerCase();
        const combined = `${href.toLowerCase()} ${linkText} ${linkTitle} ${ariaLabel}`;

        try {
            const resolved = new URL(href, pageUrl);
            const resolvedHost = resolved.hostname.replace(/^www\./i, '').toLowerCase();
            if (resolvedHost === rootDomain || resolvedHost.endsWith('.' + rootDomain)) {
                const pathWithQuery = resolved.pathname;
                if (pathWithQuery && pathWithQuery !== '/' && HIGH_INTENT_KEYWORDS.some(k => combined.includes(k))) {
                    // Score contact/write/editorial links higher than privacy/terms
                    const isTopPriority = /\b(contact|reach|touch|write|editorial|advertise|press|team|about)\b/i.test(combined);
                    discoveredLinks.push({ path: pathWithQuery, priority: isTopPriority ? 1 : 2 });
                }
            }
        } catch {
            // Ignore malformed URLs
        }
    });

    discoveredLinks.sort((a, b) => a.priority - b.priority);

    return {
        $,
        extracted,
        meta: extractMeta($),
        socials: extractSocials($),
        phones: extractPhonesFromText(bodyText),
        hasForm: hasContactForm($),
        discoveredPaths: [...new Set(discoveredLinks.map(l => l.path))],
    };
};

// Check if page response indicates a WAF/CAPTCHA challenge
const isChallengePage = (html, status) => {
    if (status === 403 || status === 503 || status === 429) return true;
    if (!html || typeof html !== 'string') return false;
    const lower = html.toLowerCase();
    return (
        lower.includes('just a moment...') ||
        lower.includes('cf-browser-verification') ||
        lower.includes('challenge-running') ||
        lower.includes('cloudflare ray id') ||
        lower.includes('attention required! | cloudflare') ||
        lower.includes('turnstile') ||
        lower.includes('hcaptcha') ||
        (lower.includes('recaptcha') && lower.includes('verify you are human'))
    );
};

// Detect unrendered client-side SPA shell that needs headless rendering
const looksLikeJsSpaShell = (html) => {
    if (!html || typeof html !== 'string') return false;
    const lower = html.toLowerCase();
    const hasRootContainer =
        lower.includes('id="root"') ||
        lower.includes("id='root'") ||
        lower.includes('id="app"') ||
        lower.includes('id="__next"');
    if (!hasRootContainer) return false;
    const textOnly = html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return textOnly.length < 220;
};

const isPrivateIpOrHost = (hostname = '') => {
    const clean = hostname.replace(/^\[|\]$/g, '').toLowerCase();
    return /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.|169\.254\.|0\.0\.0\.0|::1|fe80:|fc[0-9a-f]{2}:|fd[0-9a-f]{2}:)/i.test(clean)
        || clean.endsWith('.local')
        || clean.endsWith('.internal');
};

const assertSafeTargetUrl = async (url) => {
    const urlObj = new URL(url);
    if (!['http:', 'https:'].includes(urlObj.protocol)) {
        throw new Error('Invalid protocol');
    }
    if (isPrivateIpOrHost(urlObj.hostname)) {
        throw new Error('SSRF Blocked');
    }
    try {
        const resolved = await Promise.race([
            lookupDns(urlObj.hostname),
            new Promise((_, reject) => setTimeout(() => reject(new Error('DNS timeout')), 2000)),
        ]);
        if (resolved?.address && isPrivateIpOrHost(resolved.address)) {
            throw new Error('SSRF Blocked (private IP)');
        }
    } catch (err) {
        if (err.message?.includes('SSRF Blocked')) throw err;
    }
};

// Resilient page fetcher with Googlebot, TLS-relaxation, and HTTP fallback
const fetchPage = async (url, uaIndex = 0) => {
    try {
        await assertSafeTargetUrl(url);
    } catch (err) {
        return { error: err.message || 'Invalid URL', status: 400 };
    }

    const buildConfig = (headers, allowInsecureTls = false) => {
        const cfg = {
            timeout: REQUEST_TIMEOUT,
            headers: headers || buildBrowserHeaders(uaIndex),
            maxRedirects: 5,
            maxContentLength: 4 * 1024 * 1024,
            validateStatus: (status) => status < 500 || status === 503,
        };

        if (allowInsecureTls) {
            cfg.httpsAgent = insecureHttpsAgent;
        }

        if (process.env.PROXY_URL) {
            try {
                const proxyUrl = new URL(process.env.PROXY_URL);
                cfg.proxy = {
                    protocol: proxyUrl.protocol.replace(':', ''),
                    host: proxyUrl.hostname,
                    port: parseInt(proxyUrl.port, 10) || (proxyUrl.protocol === 'https:' ? 443 : 80),
                    auth: proxyUrl.username ? {
                        username: proxyUrl.username,
                        password: proxyUrl.password,
                    } : undefined,
                };
            } catch {
                // Ignore invalid PROXY_URL
            }
        }
        return cfg;
    };

    try {
        let response = await axios.get(url, buildConfig(buildBrowserHeaders(uaIndex)));
        let html = typeof response.data === 'string' ? response.data : '';

        if (isChallengePage(html, response.status)) {
            try {
                const botRes = await axios.get(url, buildConfig(GOOGLEBOT_HEADERS));
                const botHtml = typeof botRes.data === 'string' ? botRes.data : '';
                if (botHtml && !isChallengePage(botHtml, botRes.status)) {
                    response = botRes;
                    html = botHtml;
                }
            } catch {
                // Preserve initial response
            }
        }

        return {
            data: html,
            status: response.status,
            effectiveUrl: response.request?.res?.responseUrl || url,
        };
    } catch (err) {
        const isTlsError =
            err.code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
            err.code === 'CERT_HAS_EXPIRED' ||
            err.code === 'DEPTH_ZERO_SELF_SIGNED_CERT' ||
            err.code === 'ERR_TLS_CERT_ALTNAME_INVALID' ||
            (err.message && /SSL|certificate|TLS/i.test(err.message));

        if (isTlsError && url.startsWith('https://')) {
            try {
                const relaxedRes = await axios.get(url, buildConfig(buildBrowserHeaders(uaIndex), true));
                return {
                    data: typeof relaxedRes.data === 'string' ? relaxedRes.data : '',
                    status: relaxedRes.status,
                    effectiveUrl: relaxedRes.request?.res?.responseUrl || url,
                };
            } catch {
                // Try plain HTTP below
            }
        }

        if (url.startsWith('https://')) {
            const httpUrl = url.replace('https://', 'http://');
            try {
                const fallbackRes = await axios.get(httpUrl, buildConfig(buildBrowserHeaders(uaIndex)));
                return {
                    data: typeof fallbackRes.data === 'string' ? fallbackRes.data : '',
                    status: fallbackRes.status,
                    effectiveUrl: fallbackRes.request?.res?.responseUrl || httpUrl,
                };
            } catch {
                // Ignore secondary error
            }
        }

        return { error: err.message, code: err.code, status: err.response?.status || 0 };
    }
};

// Discover sitemap contact/about URLs quickly if needed
const fetchSitemapCandidatePaths = async (originUrl, rootDomain) => {
    try {
        const res = await fetchPage(`${originUrl}/sitemap.xml`);
        if (!res.data || typeof res.data !== 'string' || !res.data.includes('<loc>')) return [];
        const locs = [...res.data.matchAll(/<loc>([^<]+)<\/loc>/gi)].map(m => m[1].trim());
        const candidates = [];
        for (const loc of locs) {
            try {
                const parsed = new URL(loc);
                const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
                if (host !== rootDomain && !host.endsWith('.' + rootDomain)) continue;
                if (/(contact|about|team|editorial|write|advertise|press|support|privacy|terms|legal|impressum)/i.test(parsed.pathname)) {
                    candidates.push(parsed.pathname);
                }
            } catch {}
        }
        return [...new Set(candidates)].slice(0, 6);
    } catch {
        return [];
    }
};

const normalizeDomainInput = (domainObj) => {
    const rawInput = typeof domainObj === 'string' ? domainObj : (domainObj?.domain || domainObj?.url || '');
    let cleanInput = String(rawInput || '').trim().replace(/^['"\(\[<]+|['"\)\]>.,;]+$/g, '');
    if (!cleanInput) return null;
    if (!/^https?:\/\//i.test(cleanInput)) {
        cleanInput = `https://${cleanInput}`;
    }
    try {
        const urlObj = new URL(cleanInput);
        if (!urlObj.hostname || !urlObj.hostname.includes('.')) return null;
        const rootDomain = urlObj.hostname.replace(/^www\./i, '').toLowerCase();
        const originUrl = `${urlObj.protocol}//${urlObj.host}`;
        const initialPath = urlObj.pathname && urlObj.pathname !== '/' ? urlObj.pathname : '/';
        return { cleanInput, rootDomain, originUrl, initialPath, hasWww: /^www\./i.test(urlObj.hostname) };
    } catch {
        return null;
    }
};

export const crawlDomain = async (domainObj, options = {}) => {
    const { stealthFallback = true } = options;
    const parsed = normalizeDomainInput(domainObj);
    if (!parsed) {
        const raw = typeof domainObj === 'string' ? domainObj : (domainObj?.domain || domainObj?.url || '');
        return {
            url: raw,
            domain: raw,
            status: 'error',
            error: 'Invalid website URL or domain',
            emails: { contact: [], editorial: [], advertising: [], support: [], other: [] },
            all_emails_flat: [],
            pages_checked: [],
            phones: [],
            socials: { linkedin: '', twitter: '', facebook: '', instagram: '' },
            notes: 'Please enter a valid domain or URL (e.g., example.com).',
        };
    }

    let { rootDomain, originUrl, initialPath, hasWww } = parsed;

    const payload = {
        url: originUrl,
        domain: rootDomain,
        status: 'scanning',
        emails: { contact: [], editorial: [], advertising: [], support: [], other: [] },
        all_emails_flat: [],
        contact_form_url: null,
        pages_checked: [],
        source: null,
        confidence: null,
        notes: '',
        phones: [],
        socials: { linkedin: '', twitter: '', facebook: '', instagram: '' },
        title: '',
        description: '',
    };

    const allFoundEmails = new Set();
    let contactFormOnlyUrl = null;
    let blocked = false;
    let timeout = false;
    let spaShellDetected = false;
    const uaIndex = Math.floor(Math.random() * USER_AGENTS.length);

    // 1. Resolve working homepage origin first (supports https -> https://www -> http -> http://www)
    const originCandidates = [originUrl];
    if (!hasWww) originCandidates.push(`https://www.${rootDomain}`);
    originCandidates.push(`http://${rootDomain}`);
    if (!hasWww) originCandidates.push(`http://www.${rootDomain}`);
    const uniqueOriginCandidates = [...new Set(originCandidates)];

    let homeRes = null;
    for (const candidateOrigin of uniqueOriginCandidates) {
        const attempt = await fetchPage(`${candidateOrigin}${initialPath}`, uaIndex);
        if (attempt.data && !isChallengePage(attempt.data, attempt.status)) {
            homeRes = attempt;
            try {
                const eff = new URL(attempt.effectiveUrl || candidateOrigin);
                originUrl = `${eff.protocol}//${eff.host}`;
                payload.url = originUrl;
            } catch {
                originUrl = candidateOrigin;
                payload.url = originUrl;
            }
            break;
        }
        if (attempt.status === 403 || attempt.status === 503 || isChallengePage(attempt.data, attempt.status)) {
            blocked = true;
            homeRes = attempt;
        } else if (attempt.error && /timeout|TIMEDOUT|ECONNABORTED/i.test(attempt.error)) {
            timeout = true;
        }
    }

    const visitedPaths = new Set();
    const queue = [];
    const enqueueFront = (p) => {
        if (!p || visitedPaths.has(p) || queue.includes(p)) return;
        queue.unshift(p);
    };
    const enqueueBack = (p) => {
        if (!p || visitedPaths.has(p) || queue.includes(p)) return;
        queue.push(p);
    };

    const processHtmlResponse = (path, pageUrl, data) => {
        const signals = extractPageSignals(data, pageUrl, rootDomain);

        if (!payload.title && signals.meta.title) payload.title = signals.meta.title;
        if (!payload.description && signals.meta.description) payload.description = signals.meta.description;

        for (const k of ['linkedin', 'twitter', 'facebook', 'instagram']) {
            if (!payload.socials[k] && signals.socials[k]) payload.socials[k] = signals.socials[k];
        }

        for (const p of signals.phones) {
            if (!payload.phones.includes(p) && payload.phones.length < 4) payload.phones.push(p);
        }

        if (!contactFormOnlyUrl && signals.hasForm && (path === '/' || path === initialPath || /contact/i.test(path))) {
            contactFormOnlyUrl = pageUrl;
        }

        if (signals.extracted.size > 0) {
            for (const em of signals.extracted) {
                allFoundEmails.add(em);
            }
            if (!payload.source) {
                payload.source = path === '/' ? 'homepage' : (/contact/i.test(path) ? 'contact_page' : 'discovered_page');
            }
        }

        return signals.discoveredPaths;
    };

    // Process homepage (and initialPath if not '/') first so real nav/footer links go to the front of queue!
    if (homeRes?.data && !isChallengePage(homeRes.data, homeRes.status)) {
        visitedPaths.add(initialPath);
        payload.pages_checked.push(initialPath);
        if (looksLikeJsSpaShell(homeRes.data)) spaShellDetected = true;

        const discovered = processHtmlResponse(initialPath, homeRes.effectiveUrl || `${originUrl}${initialPath}`, homeRes.data);
        // Put top-discovered links in front so real site links are visited before guesses
        for (const dp of discovered.slice(0, 8).reverse()) {
            enqueueFront(dp);
        }
        if (initialPath !== '/') {
            enqueueFront('/');
        }
    }

    // Fallback common discovery paths behind real discovered links
    const FALLBACK_PATHS = [
        '/contact', '/contact-us', '/about', '/about-us',
        '/team', '/our-team', '/write-for-us', '/editorial',
        '/get-in-touch', '/reach-us', '/support', '/press',
        '/advertise', '/privacy-policy', '/terms', '/impressum',
    ];
    for (const fp of FALLBACK_PATHS) enqueueBack(fp);

    let targetEmailsCount = 0;
    const countTargetEmails = () => {
        let c = 0;
        for (const em of allFoundEmails) {
            const d = em.split('@')[1] || '';
            if (d === rootDomain || d.endsWith('.' + rootDomain)) c++;
        }
        targetEmailsCount = c;
        return c;
    };
    countTargetEmails();

    let checkedSitemap = false;

    while (queue.length > 0 && payload.pages_checked.length < MAX_PAGES_PER_DOMAIN && countTargetEmails() < 5 && allFoundEmails.size < 12) {
        const nextBatch = [];
        while (nextBatch.length < 3 && queue.length > 0 && payload.pages_checked.length + nextBatch.length < MAX_PAGES_PER_DOMAIN) {
            const candidate = queue.shift();
            if (candidate && !visitedPaths.has(candidate)) {
                visitedPaths.add(candidate);
                nextBatch.push(candidate);
            }
        }
        if (nextBatch.length === 0) break;

        payload.pages_checked.push(...nextBatch);

        const batchResults = await Promise.all(
            nextBatch.map(async (path) => {
                const pageUrl = path.startsWith('http') ? path : `${originUrl}${path.startsWith('/') ? '' : '/'}${path}`;
                const res = await fetchPage(pageUrl, uaIndex);
                return { path, pageUrl, ...res };
            })
        );

        for (const res of batchResults) {
            if (res.error && /timeout|TIMEDOUT|ECONNABORTED/i.test(res.error)) {
                timeout = true;
                continue;
            }
            if (res.status === 403 || res.status === 503 || isChallengePage(res.data, res.status)) {
                blocked = true;
                continue;
            }
            if (!res.data || res.status >= 400) continue;

            const discovered = processHtmlResponse(res.path, res.effectiveUrl || res.pageUrl, res.data);
            for (const dp of discovered.slice(0, 4)) {
                enqueueBack(dp);
            }
        }

        // If still 0 emails after first few pages, check sitemap.xml once for contact/about URLs
        if (!checkedSitemap && allFoundEmails.size === 0 && payload.pages_checked.length >= 4) {
            checkedSitemap = true;
            const sitemapPaths = await fetchSitemapCandidatePaths(originUrl, rootDomain);
            for (const sp of sitemapPaths.reverse()) {
                enqueueFront(sp);
            }
        }

        if (queue.length > 0 && payload.pages_checked.length < MAX_PAGES_PER_DOMAIN) {
            await new Promise(r => setTimeout(r, DELAY_BETWEEN_PAGES));
        }
    }

    // Auto-fallback to headless Stealth Crawler if blocked or JS SPA yielded zero emails
    if (stealthFallback && allFoundEmails.size === 0 && (blocked || spaShellDetected)) {
        try {
            const { crawlDomainStealth } = await import('./stealthCrawler.js');
            const stealthResult = await crawlDomainStealth(domainObj, { skipHttpFallback: true });
            if (stealthResult && stealthResult.all_emails_flat?.length > 0) {
                return stealthResult;
            }
        } catch {
            // Continue with HTTP result if Chromium is unavailable
        }
    }

    // Verify MX records of found email domains (keeps email if MX valid or DNS transient)
    const uniqueDomains = [...new Set([...allFoundEmails].map(e => e.split('@')[1]).filter(Boolean))];
    const mxResults = await Promise.all(uniqueDomains.map(async d => [d, await checkEmailDomainMx(d)]));
    const validMxDomains = new Set(mxResults.filter(([, valid]) => valid).map(([d]) => d));

    const verifiedSet = new Set(
        [...allFoundEmails].filter(e => validMxDomains.has(e.split('@')[1]))
    );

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
        payload.notes = `Visited ${payload.pages_checked.length} page(s) and extracted ${flat.length} MX-verified email(s).`;
    } else if (contactFormOnlyUrl) {
        payload.status = 'contact_form_only';
        payload.contact_form_url = contactFormOnlyUrl;
        payload.confidence = 'medium';
        payload.notes = `Visited ${payload.pages_checked.length} page(s). No public email exposed, but a contact form was found.`;
    } else if (blocked) {
        payload.status = 'blocked';
        payload.notes = 'Website protected by strict WAF/Cloudflare challenge. Try Stealth Mode.';
    } else if (timeout) {
        payload.status = 'timeout';
        payload.notes = 'Connection to target website timed out.';
    } else {
        payload.status = 'not_found';
        payload.notes = `Visited ${payload.pages_checked.length} page(s), no public emails discovered.`;
    }

    return payload;
};

export const crawlDomains = async (domains, onProgress) => {
    const results = [];

    for (let i = 0; i < domains.length; i += BATCH_SIZE) {
        const batch = domains.slice(i, i + BATCH_SIZE);
        const batchPromises = batch.map(domain => crawlDomain(domain));
        const batchResults = await Promise.allSettled(batchPromises);

        for (let j = 0; j < batchResults.length; j++) {
            const res = batchResults[j];
            const domainResult = res.status === 'fulfilled' ? res.value : {
                url: batch[j],
                domain: batch[j],
                status: 'error',
                error: res.reason?.message || 'Crawl failed',
                emails: { contact: [], editorial: [], advertising: [], support: [], other: [] },
                all_emails_flat: [],
                pages_checked: [],
            };
            results.push(domainResult);

            if (onProgress) {
                onProgress({ current: results.length, total: domains.length, domain: batch[j], result: domainResult });
            }
        }
    }

    return results;
};
