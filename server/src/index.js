import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import crypto from 'crypto';
import compression from 'compression';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import fs from 'fs';
import mongoSanitize from 'express-mongo-sanitize';
import hpp from 'hpp';
import * as Sentry from '@sentry/node';

import env from './config/env.js';
import connectDB from './config/db.js';
import { connectRedis, getRedis } from './config/redis.js';
import { initQueue } from './services/queue.js';
import { apiLimiter, authLimiter, inboxSyncLimiter, campaignLaunchLimiter, aiLimiter, finderLimiter } from './middleware/rateLimit.js';
import auth from './middleware/auth.js';
import { startFollowUpScheduler } from './services/followUpScheduler.js';
import { startCampaignScheduler } from './services/campaignScheduler.js';
import logger from './utils/logger.js';
import errorHandler from './middleware/errorHandler.js';

// Routes
import authRoutes from './routes/auth.js';
import accountRoutes from './routes/accounts.js';
import campaignRoutes from './routes/campaigns.js';
import contactRoutes from './routes/contacts.js';
import emailRoutes from './routes/emails.js';
import finderRoutes from './routes/finder.js';
import advancedFinderRoutes from './routes/advancedFinder.js';
import aiRoutes from './routes/ai.js';
import analyticsRoutes from './routes/analytics.js';
import trackingRoutes from './routes/tracking.js';
import templateRoutes from './routes/templates.js';
import chatbotRoutes from './routes/chatbot.js';
import billingRoutes from './routes/billing.js';
import adminRoutes from './routes/admin.js';

import noteRoutes from './routes/notes.js';
import smartListRoutes from './routes/smartLists.js';
import linkRoutes from './routes/links.js';
import teamRoutes from './routes/teams.js';
import taskRoutes from './routes/tasks.js';
import activityRoutes from './routes/activity.js';
import inboxRoutes from './routes/inbox.js';
import seoRoutes from './routes/seo.js';
import sequenceRoutes from './routes/sequences.js';
import {
  PRERENDER_PAGES,
  normalizeRoutePath,
  isPrivateOrAuthRoute,
  injectPrerenderHtml,
  injectNoIndexHtml,
  injectNotFoundHtml,
} from './seoPrerender.js';
import { handleRazorpayWebhook } from './services/razorpayWebhook.js';
import { handleResendWebhook } from './services/webhookHandler.js';
import sse from './services/sse.js';

// Tracking & unsubscribe (public)
import { recordUnsubscribe } from './services/tracking.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();

// SECURITY FIX: Trust proxy so rate limiters don't block all users sharing the same LB IP
app.set('trust proxy', 1);

// Sentry is initialized in instrument.js via --import flag (ESM requirement)

// Middleware
app.use(compression()); // gzip/brotli compression for all responses
app.use((req, res, next) => {
    res.locals.cspNonce = crypto.randomBytes(16).toString('base64');
    next();
});
const allowedOrigins = [
  env.APP_URL,
  'https://automindzdigitallabs.online',
  'https://blog.automindzdigitallabs.online',
  'http://localhost:5173',
  'http://localhost:3000',
].filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (
      allowedOrigins.includes(origin) ||
      origin.endsWith('.automindzdigitallabs.online') ||
      origin.endsWith('.onrender.com')
    ) {
      return callback(null, true);
    }
    callback(null, false);
  },
  credentials: true,
}));
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  // Bug #26 Fix: Explicitly deny camera, microphone, geolocation permissions
            permissionsPolicy: {
                features: {
                    camera: ["'none'"],
                    microphone: ["'none'"],
                    geolocation: ["'none'"],
                    payment: ["'self'", "https://checkout.razorpay.com", "https://api.razorpay.com"],
                },
            },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'", "https://*.razorpay.com"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", "https://*.razorpay.com", "https://www.googletagmanager.com", "https://*.googletagmanager.com", "https://www.google-analytics.com", "https://analytics.ahrefs.com", "https://*.ahrefs.com"],
      frameSrc: ["'self'", "https://*.razorpay.com"],
      workerSrc: ["'self'", "blob:"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "data:", "https://fonts.gstatic.com", "https://fonts.googleapis.com"],
      imgSrc: ["'self'", "data:", "https:", "http:", "blob:"],
      connectSrc: ["'self'", "https://o4511246035976192.ingest.us.sentry.io", "https://fonts.googleapis.com", "https://fonts.gstatic.com", "https://*.razorpay.com", "https://www.googletagmanager.com", "https://*.googletagmanager.com", "https://*.google-analytics.com", "https://*.analytics.google.com", "https://www.google-analytics.com", "https://analytics.google.com", "https://analytics.ahrefs.com", "https://*.ahrefs.com"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: [],
    },
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true,
  },
}));
// Request Tracing and Logging
app.use((req, res, next) => {
  req.id = uuidv4();
  next();
});

