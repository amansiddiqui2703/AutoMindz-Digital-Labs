/**
 * SEO Prerender Data & Server-Side Metadata Injector
 * Provides semantic HTML, accurate canonical/OG/Twitter/JSON-LD meta tags,
 * and noindex/404 handling for search engines (Googlebot, Bingbot, etc.)
 * so raw HTTP HTML responses match the hydrated React SPA 1:1.
 */

const SITE_ORIGIN = 'https://automindzdigitallabs.online';
const DEFAULT_IMAGE = `${SITE_ORIGIN}/og-image.jpg`;

const ORGANIZATION_SCHEMA = {
  '@type': 'Organization',
  '@id': `${SITE_ORIGIN}/#organization`,
  name: 'AutoMindz Digital Labs',
  alternateName: 'AutoMindz',
  url: SITE_ORIGIN,
  description: 'AI-powered B2B cold email outreach, multi-inbox Gmail rotation, automated follow-up sequences, and live website email finder platform.',
  foundingDate: '2024',
  email: 'automindzdigitallabs@gmail.com',
  logo: {
    '@type': 'ImageObject',
    url: DEFAULT_IMAGE,
    width: 1200,
    height: 630
  },
  contactPoint: {
    '@type': 'ContactPoint',
    contactType: 'customer support',
    email: 'automindzdigitallabs@gmail.com',
    availableLanguage: ['English']
  }
};

function escapeHtmlAttr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function normalizeRoutePath(rawPath = '/') {
  const pathOnly = String(rawPath).split('?')[0].split('#')[0].replace(/\/{2,}/g, '/');
  if (!pathOnly || pathOnly === '/') return '/';
  return pathOnly.replace(/\/+$/, '') || '/';
}

function buildPrerenderShell(contentHtml) {
  return `
    <div style="max-width: 1100px; margin: 0 auto; padding: 1.5rem 1rem; font-family: Inter, system-ui, sans-serif; color: #0f172a;">
      <header style="display: flex; flex-wrap: wrap; gap: 1rem; justify-content: space-between; align-items: center; padding-bottom: 1rem; border-bottom: 1px solid #e2e8f0; margin-bottom: 2rem;">
        <a href="/" style="font-weight: 800; font-size: 1.125rem; color: #0f172a; text-decoration: none;">AutoMindz Digital Labs</a>
        <nav aria-label="Primary Navigation" style="display: flex; flex-wrap: wrap; gap: 1rem; font-size: 0.9rem;">
          <a href="/">Home</a>
          <a href="/free-tools">Free Tools</a>
          <a href="/free-tools/email-finder">Free Email Finder</a>
          <a href="/blog">Blog</a>
          <a href="/blog/top-link-building-agencies">Top Agencies 2027</a>
        </nav>
      </header>
      ${contentHtml}
      <footer style="margin-top: 3rem; padding-top: 1.5rem; border-top: 1px solid #e2e8f0; font-size: 0.85rem; color: #475569;">
        <p>AutoMindz Digital Labs — AI Cold Email Outreach, Multi-Inbox Rotation &amp; B2B Lead Generation.</p>
        <nav aria-label="Footer Navigation" style="display: flex; flex-wrap: wrap; gap: 1rem; margin-top: 0.5rem;">
          <a href="/">Home</a>
          <a href="/free-tools">Free Tools</a>
          <a href="/free-tools/email-finder">Free B2B Email Finder</a>
          <a href="/blog">Blog</a>
          <a href="/privacy-policy">Privacy Policy</a>
          <a href="/terms">Terms of Service</a>
        </nav>
      </footer>
    </div>
  `;
}

function buildArticleSchema({ url, headline, description, image, datePublished, dateModified, authorName = 'AutoMindz Editorial Team' }) {
  return {
    '@type': 'Article',
    headline,
    description,
    image: image || DEFAULT_IMAGE,
    author: { '@type': 'Organization', name: authorName, url: SITE_ORIGIN },
    publisher: {
      '@type': 'Organization',
      '@id': `${SITE_ORIGIN}/#organization`,
      name: 'AutoMindz Digital Labs',
      url: SITE_ORIGIN,
      logo: { '@type': 'ImageObject', url: DEFAULT_IMAGE, width: 1200, height: 630 }
    },
    datePublished,
    dateModified,
    mainEntityOfPage: url
  };
}

function buildArticleDocumentSchema(articleProps) {
  return {
    '@context': 'https://schema.org',
    ...buildArticleSchema(articleProps)
  };
}

const ALL_BLOG_LINKS = [
  { href: '/blog/how-to-write-cold-emails-that-get-replies', title: 'How to Write Cold Emails That Get Replies: 5 Proven Frameworks', summary: 'Master 5 psychological frameworks, subject line formulas, and templates that double B2B response rates.' },
  { href: '/blog/ai-cold-email-outreach-complete-guide', title: 'AI Cold Email Outreach: The Complete 2027 Playbook', summary: 'How generative AI conducts prospect research, crafts dynamic icebreakers, and scales multi-inbox campaigns safely.' },
  { href: '/blog/cold-email-deliverability-checklist', title: 'Cold Email Deliverability Checklist: 15-Point Primary Inbox Audit', summary: 'Configure SPF, DKIM, DMARC, secondary domain isolation, and automated warmup for 99% inbox placement.' },
  { href: '/blog/best-cold-email-tools-for-startups', title: 'Best Cold Email Tools for Startups: 2027 Review & Pricing', summary: 'Unfiltered comparison of AutoMindz, Instantly, Smartlead, Lemlist, and Apollo for startups and agencies.' },
  { href: '/blog/cold-email-vs-linkedin-outreach', title: 'Cold Email vs LinkedIn Outreach: Which Wins in 2027?', summary: 'Compare reply rates, acquisition costs, weekly limits, ban risks, and the 4-step hybrid omnichannel playbook.' },
  { href: '/blog/top-link-building-agencies', title: 'Top 10 Link Building Agencies (2027 Review & Pricing)', summary: 'Detailed review of white-hat link building companies, digital PR services, pricing models, and in-house automation.' },
  { href: '/blog/guest-posting-and-content-writing-firms', title: 'Top 8 Firms Combining Guest Posting & Content Writing Excellence', summary: 'Comparison of top guest posting firms combining high-DA outreach, editorial writing, and zero-PBN standards.' },
  { href: '/blog/buzzstream-alternative-cold-outreach-link-building', title: 'Best BuzzStream Alternative for Link Building & Outreach CRM', summary: 'Compare multi-inbox sender rotation, AI personalization, and workspace pricing between BuzzStream and AutoMindz.' },
  { href: '/blog/brevo-alternative-cold-email-outreach', title: 'Brevo Alternative for B2B Cold Email Outreach', summary: 'Why opt-in ESPs like Brevo suspend cold outreach accounts and why dedicated multi-inbox infrastructure wins.' },
  { href: '/blog/how-to-find-business-emails-from-website', title: 'How to Find Business Emails From Any Website for Free', summary: 'Step-by-step blueprint using live web crawling, Google dorks, and MX verification to find verified contacts.' },
  { href: '/blog/ai-cold-email-outreach-strategy', title: 'AI Cold Email Outreach: How to 5x Your B2B Reply Rates', summary: 'Deploy Google Gemini prompts and behavioral enrichment to transform generic mail-merge into high-reply outreach.' },
  { href: '/blog/multi-inbox-cold-email-rotation', title: 'Multi-Inbox Cold Email Rotation: Scale Without Spam Filters', summary: 'Horizontally scale outbound volume across multiple warmed Google Workspace mailboxes without burning domains.' },
  { href: '/blog/best-free-cold-email-software', title: 'Best Free Cold Email Software: AutoMindz vs Instantly vs Lemlist', summary: 'Compare free tiers, AI personalization, built-in scrapers, and multi-inbox support with zero credit card.' },
  { href: '/blog/deliverability-hacks', title: '12 Deliverability Hacks to Bypass Gmail Spam Filters', summary: 'Master SPF/DKIM/DMARC alignment, randomized sending jitter, plain-text formatting, and bounce control.' },
  { href: '/blog/solve-b2b-sales-droughts', title: 'How to Solve B2B Sales Droughts with Automated Cold Outreach', summary: 'Build a predictable B2B outbound pipeline using TAM extraction, PAS copywriting, and multi-inbox sequences.' },
  { href: '/blog/escaping-spam-folder', title: 'Escaping the Spam Folder: The Technical Guide to Domain Reputation', summary: 'Follow the 14-day emergency quarantine protocol to diagnose spam penalties and restore primary inbox placement.' }
];

