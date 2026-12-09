import { Helmet } from 'react-helmet-async';

const DEFAULT_DOMAIN = 'https://automindzdigitallabs.online';

export const ORGANIZATION_SCHEMA = {
    "@type": "Organization",
    "@id": `${DEFAULT_DOMAIN}/#organization`,
    "name": "AutoMindz Digital Labs",
    "alternateName": "AutoMindz",
    "url": DEFAULT_DOMAIN,
    "description": "AI-powered B2B cold email outreach, multi-inbox Gmail rotation, automated follow-up sequences, and live website email finder platform.",
    "foundingDate": "2024",
    "email": "automindzdigitallabs@gmail.com",
    "logo": {
        "@type": "ImageObject",
        "url": `${DEFAULT_DOMAIN}/og-image.jpg`,
        "width": 1200,
        "height": 630
    },
    "contactPoint": {
        "@type": "ContactPoint",
        "contactType": "customer support",
        "email": "automindzdigitallabs@gmail.com",
        "availableLanguage": ["English"]
    }
};

function extractArticleMetadata(schemaNode) {
    const out = { publishedTime: '', modifiedTime: '', isArticle: false };
    const visit = (node) => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) {
            node.forEach(visit);
            return;
        }
        if (Array.isArray(node['@graph'])) {
            node['@graph'].forEach(visit);
        }
        const typeVal = node['@type'];
        const isArt =
            typeVal === 'Article' ||
            typeVal === 'BlogPosting' ||
            typeVal === 'NewsArticle' ||
            (Array.isArray(typeVal) && typeVal.some((t) => ['Article', 'BlogPosting', 'NewsArticle'].includes(t)));
        if (isArt) {
            out.isArticle = true;
            if (!out.publishedTime && node.datePublished) out.publishedTime = String(node.datePublished);
            if (!out.modifiedTime && node.dateModified) out.modifiedTime = String(node.dateModified);
        }
    };
    visit(schemaNode);
    return out;
}

export default function SEO({
    title,
    description,
    name = 'AutoMindz',
    type = 'website',
    url = DEFAULT_DOMAIN,
    canonical = null,
    image = null,
    keywords = '',
    noIndex = false,
    customSchema = null,
    schema = null,
    publishedTime = null,
    modifiedTime = null,
}) {
    const fullTitle = title.includes(name) ? title : `${title} | ${name}`;
    const targetUrl = canonical || url;
    const canonicalUrl = targetUrl.startsWith('http') ? targetUrl : `${DEFAULT_DOMAIN}${targetUrl}`;
    const ogImage = image || `${DEFAULT_DOMAIN}/og-image.jpg`;

    // Rich default Schema.org JSON-LD (for indexable pages)
    const schemaOrg = schema || customSchema || {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        "name": name,
        "applicationCategory": "BusinessApplication",
        "operatingSystem": "Web",
        "url": DEFAULT_DOMAIN,
        "description": description,
        "offers": {
            "@type": "Offer",
            "price": "0",
            "priceCurrency": "USD",
            "availability": "https://schema.org/OnlineOnly",
            "url": DEFAULT_DOMAIN
        },
        "creator": ORGANIZATION_SCHEMA
    };

    const metaFromSchema = extractArticleMetadata(schemaOrg);
    const resolvedType = type === 'website' && metaFromSchema.isArticle ? 'article' : type;
    const resolvedPublished = publishedTime || metaFromSchema.publishedTime;
    const resolvedModified = modifiedTime || metaFromSchema.modifiedTime || resolvedPublished;

    return (
        <Helmet>
            <title>{fullTitle}</title>
            <meta name="description" content={description} />
            {keywords && !noIndex && <meta name="keywords" content={keywords} />}
            {!noIndex && <link rel="canonical" href={canonicalUrl} />}

            {/* Robots Directive */}
            <meta name="robots" content={noIndex ? "noindex, nofollow" : "index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1"} />

            {!noIndex && (
                <>
                    {/* Open Graph / Facebook */}
                    <meta property="og:type" content={resolvedType} />
                    <meta property="og:site_name" content="AutoMindz Digital Labs" />
                    <meta property="og:locale" content="en_US" />
                    <meta property="og:url" content={canonicalUrl} />
                    <meta property="og:title" content={fullTitle} />
                    <meta property="og:description" content={description} />
                    <meta property="og:image" content={ogImage} />
                    <meta property="og:image:width" content="1200" />
                    <meta property="og:image:height" content="630" />
                    <meta property="og:image:alt" content={fullTitle} />
                    {resolvedType === 'article' && resolvedPublished && (
                        <meta property="article:published_time" content={resolvedPublished} />
                    )}
                    {resolvedType === 'article' && resolvedModified && (
                        <meta property="article:modified_time" content={resolvedModified} />
                    )}

                    {/* Twitter Card */}
                    <meta name="twitter:card" content="summary_large_image" />
                    <meta name="twitter:url" content={canonicalUrl} />
                    <meta name="twitter:title" content={fullTitle} />
                    <meta name="twitter:description" content={description} />
                    <meta name="twitter:image" content={ogImage} />

                    {/* Structured Data */}
                    <script type="application/ld+json">
                        {JSON.stringify(schemaOrg)}
                    </script>
                </>
            )}
        </Helmet>
    );
}