morgan.token('req-id', (req) => req.id);

app.use(morgan(':method :url :status :res[content-length] - :response-time ms [req-id: :req-id]', {
  stream: {
    write: (message) => logger.info(message.trim())
  }
}));

app.post('/api/v1/billing/webhook', express.raw({ type: 'application/json' }), handleRazorpayWebhook);

// Add express-json only after the raw webhook route
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Security Hardening
app.use(mongoSanitize());
// Note: xss-clean was removed because it escapes valid HTML payloads (e.g. email bodies)
app.use(hpp());

// Rate limiting
app.use('/api/v1/', apiLimiter);
// Rate limiting for specific routes (MUST be before route registration)
app.use('/api/v1/inbox/sync', inboxSyncLimiter);
app.use('/api/v1/inbox/sync-replies', inboxSyncLimiter);
app.use('/api/v1/ai', aiLimiter);
app.use('/api/v1/finder/search', finderLimiter);
app.use('/api/v1/finder/search-bulk', finderLimiter);
app.use('/api/v1/finder/search-csv', finderLimiter);
app.use('/api/v1/advanced-finder', finderLimiter);

// -------------------------------------------------------------
// Real-Time Event Stream (Server-Sent Events)
// -------------------------------------------------------------
import { rateLimit } from 'express-rate-limit';
const sseTicketLimiter = rateLimit({
    windowMs: 1 * 60 * 1000, // 1 minute
    max: 10, // Limit each IP to 10 tickets per minute
    message: { error: 'Too many SSE tickets created, please try again later.' },
    standardHeaders: true,
    legacyHeaders: false,
});

// In-memory ticket storage fallback for SSE when Redis is unavailable or quota exceeded
const memoryTickets = new Map();

app.post('/api/v1/events/ticket', auth, sseTicketLimiter, async (req, res) => {
    try {
        const ticket = crypto.randomBytes(32).toString('hex');
        const redis = getRedis();
        if (redis) {
            try {
                await redis.set(`sse_ticket:${ticket}`, req.user.id, 'EX', 30);
                return res.json({ ticket });
            } catch {
                // Fallback to memory below if Redis call fails
            }
        }
        memoryTickets.set(ticket, { userId: req.user.id, expiresAt: Date.now() + 30000 });
        setTimeout(() => memoryTickets.delete(ticket), 35000);
        res.json({ ticket });
    } catch (err) {
        res.status(500).json({ error: 'Failed to generate SSE ticket' });
    }
});

app.get('/api/v1/events', async (req, res) => {
    const ticket = req.query.ticket;
    if (!ticket) return res.status(401).json({ error: 'Auth ticket missing' });

    try {
        let userId = null;
        const redis = getRedis();
        if (redis) {
            try {
                userId = await redis.get(`sse_ticket:${ticket}`);
                if (userId) await redis.del(`sse_ticket:${ticket}`);
            } catch {
                // Fallback to memory below if Redis call fails
            }
        }

        if (!userId) {
            const mem = memoryTickets.get(ticket);
            if (mem && mem.expiresAt > Date.now()) {
                userId = mem.userId;
                memoryTickets.delete(ticket);
            }
        }

        if (!userId) return res.status(401).json({ error: 'Invalid or expired ticket' });

        // Establish SSE Connection Context
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        // Tell nginx/render to stop buffering immediately
        res.setHeader('X-Accel-Buffering', 'no');
        
        // Push initial connect handshake
        res.write('data: {"connected": true}\n\n');

        // Hand over to the manager which controls memory leakage automatically handling closing
        sse.addClient(userId, res);

    } catch (err) {
        res.status(401).json({ error: 'Invalid token' });
    }
});

// Static files for uploads
app.use('/uploads', express.static(resolve(__dirname, '../uploads')));

// API routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/accounts', accountRoutes);
app.use('/api/v1/campaigns', campaignRoutes);
app.use('/api/v1/contacts', contactRoutes);
app.use('/api/v1/emails', emailRoutes);
app.use('/api/v1/finder', finderRoutes);
app.use('/api/v1/advanced-finder', advancedFinderRoutes);
app.use('/api/v1/ai', aiRoutes);
app.use('/api/v1/analytics', analyticsRoutes);
app.use('/api/v1/templates', templateRoutes);
app.use('/api/v1/chatbot', chatbotRoutes);
app.use('/api/v1/billing', billingRoutes);
app.use('/api/v1/admin', adminRoutes);

