import dns from 'dns';
import { promisify } from 'util';
import { checkEmailDomainMx } from './crawler.js';

const resolveTxt = promisify(dns.resolveTxt);
const resolveMx = promisify(dns.resolveMx);

const DKIM_SELECTORS = ['google', 'selector1', 'selector2', 'default', 'dkim', 'k1', 'mail'];
const FREE_WEBMAIL_DOMAINS = new Set(['gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'yahoo.com']);

const SPAM_PHRASES = [
    'act now', 'buy now', '100% free', 'risk-free', 'risk free', 'guaranteed',
    'make money', 'earn extra cash', 'cash bonus', 'double your income',
    'urgent', 'limited time only', 'click here', 'click below', 'winner',
    'congratulations', 'dear friend', 'no obligation', 'free gift',
    'instant access', 'special promotion', 'order now', 'lowest price',
    'miracle', 'casino', 'viagra', 'crypto giveaway', 'wire transfer',
];

const URL_SHORTENERS = ['bit.ly', 'tinyurl.com', 'goo.gl', 't.co', 'ow.ly', 'is.gd', 'buff.ly', 'rebrand.ly'];

const safeResolveTxt = async (host) => {
    try {
        const records = await Promise.race([
            resolveTxt(host),
            new Promise((_, reject) => setTimeout(() => reject(new Error('DNS timeout')), 2500)),
        ]);
        return (records || []).map(chunks => (Array.isArray(chunks) ? chunks.join('') : String(chunks)));
    } catch {
        return [];
    }
};

/**
 * Inspect MX, SPF, DKIM, and DMARC records for a sender domain.
 */
export const checkDomainDnsHealth = async (emailOrDomain) => {
    const raw = String(emailOrDomain || '').trim().toLowerCase();
    const domain = raw.includes('@') ? raw.split('@')[1] : raw.replace(/^https?:\/\//i, '').replace(/^www\./i, '').split('/')[0];

    if (!domain || !domain.includes('.')) {
        throw new Error('Invalid domain for DNS check');
    }

    const isConsumerGmail = FREE_WEBMAIL_DOMAINS.has(domain);

    const [mxRecords, txtRecords, dmarcRecords, dkimChecks] = await Promise.all([
        Promise.race([
            resolveMx(domain).catch(() => []),
            new Promise((resolve) => setTimeout(() => resolve([]), 2500)),
        ]),
        safeResolveTxt(domain),
        safeResolveTxt(`_dmarc.${domain}`),
        Promise.all(
            DKIM_SELECTORS.map(async (sel) => {
                const recs = await safeResolveTxt(`${sel}._domainkey.${domain}`);
                const match = recs.find(r => /v=DKIM1|p=/i.test(r));
                return match ? { selector: sel, record: match } : null;
            })
        ),
    ]);

    const spfRecord = txtRecords.find(r => /^v=spf1\b/i.test(r.trim())) || '';
    const dmarcRecord = dmarcRecords.find(r => /^v=DMARC1\b/i.test(r.trim())) || '';
    const dkimMatch = dkimChecks.find(Boolean) || null;

    const dmarcPolicyMatch = dmarcRecord.match(/\bp=(none|quarantine|reject)\b/i);
    const dmarcPolicy = dmarcPolicyMatch ? dmarcPolicyMatch[1].toLowerCase() : null;

    let score = 0;
    const recommendations = [];

    const mxValid = Array.isArray(mxRecords) && mxRecords.length > 0;
    if (mxValid) score += 20;
    else recommendations.push(`Add MX records for ${domain} so replies and bounces can be received.`);

    if (spfRecord) {
        score += 25;
        if (/\+all\b/i.test(spfRecord)) {
            score -= 15;
            recommendations.push('Your SPF uses "+all" which allows anyone to spoof your domain. Change it to "~all" or "-all".');
        }
    } else {
        recommendations.push(`Add an SPF TXT record on ${domain} (e.g. "v=spf1 include:_spf.google.com ~all").`);
    }

    if (dkimMatch || isConsumerGmail) {
        score += 30;
    } else {
        recommendations.push(`Enable 2048-bit DKIM signing in Google Workspace Admin for ${domain} (selector: google._domainkey).`);
    }

    if (dmarcRecord) {
        score += dmarcPolicy === 'reject' || dmarcPolicy === 'quarantine' ? 25 : 15;
        if (dmarcPolicy === 'none') {
            recommendations.push('DMARC is in monitoring mode (p=none). Upgrade to p=quarantine or p=reject once SPF/DKIM pass.');
        }
    } else {
        recommendations.push(`Publish a DMARC record at _dmarc.${domain} (e.g. "v=DMARC1; p=quarantine; rua=mailto:dmarc@${domain}").`);
    }

    if (isConsumerGmail) {
        recommendations.push('Free @gmail.com accounts are capped strictly (~40-50 cold emails/day). For 1,000 emails/day, distribute across multiple Google Workspace domains.');
    }

    score = Math.max(0, Math.min(100, score));
    const grade = score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 55 ? 'C' : 'D';

    return {
        domain,
        isConsumerGmail,
        score,
        grade,
        mx: { valid: mxValid, records: (mxRecords || []).slice(0, 3).map(m => m.exchange) },
        spf: { valid: Boolean(spfRecord), record: spfRecord || null },
        dkim: { valid: Boolean(dkimMatch || isConsumerGmail), selector: dkimMatch?.selector || (isConsumerGmail ? 'gmail-managed' : null) },
        dmarc: { valid: Boolean(dmarcRecord), policy: dmarcPolicy, record: dmarcRecord || null },
        recommendations,
    };
};

/**
 * Analyze email copy + campaign configuration for spam risk before sending 1,000+ emails.
 */
export const analyzeEmailDeliverability = ({
    subject = '',
    htmlBody = '',
    plainBody = '',
    recipientCount = 1,
    accountCount = 1,
    trackOpens = false,
    trackClicks = false,
    plainTextOnly = false,
} = {}) => {
    const plainText = (
        plainBody ||
        String(htmlBody || '')
            .replace(/<style[\s\S]*?<\/style>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
    ).trim();

    const combinedLower = `${subject} ${plainText}`.toLowerCase();
    const warnings = [];
    const recommendations = [];
    let score = 100;

    // 1. Spam trigger words
    const foundSpamPhrases = SPAM_PHRASES.filter(phrase => combinedLower.includes(phrase));
    if (foundSpamPhrases.length > 0) {
        score -= Math.min(30, foundSpamPhrases.length * 8);
        warnings.push(`Spam-trigger phrase(s) detected: ${foundSpamPhrases.slice(0, 5).join(', ')}`);
        recommendations.push('Replace promotional/urgency phrases with plain conversational B2B language.');
    }

    // 2. Subject line hygiene
    if (!subject.trim()) {
        score -= 20;
        warnings.push('Subject line is empty.');
    } else {
        if (subject.length > 75) {
            score -= 6;
            warnings.push(`Subject line is ${subject.length} chars (keep under 60 chars for mobile & inbox placement).`);
        }
        const capsWords = (subject.match(/\b[A-Z]{4,}\b/g) || []).length;
        if (capsWords > 0) {
            score -= 10;
            warnings.push('Avoid ALL-CAPS words in the subject line.');
        }
        if ((subject.match(/[!?]{2,}/g) || []).length > 0 || (subject.match(/\$/g) || []).length > 0) {
            score -= 10;
            warnings.push('Avoid repeated punctuation (!!/??) or currency signs ($) in the subject.');
        }
        if (/^(re:|fwd:)/i.test(subject.trim())) {
            score -= 12;
            warnings.push('Fake "Re:" or "Fwd:" in initial cold emails triggers Gmail spam filters.');
        }
    }

    // 3. Links, URL shorteners & images
    const linkMatches = String(htmlBody || '').match(/https?:\/\/[^\s"'<>]+/gi) || [];
    const uniqueLinks = [...new Set(linkMatches)];
    if (uniqueLinks.length > 2) {
        score -= Math.min(20, (uniqueLinks.length - 2) * 7);
        warnings.push(`${uniqueLinks.length} links found in body (keep cold outreach to 0–1 link).`);
        recommendations.push('Remove extra links; ask prospects if they are open to a quick reply instead.');
    }
    const shortenersFound = uniqueLinks.filter(u => URL_SHORTENERS.some(s => u.toLowerCase().includes(s)));
    if (shortenersFound.length > 0) {
        score -= 20;
        warnings.push('URL shorteners (bit.ly, tinyurl, etc.) are heavily flagged by spam filters.');
    }
    const imgCount = (String(htmlBody || '').match(/<img\b/gi) || []).length;
    if (imgCount > 0 && !plainTextOnly) {
        score -= Math.min(15, imgCount * 6);
        warnings.push(`Body contains ${imgCount} image(s) — images in initial cold emails increase Promotions/Spam risk.`);
    }

    // 4. Open / click tracking penalty on high volume
    if (recipientCount >= 50 && !plainTextOnly) {
        if (trackOpens) {
            score -= 8;
            warnings.push('Open tracking pixel enabled — disabling open tracking boosts Gmail Primary Inbox placement for 1,000+ sends.');
        }
        if (trackClicks && uniqueLinks.length > 0) {
            score -= 10;
            warnings.push('Click tracking rewrites links through an external domain, which is a top spam trigger in cold email.');
        }
    }

    // 5. Personalization & Spintax uniqueness for 1,000+ emails
    const hasMergeTags = /\{\{[^}]+\}\}/.test(subject + htmlBody);
    const hasSpintax = /\{[^{}]*\|[^{}]*\}/.test(subject + htmlBody);
    if (recipientCount >= 50 && !hasSpintax && !hasMergeTags) {
        score -= 18;
        warnings.push('Bulk send has no {{merge_tags}} or {spintax|variations} — identical emails across 100s of recipients trigger Gmail fingerprinting.');
        recommendations.push('Add Spintax like {Hi|Hello|Hey} {{first_name|there}} and vary your opening/CTA phrasing.');
    } else if (recipientCount >= 200 && !hasSpintax) {
        score -= 8;
        recommendations.push('Add {Spintax|variations} to greeting, value prop, and CTA so every email out of 1,000 has a unique fingerprint.');
    }

    // 6. Per-inbox volume safety check
    const safeAccounts = Math.max(1, accountCount);
    const emailsPerAccount = Math.ceil(recipientCount / safeAccounts);
    const safeDailyPerAccount = 45;
    if (recipientCount > safeAccounts * safeDailyPerAccount) {
        score -= 8;
        const recommendedAccounts = Math.ceil(recipientCount / safeDailyPerAccount);
        const estimatedDays = Math.ceil(recipientCount / (safeAccounts * safeDailyPerAccount));
        recommendations.push(
            `Sending ${recipientCount} emails with ${safeAccounts} inbox(es) averages ${emailsPerAccount}/inbox. Keep daily cap ≤45–50/inbox: either connect ~${recommendedAccounts} warmed inboxes for 1-day send, or let AutoMindz safely drip across ~${estimatedDays} days automatically.`
        );
    }

    // 7. Word count check
    const wordCount = plainText ? plainText.split(/\s+/).length : 0;
    if (wordCount > 250) {
        score -= 6;
        warnings.push(`Email is ${wordCount} words. Shorter cold emails (50–150 words) get higher replies and lower spam rates.`);
    }

    score = Math.max(0, Math.min(100, score));
    const grade = score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 50 ? 'C' : 'D';
    const riskLevel = score >= 80 ? 'low' : score >= 60 ? 'medium' : 'high';

    return {
        score,
        grade,
        riskLevel,
        wordCount,
        linkCount: uniqueLinks.length,
        hasMergeTags,
        hasSpintax,
        emailsPerAccount,
        recommendedDailyCapPerInbox: safeDailyPerAccount,
        warnings,
        recommendations,
    };
};

export const verifyRecipientMx = async (email) => {
    const parts = String(email || '').trim().toLowerCase().split('@');
    if (parts.length !== 2 || !parts[1]) return false;
    return checkEmailDomainMx(parts[1]);
};
