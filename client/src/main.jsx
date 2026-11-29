import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import * as Sentry from "@sentry/react";
import './index.css'
import App from './App.jsx'

if (import.meta.env.VITE_SENTRY_DSN) {
  Sentry.init({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    integrations: [
      Sentry.browserTracingIntegration(),
      Sentry.replayIntegration({
        maskAllText: true,
        blockAllMedia: true,
      }),
    ],
    tracesSampleRate: import.meta.env.MODE === 'production' ? 0.1 : 1.0,
    replaysSessionSampleRate: import.meta.env.MODE === 'production' ? 0.1 : 0.1,
    replaysOnErrorSampleRate: 1.0,
  });
}

// Switch non-blocking Google Fonts stylesheet to 'all' via JS listener instead of inline onload (CSP script-src-attr 'none')
const googleFontsLink = document.getElementById('google-fonts-stylesheet');
if (googleFontsLink) {
  const activateGoogleFonts = () => {
    if (googleFontsLink.media !== 'all') {
      googleFontsLink.media = 'all';
    }
  };
  if (googleFontsLink.sheet || document.readyState === 'complete') {
    activateGoogleFonts();
  } else {
    googleFontsLink.addEventListener('load', activateGoogleFonts, { once: true });
    window.addEventListener('load', activateGoogleFonts, { once: true });
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
