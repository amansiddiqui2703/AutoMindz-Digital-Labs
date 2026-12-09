import { v4 as uuidv4 } from 'uuid';
import { sendViaScript } from './gmailScript.js';
import { sendViaOAuth } from './gmailOAuth.js';
import { personalizeContent } from '../utils/mergetags.js';
import { verifyRecipientMx } from './deliverability.js';
import EmailLog from '../models/EmailLog.js';
import InboxMessage from '../models/InboxMessage.js';
import sse from './sse.js';
import env from '../config/env.js';
import logger from '../utils/logger.js';

// Avoid display:none (classic SpamAssassin hidden-pixel flag)
const TRACKING_PIXEL = (trackingId) =>
    `<img src="${env.SERVER_URL}/t/${trackingId}/open" width="1" height="1" border="0" style="width:1px;height:1px;opacity:0;border:0;outline:none;" alt="" />`;

const wrapLinks = (html, trackingId) => {
    return html.replace(
        /href="(https?:\/\/[^"]+)"/gi,
        (match, url) => {
            if (url.includes('/t/unsubscribe/')) return match;
            return `href="${env.SERVER_URL}/t/${trackingId}/click?url=${encodeURIComponent(url)}"`;
        }
    );
};

// Lightweight conversational opt-out footer (avoids heavy newsletter box look)
const UNSUBSCRIBE_FOOTER = (trackingId) =>
    `<p style="margin-top:24px;font-size:12px;color:#6b7280;">If this isn't relevant, you can <a href="${env.SERVER_URL}/t/unsubscribe/${trackingId}" style="color:#6b7280;text-decoration:underline;">opt out here</a>.</p>`;

const generatePlainText = (html) => {
    return String(html || '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/p>/gi, '\n\n')
        .replace(/<\/li>/gi, '\n')
        .replace(/<li[^>]*>/gi, '• ')
        .replace(/<a[^>]+href="([^"]+)"[^>]*>(.*?)<\/a>/gi, '$2 ($1)')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
};