app.use('/api/v1/notes', noteRoutes);
app.use('/api/v1/smart-lists', smartListRoutes);
app.use('/api/v1/links', linkRoutes);
app.use('/api/v1/teams', teamRoutes);
app.use('/api/v1/tasks', taskRoutes);
app.use('/api/v1/activity', activityRoutes);
app.use('/api/v1/inbox', inboxRoutes);
app.use('/api/v1/seo', seoRoutes);
app.use('/api/v1/sequences', sequenceRoutes);


// BUG FIX #29: Legacy aliases for Google OAuth callbacks
// Because we moved to /api/v1, Google Cloud Console's registered redirect URIs
// (which are still /api/...) will return 404. These aliases ensure the callbacks work.
app.use('/api/auth', authRoutes);
app.use('/api/accounts', accountRoutes);

// Tracking routes (public, no auth)
app.use('/t', trackingRoutes);

// Enhanced health check: reports DB + Redis readiness for load balancer probes
app.get(['/health', '/api/v1/health', '/ping'], async (req, res) => {
  const checks = { status: 'ok', timestamp: new Date().toISOString() };
  try {
    // Quick Mongoose connection state: 1 = connected
    const mongoose = (await import('mongoose')).default;
    checks.db = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
  } catch { checks.db = 'unknown'; }
  try {
    const { getRedis, isRedisQuotaExceeded } = await import('./config/redis.js');
    if (isRedisQuotaExceeded()) {
      checks.redis = 'in_memory_fallback (quota_exceeded)';
    } else {
      const redis = getRedis();
      checks.redis = redis ? (redis.status === 'ready' ? 'connected' : redis.status) : 'in_memory_fallback';
    }
  } catch { checks.redis = 'in_memory_fallback'; }

  const isHealthy = checks.db === 'connected';
  res.status(isHealthy ? 200 : 503).json(checks);
});

// Dedicated SEO and Search Engine Discovery Endpoints (Top-level, direct 200, no redirect)
const getSeoFileContent = (fileName) => {
  const candidatePaths = [
    resolve(__dirname, '../../client/dist', fileName),
    resolve(__dirname, '../../client/public', fileName),
    resolve(process.cwd(), 'client/dist', fileName),
    resolve(process.cwd(), 'client/public', fileName),
    resolve(process.cwd(), '../client/dist', fileName),
    resolve(process.cwd(), '../client/public', fileName),
  ];

  for (const candidate of candidatePaths) {
    if (fs.existsSync(candidate)) {
      try {
        return fs.readFileSync(candidate, 'utf-8');
      } catch (e) {
        // Continue to next candidate
      }
    }
  }
  return null;
};

app.all(['/robots.txt', '/robots.txt/'], (req, res) => {
  const content = getSeoFileContent('robots.txt');
  res.status(200)
    .setHeader('Content-Type', 'text/plain; charset=UTF-8')
    .setHeader('Cache-Control', 'public, max-age=3600')
    .setHeader('X-Robots-Tag', 'all')
    .send(content || 'User-agent: Googlebot\nAllow: /\nDisallow: /api/\nDisallow: /dashboard\nDisallow: /admin\n\nUser-agent: Googlebot-Image\nAllow: /\n\nUser-agent: Googlebot-News\nAllow: /\n\nUser-agent: AhrefsBot\nAllow: /\nDisallow: /api/\nDisallow: /dashboard\nDisallow: /admin\n\nUser-agent: AhrefsSiteAudit\nAllow: /\nDisallow: /api/\nDisallow: /dashboard\nDisallow: /admin\n\nUser-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /dashboard\nDisallow: /admin\n\nSitemap: https://automindzdigitallabs.online/sitemap.xml\n');
});

app.all(['/sitemap.xml', '/sitemap.xml/'], (req, res) => {
  const content = getSeoFileContent('sitemap.xml');
  if (content) {
    return res.status(200)
      .setHeader('Content-Type', 'application/xml; charset=UTF-8')
      .setHeader('Cache-Control', 'public, max-age=3600')
      .setHeader('X-Robots-Tag', 'all')
      .send(content);
  }
  res.status(404).type('text/plain').send('Sitemap Not Found');
});

app.all(['/llms.txt', '/llms.txt/'], (req, res) => {
  const content = getSeoFileContent('llms.txt');
  if (content) {
    return res.status(200)
      .setHeader('Content-Type', 'text/plain; charset=UTF-8')
      .setHeader('Cache-Control', 'public, max-age=3600')
      .setHeader('X-Robots-Tag', 'all')
      .send(content);
  }
  res.status(404).type('text/plain').send('Not Found');
});