export const PRERENDER_PAGES = {
  '/': {
    title: 'AutoMindz — AI Cold Email & Deliverability Platform',
    description: 'Scale B2B cold outreach with multi-inbox Gmail rotation, Gemini AI personalization, free website email finder, and automated follow-ups.',
    canonical: `${SITE_ORIGIN}/`,
    type: 'website',
    image: DEFAULT_IMAGE,
    prerenderHtml: buildPrerenderShell(`
      <main>
        <section>
          <h1>High-Deliverability Cold Email. Engineered for Predictable Revenue.</h1>
          <p>Rotate multiple Google Workspace &amp; Gmail inboxes automatically. Scrape verified B2B decision-maker emails, personalize at scale with Gemini AI, and pause sequences the instant a prospect responds.</p>
        </section>
        <section id="features">
          <h2>Core Outbound Infrastructure Capabilities</h2>
          <ul>
            <li><strong>Multi-Inbox Rotation:</strong> Distribute send volume evenly across multiple Google Workspace and Gmail inboxes to protect domain reputation and maximize deliverability.</li>
            <li><strong>Gemini AI Personalization:</strong> Generate high-converting personalized pitches, context-aware icebreakers, and subject lines tailored to each prospect company and role.</li>
            <li><strong>Smart Sequence Auto-Stop:</strong> Automate multi-step follow-ups that instantly cease the exact millisecond a prospect replies to any thread.</li>
            <li><strong>B2B Website Email Finder:</strong> Crawl target corporate domains to discover direct decision-maker email addresses with integrated MX/SMTP validity checking.</li>
            <li><strong>Inbox Deliverability Suite:</strong> Comprehensive SPF, DKIM, and DMARC alignment monitoring with randomized sending jitter.</li>
            <li><strong>Integrated Outreach CRM:</strong> Manage prospect pipelines, communication history, and team accounts without duplicate prospecting.</li>
          </ul>
        </section>
        <section id="pricing">
          <h2>Transparent Plans for Every Scale</h2>
          <ul>
            <li><strong>Free Forever ($0/month):</strong> 50 emails/day, 200 active contacts, 1 connected Gmail/Workspace inbox, outreach CRM, and spam score analysis.</li>
            <li><strong>Starter ($37/month):</strong> 200 emails/day, 2,000 active contacts, 2 Gmail inboxes, Gemini AI personalization, 2-step follow-up sequences.</li>
            <li><strong>Growth ($74/month):</strong> 1,000 emails/day, 10,000 active contacts, 5 Gmail inboxes, horizontal multi-inbox rotation, 5-step sequences, deep email finder.</li>
            <li><strong>Scale Pro ($124/month):</strong> 5,000 emails/day, 50,000 active contacts, 15 Gmail inboxes, multi-domain pooling, unlimited sequence steps.</li>
          </ul>
        </section>
        <section>
          <h2>Free Tools &amp; Outbound Playbooks</h2>
          <ul>
            <li><a href="/free-tools">Free B2B Outreach &amp; Lead Generation Tools Hub</a></li>
            <li><a href="/free-tools/email-finder">Free B2B Email Finder — Extract Business Emails from Websites</a></li>
            <li><a href="/blog">AutoMindz Cold Email &amp; Outreach Blog</a></li>
            ${ALL_BLOG_LINKS.map((b) => `<li><a href="${b.href}">${b.title}</a></li>`).join('\n            ')}
          </ul>
        </section>
      </main>
    `)
  },
  '/blog': {
    title: 'Cold Email & Lead Generation Blog | AutoMindz',
    description: 'Actionable guides on B2B cold email outreach, link building agencies, BuzzStream & Brevo alternatives, multi-inbox rotation, and deliverability.',
    canonical: `${SITE_ORIGIN}/blog`,
    type: 'website',
    image: DEFAULT_IMAGE,
    schema: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'AutoMindz Blog',
      url: `${SITE_ORIGIN}/blog`,
      description: 'Actionable guides on B2B cold email outreach, link building agencies, BuzzStream & Brevo alternatives, multi-inbox rotation, and deliverability.',
      publisher: ORGANIZATION_SCHEMA
    },
    prerenderHtml: buildPrerenderShell(`
      <main>
        <section>
          <h1>Cold Email &amp; Outreach Growth Guides</h1>
          <p>Actionable blueprints on deliverability, finding the best link building agency, BuzzStream &amp; Brevo alternatives, AI personalization, and B2B sales automation.</p>
        </section>
        <section>
          <h2>All Published Outbound Guides &amp; Reviews</h2>
          ${ALL_BLOG_LINKS.map((b) => `
          <article style="margin-bottom: 1.25rem;">
            <h3><a href="${b.href}">${b.title}</a></h3>
            <p>${b.summary}</p>
          </article>`).join('')}
        </section>
      </main>
    `)
  },
  '/free-tools': {
    title: 'Free B2B Outreach & Email Tools | AutoMindz',
    description: 'Explore 100% free B2B outreach tools by AutoMindz. Extract verified emails from websites, audit deliverability, and scale cold campaigns.',
    canonical: `${SITE_ORIGIN}/free-tools`,
    type: 'website',
    image: DEFAULT_IMAGE,
    schema: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'AutoMindz Free B2B Outreach Tools Hub',
      url: `${SITE_ORIGIN}/free-tools`,
      description: 'Explore 100% free B2B outreach tools by AutoMindz. Extract verified emails from websites, audit deliverability, and scale cold campaigns.',
      provider: ORGANIZATION_SCHEMA
    },
    prerenderHtml: buildPrerenderShell(`
      <main>
        <section>
          <h1>Free Outbound Marketing &amp; B2B Lead Generation Tools</h1>
          <p>Discover verified decision-maker emails, audit cold email deliverability, and optimize conversion rates. Free forever with zero sign-in required.</p>
        </section>
        <section>
          <h2>Available Free Outbound Tools</h2>
          <ul>
            <li><a href="/free-tools/email-finder"><strong>Free B2B Email Finder:</strong> Autonomous live website crawler to extract verified corporate emails, phone numbers, and social profiles directly from company websites.</a></li>
            <li><a href="/blog/how-to-write-cold-emails-that-get-replies"><strong>AI Cold Email Subject Line Scorer &amp; Playbook:</strong> Analyze subject lines against spam triggers and psychological curiosity frameworks.</a></li>
            <li><a href="/blog/cold-email-deliverability-checklist"><strong>Email Deliverability &amp; DNS Auditor:</strong> Step-by-step SPF, DKIM, DMARC, and custom tracking domain configuration checklist.</a></li>
            <li><a href="/blog/multi-inbox-cold-email-rotation"><strong>Multi-Inbox Sending Capacity Guide:</strong> Calculate secondary Google Workspace mailboxes needed to hit 1,000+ cold emails per day safely.</a></li>
          </ul>
        </section>
      </main>
    `)
  },
  '/free-tools/email-finder': {
    title: 'Free B2B Email Finder (100 Sites) | AutoMindz',
    description: 'Paste up to 100 company websites to crawl each site one-by-one and extract MX-verified business emails, phone numbers, and social profiles.',
    canonical: `${SITE_ORIGIN}/free-tools/email-finder`,
    type: 'website',
    image: DEFAULT_IMAGE,
    schema: {
      '@context': 'https://schema.org',
      '@graph': [
        ORGANIZATION_SCHEMA,
        {
          '@type': 'SoftwareApplication',
          name: 'AutoMindz Free B2B Email Finder',
          applicationCategory: 'BusinessApplication',
          operatingSystem: 'Web',
          url: `${SITE_ORIGIN}/free-tools/email-finder`,
          description: 'Free bulk B2B Email Finder to paste up to 100 websites, visit each site one-by-one, and extract MX-verified business emails, phone numbers, and social profiles.',
          offers: {
            '@type': 'Offer',
            price: '0',
            priceCurrency: 'USD',
            availability: 'https://schema.org/OnlineOnly',
            url: `${SITE_ORIGIN}/free-tools/email-finder`
          },
          publisher: { '@id': `${SITE_ORIGIN}/#organization` }
        }
      ]
    },
    prerenderHtml: buildPrerenderShell(`
      <main>
        <section>
          <h1>Free B2B Email Finder — Extract Verified Emails from Up to 100 Websites</h1>
          <p>Paste up to 100 company domains or website URLs to visit each site one-by-one and extract MX-verified business emails, phone numbers, and social profiles in seconds without paying for expensive credits or stale databases.</p>
        </section>
        <section>
          <h2>How Autonomous Website Crawling Works</h2>
          <p>Our autonomous web crawling engine navigates key discovery paths including /contact, /about, /team, and /editorial. It decrypts Cloudflare XOR email tokens and extracts verified corporate contacts directly published by the company.</p>
        </section>
        <section>
          <h2>Live Website Scraping vs. Stale Databases</h2>
          <p>Static B2B databases suffer 30%+ annual decay as employees change jobs. Live website crawling guarantees fresh, working contact details with near-zero bounce rates and 1-click CSV export.</p>
        </section>
        <section>
          <h2>Related Guides</h2>
          <ul>
            <li><a href="/blog/how-to-find-business-emails-from-website">How to Find Business Emails From Website (Guide)</a></li>
            <li><a href="/blog/cold-email-deliverability-checklist">Cold Email Deliverability Checklist</a></li>
            <li><a href="/blog/how-to-write-cold-emails-that-get-replies">How to Write Cold Emails That Get Replies</a></li>
          </ul>
        </section>
      </main>
    `)
  },
  '/blog/how-to-write-cold-emails-that-get-replies': {
    title: 'How to Write Cold Emails That Get Replies | AutoMindz',
    description: 'Master B2B cold emails with proven 3-word subject lines, the PAS framework, high-reply templates, and automated follow-up sequences for 2026.',
    canonical: `${SITE_ORIGIN}/blog/how-to-write-cold-emails-that-get-replies`,
    type: 'article',
    image: `${SITE_ORIGIN}/blog/how-to-write-cold-emails-replies.svg`,
    schema: buildArticleDocumentSchema({
      url: `${SITE_ORIGIN}/blog/how-to-write-cold-emails-that-get-replies`,
      headline: 'How to Write Cold Emails That Get Replies: The Complete Playbook',
      description: 'Master B2B cold emails with proven 3-word subject lines, the PAS framework, high-reply templates, and automated follow-up sequences for 2026.',
      image: `${SITE_ORIGIN}/blog/how-to-write-cold-emails-replies.svg`,
      datePublished: '2026-11-28T09:00:00+00:00',
      dateModified: '2026-12-10T00:00:00+00:00',
      authorName: 'AutoMindz Editorial Board'
    }),
    prerenderHtml: buildPrerenderShell(`
      <article>
        <header>
          <h1>How to Write Cold Emails That Get Replies: 5 Proven Frameworks</h1>
          <p><time datetime="2026-12-10">Updated December 10, 2026</time> — Master 5 psychological frameworks, high-converting subject line formulas, and word-for-word templates that double B2B response rates.</p>
        </header>
        <section>
          <h2>The 5 High-Converting Cold Email Frameworks</h2>
          <h3>1. Problem-Agitate-Solve (PAS)</h3>
          <p>The PAS framework identifies an acute workflow bottleneck, highlights the cost of inaction, and offers a low-friction solution.</p>
          <h3>2. Before-After-Bridge (BAB)</h3>
          <p>Describes the prospect's current friction, paints a vision of their desired outcome, and positions your solution as the bridge.</p>
          <h3>3. Attention-Interest-Desire-Action (AIDA)</h3>
          <p>A classic direct-response formula adapted for concise 75-word B2B sales touchpoints.</p>
          <h3>4. Star-Story-Solution</h3>
          <p>Highlights a relatable peer company facing the exact same challenge and reveals the specific outcome achieved.</p>
          <h3>5. The Permissionless Audit</h3>
          <p>Provides upfront actionable value—such as a 2-minute video audit or benchmark review—before asking for a sales call.</p>
        </section>
        <section>
          <h2>Subject Line Principles &amp; 4-Step Follow-Up Cadence</h2>
          <p>Use lower-case phrasing, 2 to 4 words, and peer-to-peer syntax, paired with 3 to 4 threaded follow-ups spaced 3 to 5 days apart.</p>
          <ul>
            <li><a href="/blog/ai-cold-email-outreach-strategy">AI Cold Email Strategy &amp; Prompts</a></li>
            <li><a href="/blog/multi-inbox-cold-email-rotation">Multi-Inbox Rotation Guide</a></li>
            <li><a href="/blog/how-to-find-business-emails-from-website">B2B Website Email Finder Guide</a></li>
          </ul>
        </section>
      </article>
    `)
  },
  '/blog/ai-cold-email-outreach-complete-guide': {
    title: 'AI Cold Email Outreach: Strategy Guide | AutoMindz',
    description: 'Discover how AI cold email outreach transforms B2B prospecting. Learn Gemini prompt engineering, icebreakers, and multi-inbox sequence automation.',
    canonical: `${SITE_ORIGIN}/blog/ai-cold-email-outreach-complete-guide`,
    type: 'article',
    image: `${SITE_ORIGIN}/blog/ai-cold-email-outreach-guide.svg`,
    schema: buildArticleDocumentSchema({
      url: `${SITE_ORIGIN}/blog/ai-cold-email-outreach-complete-guide`,
      headline: 'AI Cold Email Outreach: The Complete Strategy Guide',
      description: 'Discover how AI cold email outreach transforms B2B prospecting. Learn Gemini prompt engineering, icebreakers, and multi-inbox sequence automation.',
      image: `${SITE_ORIGIN}/blog/ai-cold-email-outreach-guide.svg`,
      datePublished: '2026-11-28T09:00:00+00:00',
      dateModified: '2026-12-10T00:00:00+00:00',
      authorName: 'AutoMindz Editorial Board'
    }),
    prerenderHtml: buildPrerenderShell(`
      <article>
        <header>
          <h1>AI Cold Email Outreach: The Complete Strategy Guide</h1>
          <p><time datetime="2026-12-10">Updated December 10, 2026</time> — How artificial intelligence conducts prospect research, crafts dynamic icebreakers, and scales multi-inbox campaigns safely without landing in spam.</p>
        </header>
        <section>
          <h2>The Evolution of Cold Outbound: From Spam to Contextual Intelligence</h2>
          <p>Traditional mass mail-merge replaces basic tags like first_name. Modern AI outreach analyzes target company websites, recent press releases, and hiring milestones to craft unique, contextual observations.</p>
          <h2>The 4-Pillar AI Outbound Architecture</h2>
          <ol>
            <li>Data Ingestion &amp; Live Website Scraping</li>
            <li>Contextual Prompt Engineering via Google Gemini</li>
            <li>Dynamic Variation Clustering to Prevent Content Fingerprinting</li>
            <li>Multi-Inbox Dispatch with Randomized Jitter Delays &amp; Auto-Stop Reply Sync</li>
          </ol>
          <ul>
            <li><a href="/blog/how-to-write-cold-emails-that-get-replies">How to Write Cold Emails That Get Replies</a></li>
            <li><a href="/blog/cold-email-deliverability-checklist">Cold Email Deliverability Checklist</a></li>
          </ul>
        </section>
      </article>
    `)
  },
  '/blog/cold-email-deliverability-checklist': {
    title: 'Cold Email Deliverability Checklist | AutoMindz',
    description: 'Technical cold email deliverability checklist. Configure SPF, DKIM, DMARC, warm up Google Workspace inboxes, and keep spam rates under 0.1%.',
    canonical: `${SITE_ORIGIN}/blog/cold-email-deliverability-checklist`,
    type: 'article',
    image: `${SITE_ORIGIN}/blog/cold-email-deliverability-checklist.svg`,
    schema: buildArticleDocumentSchema({
      url: `${SITE_ORIGIN}/blog/cold-email-deliverability-checklist`,
      headline: 'Cold Email Deliverability Checklist: Escape the Spam Folder',
      description: 'Technical cold email deliverability checklist. Configure SPF, DKIM, DMARC, warm up Google Workspace inboxes, and keep spam rates under 0.1%.',
      image: `${SITE_ORIGIN}/blog/cold-email-deliverability-checklist.svg`,
      datePublished: '2026-11-28T09:00:00+00:00',
      dateModified: '2026-12-10T00:00:00+00:00',
      authorName: 'AutoMindz Technical Deliverability Board'
    }),
    prerenderHtml: buildPrerenderShell(`
      <article>
        <header>
          <h1>Cold Email Deliverability Checklist: Escape the Spam Folder</h1>
          <p><time datetime="2026-12-10">Updated December 10, 2026</time> — Step-by-step checklist to configure SPF, DKIM, DMARC, secondary domain isolation, and automated warmup for 99% primary inbox placement.</p>
        </header>
        <section>
          <h2>Phase 1: Domain &amp; DNS Authentication Architecture</h2>
          <ul>
            <li>SPF Record under 10 DNS lookups</li>
            <li>DKIM with 2048-bit cryptographic signature</li>
            <li>DMARC policy enforcement (p=quarantine or p=reject)</li>
            <li>Custom Tracking Domain (CNAME isolation)</li>
          </ul>
          <h2>Phase 2: Mailbox Preparation &amp; Blacklist Defense</h2>
          <p>Execute a 21-day gradual warmup schedule starting at 5 emails/day, cap daily volume at 35-45 emails per mailbox, and monitor Google Postmaster Tools and Microsoft SNDS.</p>
          <ul>
            <li><a href="/blog/escaping-spam-folder">Escaping the Spam Folder</a></li>
            <li><a href="/blog/multi-inbox-cold-email-rotation">Multi-Inbox Rotation Guide</a></li>
          </ul>
        </section>
      </article>
    `)
  },
  '/blog/best-cold-email-tools-for-startups': {
    title: 'Best Cold Email Tools for Startups | AutoMindz',
    description: 'Compare the best cold email software for startups in 2026–2027. Review multi-inbox rotation, B2B email finders, deliverability, and pricing.',
    canonical: `${SITE_ORIGIN}/blog/best-cold-email-tools-for-startups`,
    type: 'article',
    image: `${SITE_ORIGIN}/blog/best-cold-email-tools-startups.svg`,
    schema: buildArticleDocumentSchema({
      url: `${SITE_ORIGIN}/blog/best-cold-email-tools-for-startups`,
      headline: 'Best Cold Email Tools for Startups: Features, Deliverability & Pricing',
      description: 'Compare the best cold email software for startups in 2026–2027. Review multi-inbox rotation, B2B email finders, deliverability, and pricing.',
      image: `${SITE_ORIGIN}/blog/best-cold-email-tools-startups.svg`,
      datePublished: '2026-11-28T09:00:00+00:00',
      dateModified: '2026-12-10T00:00:00+00:00',
      authorName: 'AutoMindz Editorial Board'
    }),
    prerenderHtml: buildPrerenderShell(`
      <article>
        <header>
          <h1>Best Cold Email Tools for Startups: In-Depth Review</h1>
          <p><time datetime="2026-12-10">Updated December 10, 2026</time> — Unfiltered comparison of AutoMindz, Instantly, Smartlead, and Lemlist for seed-stage startups, lean marketing teams, and growth agencies.</p>
        </header>
        <section>
          <h2>Top Outbound Tools Evaluated</h2>
          <ol>
            <li><strong>AutoMindz Digital Labs:</strong> Free Forever tier (50 sends/day), multi-inbox rotation, Gemini AI writing, and built-in B2B website email scraper.</li>
            <li><strong>Instantly.ai:</strong> High-volume campaign management with separate lead database credit add-ons.</li>
            <li><strong>Smartlead.ai:</strong> Multi-client agency portal and API-first architecture requiring external data scrapers.</li>
            <li><strong>Lemlist:</strong> Multichannel LinkedIn workflows and image personalization billed per user seat.</li>
          </ol>
          <ul>
            <li><a href="/blog/best-free-cold-email-software">Best Free Cold Email Software</a></li>
            <li><a href="/blog/buzzstream-alternative-cold-outreach-link-building">BuzzStream Alternative Guide</a></li>
          </ul>
        </section>
      </article>
    `)
  },
  '/blog/cold-email-vs-linkedin-outreach': {
    title: 'Cold Email vs LinkedIn Outreach (2026) | AutoMindz',
    description: 'Compare Cold Email vs LinkedIn Outreach for B2B pipeline growth. Review reply rates, costs, weekly limits, and multi-channel B2B playbooks.',
    canonical: `${SITE_ORIGIN}/blog/cold-email-vs-linkedin-outreach`,
    type: 'article',
    image: `${SITE_ORIGIN}/blog/cold-email-vs-linkedin-outreach.svg`,
    schema: buildArticleDocumentSchema({
      url: `${SITE_ORIGIN}/blog/cold-email-vs-linkedin-outreach`,
      headline: 'Cold Email vs LinkedIn Outreach: Which Wins for B2B?',
      description: 'Compare Cold Email vs LinkedIn Outreach for B2B pipeline growth. Review reply rates, costs, weekly limits, and multi-channel B2B playbooks.',
      image: `${SITE_ORIGIN}/blog/cold-email-vs-linkedin-outreach.svg`,
      datePublished: '2026-11-28T00:00:00+00:00',
      dateModified: '2026-12-10T00:00:00+00:00',
      authorName: 'AutoMindz Digital Labs'
    }),
    prerenderHtml: buildPrerenderShell(`
      <article>
        <header>
          <h1>Cold Email vs LinkedIn Outreach: Which Wins in 2026–2027?</h1>
          <p><time datetime="2026-12-10">Updated December 10, 2026</time> — An unfiltered comparison of reply rates, acquisition costs, account risks, and the omnichannel playbook that beats both single channels.</p>
        </header>
        <section>
          <h2>Channel Comparison Breakdown</h2>
          <p>Cold Email provides superior scalability and cost efficiency ($37-$74/mo for thousands of contacts across secondary domains), while LinkedIn provides social proof at lower volume (capped at 100-200 connection requests per week).</p>
          <h2>The 4-Step Omnichannel Playbook</h2>
          <p>Day 1: LinkedIn profile view and connection request. Day 3: Hyper-personalized cold email referencing the connection. Day 7: LinkedIn follow-up. Day 10: Value-first follow-up email.</p>
          <ul>
            <li><a href="/blog/how-to-write-cold-emails-that-get-replies">How to Write Cold Emails That Get Replies</a></li>
            <li><a href="/blog/ai-cold-email-outreach-complete-guide">AI Cold Email Outreach: The Complete Guide</a></li>
          </ul>
        </section>
      </article>
    `)
  },
  '/blog/top-link-building-agencies': {
    title: 'Top 10 Link Building Agencies (2026–2027) | AutoMindz',
    description: 'Compare the top 10 white-hat link building agencies, pricing per link, DR benchmarks, global digital PR alternatives, and in-house automation.',
    canonical: `${SITE_ORIGIN}/blog/top-link-building-agencies`,
    type: 'article',
    image: `${SITE_ORIGIN}/blog/top-link-building-agencies-india.svg`,
    schema: {
      '@context': 'https://schema.org',
      '@graph': [
        buildArticleSchema({
          url: `${SITE_ORIGIN}/blog/top-link-building-agencies`,
          headline: 'Top 10 Link Building Agencies (2026–2027 Review & Pricing)',
          description: 'Compare the top 10 white-hat link building agencies, pricing per link, DR benchmarks, global digital PR alternatives, and in-house automation.',
          image: `${SITE_ORIGIN}/blog/top-link-building-agencies-india.svg`,
          datePublished: '2026-10-15T09:00:00+00:00',
          dateModified: '2026-12-10T00:00:00+00:00',
          authorName: 'AutoMindz Technical SEO & Outreach Research Team'
        }),
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
            { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_ORIGIN}/blog` },
            { '@type': 'ListItem', position: 3, name: 'Top 10 Link Building Agencies', item: `${SITE_ORIGIN}/blog/top-link-building-agencies` }
          ]
        },
        {
          '@type': 'ItemList',
          name: 'Top 10 Link Building Agencies (2026–2027)',
          description: 'Ranked benchmark of the best link building agency options, white-hat SEO link services, pricing, and digital PR agencies.',
          numberOfItems: 10,
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'PageTraffic', url: `${SITE_ORIGIN}/blog/top-link-building-agencies#agency-1` },
            { '@type': 'ListItem', position: 2, name: 'ThatWare LLP', url: `${SITE_ORIGIN}/blog/top-link-building-agencies#agency-2` },
            { '@type': 'ListItem', position: 3, name: 'Techmagnate', url: `${SITE_ORIGIN}/blog/top-link-building-agencies#agency-3` },
            { '@type': 'ListItem', position: 4, name: 'EZ Rankings', url: `${SITE_ORIGIN}/blog/top-link-building-agencies#agency-4` },
            { '@type': 'ListItem', position: 5, name: 'SEOValley Solutions', url: `${SITE_ORIGIN}/blog/top-link-building-agencies#agency-5` },
            { '@type': 'ListItem', position: 6, name: 'Uplers', url: `${SITE_ORIGIN}/blog/top-link-building-agencies#agency-6` },
            { '@type': 'ListItem', position: 7, name: 'ResultFirst', url: `${SITE_ORIGIN}/blog/top-link-building-agencies#agency-7` },
            { '@type': 'ListItem', position: 8, name: 'IndeedSEO', url: `${SITE_ORIGIN}/blog/top-link-building-agencies#agency-8` },
            { '@type': 'ListItem', position: 9, name: 'Mavens & Co.', url: `${SITE_ORIGIN}/blog/top-link-building-agencies#agency-9` },
            { '@type': 'ListItem', position: 10, name: 'AutoMindz Digital Labs', url: `${SITE_ORIGIN}/blog/top-link-building-agencies#agency-10` }
          ]
        },
        {
          '@type': 'FAQPage',
          mainEntity: [
            {
              '@type': 'Question',
              name: 'Which is the best link building agency in 2026–2027?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'For enterprise white-hat outreach and global delivery, PageTraffic and ThatWare lead our 2026–2027 audit. For Tier-1 digital PR, Techmagnate and Mavens & Co. (or US/UK agencies like uSERP for $5k+/mo budgets) excel. To eliminate retainers and automate outreach in-house, AutoMindz Digital Labs leads.'
              }
            },
            {
              '@type': 'Question',
              name: 'How much do top link building agencies charge per month in 2026–2027?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Agency retainers typically cost $1,500 to $10,000+/month, individual contextual placements run $180 to $650+, while in-house outreach automation via AutoMindz starts from $0 to $74/month.'
              }
            },
            {
              '@type': 'Question',
              name: 'How do white-hat link building services protect against Google SpamBrain penalties?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Reputable agencies rely exclusively on manual 1-to-1 email outreach to real editors on domains with verified organic search traffic (1,000+ monthly visits) and reject PBNs or link farms.'
              }
            },
            {
              '@type': 'Question',
              name: 'How long does it take for new backlinks to improve Google rankings?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Most SEO campaigns see initial ranking movement within 4 to 10 weeks after Google recrawls linking pages, with compounding gains over 3 to 6 months.'
              }
            }
          ]
        }
      ]
    },
    prerenderHtml: buildPrerenderShell(`
      <nav aria-label="Breadcrumb" style="font-size: 0.8rem; color: #64748b; margin-bottom: 1rem;">
        <a href="/">Home</a> &rsaquo; <a href="/blog">Blog</a> &rsaquo; <strong>Top 10 Link Building Agencies</strong>
      </nav>
      <article>
        <header>
          <h1>Top 10 Link Building Agencies (2026–2027): Pricing, DR Audits &amp; Best Link Building Agency Guide</h1>
          <p>An independent, data-backed audit comparing the top white-hat link building agencies, real monthly pricing, Domain Rating (DR) minimums, global digital PR alternatives, and when building outreach in-house beats hiring an agency. <time datetime="2026-12-10">Updated December 10, 2026</time>.</p>
          <img src="/blog/top-link-building-agencies-india.svg" alt="Top 10 Link Building Agencies (2026-2027) — Best Link Building Agency Pricing and DR Benchmark" width="800" height="450" style="max-width: 100%; height: auto; border-radius: 12px; margin-top: 1rem;" />
        </header>
        <section>
          <h2>Key Takeaway (2026–2027 Verdict)</h2>
          <p>The best link building agency prioritizes verified Google organic search traffic (1,000+ monthly visits), editorial pre-approval rights, and zero PBNs. PageTraffic, ThatWare LLP, and Techmagnate lead full-service outreach and semantic/digital PR (alongside US/UK enterprise PR shops such as uSERP and Siege Media for $5k+/mo retainers). For dedicated offshore teams, Uplers ranks #1. For businesses eliminating $1,500–$4,500/month agency markups, AutoMindz Digital Labs automates 100-site email finding and multi-inbox Gmail rotation from $0–$74/month.</p>
        </section>
        <section>
          <h2>Quick Comparison: Top 10 Link Building Agencies (2026–2027)</h2>
          <table>
            <thead>
              <tr>
                <th>Rank &amp; Agency</th>
                <th>Best For</th>
                <th>Avg. DR</th>
                <th>Starting Price</th>
                <th>Guarantee</th>
                <th>Rating</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>#1 PageTraffic</td><td>Enterprise SEO &amp; High-DA Editorial Placements</td><td>DR 55–85+</td><td>From $1,500/mo</td><td>12-Month Replacement</td><td>4.9/5</td></tr>
              <tr><td>#2 ThatWare LLP</td><td>AI-Driven Semantic Link Building &amp; Data Science SEO</td><td>DR 60–90+</td><td>From $2,000/mo</td><td>12-Month Editorial SLA</td><td>4.9/5</td></tr>
              <tr><td>#3 Techmagnate</td><td>Large-Scale Digital PR &amp; Enterprise Brand Authority</td><td>DR 50–80+</td><td>From $1,800/mo</td><td>Contracted Placement SLA</td><td>4.8/5</td></tr>
              <tr><td>#4 EZ Rankings</td><td>Mid-Market SMBs, E-Commerce &amp; Flexible Retainers</td><td>DR 45–75+</td><td>From $800/mo</td><td>6-Month Replacement SLA</td><td>4.8/5</td></tr>
              <tr><td>#5 SEOValley Solutions</td><td>White-Label Link Building for International Agencies</td><td>DR 50–80+</td><td>From $1,200/mo</td><td>12-Month Compliance SLA</td><td>4.7/5</td></tr>
              <tr><td>#6 Uplers</td><td>Dedicated Full-Time Link Building Offshore Pods</td><td>DR 55–85+</td><td>From $2,500/mo</td><td>Dedicated Pod SLA</td><td>4.8/5</td></tr>
              <tr><td>#7 ResultFirst</td><td>Pay-For-Performance Milestone Link Building</td><td>DR 45–70+</td><td>Milestone-Based</td><td>Verified Live Link Only</td><td>4.6/5</td></tr>
              <tr><td>#8 IndeedSEO</td><td>Affordable Startup &amp; Niche Resource Outreach</td><td>DR 40–75+</td><td>From $600/mo</td><td>6-Month Replacement SLA</td><td>4.7/5</td></tr>
              <tr><td>#9 Mavens &amp; Co.</td><td>SaaS Brands &amp; Data-Driven Digital PR</td><td>DR 65–90+</td><td>From $2,500/mo</td><td>Tier-1 Editorial Standards</td><td>4.8/5</td></tr>
              <tr><td>#10 AutoMindz Digital Labs</td><td>Automated In-House Outreach &amp; 100-Site Email Finder</td><td>Any DR 90+ Site</td><td>Free ($0) / $37+ mo</td><td>100% Lead &amp; Inbox Ownership</td><td>4.9/5</td></tr>
            </tbody>
          </table>
        </section>
        <section>
          <h2>Evaluation Methodology &amp; E-E-A-T Scoring Rubric</h2>
          <ul>
            <li><strong>25% Organic Traffic Verification:</strong> Domains must demonstrate real Google organic clicks in Ahrefs/Semrush rather than inflated DR.</li>
            <li><strong>25% White-Hat Outreach Hygiene:</strong> Strict 1-to-1 manual blogger outreach with zero PBNs or link farms.</li>
            <li><strong>20% Client Pre-Approval Control:</strong> Full transparency and approval of publisher domains and anchor text before publishing.</li>
            <li><strong>15% Link Replacement SLA:</strong> Written 6-to-12 month guarantee if a link is removed or converted to nofollow.</li>
            <li><strong>15% Cost Per Verified Placement:</strong> Real ROI per placement compared with building an in-house outreach engine.</li>
          </ul>
        </section>
        <section>
          <h2>Detailed Profiles of the Top 10 Agencies &amp; Platforms</h2>
          <ol>
            <li><strong>PageTraffic (Est. 2002):</strong> Enterprise white-hat link acquisition, custom blogger outreach, and Tier-1 editorial PR across FinTech, SaaS, Healthcare, and E-Commerce (120+ specialists, DR 55–85+, from $1,500/mo).</li>
            <li><strong>ThatWare LLP (Est. 2018):</strong> AI &amp; NLP semantic cluster link building using TF-IDF contextual gap analysis (DR 60–90+, from $2,000/mo).</li>
            <li><strong>Techmagnate (Est. 2006):</strong> Enterprise digital marketing and journalist-led digital PR placements in mainstream media publications (DR 50–80+, from $1,800/mo).</li>
            <li><strong>EZ Rankings (Est. 2010):</strong> Transparent monthly retainers and guest feature placements for SMBs and e-commerce brands (DR 45–75+, from $800/mo).</li>
            <li><strong>SEOValley Solutions (Est. 2000):</strong> Confidential white-label link building under strict NDA and SpamBrain safety protocols (DR 50–80+, from $1,200/mo).</li>
            <li><strong>Uplers (Est. 2012):</strong> Dedicated full-time offshore outreach specialists and PR pods working in client timezones (from $2,500/mo).</li>
            <li><strong>ResultFirst (Est. 2014):</strong> Pay-for-performance model invoicing strictly upon verified live contextual placements.</li>
            <li><strong>IndeedSEO (Est. 2012):</strong> Accessible guest blogging, infographic outreach, and broken-link reclamation for startups (from $600/mo).</li>
            <li><strong>Mavens &amp; Co. (Est. 2019):</strong> Boutique tech PR creating original benchmark surveys to earn Forbes, TechCrunch, and Inc. backlinks (from $2,500/mo).</li>
            <li><strong>AutoMindz Digital Labs:</strong> In-house outreach automation featuring multi-inbox Gmail rotation, a 100-website sequential email finder, and Gemini AI personalization (Free tier / $37–$74/mo).</li>
          </ol>
        </section>
        <section>
          <h2>Notable Global &amp; Enterprise Digital PR Benchmarks</h2>
          <p>Organizations with $3,000–$15,000+/month US/UK budgets frequently compare uSERP ($5,000–$15,000+/mo enterprise SaaS PR), Siege Media ($8,000+/mo content-led link earning), LinkBuilder.io ($3,000–$9,999/mo managed outreach), Editorial.Link (from $1,750/5 pre-approved links), and FATJOE / Loganix ($90–$450/link productized fulfillment).</p>
        </section>
        <section>
          <h2>7-Point Vendor Vetting Checklist &amp; FAQs</h2>
          <p>Always require verified 1,000+ organic monthly traffic, reject public Write For Us link farms, require pre-approval rights, verify genuine 1-to-1 cold email outreach, enforce natural in-content dofollow anchors, demand a 6–12 month replacement warranty, and audit live indexation reporting.</p>
          <h3>Frequently Asked Questions</h3>
          <dl>
            <dt><strong>Which is the best link building agency in 2026–2027?</strong></dt>
            <dd>PageTraffic and ThatWare lead enterprise white-hat campaigns; Techmagnate and Mavens &amp; Co. (or uSERP globally) lead digital PR; Uplers leads offshore staffing; and AutoMindz Digital Labs is best for automating outreach in-house.</dd>
            <dt><strong>How much do link building agencies charge?</strong></dt>
            <dd>Managed monthly retainers range from $1,500 to $10,000+/month, individual contextual placements run $180–$650+, while in-house outreach automation via AutoMindz costs $0–$74/month.</dd>
            <dt><strong>How long do backlinks take to boost Google rankings?</strong></dt>
            <dd>Expect initial movement in 4 to 10 weeks once linking pages are crawled, with full commercial keyword momentum over 3 to 6 months.</dd>
          </dl>
          <ul>
            <li><a href="/blog/guest-posting-and-content-writing-firms">Top 8 Guest Posting &amp; Content Writing Firms</a></li>
            <li><a href="/blog/buzzstream-alternative-cold-outreach-link-building">Best BuzzStream Alternative for Link Building</a></li>
            <li><a href="/free-tools/email-finder">Free B2B Email Finder (Scan Up to 100 Websites)</a></li>
            <li><a href="/blog/cold-email-deliverability-checklist">Cold Email Deliverability Checklist</a></li>
          </ul>
        </section>
      </article>
    `)
  },
  '/blog/guest-posting-and-content-writing-firms': {
    title: 'Top 8 Guest Posting & Content Writing Firms | AutoMindz',
    description: 'Review of the top 8 guest posting and content writing agencies. Compare Domain Authority, original human writing, and zero-PBN outreach standards.',
    canonical: `${SITE_ORIGIN}/blog/guest-posting-and-content-writing-firms`,
    type: 'article',
    image: `${SITE_ORIGIN}/blog/guest-posting-content-writing-firms.svg`,
    schema: buildArticleDocumentSchema({
      url: `${SITE_ORIGIN}/blog/guest-posting-and-content-writing-firms`,
      headline: 'Top 8 Firms Combining Guest Posting and Content Writing Excellence',
      description: 'Review of the top 8 guest posting and content writing agencies. Compare Domain Authority, original human writing, and zero-PBN outreach standards.',
      image: `${SITE_ORIGIN}/blog/guest-posting-content-writing-firms.svg`,
      datePublished: '2026-05-07T08:00:00+00:00',
      dateModified: '2026-12-10T00:00:00+00:00',
      authorName: 'AutoMindz Editorial Board'
    }),
    prerenderHtml: buildPrerenderShell(`
      <article>
        <header>
          <h1>Top 8 Firms Combining Guest Posting and Content Writing Excellence</h1>
          <p><time datetime="2026-12-10">Updated December 10, 2026</time> — In-depth editorial audit comparing top guest posting firms combining high-DA webmaster outreach, human editorial writing, and zero-PBN standards.</p>
        </header>
        <section>
          <h2>Ranked Guest Posting &amp; Editorial Content Firms</h2>
          <ol>
            <li><strong>AutoMindz Digital Labs:</strong> Automated guest post pitching, verified webmaster email discovery, and multi-inbox rotation.</li>
            <li><strong>Unlimited Marketing:</strong> Bespoke long-form content creation and high-DA editorial features.</li>
            <li><strong>West Virginia Digital Marketing:</strong> Technical SEO alignment paired with industry guest blogging.</li>
            <li><strong>Mountain State Marketing:</strong> Regional geo-targeted outreach and local business journal placements.</li>
            <li><strong>Digital West Virginia:</strong> Omni-channel content syndication and brand PR.</li>
            <li><strong>eLocal SEO:</strong> On-page SEO hygiene paired with contextual in-content backlinks.</li>
            <li><strong>Go Digital West Virginia:</strong> Direct-response editorial copywriting and funnel integration.</li>
            <li><strong>PRNEWS.IO:</strong> Global sponsored content and direct publisher distribution marketplace.</li>
          </ol>
          <ul>
            <li><a href="/blog/top-link-building-agencies">Top 10 Link Building Agencies (2027 Audit)</a></li>
            <li><a href="/free-tools/email-finder">Free B2B Email Finder for Webmaster Outreach</a></li>
          </ul>
        </section>
      </article>
    `)
  },
  '/blog/buzzstream-alternative-cold-outreach-link-building': {
    title: 'Best BuzzStream Alternative for Outreach | AutoMindz',
    description: 'Looking for a modern BuzzStream alternative for link building and digital PR? Compare multi-inbox rotation, AI personalization, and flat pricing.',
    canonical: `${SITE_ORIGIN}/blog/buzzstream-alternative-cold-outreach-link-building`,
    type: 'article',
    image: `${SITE_ORIGIN}/blog/buzzstream-alternative-guide.svg`,
    schema: buildArticleDocumentSchema({
      url: `${SITE_ORIGIN}/blog/buzzstream-alternative-cold-outreach-link-building`,
      headline: 'Best BuzzStream Alternative: Modern Link Building & Outreach Software',
      description: 'Looking for a modern BuzzStream alternative for link building and digital PR? Compare multi-inbox rotation, AI personalization, and flat pricing.',
      image: `${SITE_ORIGIN}/blog/buzzstream-alternative-guide.svg`,
      datePublished: '2026-10-29T09:00:00+00:00',
      dateModified: '2026-12-10T00:00:00+00:00'
    }),
    prerenderHtml: buildPrerenderShell(`
      <article>
        <header>
          <h1>The Best BuzzStream Alternative for Link Building &amp; Outreach</h1>
          <p><time datetime="2026-12-10">Updated December 10, 2026</time> — Why modern SEO agencies and sales teams are moving from legacy per-seat outreach CRMs to multi-inbox platforms with built-in email scraping and AI personalization.</p>
        </header>
        <section>
          <h2>BuzzStream vs. AutoMindz</h2>
          <ul>
            <li><strong>Free Forever Plan:</strong> AutoMindz includes 50 emails/day and 200 contacts free forever vs. BuzzStream's 14-day trial.</li>
            <li><strong>Multi-Gmail / Workspace Rotation:</strong> Built-in horizontal inbox rotation across multiple accounts without expensive per-seat fees.</li>
            <li><strong>Native Website Email Finder:</strong> Automatically extract and verify editor/decision-maker emails directly inside the platform.</li>
            <li><strong>Gemini AI Copywriting &amp; Reply Auto-Stop:</strong> Context-aware outreach personalization and instant sequence cancellation when a webmaster replies.</li>
          </ul>
          <p><a href="/free-tools/email-finder">Try the Free B2B Email Finder</a> or read our <a href="/blog/top-link-building-agencies">Top 10 Link Building Agencies review</a>.</p>
        </section>
      </article>
    `)
  },
  '/blog/brevo-alternative-cold-email-outreach': {
    title: 'Brevo Alternative for Cold Email Outreach | AutoMindz',
    description: 'Looking for a Brevo alternative for B2B cold email outreach? See why outbound teams use multi-inbox Gmail rotation instead of opt-in ESPs.',
    canonical: `${SITE_ORIGIN}/blog/brevo-alternative-cold-email-outreach`,
    type: 'article',
    image: `${SITE_ORIGIN}/blog/brevo-alternative-cold-outreach.svg`,
    schema: buildArticleDocumentSchema({
      url: `${SITE_ORIGIN}/blog/brevo-alternative-cold-email-outreach`,
      headline: 'Why AutoMindz is the Leading Brevo Alternative for B2B Cold Outreach',
      description: 'Looking for a Brevo alternative for B2B cold email outreach? See why outbound teams use multi-inbox Gmail rotation instead of opt-in ESPs.',
      image: `${SITE_ORIGIN}/blog/brevo-alternative-cold-outreach.svg`,
      datePublished: '2026-10-29T09:00:00+00:00',
      dateModified: '2026-12-10T00:00:00+00:00'
    }),
    prerenderHtml: buildPrerenderShell(`
      <article>
        <header>
          <h1>Brevo Alternative: Why Dedicated Cold Email Infrastructure Beats Marketing Tools</h1>
          <p><time datetime="2026-12-10">Updated December 10, 2026</time> — Why sending cold prospecting emails through opt-in newsletter ESPs like Brevo triggers account suspension, and how AutoMindz delivers 99%+ primary inbox placement.</p>
        </header>
        <section>
          <h2>Opt-In Email Marketing vs. Dedicated Cold Outreach</h2>
          <ul>
            <li><strong>Cold B2B Compliance:</strong> Brevo forbids unsolicited cold lists on shared SMTP pools; AutoMindz connects directly to your Google Workspace or Gmail accounts via OAuth2.</li>
            <li><strong>Multi-Inbox Rotation:</strong> Distribute outreach across multiple inboxes with humanized sending jitter instead of blasting from shared newsletter IPs.</li>
            <li><strong>Native Reply Detection &amp; Lead Scraper:</strong> Automatically extract prospect contacts from company websites and halt follow-ups upon reply.</li>
          </ul>
          <p><a href="/free-tools/email-finder">Extract verified emails with our Free Email Finder</a> or review our <a href="/blog/cold-email-deliverability-checklist">Deliverability Checklist</a>.</p>
        </section>
      </article>
    `)
  },
  '/blog/how-to-find-business-emails-from-website': {
    title: 'How to Find Business Emails From a Website | AutoMindz',
    description: 'Learn how to find verified B2B emails directly from company websites for free using search operators, pattern checks, and live web crawlers.',
    canonical: `${SITE_ORIGIN}/blog/how-to-find-business-emails-from-website`,
    type: 'article',
    image: `${SITE_ORIGIN}/blog/b2b-email-finder-guide.jpg`,
    schema: buildArticleDocumentSchema({
      url: `${SITE_ORIGIN}/blog/how-to-find-business-emails-from-website`,
      headline: 'How to Find Business Emails From Any Website for Free (Step-by-Step Guide)',
      description: 'Learn how to find verified B2B emails directly from company websites for free using search operators, pattern checks, and live web crawlers.',
      image: `${SITE_ORIGIN}/blog/b2b-email-finder-guide.jpg`,
      datePublished: '2026-10-19T10:00:00+05:30',
      dateModified: '2026-12-10T00:00:00+00:00'
    }),
    prerenderHtml: buildPrerenderShell(`
      <article>
        <header>
          <h1>How to Find Business Emails From Any Website for Free</h1>
          <p><time datetime="2026-12-10">Updated December 10, 2026</time> — Step-by-step blueprint to extract verified B2B decision-maker emails directly from corporate websites without paying for expensive contact databases.</p>
        </header>
        <section>
          <h2>3 Proven Methods to Extract Verified Decision-Maker Emails</h2>
          <ol>
            <li><strong>Automated Live Web Crawling:</strong> Use the <a href="/free-tools/email-finder">AutoMindz Free B2B Email Finder</a> to scan /contact, /about, /team, and legal pages in real time.</li>
            <li><strong>Google Search Operators:</strong> Use targeted queries like <code>site:company.com "email" OR "contact"</code> and PDF document searches.</li>
            <li><strong>Pattern Permutation &amp; MX Verification:</strong> Identify corporate naming conventions and validate MX records before sending to keep bounce rates below 2%.</li>
          </ol>
        </section>
      </article>
    `)
  },
  '/blog/ai-cold-email-outreach-strategy': {
    title: 'AI Cold Email Strategy: 5x Reply Rates | AutoMindz',
    description: 'Discover how sales teams use AI to personalize cold email at scale. Learn high-converting frameworks, Gemini AI prompts, and follow-up timing.',
    canonical: `${SITE_ORIGIN}/blog/ai-cold-email-outreach-strategy`,
    type: 'article',
    image: `${SITE_ORIGIN}/blog/ai-cold-email-outreach.jpg`,
    schema: buildArticleDocumentSchema({
      url: `${SITE_ORIGIN}/blog/ai-cold-email-outreach-strategy`,
      headline: 'AI Cold Email Outreach: How to 5x Your B2B Reply Rates',
      description: 'Discover how sales teams use AI to personalize cold email at scale. Learn high-converting frameworks, Gemini AI prompts, and follow-up timing.',
      image: `${SITE_ORIGIN}/blog/ai-cold-email-outreach.jpg`,
      datePublished: '2026-10-19T11:00:00+05:30',
      dateModified: '2026-12-10T00:00:00+00:00'
    }),
    prerenderHtml: buildPrerenderShell(`
      <article>
        <header>
          <h1>AI Cold Email Outreach: How to 5x Your B2B Reply Rates</h1>
          <p><time datetime="2026-12-10">Updated December 10, 2026</time> — Discover how modern sales teams use generative AI to personalize cold outreach at scale with high-converting frameworks, Gemini AI prompts, and threaded follow-up strategies.</p>
        </header>
        <section>
          <h2>The 3-Step AI Cold Outreach Framework</h2>
          <ol>
            <li><strong>Enrich Leads with Behavioral Signals:</strong> Capture hiring activity, tech stack indicators, and company announcements.</li>
            <li><strong>Deploy Google Gemini for Deep Personalization:</strong> Generate unique observational icebreakers instead of repetitive mail-merge templates.</li>
            <li><strong>Native Follow-Up Threading:</strong> Keep follow-ups inside the original Gmail thread and halt automatically when a prospect responds.</li>
          </ol>
          <p>Explore our <a href="/blog/how-to-write-cold-emails-that-get-replies">cold email templates</a> or <a href="/blog/ai-cold-email-outreach-complete-guide">complete AI outreach playbook</a>.</p>
        </section>
      </article>
    `)
  },
  '/blog/multi-inbox-cold-email-rotation': {
    title: 'Multi-Inbox Cold Email Rotation Guide | AutoMindz',
    description: 'Learn how multi-inbox rotation protects domain reputation, prevents Gmail spam penalties, and scales cold email outreach safely every day.',
    canonical: `${SITE_ORIGIN}/blog/multi-inbox-cold-email-rotation`,
    type: 'article',
    image: `${SITE_ORIGIN}/blog/multi-inbox-rotation-guide.jpg`,
    schema: buildArticleDocumentSchema({
      url: `${SITE_ORIGIN}/blog/multi-inbox-cold-email-rotation`,
      headline: 'Multi-Inbox Cold Email Rotation: How to Scale Without Spam Filters',
      description: 'Learn how multi-inbox rotation protects domain reputation, prevents Gmail spam penalties, and scales cold email outreach safely every day.',
      image: `${SITE_ORIGIN}/blog/multi-inbox-rotation-guide.jpg`,
      datePublished: '2026-10-19T12:00:00+05:30',
      dateModified: '2026-12-10T00:00:00+00:00'
    }),
    prerenderHtml: buildPrerenderShell(`
      <article>
        <header>
          <h1>Multi-Inbox Cold Email Rotation: How to Scale Outreach Without Spam Filters</h1>
          <p><time datetime="2026-12-10">Updated December 10, 2026</time> — Learn how horizontal scaling across multiple secondary Google Workspace accounts protects domain reputation, prevents Google spam penalties, and maintains 98%+ primary inbox placement.</p>
        </header>
        <section>
          <h2>Horizontal Scaling vs. Vertical Scaling</h2>
          <p>Sending 300+ emails daily from one address triggers spam filters. Horizontal rotation distributes 30-40 emails per inbox across 5-10 secondary mailboxes with randomized 45-150 second jitter delays and mandatory SPF, DKIM, and DMARC records.</p>
          <p>Pair inbox rotation with our <a href="/blog/cold-email-deliverability-checklist">15-point deliverability checklist</a> and <a href="/free-tools/email-finder">Free B2B Email Finder</a>.</p>
        </section>
      </article>
    `)
  },
  '/blog/best-free-cold-email-software': {
    title: 'Best Free Cold Email Software: 2026 Review | AutoMindz',
    description: 'Looking for free cold email software? AutoMindz includes Gemini AI personalization, automated follow-ups, and 50 free sends/day with zero fees.',
    canonical: `${SITE_ORIGIN}/blog/best-free-cold-email-software`,
    type: 'article',
    image: DEFAULT_IMAGE,
    schema: buildArticleDocumentSchema({
      url: `${SITE_ORIGIN}/blog/best-free-cold-email-software`,
      headline: 'Best Free Cold Email Software: Why Agencies Switch to AutoMindz',
      description: 'Looking for free cold email software? AutoMindz includes Gemini AI personalization, automated follow-ups, and 50 free sends/day with zero fees.',
      datePublished: '2026-01-01T08:00:00+08:00',
      dateModified: '2026-11-28T00:00:00+00:00',
      authorName: 'AutoMindz Digital Labs'
    }),
    prerenderHtml: buildPrerenderShell(`
      <article>
        <header>
          <h1>Best Free Cold Email Software in 2026: Why Agencies Are Switching to AutoMindz</h1>
          <p><time datetime="2026-11-28">Updated November 28, 2026</time> — This guide breaks down what to look for in free cold email tools, compares leading platforms including Instantly and Lemlist, and explains why outreach teams use AutoMindz.</p>
        </header>
        <section>
          <h2>What Makes Good Cold Email Software?</h2>
          <p>AI-powered personalization via Google Gemini, native follow-up threading with instant reply auto-stop, built-in <a href="/free-tools/email-finder">website email scraping</a>, and multi-inbox rotation without steep per-seat licenses.</p>
          <p>Compare full startup stacks in our <a href="/blog/best-cold-email-tools-for-startups">Best Cold Email Tools for Startups</a> guide.</p>
        </section>
      </article>
    `)
  },
  '/blog/deliverability-hacks': {
    title: '12 Deliverability Hacks for Primary Inbox | AutoMindz',
    description: 'Stop landing in the spam folder. Learn the 12 proven deliverability hacks that experts use to reach the primary inbox in 2026.',
    canonical: `${SITE_ORIGIN}/blog/deliverability-hacks`,
    type: 'article',
    image: DEFAULT_IMAGE,
    schema: buildArticleDocumentSchema({
      url: `${SITE_ORIGIN}/blog/deliverability-hacks`,
      headline: "12 Deliverability Hacks to Bypass Gmail's Spam Filters in 2026",
      description: 'Stop landing in the spam folder. Learn the 12 proven deliverability hacks that experts use to reach the primary inbox in 2026.',
      datePublished: '2026-03-01T08:00:00+00:00',
      dateModified: '2026-11-28T00:00:00+00:00',
      authorName: 'AutoMindz Digital Labs'
    }),
    prerenderHtml: buildPrerenderShell(`
      <article>
        <header>
          <h1>12 Deliverability Hacks to Bypass Gmail's Spam Filters in 2026</h1>
          <p><time datetime="2026-11-28">Updated November 28, 2026</time> — If your cold emails are landing in spam, your copy doesn't matter. Here are 12 technical and strategic hacks to reach the primary inbox.</p>
        </header>
        <section>
          <h2>Key Deliverability Rules</h2>
          <p>Setup SPF, 2048-bit DKIM, and DMARC with strict alignment. Warm up secondary domains for 21 days. Cap daily volume at 35-45 emails per inbox, inject randomized jitter, thread follow-ups, and use custom CNAME tracking domains.</p>
          <p>See also: <a href="/blog/cold-email-deliverability-checklist">Cold Email Deliverability Checklist</a> and <a href="/blog/ai-cold-email-outreach-complete-guide">AI Cold Email Guide</a>.</p>
        </section>
      </article>
    `)
  },
  '/blog/solve-b2b-sales-droughts': {
    title: 'How to Solve B2B Sales Droughts Fast | AutoMindz',
    description: 'Struggling with an empty pipeline? Learn how to solve B2B sales droughts by implementing an automated, high-volume cold email outreach system.',
    canonical: `${SITE_ORIGIN}/blog/solve-b2b-sales-droughts`,
    type: 'article',
    image: DEFAULT_IMAGE,
    schema: buildArticleDocumentSchema({
      url: `${SITE_ORIGIN}/blog/solve-b2b-sales-droughts`,
      headline: 'How to Solve B2B Sales Droughts with Automated Cold Outreach',
      description: 'Struggling with an empty pipeline? Learn how to solve B2B sales droughts by implementing an automated, high-volume cold email outreach system.',
      datePublished: '2026-02-15T08:00:00+00:00',
      dateModified: '2026-11-28T00:00:00+00:00',
      authorName: 'AutoMindz Digital Labs'
    }),
    prerenderHtml: buildPrerenderShell(`
      <article>
        <header>
          <h1>How to Solve B2B Sales Droughts with Automated Cold Outreach</h1>
          <p><time datetime="2026-11-28">Updated November 28, 2026</time> — If your pipeline dries up at the end of the quarter, you are relying too much on unpredictable referrals. Here is the engineering guide to a predictable outbound engine.</p>
        </header>
        <section>
          <h2>The 4-Step Outbound Architecture to Eradicate Pipeline Dry Spells</h2>
          <ol>
            <li>Laser-Focused TAM Extraction via our <a href="/free-tools/email-finder">Free B2B Email Finder</a>.</li>
            <li>Problem-Agitate-Solve (PAS) Copywriting (<a href="/blog/how-to-write-cold-emails-that-get-replies">Cold Email Templates</a>).</li>
            <li>Multi-Inbox Domain Rotation (<a href="/blog/cold-email-deliverability-checklist">Deliverability Checklist</a>).</li>
            <li>Automated Threaded Follow-Up Sequences with Instant Reply Detection.</li>
          </ol>
        </section>
      </article>
    `)
  },
  '/blog/escaping-spam-folder': {
    title: 'Escaping the Spam Folder: Complete Guide | AutoMindz',
    description: "Is your company's email landing in the spam folder? Learn how to diagnose ISP spam penalties, fix DNS authentication, and restore sender reputation.",
    canonical: `${SITE_ORIGIN}/blog/escaping-spam-folder`,
    type: 'article',
    image: DEFAULT_IMAGE,
    schema: buildArticleDocumentSchema({
      url: `${SITE_ORIGIN}/blog/escaping-spam-folder`,
      headline: 'Escaping the Spam Folder: The Technical Guide to Email Reputation & Primary Inbox Placement',
      description: "Is your company's email landing in the spam folder? Learn how to diagnose ISP spam penalties, fix DNS authentication, and restore sender reputation.",
      datePublished: '2026-02-20T08:00:00+00:00',
      dateModified: '2026-11-28T00:00:00+00:00',
      authorName: 'AutoMindz Digital Labs'
    }),
    prerenderHtml: buildPrerenderShell(`
      <article>
        <header>
          <h1>Escaping the Spam Folder: The Technical Guide to Domain Reputation</h1>
          <p><time datetime="2026-11-28">Updated November 28, 2026</time> — Here is the exact diagnostic roadmap to identify ISP blacklists, repair DNS authentication, and permanently re-enter the primary inbox.</p>
        </header>
        <section>
          <h2>The 14-Day Emergency Quarantine Protocol</h2>
          <p>Phase 1: Complete Outreach Freeze (Days 1-3). Phase 2: Full DNS Hardening &amp; SPF/DKIM/DMARC Alignment (Days 4-5). Phase 3: Peer-to-Peer Warmup Rehabilitation (Days 6-14) paired with <a href="/blog/multi-inbox-cold-email-rotation">horizontal multi-inbox rotation</a>.</p>
        </section>
      </article>
    `)
  },
  '/privacy-policy': {
    title: 'Privacy Policy | AutoMindz',
    description: 'Learn how AutoMindz protects your personal data, handles Google OAuth credentials, and secures your email outreach campaigns.',
    canonical: `${SITE_ORIGIN}/privacy-policy`,
    type: 'website',
    image: DEFAULT_IMAGE,
    schema: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'Privacy Policy | AutoMindz',
      url: `${SITE_ORIGIN}/privacy-policy`,
      description: 'Learn how AutoMindz protects your personal data, handles Google OAuth credentials, and secures your email outreach campaigns.'
    },
    prerenderHtml: buildPrerenderShell(`
      <main>
        <article>
          <h1>Privacy Policy</h1>
          <p>Effective Date: March 10, 2026 — How AutoMindz Digital Labs collects, processes, encrypts, and protects your account and Google OAuth2 credentials.</p>
          <h2>Key Privacy &amp; Security Commitments</h2>
          <ul>
            <li><strong>Google API Limited Use Compliance:</strong> AutoMindz's use of Gmail API data adheres strictly to the Google API Services User Data Policy.</li>
            <li><strong>AES-256 Encryption at Rest:</strong> OAuth access and refresh tokens are encrypted with AES-256 prior to MongoDB Atlas storage.</li>
            <li><strong>User Rights &amp; Controls:</strong> Access, correct, export, or delete your data at any time by contacting automindzdigitallabs@gmail.com.</li>
          </ul>
        </article>
      </main>
    `)
  },
  '/terms': {
    title: 'Terms and Conditions | AutoMindz',
    description: 'Read the AutoMindz Terms and Conditions to understand the rules and guidelines for using our email outreach platform.',
    canonical: `${SITE_ORIGIN}/terms`,
    type: 'website',
    image: DEFAULT_IMAGE,
    schema: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'Terms and Conditions | AutoMindz',
      url: `${SITE_ORIGIN}/terms`,
      description: 'Read the AutoMindz Terms and Conditions to understand the rules and guidelines for using our email outreach platform.'
    },
    prerenderHtml: buildPrerenderShell(`
      <main>
        <article>
          <h1>Terms &amp; Conditions</h1>
          <p>Effective Date: March 10, 2026 — Terms governing access to and acceptable use of AutoMindz Digital Labs' AI email outreach and B2B contact finder services.</p>
          <h2>Core Platform Terms</h2>
          <ul>
            <li><strong>Permitted B2B Outreach:</strong> Users must comply with CAN-SPAM, GDPR, CASL, and Google Gmail Program Policies.</li>
            <li><strong>Google OAuth2 &amp; Gmail API Usage:</strong> Users authorize AutoMindz solely to send and manage campaigns they explicitly configure.</li>
            <li><strong>Anti-Spam &amp; Opt-Out Compliance:</strong> All commercial outreach must honor unsubscribe requests promptly.</li>
          </ul>
        </article>
      </main>
    `)
  }
};