export const sendEmail = async (
    account,
    {
        to,
        subject,
        htmlBody,
        plainBody,
        contact,
        campaignId,
        userId,
        cc,
        bcc,
        attachments,
        abVariant,
        trackOpens = false,
        trackClicks = false,
        plainTextOnly = false,
        includeUnsubscribe = true,
        skipMxCheck = false,
    }
) => {
    const trackingId = uuidv4();

    // 1. Pre-send MX domain hygiene check to prevent hard bounces from hurting sender reputation
    if (!skipMxCheck) {
        const hasMx = await verifyRecipientMx(to);
        if (!hasMx) {
            const mxErr = `Skipped send: recipient domain (${to.split('@')[1]}) has no valid MX record`;
            await EmailLog.create({
                campaignId,
                contactId: contact?._id,
                accountId: account._id,
                userId,
                to,
                subject: subject || '',
                trackingId,
                status: 'bounced',
                error: mxErr,
                abVariant: abVariant || 'A',
            });
            return { success: false, bounced: true, error: mxErr };
        }
    }

    // 2. Apply per-recipient Spintax + Merge Tags
    const mergedSubject = personalizeContent(subject, contact);
    let mergedHtml = personalizeContent(htmlBody || '', contact);

    // 3. Apply deliverability-safe tracking & formatting
    if (plainTextOnly) {
        // Pure conversational delivery: no tracking pixel, no link rewrite, no heavy HTML template
        const cleanPlain = plainBody
            ? personalizeContent(plainBody, contact)
            : generatePlainText(mergedHtml);
        const textWithOptOut = includeUnsubscribe
            ? `${cleanPlain}\n\n--\nNo longer want these emails? Unsubscribe: ${env.SERVER_URL}/t/unsubscribe/${trackingId}`
            : cleanPlain;

        mergedHtml = textWithOptOut
            .split('\n\n')
            .map(p => `<p style="margin:0 0 12px;">${p.replace(/\n/g, '<br />')}</p>`)
            .join('');
    } else {
        if (trackClicks) {
            mergedHtml = wrapLinks(mergedHtml, trackingId);
        }
        if (includeUnsubscribe) {
            mergedHtml += UNSUBSCRIBE_FOOTER(trackingId);
        }
        if (trackOpens) {
            mergedHtml += TRACKING_PIXEL(trackingId);
        }

        // Clean minimal HTML email container (no heavy promotional CSS templates)
        mergedHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.55;color:#111827;">
  ${mergedHtml}
</body>
</html>`;
    }

    const mergedPlain = plainBody
        ? personalizeContent(plainBody, contact)
        : generatePlainText(mergedHtml);

    // Create email log
    const emailLog = new EmailLog({
        campaignId,
        contactId: contact?._id,
        accountId: account._id,
        userId,
        to,
        subject: mergedSubject,
        trackingId,
        status: 'queued',
        abVariant: abVariant || 'A',
    });
    await emailLog.save();

    try {
        let result;

        if (account.connectionType === 'oauth') {
            result = await sendViaOAuth(account, {
                to,
                subject: mergedSubject,
                htmlBody: mergedHtml,
                plainBody: mergedPlain,
                cc,
                bcc,
                displayName: account.displayName || account.email,
                trackingId,
                plainTextOnly,
            });
        } else {
            result = await sendViaScript(account.scriptUrl, {
                to,
                subject: mergedSubject,
                htmlBody: mergedHtml,
                plainBody: mergedPlain,
                cc,
                bcc,
                displayName: account.displayName || account.email,
            });
        }

        emailLog.status = 'sent';
        emailLog.sentAt = new Date();
        emailLog.messageId = result.messageId;
        if (result.gmailMessageId) emailLog.gmailMessageId = result.gmailMessageId;
        if (result.gmailThreadId) emailLog.gmailThreadId = result.gmailThreadId;
        await emailLog.save();

        // Update daily, hourly, and cooldown timestamps on sender account
        const now = new Date();
        const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);
        if (!account.hourlyResetAt || new Date(account.hourlyResetAt) < hourAgo) {
            account.hourlySentCount = 1;
            account.hourlyResetAt = now;
        } else {
            account.hourlySentCount = (account.hourlySentCount || 0) + 1;
        }
        account.dailySentCount += 1;
        account.totalSent += 1;
        account.lastSentAt = now;
        await account.save();

        const inboxMsg = await InboxMessage.create({
            userId,
            accountId: account._id,
            contactId: contact?._id,
            campaignId,
            emailLogId: emailLog._id,
            gmailMessageId: result.gmailMessageId || result.messageId || `sent-${emailLog._id}`,
            gmailThreadId: result.gmailThreadId || `thread-${emailLog._id}`,
            direction: 'outbound',
            from: 'me',
            to,
            subject: mergedSubject,
            snippet: mergedPlain.substring(0, 100),
            htmlBody: mergedHtml,
            plainBody: mergedPlain,
            receivedAt: emailLog.sentAt,
            isRead: true,
        });

        sse.sendEventToUser(userId, 'inbox_update', inboxMsg);

        return { success: true, trackingId, messageId: result.messageId };
    } catch (error) {
        const errorDetails = error.response?.data || error.message;
        const statusCode = error.response?.status || 500;
        const errString = typeof errorDetails === 'object' ? JSON.stringify(errorDetails) : String(errorDetails);

        logger.error(`[Email Delivery Failure] To: ${to} | Account: ${account.email} | Status: ${statusCode}`, {
            error: errorDetails,
            stack: error.stack,
        });

        // Detect hard bounce or Gmail rate-limit signals
        const isHardBounce = /invalid recipient|address not found|does not exist|550|user unknown/i.test(errString);
        const isRateLimit = statusCode === 429 || /rate limit|user-rate|quota exceeded|daily sending limit/i.test(errString);

        emailLog.status = isHardBounce ? 'bounced' : 'failed';
        emailLog.error = errString;
        await emailLog.save();

        if (isHardBounce) {
            account.bounceCount = (account.bounceCount || 0) + 1;
            if (account.totalSent >= 20 && account.bounceCount / account.totalSent > 0.08) {
                account.health = 'warning';
            }
            await account.save();
        } else if (isRateLimit) {
            account.health = 'warning';
            await account.save();
        }

        return { success: false, bounced: isHardBounce, rateLimited: isRateLimit, error: emailLog.error, details: errorDetails };
    }
};
