/**
 * Google Analytics 4 (GA4) Utilities
 * Measurement ID is configured at Vite build time via VITE_GA_MEASUREMENT_ID.
 * Production Domain: https://automindzdigitallabs.online
 */

const VALID_GA4_ID_RE = /^G-[A-Z0-9]+$/i;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const SENSITIVE_QUERY_KEYS = new Set([
  'token',
  'refreshtoken',
  'code',
  'password',
  'pass',
  'secret',
  'key',
  'apikey',
  'email',
  'phone',
  'auth',
  'access_token',
  'id_token',
  'state',
]);
const SENSITIVE_PARAM_KEYS = new Set([
  ...SENSITIVE_QUERY_KEYS,
  'authorization',
  'body',
  'html',
  'message',
  'content',
  'subject',
  'credentials',
  'user_id',
]);

export const getMeasurementId = () => {
  let viteId;
  try {
    viteId = import.meta.env?.VITE_GA_MEASUREMENT_ID;
  } catch {
    viteId = undefined;
  }
  const nodeEnv = typeof globalThis !== 'undefined' && globalThis.process ? globalThis.process.env : undefined;
  const nodeId = nodeEnv ? nodeEnv.VITE_GA_MEASUREMENT_ID : undefined;
  const raw = String(viteId || nodeId || '').trim();
  return VALID_GA4_ID_RE.test(raw) ? raw : '';
};

export const GA_MEASUREMENT_ID = getMeasurementId();

const isDevEnvironment = () => {
  try {
    return Boolean(import.meta.env?.DEV);
  } catch {
    return false;
  }
};

export const AHREFS_ANALYTICS_KEY = (() => {
  try {
    return (import.meta.env?.VITE_AHREFS_ANALYTICS_KEY || 'jjKkag4Gcx50yc5mXfZ0Nw').trim();
  } catch {
    return 'jjKkag4Gcx50yc5mXfZ0Nw';
  }
})();

export const isAnalyticsAllowed = (measurementId = getMeasurementId()) => {
  if (typeof window === 'undefined') return false;

  if (measurementId && window[`ga-disable-${measurementId}`] === true) return false;

  const nav = (window && window.navigator) || (typeof navigator !== 'undefined' ? navigator : undefined);
  if (nav?.doNotTrack === '1' || window.doNotTrack === '1' || nav?.globalPrivacyControl === true) {
    return false;
  }

  try {
    if (
      typeof localStorage !== 'undefined' &&
      (localStorage.getItem('automindz_analytics_opt_out') === 'true' ||
        localStorage.getItem('cookie_consent') === 'denied')
    ) {
      return false;
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }

  return Boolean(measurementId);
};

export const initAhrefs = () => {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !AHREFS_ANALYTICS_KEY) return false;

  const nav = (window && window.navigator) || (typeof navigator !== 'undefined' ? navigator : undefined);
  if (nav?.doNotTrack === '1' || window.doNotTrack === '1' || nav?.globalPrivacyControl === true) {
    return false;
  }
  try {
    if (
      typeof localStorage !== 'undefined' &&
      (localStorage.getItem('automindz_analytics_opt_out') === 'true' ||
        localStorage.getItem('cookie_consent') === 'denied')
    ) {
      return false;
    }
  } catch {
    // Ignore storage access errors
  }

  if (
    typeof document.querySelector === 'function' &&
    typeof document.createElement === 'function' &&
    !document.querySelector('script[src*="analytics.ahrefs.com/analytics.js"]')
  ) {
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://analytics.ahrefs.com/analytics.js';
    script.setAttribute('data-key', AHREFS_ANALYTICS_KEY);
    (document.head || document.documentElement).appendChild(script);
  }
  return true;
};

export const trackAhrefsEvent = (eventName, params = {}) => {
  if (typeof window === 'undefined' || !eventName) return false;
  try {
    if (window.AhrefsAnalytics && typeof window.AhrefsAnalytics.sendEvent === 'function') {
      const sanitizedParams = sanitizeEventParams(params);
      window.AhrefsAnalytics.sendEvent(eventName, { props: sanitizedParams });
      return true;
    }
  } catch {
    // Silent fallback if Ahrefs script is blocked by adblockers
  }
  return false;
};

export const setAnalyticsConsent = (granted) => {
  if (typeof window === 'undefined') return;
  const measurementId = getMeasurementId();

  try {
    if (typeof localStorage !== 'undefined') {
      if (granted) {
        localStorage.removeItem('automindz_analytics_opt_out');
        localStorage.setItem('cookie_consent', 'granted');
      } else {
        localStorage.setItem('automindz_analytics_opt_out', 'true');
        localStorage.setItem('cookie_consent', 'denied');
      }
    }
  } catch {
    // Ignore storage errors
  }

  if (measurementId) {
    window[`ga-disable-${measurementId}`] = !granted;
  }

  if (typeof window.gtag === 'function') {
    window.gtag('consent', 'update', {
      analytics_storage: granted ? 'granted' : 'denied',
    });
  }
};