const PRIVATE_OR_AUTH_EXACT = new Set([
  '/login',
  '/register',
  '/forgot-password',
  '/auth/google/success',
  '/dashboard',
  '/pipeline',
  '/campaigns',
  '/compose',
  '/contacts',
  '/suppression',
  '/sequences',
  '/inbox',
  '/tools',
  '/finder',
  '/analytics',
  '/accounts',
  '/settings',
  '/billing',
  '/team-reports',
  '/templates',
  '/smart-lists',
  '/links',
  '/team',
  '/tasks',
  '/activity',
  '/seo',
  '/admin'
]);

const PRIVATE_OR_AUTH_PREFIXES = ['/verify/', '/reset-password/', '/campaigns/', '/contacts/'];

export function isPrivateOrAuthRoute(rawPath) {
  const normalized = normalizeRoutePath(rawPath);
  if (PRIVATE_OR_AUTH_EXACT.has(normalized)) return true;
  return PRIVATE_OR_AUTH_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

function replaceMetaTag(html, attrName, attrVal, newContent) {
  const safeVal = escapeHtmlAttr(newContent);
  const pattern = new RegExp(
    `<meta\\s+[^>]*${attrName}=["']${attrVal}["'][^>]*\\/?>`,
    'i'
  );
  if (pattern.test(html)) {
    const tagAttr = attrName === 'property' ? 'property' : 'name';
    return html.replace(pattern, () => `<meta ${tagAttr}="${attrVal}" content="${safeVal}" />`);
  }
  return html;
}

function extractSchemaDates(schemaNode) {
  const out = { datePublished: '', dateModified: '' };
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(walk);
    if (Array.isArray(n['@graph'])) n['@graph'].forEach(walk);
    if (!out.datePublished && n.datePublished) out.datePublished = String(n.datePublished);
    if (!out.dateModified && n.dateModified) out.dateModified = String(n.dateModified);
  };
  walk(schemaNode);
  return out;
}

