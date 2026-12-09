import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { createServer } from 'vite';
import { parseWebsiteList } from '../src/utils/domainParser.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientDir = path.resolve(__dirname, '..');

describe('Free Email Finder & Domain Parser Regression Tests', () => {
  it('parses, normalizes, deduplicates, and caps websites at 100', () => {
    const rawLines = [];
    for (let i = 1; i <= 110; i++) {
      rawLines.push(`https://www.site${i}.com/`);
    }
    rawLines.push('site1.com', 'http://site2.com', 'invalidtoken');

    const parsed = parseWebsiteList(rawLines.join('\n'), 100);
    assert.equal(parsed.websites.length, 100);
    assert.equal(parsed.totalUnique, 110);
    assert.equal(parsed.duplicatesRemoved, 2);
    assert.equal(parsed.truncated, true);
  });

  it('renders FreeEmailFinder, FreeTools, and EmailFinder components without ReferenceError or runtime crash', async () => {
    const vite = await createServer({
      root: clientDir,
      appType: 'custom',
      logLevel: 'silent',
      server: { middlewareMode: true, ws: false },
      optimizeDeps: { noDiscovery: true },
    });

    try {
      const [freeFinderMod, freeToolsMod, emailFinderMod] = await Promise.all([
        vite.ssrLoadModule('/src/pages/FreeEmailFinder.jsx'),
        vite.ssrLoadModule('/src/pages/FreeTools.jsx'),
        vite.ssrLoadModule('/src/pages/EmailFinder.jsx'),
      ]);

      const FreeEmailFinder = freeFinderMod.default;
      const FreeTools = freeToolsMod.default;
      const EmailFinder = emailFinderMod.default;

      const wrap = (Component, route) =>
        React.createElement(
          HelmetProvider,
          null,
          React.createElement(
            MemoryRouter,
            { initialEntries: [route] },
            React.createElement(Component, null)
          )
        );

      const freeFinderHtml = renderToStaticMarkup(wrap(FreeEmailFinder, '/free-tools/email-finder'));
      assert.ok(freeFinderHtml.includes('Free B2B Email Finder'), 'FreeEmailFinder must render heading');
      assert.ok(freeFinderHtml.includes('Frequently Asked Questions'), 'FreeEmailFinder FAQ with HelpCircle must render cleanly');
      assert.ok(freeFinderHtml.includes('100'), 'FreeEmailFinder must advertise up to 100 websites');

      const freeToolsHtml = renderToStaticMarkup(wrap(FreeTools, '/free-tools'));
      assert.ok(freeToolsHtml.includes('Free B2B Email Finder'), 'FreeTools must render Free B2B Email Finder card');

      const emailFinderHtml = renderToStaticMarkup(wrap(EmailFinder, '/finder'));
      assert.ok(emailFinderHtml.includes('Email Hunter Agent'), 'EmailFinder must render heading');
    } finally {
      await vite.close();
    }
  });
});
