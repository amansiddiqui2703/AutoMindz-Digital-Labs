import GmailAccount from '../models/GmailAccount.js';

/**
 * Test connection to a Google Apps Script Web App
 */
export const testScriptConnection = async (scriptUrl) => {
    try {
        const response = await fetch(scriptUrl, {
            method: 'POST',
            // Bug #22 Fix: explicitly set Content-Type so the Apps Script web app parses JSON body
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'test' }),
            redirect: 'follow',
        });

        if (!response.ok) {
            throw new Error(`Script responded with HTTP ${response.status} ${response.statusText}`);
        }

        // Bug #22 Fix: check Content-Type before calling .json() to avoid 'invalid JSON' errors
        const contentType = response.headers.get('content-type') || '';
        if (!contentType.includes('application/json') && !contentType.includes('text/plain')) {
            throw new Error(`Script returned unexpected content-type: ${contentType}. Expected JSON response.`);
        }

        const data = await response.json();
        if (!data.success) {
            throw new Error(data.error || 'Script test failed — ensure your script handles the "test" action');
        }

        return { success: true, email: data.email };
    } catch (error) {
        throw new Error(`Script connection failed: ${error.message}`);
    }
};

/**
 * Send an email via Google Apps Script Web App
 */
export const sendViaScript = async (scriptUrl, { to, subject, htmlBody, plainBody, cc, bcc, displayName }) => {
    try {
        const payload = {
            action: 'send',
            to,
            subject,
            htmlBody,
            plainBody: plainBody || '',
            cc: cc || '',
            bcc: bcc || '',
            name: displayName || '',
        };

        const response = await fetch(scriptUrl, {
            method: 'POST',
            // Bug #22 Fix: always set Content-Type for JSON payloads
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            redirect: 'follow',
        });

        if (!response.ok) {
            const body = await response.text().catch(() => '');
            throw new Error(`Script responded with HTTP ${response.status}: ${body.substring(0, 200)}`);
        }

        // Bug #22 Fix: safe JSON parsing
        let data;
        try {
            data = await response.json();
        } catch {
            throw new Error('Script returned invalid JSON. Ensure your Apps Script returns a proper JSON response.');
        }

        if (!data.success) {
            throw new Error(data.error || 'Send failed');
        }

        return { success: true, messageId: data.messageId || `gas-${Date.now()}` };
    } catch (error) {
        throw new Error(`Failed to send via script: ${error.message}`);
    }
};

/**
 * Send a threaded follow-up reply via Google Apps Script
 * This will search for the original email thread and reply in it
 */
export const replyViaScript = async (scriptUrl, { to, originalSubject, htmlBody, plainBody, displayName, previousMessageId, threadId }) => {
    try {
        const payload = {
            action: 'reply',
            to,
            originalSubject,
            htmlBody,
            plainBody: plainBody || '',
            name: displayName || '',
            previousMessageId: previousMessageId || null,
            // Bug #27 Fix: pass threadId so the script can use it for threading if supported
            threadId: threadId || null,
        };

        const response = await fetch(scriptUrl, {
            method: 'POST',
            // Bug #22 Fix: always set Content-Type for JSON payloads
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            redirect: 'follow',
        });

        if (!response.ok) {
            const body = await response.text().catch(() => '');
            throw new Error(`Script responded with HTTP ${response.status}: ${body.substring(0, 200)}`);
        }

        // Bug #22 Fix: safe JSON parsing for reply too
        let data;
        try {
            data = await response.json();
        } catch {
            throw new Error('Script returned invalid JSON for reply action. Check your Apps Script implementation.');
        }

        if (!data.success) {
            throw new Error(data.error || 'Reply failed');
        }

        return {
            success: true,
            messageId: data.messageId || `gas-reply-${Date.now()}`,
            threaded: data.threaded || false,
        };
    } catch (error) {
        throw new Error(`Failed to send follow-up via script: ${error.message}`);
    }
};

/**
 * Reset daily & hourly counters when windows expire, returning updated account state.
 */
const refreshAccountCounters = async (account, today) => {
    let dirty = false;
    const lastResetRaw = account.lastResetDate;
    const lastReset = lastResetRaw ? new Date(lastResetRaw) : new Date(0);
    lastReset.setHours(0, 0, 0, 0);

    if (lastReset < today) {
        account.dailySentCount = 0;
        account.lastResetDate = new Date();
        dirty = true;
    }

    const hourAgo = Date.now() - 60 * 60 * 1000;
    const hourlyResetAt = account.hourlyResetAt ? new Date(account.hourlyResetAt).getTime() : 0;
    if (hourlyResetAt < hourAgo) {
        account.hourlySentCount = 0;
        account.hourlyResetAt = new Date();
        dirty = true;
    }

    if (dirty) {
        await account.save();
    }
};

/**
 * Select an available Gmail account with remaining daily & hourly quota and cooldown elapsed.
 * Returns { account, retryAfterMs, reason }.
 */
export const selectAccountWithAvailability = async (userId, accountIds, { enforceCooldown = true } = {}) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const accounts = await GmailAccount.find({
        _id: { $in: accountIds },
        userId,
        isActive: true,
        health: { $ne: 'critical' },
    }).sort({ dailySentCount: 1, lastSentAt: 1 });

    if (!accounts.length) {
        return { account: null, retryAfterMs: 0, reason: 'no_active_accounts' };
    }

    let minWaitMs = Infinity;
    let anyDailyRemaining = false;

    for (const account of accounts) {
        await refreshAccountCounters(account, today);

        const dailyCap = account.dailyLimit || 50;
        if (account.dailySentCount >= dailyCap) {
            continue;
        }
        anyDailyRemaining = true;

        const hourlyCap = account.maxPerHour || 15;
        if ((account.hourlySentCount || 0) >= hourlyCap) {
            const hourlyElapsed = account.hourlyResetAt ? Date.now() - new Date(account.hourlyResetAt).getTime() : 0;
            const waitForHour = Math.max(60000, 60 * 60 * 1000 - hourlyElapsed);
            minWaitMs = Math.min(minWaitMs, waitForHour);
            continue;
        }

        if (enforceCooldown && account.lastSentAt) {
            const cooldownMs = Math.max(10, account.minIntervalSeconds || 45) * 1000;
            const elapsed = Date.now() - new Date(account.lastSentAt).getTime();
            if (elapsed < cooldownMs) {
                minWaitMs = Math.min(minWaitMs, cooldownMs - elapsed + 1000);
                continue;
            }
        }

        return { account, retryAfterMs: 0, reason: 'ok' };
    }

    if (anyDailyRemaining && Number.isFinite(minWaitMs)) {
        return { account: null, retryAfterMs: minWaitMs, reason: 'rate_cooldown' };
    }

    return { account: null, retryAfterMs: 0, reason: 'daily_exhausted' };
};

/**
 * Select an available Gmail account with remaining quota (round-robin + cooldown aware)
 */
export const selectAccount = async (userId, accountIds) => {
    const { account } = await selectAccountWithAvailability(userId, accountIds, { enforceCooldown: false });
    return account;
};
