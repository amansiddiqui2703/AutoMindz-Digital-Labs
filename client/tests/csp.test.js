import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../..');

const INLINE_HANDLER_ATTR_RE = /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;

describe("CSP Compliance (script-src-attr 'none')", () => {
  it('client/index.html has zero inline event handler attributes and preserves Google Fonts link', () => {
    const html = fs.readFileSync(path.join(rootDir, 'client', 'index.html'), 'utf-8');
    const matches = html.match(INLINE_HANDLER_ATTR_RE) || [];

    assert.deepEqual(matches, [], `Unexpected inline event handlers in index.html: ${matches.join(', ')}`);
    assert.ok(html.includes('id="google-fonts-stylesheet"'), 'Google Fonts link must keep id for JS activation');
    assert.ok(html.includes('<noscript>'), 'No-JS font fallback must be preserved');
  });

  it('client/src/main.jsx activates Google Fonts stylesheet via external event listener', () => {
    const mainJsx = fs.readFileSync(path.join(rootDir, 'client', 'src', 'main.jsx'), 'utf-8');

    assert.ok(mainJsx.includes('google-fonts-stylesheet'), 'main.jsx must reference google-fonts-stylesheet');
    assert.ok(mainJsx.includes("addEventListener('load'"), 'main.jsx must attach external load listener');
  });

  it('tracking unsubscribe HTML binds click via addEventListener instead of inline onclick', () => {
    const trackingSource = fs.readFileSync(
      path.join(rootDir, 'server', 'src', 'routes', 'tracking.js'),
      'utf-8'
    );
    const htmlTemplateMatches = trackingSource.match(/<!DOCTYPE html>[\s\S]*?<\/html>/i);
    assert.ok(htmlTemplateMatches, 'tracking.js must contain unsubscribe HTML template');

    const matches = htmlTemplateMatches[0].match(INLINE_HANDLER_ATTR_RE) || [];
    assert.deepEqual(matches, [], `Unexpected inline handlers in tracking.js HTML: ${matches.join(', ')}`);
    assert.ok(
      trackingSource.includes("addEventListener('click', doUnsubscribe)"),
      'tracking.js must bind click listener via addEventListener'
    );
  });

  it('server prerendered HTML introduces zero inline event handler attributes', async () => {
    const rawHtml = fs.readFileSync(path.join(rootDir, 'client', 'index.html'), 'utf-8');
    const { PRERENDER_PAGES, injectPrerenderHtml } = await import('../../server/src/seoPrerender.js');

    for (const routePath of Object.keys(PRERENDER_PAGES)) {
      const rendered = injectPrerenderHtml(rawHtml, routePath);
      const matches = rendered.match(INLINE_HANDLER_ATTR_RE) || [];
      assert.deepEqual(matches, [], `Prerendered HTML for ${routePath} contains inline handler attrs`);
    }
  });

  it("server/src/index.js preserves Helmet strict CSP without weakening script-src-attr 'none'", () => {
    const serverIndex = fs.readFileSync(path.join(rootDir, 'server', 'src', 'index.js'), 'utf-8');

    assert.ok(serverIndex.includes('contentSecurityPolicy:'), 'Helmet CSP configuration must exist');
    assert.ok(!serverIndex.includes('scriptSrcAttr'), 'Must preserve Helmet default script-src-attr none');
    assert.ok(!serverIndex.includes("'unsafe-inline'") || !serverIndex.includes('script-src-attr'), 'Must not allow unsafe-inline in script-src-attr');
  });
});
