/**
 * Resolves spintax strings like {Hello|Hi|Hey} into a random variant.
 * Requires a '|' separator inside single braces (never matches {{merge_tags}} or CSS blocks).
 * Supports nested spintax.
 */
export const parseSpintax = (text) => {
    if (!text || typeof text !== 'string') return text;
    let result = text;
    // Do not match double-braced {{tag|fallback}} expressions
    const spintaxRegex = /(?<!\{)\{([^{}]*\|[^{}]*)\}(?!\})/g;

    let guard = 0;
    while (spintaxRegex.test(result) && guard < 10) {
        guard++;
        result = result.replace(spintaxRegex, (_, contents) => {
            const choices = contents.split('|');
            return choices[Math.floor(Math.random() * choices.length)];
        });
    }
    return result;
};

/**
 * Replace merge tags like {{name}}, {{company}} (and optional {{tag|fallback}}) with contact data.
 */
export const replaceMergeTags = (text, contact) => {
    if (!text || !contact) return text;

    let result = text;
    const fullName = (contact.name || '').trim();
    const firstName = fullName.split(/\s+/)[0] || '';
    const lastName = fullName.split(/\s+/).slice(1).join(' ') || '';

    const fieldMap = {
        name: fullName,
        email: contact.email || '',
        company: contact.company || '',
        first_name: firstName,
        last_name: lastName,
    };

    if (contact.customFields) {
        const fields = contact.customFields instanceof Map
            ? Object.fromEntries(contact.customFields)
            : contact.customFields;

        for (const [key, value] of Object.entries(fields)) {
            fieldMap[String(key).toLowerCase()] = value || '';
        }
    }

    result = result.replace(/\{\{([^}]+)\}\}/g, (_, rawExpr) => {
        const [rawKey, fallback] = rawExpr.split('|');
        const key = (rawKey || '').trim().toLowerCase();
        if (Object.prototype.hasOwnProperty.call(fieldMap, key)) {
            const val = fieldMap[key];
            if (val) return val;
            return fallback !== undefined ? fallback : '';
        }
        if (fallback !== undefined) return fallback;
        return `[${(rawKey || '').trim()}]`;
    });

    return result;
};

/**
 * Apply Merge Tag personalization followed by Spintax variation.
 * Running merge tags first resolves {{first_name|there}} before spinning outer {Hi ...|Hello ...} blocks.
 */
export const personalizeContent = (text, contact) => {
    if (!text) return text;
    const merged = replaceMergeTags(text, contact);
    return parseSpintax(merged);
};

/**
 * Extract all merge tags from a text
 */
export const extractMergeTags = (text) => {
    if (!text) return [];
    const matches = text.match(/\{\{([^}]+)\}\}/g) || [];
    return [...new Set(matches.map(m => m.replace(/[{}]/g, '').split('|')[0].trim()))];
};
