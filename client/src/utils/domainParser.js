/**
 * Parse, normalize, and deduplicate up to `max` website URLs or domains
 * from multiline/comma/semicolon/whitespace-separated user input.
 */
export const parseWebsiteList = (rawInput = '', max = 100) => {
    const tokens = String(rawInput || '')
        .split(/[\n,;\t\s]+/)
        .map((d) => d.trim().replace(/^['"\(\[<]+|['"\)\]>.,;]+$/g, ''))
        .filter(Boolean);

    const seen = new Set();
    const unique = [];
    let duplicatesRemoved = 0;

    for (const token of tokens) {
        // Basic sanity check: must look like a domain/URL containing a dot
        if (!token.includes('.')) continue;

        let normalizedKey = token.toLowerCase();
        try {
            const withProto = /^https?:\/\//i.test(token) ? token : `https://${token}`;
            const parsed = new URL(withProto);
            const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
            const path = parsed.pathname && parsed.pathname !== '/' ? parsed.pathname.replace(/\/+$/, '') : '';
            normalizedKey = `${host}${path}`;
        } catch {
            normalizedKey = normalizedKey.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/+$/, '');
        }

        if (!normalizedKey || !normalizedKey.includes('.')) continue;
        if (seen.has(normalizedKey)) {
            duplicatesRemoved++;
            continue;
        }
        seen.add(normalizedKey);
        unique.push(token);
    }

    return {
        websites: unique.slice(0, max),
        totalUnique: unique.length,
        duplicatesRemoved,
        truncated: unique.length > max,
    };
};

export const exportFinderResultsCSV = (results = [], filenamePrefix = 'email_finder_results') => {
    const headers = 'Website URL,Domain,Title,Description,Phones,LinkedIn,Twitter,Facebook,Instagram,Status,Contact Emails,Editorial Emails,Advertising Emails,Support Emails,Other Emails,All Emails (Combined),Contact Form URL,Pages Checked,Confidence,Notes\n';

    const escapeCell = (str) => {
        const s = String(str || '');
        const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
        return `"${safe.replace(/"/g, '""')}"`;
    };
    const joiner = (arr) => escapeCell((arr || []).join('; '));

    const rows = results.map((r) => [
        escapeCell(r.url),
        escapeCell(r.domain),
        escapeCell(r.title),
        escapeCell(r.description),
        joiner(r.phones),
        escapeCell(r.socials?.linkedin),
        escapeCell(r.socials?.twitter),
        escapeCell(r.socials?.facebook),
        escapeCell(r.socials?.instagram),
        escapeCell(r.status),
        joiner(r.emails?.contact),
        joiner(r.emails?.editorial),
        joiner(r.emails?.advertising),
        joiner(r.emails?.support),
        joiner(r.emails?.other),
        joiner(r.all_emails_flat),
        escapeCell(r.contact_form_url),
        joiner(r.pages_checked),
        escapeCell(r.confidence),
        escapeCell(r.notes || r.error),
    ].join(','));

    const csv = headers + rows.join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filenamePrefix}_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
};
