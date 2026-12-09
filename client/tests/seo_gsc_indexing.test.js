import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../..');

describe('GSC Indexing & Technical SEO Complete Audit Suite', () => {
  const CANONICAL_DOMAIN = 'https://automindzdigitallabs.online';

  const NEW_BLOGS = [
    {
      file: 'BlogWriteColdEmailsReplies.jsx',
      slug: 'how-to-write-cold-emails-that-get-replies',
      keyword: 'How to Write Cold Emails That Get Replies'
    },
    {
      file: 'BlogAiOutreachCompleteGuide.jsx',
      slug: 'ai-cold-email-outreach-complete-guide',
      keyword: 'AI Cold Email Outreach'
    },
    {
      file: 'BlogDeliverabilityChecklist.jsx',
      slug: 'cold-email-deliverability-checklist',
      keyword: 'Cold Email Deliverability Checklist'
    },
    {
      file: 'BlogBestColdEmailToolsStartups.jsx',
      slug: 'best-cold-email-tools-for-startups',
      keyword: 'Best Cold Email Tools for Startups'
    },
    {
      file: 'BlogColdEmailVsLinkedin.jsx',
      slug: 'cold-email-vs-linkedin-outreach',
      keyword: 'Cold Email vs LinkedIn Outreach'
    }
  ];

  it('All 5 requested SEO blog articles exist and exceed 1,000 words each', () => {
    for (const blog of NEW_BLOGS) {
      const filePath = path.join(rootDir, 'client', 'src', 'pages', blog.file);
      assert.ok(fs.existsSync(filePath), `Blog file ${blog.file} must exist`);

      const content = fs.readFileSync(filePath, 'utf-8');
      const plainText = content.replace(/<[^>]+>/g, ' ').replace(/[{}[\]()="':;,]+/g, ' ');
      const words = plainText.split(/\s+/).filter(w => w.length > 2);

      assert.ok(
        words.length >= 1000,
        `Blog ${blog.file} must exceed 1,000 words. Got ${words.length} words.`
      );
      assert.ok(content.includes('customSchema') || content.includes('articleSchema'), `${blog.file} must contain structured schema`);
      assert.ok(content.includes('FAQPage'), `${blog.file} must include FAQPage schema`);
      assert.ok(content.includes('canonical='), `${blog.file} must declare canonical URL`);
    }
  });

  it('Thin content pages (Crawled - not indexed) are expanded and exceed 1,000 words each', () => {
    const thinPages = [
      'BlogSolveDroughts.jsx',
      'BlogSpamIssues.jsx',
      'BlogDeliverability.jsx',
      'BlogPost.jsx'
    ];

    for (const file of thinPages) {
      const filePath = path.join(rootDir, 'client', 'src', 'pages', file);
      assert.ok(fs.existsSync(filePath), `Page ${file} must exist`);

      const content = fs.readFileSync(filePath, 'utf-8');
      const plainText = content.replace(/<[^>]+>/g, ' ').replace(/[{}[\]()="':;,]+/g, ' ');
      const words = plainText.split(/\s+/).filter(w => w.length > 2);

      assert.ok(
        words.length >= 1000,
        `Page ${file} must exceed 1,000 words to fix thin content. Got ${words.length} words.`
      );
      assert.ok(content.includes('FAQPage'), `${file} must include FAQPage schema`);
    }
  });

  it('sitemap.xml includes all 5 new articles and excludes the redirecting URL', () => {
    const sitemapPath = path.join(rootDir, 'client', 'public', 'sitemap.xml');
    const content = fs.readFileSync(sitemapPath, 'utf-8');

    for (const blog of NEW_BLOGS) {
      const loc = `<loc>${CANONICAL_DOMAIN}/blog/${blog.slug}</loc>`;
      assert.ok(content.includes(loc), `sitemap.xml must include ${loc}`);
    }

    // Must NOT contain redirecting URL
    assert.ok(
      !content.includes('/blog/top-link-building-agencies-in-india'),
      'sitemap.xml must not include /blog/top-link-building-agencies-in-india which 301-redirects'
    );
  });

  it('App.jsx registers routes for all 5 new blogs and legacy redirects', () => {
    const appPath = path.join(rootDir, 'client', 'src', 'App.jsx');
    const content = fs.readFileSync(appPath, 'utf-8');

    for (const blog of NEW_BLOGS) {
      assert.ok(
        content.includes(`/blog/${blog.slug}`),
        `App.jsx must register route for /blog/${blog.slug}`
      );
    }
  });

  it('BlogIndex.jsx displays cards and internal links for all 5 new blogs', () => {
    const blogIndexPath = path.join(rootDir, 'client', 'src', 'pages', 'BlogIndex.jsx');
    const content = fs.readFileSync(blogIndexPath, 'utf-8');

    for (const blog of NEW_BLOGS) {
      assert.ok(
        content.includes(`/blog/${blog.slug}`),
        `BlogIndex.jsx must link to /blog/${blog.slug}`
      );
    }
  });

  it('Landing.jsx footer links all important guides with descriptive anchor text (fixes Discovered - not indexed)', () => {
    const landingPath = path.join(rootDir, 'client', 'src', 'pages', 'Landing.jsx');
    const content = fs.readFileSync(landingPath, 'utf-8');

    for (const blog of NEW_BLOGS) {
      assert.ok(
        content.includes(`/blog/${blog.slug}`),
        `Landing.jsx footer must link to /blog/${blog.slug}`
      );
    }
  });

  it('Server seoPrerender.js provides prerender data for search crawler view-source visibility', () => {
    const prerenderPath = path.join(rootDir, 'server', 'src', 'seoPrerender.js');
    assert.ok(fs.existsSync(prerenderPath), 'seoPrerender.js must exist');

    const content = fs.readFileSync(prerenderPath, 'utf-8');
    assert.ok(content.includes('PRERENDER_PAGES'), 'seoPrerender.js must export PRERENDER_PAGES');
    assert.ok(content.includes('injectPrerenderHtml'), 'seoPrerender.js must export injectPrerenderHtml');

    for (const blog of NEW_BLOGS) {
      assert.ok(
        content.includes(`/blog/${blog.slug}`),
        `seoPrerender.js must provide prerender content for /blog/${blog.slug}`
      );
    }
  });

  it('Free Tools and Free B2B Email Finder are registered, indexed in sitemaps, and linked internally', () => {
    // 1. Files exist
    const freeToolsPath = path.join(rootDir, 'client', 'src', 'pages', 'FreeTools.jsx');
    const freeFinderPath = path.join(rootDir, 'client', 'src', 'pages', 'FreeEmailFinder.jsx');
    assert.ok(fs.existsSync(freeToolsPath), 'FreeTools.jsx must exist');
    assert.ok(fs.existsSync(freeFinderPath), 'FreeEmailFinder.jsx must exist');

    const finderContent = fs.readFileSync(freeFinderPath, 'utf-8');
    assert.ok(finderContent.includes('SoftwareApplication'), 'FreeEmailFinder must declare SoftwareApplication schema');
    assert.ok(finderContent.includes('FAQPage'), 'FreeEmailFinder must declare FAQPage schema');
    assert.ok(finderContent.includes('/finder/public-search'), 'FreeEmailFinder must call public search endpoint');

    // 2. Sitemaps include URLs
    const sitemapXml = fs.readFileSync(path.join(rootDir, 'client', 'public', 'sitemap.xml'), 'utf-8');
    assert.ok(sitemapXml.includes('<loc>https://automindzdigitallabs.online/free-tools</loc>'), 'sitemap.xml must include /free-tools');
    assert.ok(sitemapXml.includes('<loc>https://automindzdigitallabs.online/free-tools/email-finder</loc>'), 'sitemap.xml must include /free-tools/email-finder');

    const sitemapTxt = fs.readFileSync(path.join(rootDir, 'client', 'public', 'sitemap.txt'), 'utf-8');
    assert.ok(sitemapTxt.includes('https://automindzdigitallabs.online/free-tools/email-finder'), 'sitemap.txt must include /free-tools/email-finder');

    // 3. App.jsx registers routes
    const appContent = fs.readFileSync(path.join(rootDir, 'client', 'src', 'App.jsx'), 'utf-8');
    assert.ok(appContent.includes('/free-tools'), 'App.jsx must register /free-tools');
    assert.ok(appContent.includes('/free-tools/email-finder'), 'App.jsx must register /free-tools/email-finder');

    // 4. Landing.jsx links to Free Tools
    const landingContent = fs.readFileSync(path.join(rootDir, 'client', 'src', 'pages', 'Landing.jsx'), 'utf-8');
    assert.ok(landingContent.includes('/free-tools'), 'Landing.jsx must link to /free-tools');
    assert.ok(landingContent.includes('/free-tools/email-finder'), 'Landing.jsx must link to /free-tools/email-finder');
  });

  it('Every sitemap.xml URL has unique title/description, self-referencing canonical, and prerender HTML in seoPrerender.js', async () => {
    const sitemapXml = fs.readFileSync(path.join(rootDir, 'client', 'public', 'sitemap.xml'), 'utf-8');
    const locs = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
    assert.ok(locs.length >= 22, `Expected at least 22 sitemap URLs, got ${locs.length}`);

    const { PRERENDER_PAGES, injectPrerenderHtml, injectNoIndexHtml, injectNotFoundHtml, isPrivateOrAuthRoute } = await import('../../server/src/seoPrerender.js');
    const rawIndexHtml = fs.readFileSync(path.join(rootDir, 'client', 'index.html'), 'utf-8');

    const seenTitles = new Set();
    const seenDescriptions = new Set();

    for (const loc of locs) {
      const routePath = new URL(loc).pathname;
      const meta = PRERENDER_PAGES[routePath];
      assert.ok(meta, `Missing PRERENDER_PAGES entry for sitemap URL ${loc}`);
      assert.equal(meta.canonical, loc, `Canonical mismatch for ${routePath}`);
      assert.ok(meta.title && meta.title.length > 10 && meta.title.length <= 60, `Title out of range (11..60) for ${routePath}: [${meta.title?.length}] ${meta.title}`);
      assert.ok(meta.description && meta.description.length > 40 && meta.description.length <= 155, `Description out of range (41..155) for ${routePath}: [${meta.description?.length}] ${meta.description}`);
      assert.ok(!seenTitles.has(meta.title), `Duplicate title detected: ${meta.title}`);
      assert.ok(!seenDescriptions.has(meta.description), `Duplicate description detected: ${meta.description}`);
      seenTitles.add(meta.title);
      seenDescriptions.add(meta.description);

      const rendered = injectPrerenderHtml(rawIndexHtml, routePath);
      assert.ok(!/<div\s+id=["']root["']>\s*<\/div>/i.test(rendered), `Prerendered HTML must not leave #root empty for ${routePath}`);
      assert.ok(rendered.includes(`<link rel="canonical" href="${loc}" />`), `Rendered HTML must have self-referencing canonical for ${routePath}`);
      assert.ok(rendered.includes(`content="index, follow`), `Rendered HTML must keep index, follow for ${routePath}`);

      if (meta.type === 'article') {
        assert.ok(rendered.includes('property="article:published_time"'), `Article ${routePath} must emit article:published_time meta`);
        assert.ok(rendered.includes('property="article:modified_time"'), `Article ${routePath} must emit article:modified_time meta`);
        assert.ok(/<time\s+datetime=/i.test(rendered), `Article ${routePath} must contain semantic <time datetime> in prerenderHtml`);
        assert.ok(!rendered.includes('2027-01-15'), `Article ${routePath} must not contain future datePublished/dateModified`);
      }

      if (routePath === '/') {
        assert.ok(rendered.includes('"@type":"Organization"') || rendered.includes('"@type": "Organization"'), 'Homepage must include Organization schema');
        assert.ok(rendered.includes('foundingDate'), 'Organization schema must include complete details');
      }
    }

    // Verify noindex and 404 injection remove homepage canonical and inject noindex
    for (const privRoute of ['/login', '/register', '/dashboard', '/admin', '/verify/abc']) {
      assert.ok(isPrivateOrAuthRoute(privRoute), `${privRoute} must be detected as private/auth route`);
      const noIndexHtml = injectNoIndexHtml(rawIndexHtml, privRoute);
      assert.ok(noIndexHtml.includes('content="noindex, nofollow"'), `${privRoute} must include noindex, nofollow`);
      assert.ok(!noIndexHtml.includes('rel="canonical"'), `${privRoute} must not declare canonical pointing to homepage`);
    }

    const notFoundHtml = injectNotFoundHtml(rawIndexHtml, '/nonexistent-xyz');
    assert.ok(notFoundHtml.includes('content="noindex, nofollow"'), '404 HTML must include noindex, nofollow');
    assert.ok(!notFoundHtml.includes('rel="canonical"'), '404 HTML must not declare canonical pointing to homepage');
    assert.ok(notFoundHtml.includes('404'), '404 HTML must indicate 404 Page Not Found');
  });

  it('Public pages have zero missing local image references and zero links to auth-gated routes', () => {
    const publicDir = path.join(rootDir, 'client', 'public');
    const pagesDir = path.join(rootDir, 'client', 'src', 'pages');
    const publicAssets = new Set();
    const walk = (dir, base = '') => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const rel = `${base}/${entry.name}`;
        if (entry.isDirectory()) walk(path.join(dir, entry.name), rel);
        else publicAssets.add(rel);
      }
    };
    walk(publicDir);

    const filesToCheck = [
      path.join(rootDir, 'client', 'index.html'),
      ...fs.readdirSync(pagesDir)
        .filter(f => f.startsWith('Blog') || f.startsWith('Free') || f === 'Landing.jsx' || f === 'PrivacyPolicy.jsx' || f === 'Terms.jsx')
        .map(f => path.join(pagesDir, f))
    ];

    for (const filePath of filesToCheck) {
      const content = fs.readFileSync(filePath, 'utf-8');
      for (const m of content.matchAll(/(?:src|image)=["'](\/[^"']+)["']|"url":\s*["']https:\/\/automindzdigitallabs\.online(\/[^"']+)["']/g)) {
        const asset = m[1] || m[2];
        if (asset && /\.(png|jpe?g|svg|webp|ico)$/i.test(asset)) {
          assert.ok(publicAssets.has(asset), `Missing public asset ${asset} referenced in ${path.basename(filePath)}`);
        }
      }
      if (!filePath.endsWith('index.html')) {
        for (const forbidden of ['to="/finder"', 'to="/accounts"', 'to="/campaigns"', 'to="/templates"', 'to="/email-finder"']) {
          assert.ok(!content.includes(forbidden), `Public page ${path.basename(filePath)} must not link to ${forbidden}`);
        }
      }
    }
  });
});