const redactString = (value) => String(value).replace(EMAIL_RE, '[redacted-email]');

export const sanitizeAnalyticsPath = (rawPath = '/') => {
  const input = String(rawPath || '/');
  const [rawPathname, rawSearch = ''] = input.split('?');

  let pathname = rawPathname || '/';
  if (/^\/verify\/[^/]+/i.test(pathname)) {
    pathname = '/verify/[redacted]';
  } else if (/^\/reset-password\/[^/]+/i.test(pathname)) {
    pathname = '/reset-password/[redacted]';
  }
  pathname = redactString(pathname);

  if (!rawSearch) return pathname;

  const params = new URLSearchParams(rawSearch.split('#')[0]);
  const cleanParams = new URLSearchParams();
  for (const [key, val] of params.entries()) {
    if (!SENSITIVE_QUERY_KEYS.has(key.toLowerCase())) {
      cleanParams.append(key, redactString(val));
    }
  }
  const qs = cleanParams.toString();
  return qs ? `${pathname}?${qs}` : pathname;
};

export const sanitizeAnalyticsUrl = (rawUrl) => {
  if (!rawUrl) return '';
  try {
    const parsed = new URL(String(rawUrl));
    const cleanPath = sanitizeAnalyticsPath(`${parsed.pathname}${parsed.search}`);
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return sanitizeAnalyticsPath(rawUrl);
  }
};

export const sanitizeEventParams = (params = {}) => {
  const clean = {};
  if (!params || typeof params !== 'object') return clean;

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (SENSITIVE_PARAM_KEYS.has(key.toLowerCase())) continue;

    if (typeof value === 'string') {
      clean[key] = redactString(value);
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      clean[key] = value;
    }
  }
  return clean;
};

/**
 * Initialize Google Analytics 4 once per page session.
 * Respects consent/DNT and prevents duplicate script tags or duplicate config calls.
 */
export const initGA = () => {
  if (typeof window === 'undefined') return false;

  const measurementId = getMeasurementId();
  if (!measurementId) return false;

  if (!isAnalyticsAllowed(measurementId)) {
    window[`ga-disable-${measurementId}`] = true;
    return false;
  }

  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
  }

  if (window.__ga4Initialized === measurementId) {
    return true;
  }

  window.__ga4Initialized = measurementId;

  if (
    typeof document !== 'undefined' &&
    typeof document.querySelector === 'function' &&
    typeof document.createElement === 'function' &&
    !document.querySelector('script[src*="googletagmanager.com/gtag/js"]')
  ) {
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    (document.head || document.documentElement).appendChild(script);
  }

  const configOptions = isDevEnvironment()
    ? { send_page_view: false, debug_mode: true }
    : { send_page_view: false };

  window.gtag('js', new Date());
  window.gtag('config', measurementId, configOptions);

  return true;
};

/**
 * Safely push an event to Google Analytics 4 dataLayer.
 * Queues gracefully if gtag.js is still loading and omits sensitive/PII fields.
 *
 * @param {string} eventName - GA4 event name (e.g. 'page_view', 'login', 'signup')
 * @param {Record<string, any>} [params={}] - Event parameters
 */
export const trackEvent = (eventName, params = {}) => {
  const sanitizedParams = sanitizeEventParams(params);
  trackAhrefsEvent(eventName, sanitizedParams);

  const measurementId = getMeasurementId();
  if (!initGA() || !measurementId) return false;

  window.gtag('event', eventName, {
    send_to: measurementId,
    ...sanitizedParams,
  });

  return true;
};

/**
 * Track a sanitized page view event in GA4.
 *
 * @param {string} pagePath - Relative route path + query string (e.g. '/dashboard')
 * @param {string} [pageTitle] - Document title
 * @param {string} [pageLocation] - Full URL (defaults to window.location.href)
 */
export const trackPageView = (pagePath, pageTitle, pageLocation) => {
  if (typeof window === 'undefined') return false;

  const safePath = sanitizeAnalyticsPath(pagePath || '/');
  const rawTitle = pageTitle || (typeof document !== 'undefined' ? document.title : '') || 'AutoMindz Digital Labs';
  const safeTitle = redactString(rawTitle);
  const safeLocation = sanitizeAnalyticsUrl(pageLocation || (typeof window !== 'undefined' ? window.location.href : ''));

  return trackEvent('page_view', {
    page_title: safeTitle,
    page_location: safeLocation,
    page_path: safePath,
  });
};