// Plain Text Sitemap Endpoint (URL list for crawlers supporting text sitemaps)
app.all(['/sitemap.txt', '/sitemap.txt/', '/urllist.txt'], (req, res) => {
  const content = getSeoFileContent('sitemap.txt');
  if (content) {
    return res.status(200)
      .setHeader('Content-Type', 'text/plain; charset=UTF-8')
      .setHeader('Cache-Control', 'public, max-age=3600')
      .setHeader('X-Robots-Tag', 'all')
      .send(content);
  }
  res.status(404).type('text/plain').send('Text Sitemap Not Found');
});

// Server-Side 301 Permanent Redirects for legacy routes to canonical /blog/ URLs
const LEGACY_CANONICAL_REDIRECTS = {
  '/how-to-find-business-emails-from-website': '/blog/how-to-find-business-emails-from-website',
  '/ai-cold-email-outreach-strategy': '/blog/ai-cold-email-outreach-strategy',
  '/multi-inbox-cold-email-rotation': '/blog/multi-inbox-cold-email-rotation',
  '/best-free-cold-email-software': '/blog/best-free-cold-email-software',
  '/deliverability-hacks': '/blog/deliverability-hacks',
  '/solve-b2b-sales-droughts': '/blog/solve-b2b-sales-droughts',
  '/escaping-spam-folder': '/blog/escaping-spam-folder',
  '/top-link-building-agencies': '/blog/top-link-building-agencies',
  '/top-link-building-agencies-in-india': '/blog/top-link-building-agencies',
  '/blog/top-link-building-agencies-in-india': '/blog/top-link-building-agencies',
  '/buzzstream-alternative-cold-outreach-link-building': '/blog/buzzstream-alternative-cold-outreach-link-building',
  '/brevo-alternative-cold-email-outreach': '/blog/brevo-alternative-cold-email-outreach',
  '/guest-posting-and-content-writing-firms': '/blog/guest-posting-and-content-writing-firms',
  '/blog/top-guest-posting-content-writing-firms': '/blog/guest-posting-and-content-writing-firms',
  '/blog/guest-posting-content-writing-firms-west-virginia': '/blog/guest-posting-and-content-writing-firms',
  '/free-tools/b2b-email-finder': '/free-tools/email-finder',
  '/free-email-finder': '/free-tools/email-finder',
  '/tools/free-email-finder': '/free-tools/email-finder',
  '/email-finder': '/free-tools/email-finder',
};

// Canonicalize host (www -> apex), legacy routes, and trailing slashes in a single 301 hop
app.get('*', (req, res, next) => {
  if (
    req.path.startsWith('/api') ||
    req.path.startsWith('/t/') ||
    req.path.startsWith('/uploads/') ||
    req.path.startsWith('/assets/')
  ) {
    return next();
  }

  const normalizedPath = normalizeRoutePath(req.path);
  const querySuffix = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  const targetPath = LEGACY_CANONICAL_REDIRECTS[normalizedPath] || normalizedPath;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
  const needsHostRedirect = host === 'www.automindzdigitallabs.online';
  const needsPathRedirect = Boolean(LEGACY_CANONICAL_REDIRECTS[normalizedPath]) || (req.path.length > 1 && req.path.endsWith('/'));

  if (needsHostRedirect) {
    return res.redirect(301, `https://automindzdigitallabs.online${targetPath}${querySuffix}`);
  }

  if (needsPathRedirect) {
    return res.redirect(301, targetPath + querySuffix);
  }

  next();
});

