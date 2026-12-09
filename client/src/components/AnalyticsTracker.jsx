import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import {
  GA_MEASUREMENT_ID,
  initAhrefs,
  initGA,
  sanitizeAnalyticsPath,
  trackEvent,
  trackPageView,
} from '../utils/analytics.js';

export { GA_MEASUREMENT_ID, trackEvent, trackPageView };

/**
 * Tracks SPA initial load and React Router route changes to Google Analytics 4
 * and ensures Ahrefs Web Analytics is initialized alongside GA4.
 *
 * Guarantees:
 * - Initializes GA4 only once via initGA() and verifies Ahrefs script via initAhrefs().
 * - Tracks initial page load and every client-side route navigation without duplicates.
 * - Redacts auth/reset/verification tokens before sending page_path/page_location.
 * - Survives React 19 StrictMode double-mount cleanly without dropping or duplicating initial page_view.
 */
export default function AnalyticsTracker() {
  const location = useLocation();
  const lastTrackedPathRef = useRef('');

  useEffect(() => {
    initGA();
    initAhrefs();
  }, []);

  useEffect(() => {
    const sanitizedPath = sanitizeAnalyticsPath(`${location.pathname}${location.search}`);

    if (lastTrackedPathRef.current === sanitizedPath) return;

    // Short delay allows document.title (updated via react-helmet-async) to apply
    const timer = setTimeout(() => {
      if (lastTrackedPathRef.current === sanitizedPath) return;
      lastTrackedPathRef.current = sanitizedPath;
      trackPageView(sanitizedPath);
    }, 100);

    return () => clearTimeout(timer);
  }, [location.pathname, location.search]);

  return null;
}
