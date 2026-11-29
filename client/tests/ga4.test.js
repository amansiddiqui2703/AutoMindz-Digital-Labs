import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../..');

describe('Google Analytics 4 (GA4) Integration Verification', () => {
  const TEST_MEASUREMENT_ID = 'G-8GGLNJYZHV';
  const LEGACY_MEASUREMENT_ID = 'G-43EX1RZT7W';
  const PRODUCTION_DOMAIN = 'https://automindzdigitallabs.online';

  it('index.html preconnects to Google Tag Manager without hardcoded duplicate GA4/GTM IDs', () => {
    const indexPath = path.join(rootDir, 'client', 'index.html');
    const indexContent = fs.readFileSync(indexPath, 'utf-8');

    assert.ok(
      indexContent.includes('href="https://www.googletagmanager.com"'),
      'index.html should preconnect to googletagmanager.com'
    );
    assert.ok(
      indexContent.includes('href="https://www.google-analytics.com"'),
      'index.html should dns-prefetch google-analytics.com'
    );
    assert.ok(
      !indexContent.includes(LEGACY_MEASUREMENT_ID),
      'index.html must not hardcode legacy GA4 measurement ID G-43EX1RZT7W'
    );
    assert.ok(
      !indexContent.includes('GTM-K4TXCGHH'),
      'index.html must not load duplicate GTM-K4TXCGHH wrapper alongside VITE_GA_MEASUREMENT_ID'
    );
  });

  it('vite.config.js injects single consent-aware GA4 snippet from VITE_GA_MEASUREMENT_ID at build time', async () => {
    const prevEnv = process.env.VITE_GA_MEASUREMENT_ID;
    const indexHtml = fs.readFileSync(path.join(rootDir, 'client', 'index.html'), 'utf-8');

    try {
      process.env.VITE_GA_MEASUREMENT_ID = TEST_MEASUREMENT_ID;
      const viteConfigModule = await import(`../vite.config.js?t=${Date.now()}`);
      const config = viteConfigModule.default({ mode: 'production', command: 'build' });
      const ga4Plugin = config.plugins.find((p) => p && p.name === 'automindz-ga4-html');

      assert.ok(ga4Plugin, 'vite.config.js must register automindz-ga4-html plugin');
      const transformed = ga4Plugin.transformIndexHtml(indexHtml);

      assert.ok(
        transformed.includes(`https://www.googletagmanager.com/gtag/js?id=${TEST_MEASUREMENT_ID}`),
        'Built HTML must reference VITE_GA_MEASUREMENT_ID'
      );
      assert.ok(
        transformed.includes('send_page_view: false'),
        'GA4 config must disable automatic page_view to prevent SPA duplicates'
      );
      assert.ok(
        transformed.includes('__ga4Initialized'),
        'GA4 inline bootstrap must guard against duplicate initialization'
      );
      assert.ok(
        transformed.includes('globalPrivacyControl') && transformed.includes('doNotTrack'),
        'GA4 inline bootstrap must respect DNT and GPC privacy signals'
      );

      const headIndex = transformed.indexOf('<head>');
      const scriptIndex = transformed.indexOf(TEST_MEASUREMENT_ID);
      assert.ok(headIndex !== -1 && scriptIndex > headIndex && scriptIndex - headIndex < 1500, 'GA4 snippet must be placed in <head>');
    } finally {
      if (prevEnv === undefined) delete process.env.VITE_GA_MEASUREMENT_ID;
      else process.env.VITE_GA_MEASUREMENT_ID = prevEnv;
    }
  });

  it('App.jsx mounts AnalyticsTracker inside BrowserRouter for client-side route tracking', () => {
    const appPath = path.join(rootDir, 'client', 'src', 'App.jsx');
    const appContent = fs.readFileSync(appPath, 'utf-8');

    assert.ok(
      appContent.includes("import AnalyticsTracker from './components/AnalyticsTracker';"),
      'App.jsx must import AnalyticsTracker'
    );
    assert.ok(
      /<BrowserRouter>[\s\S]*<AnalyticsTracker \/>[\s\S]*<\/BrowserRouter>/.test(appContent),
      'AnalyticsTracker must be placed inside BrowserRouter to observe route changes'
    );
  });

  it('analytics.js initializes once via VITE_GA_MEASUREMENT_ID, tracks sanitized page_view & events, and respects opt-out/DNT', async () => {
    const prevEnv = process.env.VITE_GA_MEASUREMENT_ID;
    const mockDataLayer = [];
    const appendedScripts = [];
    const storageMap = new Map();

    process.env.VITE_GA_MEASUREMENT_ID = TEST_MEASUREMENT_ID;

    globalThis.window = {
      dataLayer: mockDataLayer,
      location: { href: `${PRODUCTION_DOMAIN}/dashboard` },
      navigator: { doNotTrack: '0', globalPrivacyControl: false },
    };
    globalThis.localStorage = {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k),
    };
    globalThis.document = {
      title: 'Dashboard | AutoMindz',
      head: { appendChild: (el) => appendedScripts.push(el) },
      querySelector: () => (appendedScripts.length > 0 ? appendedScripts[0] : null),
      createElement: () => ({}),
    };

    try {
      const analytics = await import(`../src/utils/analytics.js?t=${Date.now()}`);

      assert.equal(analytics.getMeasurementId(), TEST_MEASUREMENT_ID);
      assert.equal(typeof analytics.initGA, 'function');
      assert.equal(typeof analytics.trackEvent, 'function');
      assert.equal(typeof analytics.trackPageView, 'function');

      // Initialize twice — script & config must run only once
      assert.equal(analytics.initGA(), true);
      assert.equal(analytics.initGA(), true);
      assert.equal(appendedScripts.length, 1, 'GA4 script must be appended only once');
      assert.equal(
        appendedScripts[0].src,
        `https://www.googletagmanager.com/gtag/js?id=${TEST_MEASUREMENT_ID}`
      );
      const configCalls = mockDataLayer.filter((args) => args[0] === 'config');
      assert.equal(configCalls.length, 1, 'gtag config must run only once');
      assert.equal(configCalls[0][1], TEST_MEASUREMENT_ID);
      assert.equal(configCalls[0][2].send_page_view, false);

      // trackEvent sanitizes PII/sensitive keys
      analytics.trackEvent('signup_attempt', {
        category: 'engagement',
        plan: 'free',
        password: 'super-secret-password',
        email: 'user@example.com',
        token: 'jwt-secret',
        note: 'Contacted alice@acme.com for demo',
      });
      const customCall = mockDataLayer[mockDataLayer.length - 1];
      assert.equal(customCall[0], 'event');
      assert.equal(customCall[1], 'signup_attempt');
      assert.equal(customCall[2].send_to, TEST_MEASUREMENT_ID);
      assert.equal(customCall[2].plan, 'free');
      assert.equal('password' in customCall[2], false);
      assert.equal('email' in customCall[2], false);
      assert.equal('token' in customCall[2], false);
      assert.ok(!customCall[2].note.includes('alice@acme.com'));

      // trackPageView redacts tokens in auth/verify/reset paths & URLs
      analytics.trackPageView(
        '/auth/google/success?code=secretcode&token=secrettoken&refreshToken=rt123',
        'Sign In | AutoMindz',
        `${PRODUCTION_DOMAIN}/auth/google/success?code=secretcode&token=secrettoken`
      );
      const oauthCall = mockDataLayer[mockDataLayer.length - 1];
      assert.equal(oauthCall[0], 'event');
      assert.equal(oauthCall[1], 'page_view');
      assert.equal(oauthCall[2].send_to, TEST_MEASUREMENT_ID);
      assert.equal(oauthCall[2].page_path, '/auth/google/success');
      assert.equal(oauthCall[2].page_location, `${PRODUCTION_DOMAIN}/auth/google/success`);

      assert.equal(analytics.sanitizeAnalyticsPath('/reset-password/my-secret-token'), '/reset-password/[redacted]');
      assert.equal(analytics.sanitizeAnalyticsPath('/verify/verify-tok-999'), '/verify/[redacted]');

      // Consent opt-out blocks further tracking
      const countBeforeOptOut = mockDataLayer.length;
      analytics.setAnalyticsConsent(false);
      assert.equal(analytics.trackPageView('/campaigns'), false);
      assert.equal(
        mockDataLayer.slice(countBeforeOptOut).filter((args) => args[0] === 'event').length,
        0,
        'Opted-out users must not emit GA4 events'
      );

      // Re-grant consent, then test Do Not Track
      analytics.setAnalyticsConsent(true);
      globalThis.window.navigator.doNotTrack = '1';
      assert.equal(analytics.isAnalyticsAllowed(), false);
      assert.equal(analytics.trackPageView('/pricing'), false);
    } finally {
      if (prevEnv === undefined) delete process.env.VITE_GA_MEASUREMENT_ID;
      else process.env.VITE_GA_MEASUREMENT_ID = prevEnv;
      delete globalThis.window;
      delete globalThis.localStorage;
      delete globalThis.document;
    }
  });

  it('AnalyticsTracker component initializes GA4, sanitizes routes, and deduplicates page_views', () => {
    const trackerPath = path.join(rootDir, 'client', 'src', 'components', 'AnalyticsTracker.jsx');
    const trackerContent = fs.readFileSync(trackerPath, 'utf-8');

    assert.ok(
      trackerContent.includes("from '../utils/analytics.js'"),
      'AnalyticsTracker must import utilities from analytics.js'
    );
    assert.ok(
      trackerContent.includes('initGA()'),
      'AnalyticsTracker must call initGA()'
    );
    assert.ok(
      trackerContent.includes('sanitizeAnalyticsPath'),
      'AnalyticsTracker must sanitize route paths before tracking'
    );
    assert.ok(
      trackerContent.includes('lastTrackedPathRef.current === sanitizedPath'),
      'AnalyticsTracker must check lastTrackedPathRef to prevent duplicate page_views'
    );
    assert.ok(
      trackerContent.includes('useLocation'),
      'AnalyticsTracker must use React Router useLocation hook'
    );
  });

  it('server Content Security Policy allows Google Analytics & Google Tag Manager', () => {
    const serverIndexPath = path.join(rootDir, 'server', 'src', 'index.js');
    const serverContent = fs.readFileSync(serverIndexPath, 'utf-8');

    assert.ok(
      serverContent.includes('https://www.googletagmanager.com'),
      'CSP scriptSrc/connectSrc must allow https://www.googletagmanager.com'
    );
    assert.ok(
      serverContent.includes('https://www.google-analytics.com'),
      'CSP scriptSrc/connectSrc must allow https://www.google-analytics.com'
    );
    assert.ok(
      serverContent.includes('https://*.google-analytics.com'),
      'CSP connectSrc must allow https://*.google-analytics.com'
    );
    assert.ok(
      serverContent.includes('https://*.analytics.google.com'),
      'CSP connectSrc must allow https://*.analytics.google.com'
    );
  });
});