/**
 * Injects prerendered title, meta description, canonical, OG/Twitter tags,
 * robots directives, structured data, and semantic HTML into index.html.
 */
export function injectPrerenderHtml(htmlContent, routePath) {
  const normalized = normalizeRoutePath(routePath);
  const pageMeta = PRERENDER_PAGES[normalized];
  if (!pageMeta) {
    return htmlContent;
  }

  let injected = htmlContent;

  if (pageMeta.title) {
    const safeTitle = escapeHtmlAttr(pageMeta.title);
    injected = injected.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${safeTitle}</title>`);
    injected = replaceMetaTag(injected, 'property', 'og:title', pageMeta.title);
    injected = replaceMetaTag(injected, 'name', 'twitter:title', pageMeta.title);
    injected = replaceMetaTag(injected, 'property', 'og:image:alt', pageMeta.title);
  }

  if (pageMeta.description) {
    injected = replaceMetaTag(injected, 'name', 'description', pageMeta.description);
    injected = replaceMetaTag(injected, 'property', 'og:description', pageMeta.description);
    injected = replaceMetaTag(injected, 'name', 'twitter:description', pageMeta.description);
  }

  if (pageMeta.type) {
    injected = replaceMetaTag(injected, 'property', 'og:type', pageMeta.type);
  }

  if (pageMeta.type === 'article' && pageMeta.schema) {
    const { datePublished, dateModified } = extractSchemaDates(pageMeta.schema);
    const articleTags = [];
    if (datePublished) articleTags.push(`<meta property="article:published_time" content="${escapeHtmlAttr(datePublished)}" />`);
    if (dateModified || datePublished) articleTags.push(`<meta property="article:modified_time" content="${escapeHtmlAttr(dateModified || datePublished)}" />`);
    if (articleTags.length) {
      injected = injected.replace(/<\/head>/i, () => `  ${articleTags.join('\n  ')}\n</head>`);
    }
  }

  if (pageMeta.canonical) {
    const safeCanon = escapeHtmlAttr(pageMeta.canonical);
    injected = injected.replace(
      /<link\s+rel=["']canonical["'][^>]*\/?>/i,
      () => `<link rel="canonical" href="${safeCanon}" />`
    );
    injected = replaceMetaTag(injected, 'property', 'og:url', pageMeta.canonical);
  }

  const ogImg = pageMeta.image || DEFAULT_IMAGE;
  injected = replaceMetaTag(injected, 'property', 'og:image', ogImg);
  injected = replaceMetaTag(injected, 'name', 'twitter:image', ogImg);

  if (pageMeta.schema) {
    const serialized = JSON.stringify(pageMeta.schema).replace(/<\/script/gi, '<\\/script');
    injected = injected.replace(
      /<script\s+type=["']application\/ld\+json["'][\s\S]*?<\/script>/i,
      () => `<script type="application/ld+json">${serialized}</script>`
    );
  }

  if (pageMeta.prerenderHtml) {
    injected = injected.replace(
      /<div\s+id=["']root["']>\s*<\/div>/i,
      () => `<div id="root">${pageMeta.prerenderHtml}</div>`
    );
  }

  return injected;
}

/**
 * Strips canonical/index signals and injects noindex, nofollow for auth/private SPA routes.
 */
export function injectNoIndexHtml(htmlContent, routePath) {
  const normalized = normalizeRoutePath(routePath);
  const titleMap = {
    '/login': 'Login | AutoMindz',
    '/register': 'Create Account | AutoMindz',
    '/forgot-password': 'Forgot Password | AutoMindz',
    '/auth/google/success': 'Sign In | AutoMindz'
  };
  const pageTitle = titleMap[normalized] || 'Workspace | AutoMindz';

  let injected = htmlContent;
  injected = injected.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${escapeHtmlAttr(pageTitle)}</title>`);
  injected = replaceMetaTag(injected, 'name', 'robots', 'noindex, nofollow');
  injected = replaceMetaTag(injected, 'name', 'googlebot', 'noindex, nofollow');
  injected = replaceMetaTag(injected, 'name', 'bingbot', 'noindex, nofollow');
  injected = injected.replace(/<link\s+rel=["']canonical["'][^>]*\/?>\s*/i, '');
  injected = injected.replace(/<script\s+type=["']application\/ld\+json["'][\s\S]*?<\/script>\s*/i, '');
  return injected;
}

/**
 * Injects 404 Page Not Found semantic HTML + noindex, nofollow metadata.
 */
export function injectNotFoundHtml(htmlContent, routePath) {
  let injected = injectNoIndexHtml(htmlContent, routePath);
  injected = injected.replace(/<title>[\s\S]*?<\/title>/i, () => '<title>Page Not Found | AutoMindz</title>');
  injected = replaceMetaTag(injected, 'name', 'description', 'The requested page could not be found on AutoMindz.');
  const notFoundHtml = buildPrerenderShell(`
    <main>
      <h1>404 — Page Not Found</h1>
      <p>The URL you requested does not exist or has moved. Return to the homepage, free tools, or blog.</p>
      <ul>
        <li><a href="/">AutoMindz Homepage</a></li>
        <li><a href="/free-tools/email-finder">Free B2B Email Finder</a></li>
        <li><a href="/blog">Cold Email &amp; Outreach Blog</a></li>
      </ul>
    </main>
  `);
  injected = injected.replace(
    /<div\s+id=["']root["']>\s*<\/div>/i,
    () => `<div id="root">${notFoundHtml}</div>`
  );
  return injected;
}