// Serve frontend in production
const distPath = resolve(__dirname, '../../client/dist');
if (fs.existsSync(distPath)) {
  // Immutable cache for hashed assets (JS/CSS/images) — 1 year
  app.use('/assets', express.static(resolve(distPath, 'assets'), {
    maxAge: '1y',
    immutable: true,
  }));
  // Serve static files without directory auto-index or trailing-slash directory redirects (critical for / and /blog)
  app.use(express.static(distPath, {
    index: false,
    redirect: false,
    maxAge: '7d',
    etag: true,
    setHeaders: (res, filePath) => {
      if (/\.(svg|png|jpg|jpeg|webp|ico|woff2?|ttf|eot)$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
      } else if (/\.html$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      }
    }
  }));
  app.get('*', (req, res) => {
    // Return true 404 for missing static assets and API/discovery paths
    if (
      req.path === '/sitemap.xml' ||
      req.path === '/robots.txt' ||
      req.path === '/llms.txt' ||
      req.path.startsWith('/api') ||
      /\.(xml|txt|png|jpe?g|gif|webp|svg|ico|css|js|mjs|map|json|woff2?|ttf|eot|pdf)$/i.test(req.path)
    ) {
      return res.status(404).setHeader('X-Robots-Tag', 'noindex, nofollow').type('text/plain').send('Not Found');
    }

    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    const indexPath = resolve(distPath, 'index.html');
    const fallbackIndex = resolve(__dirname, '../../client/index.html');
    const fileToRead = fs.existsSync(indexPath) ? indexPath : fallbackIndex;

    if (fs.existsSync(fileToRead)) {
      const routePath = normalizeRoutePath(req.path);
      try {
        const rawHtml = fs.readFileSync(fileToRead, 'utf-8');
        res.setHeader('Content-Type', 'text/html; charset=UTF-8');

        if (PRERENDER_PAGES[routePath]) {
          res.setHeader('X-Robots-Tag', 'index, follow');
          return res.status(200).send(injectPrerenderHtml(rawHtml, routePath));
        }

        if (isPrivateOrAuthRoute(routePath)) {
          res.setHeader('X-Robots-Tag', 'noindex, nofollow');
          return res.status(200).send(injectNoIndexHtml(rawHtml, routePath));
        }

        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        return res.status(404).send(injectNotFoundHtml(rawHtml, routePath));
      } catch (e) {
        return res.sendFile(fileToRead);
      }
    }
    res.status(404).send('Not Found');
  });
}

// Sentry error handler should be established before other error handlers
Sentry.setupExpressErrorHandler(app);

// Global Error Handler
app.use(errorHandler);

const start = async () => {
  // HARDENING: Capture unhandled rejections in Sentry and prevent silent failures
  process.on('unhandledRejection', (reason) => {
    console.error('[UnhandledRejection]', reason);
    if (Sentry.captureException) Sentry.captureException(reason);
  });
  process.on('uncaughtException', (err) => {
    console.error('[UncaughtException]', err);
    if (Sentry.captureException) Sentry.captureException(err);
    process.exit(1);
  });

  await connectDB();
  const redisConn = connectRedis();
  
  // Wait for Redis to be connected before initializing the queue (max 3s timeout)
  if (redisConn) {
    await new Promise((resolve) => {
      if (redisConn.status === 'ready') { resolve(); return; }
      redisConn.once('ready', resolve);
      redisConn.once('error', resolve);
      setTimeout(() => {
        resolve();
      }, 3000);
    });
  }
  
  initQueue();
  startFollowUpScheduler();
  startCampaignScheduler();

  // RENDER SLEEP PREVENTER: Automatically ping /health every 4.5 minutes in production
  if (env.NODE_ENV === 'production') {
    const PING_INTERVAL = 4.5 * 60 * 1000;
    const targetUrl = (env.SERVER_URL || 'https://new-outreach-system.onrender.com') + '/health';
    const keepAliveTimer = setInterval(async () => {
      try {
        const pingRes = await fetch(targetUrl);
        console.log('[KeepAlive] Automated self-ping to ' + targetUrl + ' (Status: ' + pingRes.status + ')');
      } catch (err) {
        console.warn('[KeepAlive] Self-ping warning:', err.message);
      }
    }, PING_INTERVAL);
    if (keepAliveTimer.unref) keepAliveTimer.unref();
  }

  const server = app.listen(env.PORT, () => {
    console.log(`\n🚀 AutoMindz server running on port ${env.PORT}`);
    console.log(`   Environment: ${env.NODE_ENV}`);
    console.log(`   API: ${env.SERVER_URL}/api/v1`);
    console.log(`   Health: ${env.SERVER_URL}/health\n`);
  });

  // HARDENING: Graceful shutdown — closes active connections before exiting.
  // Critical for Docker/Kubernetes to drain in-flight requests cleanly.
  const gracefulShutdown = (signal) => {
    console.log(`\n[${signal}] Graceful shutdown initiated...`);
    server.close(() => {
      console.log('✓ HTTP server closed');
      import('mongoose').then(({ default: mongoose }) => {
        mongoose.connection.close(false, () => {
          console.log('✓ MongoDB connection closed');
          process.exit(0);
        });
      }).catch(() => process.exit(0));
    });
    // Force exit after 15s if connections don't close
    setTimeout(() => {
      console.error('⚠ Forced shutdown after timeout');
      process.exit(1);
    }, 15_000);
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT',  () => gracefulShutdown('SIGINT'));
};

start().catch(console.error);
