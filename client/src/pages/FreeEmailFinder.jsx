import React, { useState, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import SEO from '../components/SEO.jsx';
import api from '../api/client.js';
import toast from 'react-hot-toast';
import { parseWebsiteList, exportFinderResultsCSV } from '../utils/domainParser.js';
import {
    Zap,
    Search,
    Globe,
    Download,
    Copy,
    Check,
    CheckCircle2,
    AlertCircle,
    Mail,
    Phone,
    Linkedin,
    Twitter,
    Loader2,
    Sparkles,
    Shield,
    ArrowRight,
    ChevronRight,
    UserCheck,
    Send,
    StopCircle,
    RotateCw,
    HelpCircle
} from 'lucide-react';

export default function FreeEmailFinder() {
    const CANONICAL_URL = "https://automindzdigitallabs.online/free-tools/email-finder";

    const [domainInput, setDomainInput] = useState('');
    const [advancedMode, setAdvancedMode] = useState(false);
    const [loading, setLoading] = useState(false);
    const [results, setResults] = useState([]);
    const [progress, setProgress] = useState({ current: 0, total: 0, scanningUrl: '' });
    const [copiedEmail, setCopiedEmail] = useState(null);
    const [allCopied, setAllCopied] = useState(false);

    const stopRef = useRef(false);
    const parsedInput = useMemo(() => parseWebsiteList(domainInput, 100), [domainInput]);

    const visitWebsite = async (domain) => {
        try {
            const res = await api.post('/finder/public-search', {
                domain,
                advanced: advancedMode
            });
            if (res.data?.result) return res.data.result;
            throw new Error('Empty result');
        } catch (err) {
            return {
                url: domain,
                domain,
                status: 'error',
                rateLimited: err.response?.status === 429,
                error: err.response?.data?.error || 'Search failed',
                emails: { contact: [], editorial: [], advertising: [], support: [], other: [] },
                all_emails_flat: [],
                pages_checked: [],
                phones: [],
                socials: { linkedin: '', twitter: '', facebook: '', instagram: '' },
                notes: err.response?.data?.error || 'Unable to reach website.',
            };
        }
    };

    const runSequentialScan = async (domains, appendToExisting = false) => {
        setLoading(true);
        stopRef.current = false;
        setAllCopied(false);
        setProgress({ current: 0, total: domains.length, scanningUrl: domains[0] || '' });

        const working = appendToExisting ? [...results] : [];
        if (!appendToExisting) setResults([]);
        let abortedForRateLimit = false;

        for (let i = 0; i < domains.length; i++) {
            if (stopRef.current) break;
            const target = domains[i];
            setProgress({ current: i, total: domains.length, scanningUrl: target });

            const item = await visitWebsite(target);
            if (stopRef.current) break;

            if (appendToExisting) {
                const idx = working.findIndex((r) => r.url === item.url || r.domain === item.domain || r.domain === target);
                if (idx >= 0) working[idx] = item;
                else working.push(item);
            } else {
                working.push(item);
            }

            setResults([...working]);
            setProgress({
                current: i + 1,
                total: domains.length,
                scanningUrl: i + 1 < domains.length ? domains[i + 1] : 'Done',
            });

            if (item.rateLimited) {
                abortedForRateLimit = true;
                toast.error(item.error || 'Rate limit reached. Please wait a few minutes before retrying.');
                break;
            }
        }

        setLoading(false);
        if (!stopRef.current && !abortedForRateLimit && domains.length > 0) {
            const totalEmails = working.reduce((sum, r) => sum + (r.all_emails_flat?.length || 0), 0);
            if (totalEmails > 0) {
                toast.success(`Visited ${domains.length} website(s) 1-by-1 and found ${totalEmails} email${totalEmails > 1 ? 's' : ''}!`);
            } else {
                toast('Scan completed. No direct emails found on public pages.', { icon: 'ℹ️' });
            }
        }
    };

    const handleSearch = async (e) => {
        if (e) e.preventDefault();
        if (!parsedInput.websites.length) {
            toast.error('Please paste at least 1 website domain or URL (up to 100 websites)');
            return;
        }
        if (parsedInput.truncated) {
            toast(`Visiting the first 100 unique websites (${parsedInput.totalUnique} pasted).`, { icon: 'ℹ️' });
        }
        await runSequentialScan(parsedInput.websites, false);
    };

    const stopSearch = () => {
        stopRef.current = true;
        setLoading(false);
        toast('Stopped scanning remaining websites');
    };

    const retryFailed = () => {
        const failed = results
            .filter((r) => ['error', 'timeout', 'blocked', 'not_found'].includes(r.status))
            .map((r) => r.url || r.domain)
            .filter(Boolean);
        if (!failed.length) return;
        runSequentialScan(failed, true);
    };

    const copyToClipboard = async (email) => {
        try {
            if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
            await navigator.clipboard.writeText(email);
            setCopiedEmail(email);
            toast.success(`Copied ${email}`);
            setTimeout(() => setCopiedEmail(null), 2000);
        } catch {
            toast.error('Clipboard access blocked by browser');
        }
    };

    const allUniqueEmails = useMemo(
        () => [...new Set(results.flatMap((r) => r.all_emails_flat || []))],
        [results]
    );

    const copyAllEmails = async () => {
        if (!allUniqueEmails.length) return;
        try {
            if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
            await navigator.clipboard.writeText(allUniqueEmails.join('\n'));
            setAllCopied(true);
            toast.success(`Copied all ${allUniqueEmails.length} unique emails!`);
            setTimeout(() => setAllCopied(false), 2000);
        } catch {
            toast.error('Clipboard access blocked by browser');
        }
    };

    const exportCSV = () => {
        if (!results.length) return;
        exportFinderResultsCSV(results, 'free_email_finder_results');
        toast.success('Downloaded CSV successfully');
    };

    const sampleDomains = ['shopify.com', 'hubspot.com', 'linear.app', 'zapier.com'];

    const faqs = [
        {
            q: "How does the AutoMindz Free B2B Email Finder work?",
            a: "Our email discovery crawler crawls the target website in real-time. It inspects key discovery locations including homepage, /contact, /about, /team, /editorial, and legal disclosures. It decrypts obfuscated mailto links, Cloudflare email protection tokens, and HTML entities to retrieve authentic, published email addresses."
        },
        {
            q: "How accurate are the extracted email addresses?",
            a: "Unlike static database providers that guess email formats (e.g. first.last@company) and often deliver 30%+ bounce rates from departed employees, AutoMindz only returns emails actually discovered and validated directly on the target website, ensuring near-zero bounce rates."
        },
        {
            q: "What is Stealth Mode (Cloudflare & Bot Bypass)?",
            a: "Many enterprise and modern SaaS websites use Cloudflare, AWS WAF, or CAPTCHA challenges to block basic web scrapers. When you enable Stealth Mode, our crawler uses a headless Chromium browser instance with custom fingerprints and Googlebot user-agents to bypass bot challenges and read the rendered DOM."
        },
        {
            q: "Is this B2B Email Finder completely free?",
            a: "Yes. Our public tool is 100% free with no credit card, software installation, or account registration required. If you want to automate multi-inbox cold email campaigns to your discovered contacts, you can also create a free AutoMindz account (includes 50 emails/day and 200 contacts free forever)."
        },
        {
            q: "Is scraping business emails from company websites legal?",
            a: "Yes. In the United States (CAN-SPAM Act), European Union (GDPR legitimate interest for B2B), and internationally, scraping publicly available business contact information published by companies for commercial communication is legal, provided your cold emails include an opt-out link and accurate sender information."
        }
    ];

    const structuredSchema = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "SoftwareApplication",
                "name": "AutoMindz Free B2B Email Finder",
                "applicationCategory": "BusinessApplication",
                "operatingSystem": "Web",
                "url": CANONICAL_URL,
                "description": "Free B2B Email Finder to extract verified business emails, phone numbers, and social profiles directly from any company website URL.",
                "offers": {
                    "@type": "Offer",
                    "price": "0",
                    "priceCurrency": "USD",
                    "category": "FreeTool"
                },
                "publisher": {
                    "@type": "Organization",
                    "name": "AutoMindz Digital Labs",
                    "url": "https://automindzdigitallabs.online"
                }
            },
            {
                "@type": "FAQPage",
                "mainEntity": faqs.map(f => ({
                    "@type": "Question",
                    "name": f.q,
                    "acceptedAnswer": {
                        "@type": "Answer",
                        "text": f.a
                    }
                }))
            }
        ]
    };

    return (
        <div className="min-h-screen bg-white text-slate-900 selection:bg-blue-100 selection:text-blue-900 font-sans">
            <SEO
                title="Free B2B Email Finder — Extract Business Emails from Websites | AutoMindz"
                description="Free B2B Email Finder by AutoMindz. Extract verified business emails, direct contact details, phone numbers, and social profiles directly from any website in seconds."
                url={CANONICAL_URL}
                canonical={CANONICAL_URL}
                customSchema={structuredSchema}
            />

            {/* Sticky Header Navigation */}
            <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-xs">
                <nav className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
                    <Link to="/" className="flex items-center gap-2.5 group">
                        <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-sm">
                            <Zap className="w-5 h-5 fill-white" />
                        </div>
                        <div className="flex flex-col">
                            <span className="text-lg font-bold tracking-tight text-slate-950 flex items-center gap-1.5">
                                AutoMindz
                                <span className="text-[10px] uppercase font-semibold tracking-wider px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                                    Free Tools
                                </span>
                            </span>
                        </div>
                    </Link>

                    <div className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-600">
                        <Link to="/" className="hover:text-blue-600 transition-colors">Home</Link>
                        <Link to="/free-tools" className="hover:text-blue-600 transition-colors">All Free Tools</Link>
                        <Link to="/free-tools/email-finder" className="text-blue-600 font-semibold transition-colors">Email Finder</Link>
                        <Link to="/blog" className="hover:text-blue-600 transition-colors">Blog</Link>
                        <Link to="/blog/top-link-building-agencies" className="hover:text-blue-600 transition-colors">Top Agencies</Link>
                    </div>

                    <div className="flex items-center gap-3">
                        <Link to="/login" className="text-sm font-medium text-slate-700 hover:text-blue-600 px-3 py-1.5 transition-colors">
                            Sign In
                        </Link>
                        <Link
                            to="/register"
                            className="text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-lg shadow-sm transition-colors flex items-center gap-1.5"
                        >
                            Start Free <ArrowRight className="w-4 h-4" />
                        </Link>
                    </div>
                </nav>
            </header>

            {/* Breadcrumb Navigation */}
            <div className="bg-slate-50 border-b border-slate-200">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3">
                    <nav className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                        <Link to="/" className="hover:text-blue-600 transition-colors">Home</Link>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                        <Link to="/free-tools" className="hover:text-blue-600 transition-colors">Free Tools</Link>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                        <span className="text-slate-900 font-semibold">Free B2B Email Finder</span>
                    </nav>
                </div>
            </div>

            {/* Interactive Tool Hero Section */}
            <section className="pt-12 pb-16 bg-gradient-to-b from-blue-50/60 via-white to-slate-50/40 border-b border-slate-200">
                <div className="max-w-4xl mx-auto px-6 text-center">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-100/70 border border-blue-200 text-xs font-semibold text-blue-800 uppercase tracking-wider mb-4 shadow-2xs">
                        <Sparkles className="w-3.5 h-3.5 text-blue-600" /> Free Web Scraper & B2B Contact Discovery
                    </div>
                    <h1 className="text-4xl sm:text-5xl font-black text-slate-950 tracking-tight leading-tight mb-4">
                        Free B2B Email Finder: <br />
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">
                            Extract Business Emails From Any Website
                        </span>
                    </h1>
                    <p className="text-base sm:text-lg text-slate-600 max-w-2xl mx-auto mb-8 leading-relaxed">
                        Paste 1 or up to 100 company websites. Our autonomous crawler visits each website one-by-one and extracts MX-verified emails, phone numbers, and social handles in seconds.
                    </p>

                    {/* Search Card */}
                    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-lg p-6 sm:p-8 text-left max-w-3xl mx-auto">
                        <form onSubmit={handleSearch} className="space-y-4">
                            <div>
                                <div className="flex items-center justify-between mb-2">
                                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                                        Target Websites (Paste up to 100 URLs — 1 per line)
                                    </label>
                                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${parsedInput.truncated ? 'bg-amber-100 text-amber-800' : 'bg-blue-50 text-blue-700 border border-blue-200'}`}>
                                        {parsedInput.websites.length} / 100 websites
                                    </span>
                                </div>
                                <div className="relative">
                                    <Globe className="w-5 h-5 text-slate-400 absolute left-3.5 top-3.5" />
                                    <textarea
                                        value={domainInput}
                                        onChange={(e) => setDomainInput(e.target.value)}
                                        placeholder={"shopify.com\nhttps://hubspot.com\nlinear.app\n(Paste up to 100 websites — we visit each site 1-by-1!)"}
                                        rows={5}
                                        className="w-full pl-11 pr-4 py-3 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white text-slate-900 placeholder-slate-400 font-mono transition-all resize-y"
                                        disabled={loading}
                                    />
                                </div>
                            </div>

                            {/* Try sample domains */}
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 pt-1">
                                <span className="font-semibold">Quick test:</span>
                                {sampleDomains.map((sample) => (
                                    <button
                                        type="button"
                                        key={sample}
                                        onClick={() => setDomainInput(sample)}
                                        className="text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2 py-0.5 rounded-md transition-colors font-mono"
                                    >
                                        {sample}
                                    </button>
                                ))}
                                <button
                                    type="button"
                                    onClick={() => setDomainInput(sampleDomains.join('\n'))}
                                    className="text-indigo-700 hover:text-indigo-900 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2.5 py-0.5 rounded-md transition-colors font-semibold"
                                >
                                    Load All 4 Samples
                                </button>
                            </div>

                            {/* Options: Stealth Mode */}
                            <div className="pt-2 border-t border-slate-100 flex items-center justify-between flex-wrap gap-3">
                                <label className="flex items-center gap-2.5 cursor-pointer text-xs sm:text-sm text-slate-700 font-medium">
                                    <input
                                        type="checkbox"
                                        checked={advancedMode}
                                        onChange={(e) => setAdvancedMode(e.target.checked)}
                                        className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500"
                                        disabled={loading}
                                    />
                                    <span className="flex items-center gap-1.5">
                                        <Shield className="w-3.5 h-3.5 text-blue-600" />
                                        Enable Stealth Mode (Bypasses Cloudflare & JS Pages)
                                    </span>
                                </label>

                                {!loading ? (
                                    <button
                                        type="submit"
                                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl shadow-sm transition-all"
                                    >
                                        <Search className="w-4 h-4" /> Visit &amp; Find Emails ({parsedInput.websites.length || 0})
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={stopSearch}
                                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm rounded-xl shadow-sm transition-all"
                                    >
                                        <StopCircle className="w-4 h-4" /> Stop Scan
                                    </button>
                                )}
                            </div>
                        </form>

                        {/* Loading Progress */}
                        {loading && (
                            <div className="mt-6 pt-6 border-t border-slate-100 py-4 space-y-3">
                                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                                    <span className="flex items-center gap-2">
                                        <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                                        Visiting website {Math.min(progress.current + 1, progress.total)} of {progress.total}:{' '}
                                        <span className="font-mono text-blue-600">{progress.scanningUrl}</span>
                                    </span>
                                    <span>{progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0}%</span>
                                </div>
                                <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                                    <div
                                        className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                                        style={{ width: `${progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0}%` }}
                                    />
                                </div>
                                <p className="text-[11px] text-slate-500">
                                    Inspecting homepage, discovered contact/about/team/privacy pages, decrypting Cloudflare &amp; HTML obfuscation, and verifying MX records.
                                </p>
                            </div>
                        )}

                        {/* Search Results Display */}
                        {results.length > 0 && (
                            <div className="mt-6 pt-6 border-t border-slate-200 space-y-5">
                                {/* Summary Bar */}
                                <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                                    <div className="text-xs sm:text-sm text-slate-700 font-semibold">
                                        Visited <span className="text-slate-950">{results.length}</span> website(s) •{' '}
                                        <span className="text-emerald-700">{allUniqueEmails.length} unique emails found</span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        {!loading && results.some((r) => ['error', 'timeout', 'blocked', 'not_found'].includes(r.status)) && (
                                            <button
                                                type="button"
                                                onClick={retryFailed}
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 transition-colors"
                                            >
                                                <RotateCw className="w-3.5 h-3.5" /> Retry Failed
                                            </button>
                                        )}
                                        {allUniqueEmails.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={copyAllEmails}
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs"
                                            >
                                                {allCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                                                {allCopied ? 'Copied All!' : `Copy All (${allUniqueEmails.length})`}
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={exportCSV}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-100 transition-colors shadow-2xs"
                                        >
                                            <Download className="w-3.5 h-3.5" /> Export CSV
                                        </button>
                                    </div>
                                </div>

                                {/* Per-Website Cards */}
                                <div className="space-y-4 max-h-[600px] overflow-y-auto pr-1">
                                    {[...results].reverse().map((result, rIdx) => (
                                        <div key={`${result.domain}-${rIdx}`} className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-bold text-slate-900 text-sm font-mono">
                                                            {result.domain || result.url}
                                                        </span>
                                                        {result.status === 'found' ? (
                                                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                                <CheckCircle2 className="w-3 h-3 text-emerald-600" /> {result.all_emails_flat?.length || 0} Found
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                                                                {result.status}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {result.pages_checked?.length > 0 && (
                                                        <p className="text-[11px] text-slate-500 mt-0.5">
                                                            Pages visited ({result.pages_checked.length}): {result.pages_checked.join(', ')}
                                                        </p>
                                                    )}
                                                </div>
                                                {result.title && (
                                                    <span className="text-[11px] text-slate-500 truncate max-w-xs">{result.title}</span>
                                                )}
                                            </div>

                                            {result.all_emails_flat?.length > 0 ? (
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                    {result.all_emails_flat.map((email, idx) => (
                                                        <div
                                                            key={idx}
                                                            className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-200 hover:border-blue-300 transition-colors"
                                                        >
                                                            <div className="flex items-center gap-2 overflow-hidden">
                                                                <Mail className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
                                                                <span className="font-mono text-xs font-medium text-slate-900 truncate">
                                                                    {email}
                                                                </span>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() => copyToClipboard(email)}
                                                                className="text-slate-400 hover:text-blue-600 p-1 transition-colors flex-shrink-0"
                                                                title="Copy email"
                                                            >
                                                                {copiedEmail === email ? (
                                                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                                                ) : (
                                                                    <Copy className="w-3.5 h-3.5" />
                                                                )}
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                            ) : (
                                                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-center gap-2">
                                                    <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                                                    <span>{result.notes || 'No publicly exposed email found on this website. Try Stealth Mode for JS/Cloudflare sites.'}</span>
                                                </div>
                                            )}

                                            {(result.phones?.length > 0 || result.socials?.linkedin || result.socials?.twitter) && (
                                                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
                                                    {result.phones?.length > 0 && (
                                                        <div className="flex items-center gap-1">
                                                            <Phone className="w-3 h-3 text-slate-400" />
                                                            <span>{result.phones.join(', ')}</span>
                                                        </div>
                                                    )}
                                                    {result.socials?.linkedin && (
                                                        <a href={result.socials.linkedin} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-blue-600 hover:underline">
                                                            <Linkedin className="w-3 h-3" /> LinkedIn
                                                        </a>
                                                    )}
                                                    {result.socials?.twitter && (
                                                        <a href={result.socials.twitter} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-sky-600 hover:underline">
                                                            <Twitter className="w-3 h-3" /> Twitter / X
                                                        </a>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>

                                {/* Next Step Automation Banner */}
                                <div className="p-4 rounded-xl bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                                    <div>
                                        <h4 className="text-sm font-bold text-slate-900">
                                            Ready to reach out to these prospects?
                                        </h4>
                                        <p className="text-xs text-slate-600 mt-0.5">
                                            Launch multi-inbox cold email campaigns with automated follow-ups and anti-spam protection.
                                        </p>
                                    </div>
                                    <Link
                                        to="/register"
                                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-lg transition-colors shadow-2xs whitespace-nowrap"
                                    >
                                        Start Free Outreach <ArrowRight className="w-3.5 h-3.5" />
                                    </Link>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </section>

            {/* In-Depth 1,000+ Words SEO Content Guide */}
            <main className="max-w-4xl mx-auto px-6 py-16 space-y-16">
                
                {/* Section 1: How it Works */}
                <section className="space-y-4">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-700 uppercase tracking-wider shadow-2xs">
                        Autonomous Web Intelligence
                    </div>
                    <h2 className="text-3xl font-bold text-slate-950 tracking-tight">
                        How Does the Free B2B Email Finder Work?
                    </h2>
                    <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                        Finding verified corporate email addresses is often the biggest bottleneck in B2B cold outreach, digital PR, and sales prospecting. AutoMindz Free B2B Email Finder replaces manual website inspection with an autonomous web crawling engine that analyzes any target domain in real-time.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4">
                        <div className="bg-slate-50 p-5 rounded-xl border border-slate-200">
                            <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center font-bold text-xs mb-3">
                                01
                            </div>
                            <h3 className="font-bold text-slate-900 text-sm mb-1.5">Deep Path Traversal</h3>
                            <p className="text-xs text-slate-600 leading-relaxed">
                                Our crawler traverses high-yield discovery paths including <code className="text-blue-600 font-mono text-[11px]">/contact</code>, <code className="text-blue-600 font-mono text-[11px]">/about</code>, <code className="text-blue-600 font-mono text-[11px]">/team</code>, <code className="text-blue-600 font-mono text-[11px]">/editorial</code>, and legal disclosures.
                            </p>
                        </div>

                        <div className="bg-slate-50 p-5 rounded-xl border border-slate-200">
                            <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center font-bold text-xs mb-3">
                                02
                            </div>
                            <h3 className="font-bold text-slate-900 text-sm mb-1.5">XOR Token Decryption</h3>
                            <p className="text-xs text-slate-600 leading-relaxed">
                                Millions of modern websites use Cloudflare Email Protection (<code className="text-blue-600 font-mono text-[11px]">[email&nbsp;protected]</code>) to obfuscate emails. Our algorithm decrypts these XOR hashes dynamically.
                            </p>
                        </div>

                        <div className="bg-slate-50 p-5 rounded-xl border border-slate-200">
                            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center font-bold text-xs mb-3">
                                03
                            </div>
                            <h3 className="font-bold text-slate-900 text-sm mb-1.5">Contextual Categorization</h3>
                            <p className="text-xs text-slate-600 leading-relaxed">
                                Discovered emails are automatically categorized into Direct Contact, Editorial/PR, Support, and General inboxes so you know exactly which address to pitch.
                            </p>
                        </div>
                    </div>
                </section>

                {/* Section 2: Real-time Scraping vs Stale Databases */}
                <section className="space-y-4 pt-8 border-t border-slate-200">
                    <h2 className="text-3xl font-bold text-slate-950 tracking-tight">
                        Live Website Crawling vs. Stale B2B Databases
                    </h2>
                    <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                        Most sales intelligence tools (such as Apollo, ZoomInfo, or Lusha) rely on static, historical contact databases that are refreshed only once every several months. In today's dynamic B2B landscape where employee turnover rates exceed 25% annually, static databases lead to catastrophic bounce rates, burned sending domains, and spam flags.
                    </p>

                    <div className="overflow-x-auto pt-2">
                        <table className="w-full text-left text-xs sm:text-sm border-collapse border border-slate-200 rounded-xl overflow-hidden">
                            <thead className="bg-slate-100 text-slate-800 uppercase font-semibold text-[11px]">
                                <tr>
                                    <th className="p-3 border border-slate-200">Evaluation Factor</th>
                                    <th className="p-3 border border-slate-200 text-blue-700 bg-blue-50/50">AutoMindz Live Email Finder</th>
                                    <th className="p-3 border border-slate-200">Static B2B Database Providers</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 text-slate-700">
                                <tr>
                                    <td className="p-3 font-semibold text-slate-900 border border-slate-200">Data Freshness</td>
                                    <td className="p-3 text-emerald-700 bg-blue-50/20 font-semibold border border-slate-200">100% Real-Time (Extracted live)</td>
                                    <td className="p-3 border border-slate-200 text-rose-700">3-12 months old (High turnover decay)</td>
                                </tr>
                                <tr>
                                    <td className="p-3 font-semibold text-slate-900 border border-slate-200">Expected Bounce Rate</td>
                                    <td className="p-3 text-emerald-700 bg-blue-50/20 font-semibold border border-slate-200">&lt; 1.5% (Actually on website)</td>
                                    <td className="p-3 border border-slate-200 text-rose-700">15% – 35% (Outdated employee records)</td>
                                </tr>
                                <tr>
                                    <td className="p-3 font-semibold text-slate-900 border border-slate-200">Cost per Lookup</td>
                                    <td className="p-3 text-emerald-700 bg-blue-50/20 font-semibold border border-slate-200">Free forever ($0)</td>
                                    <td className="p-3 border border-slate-200">$0.10 to $0.80 per credit or costly monthly plans</td>
                                </tr>
                                <tr>
                                    <td className="p-3 font-semibold text-slate-900 border border-slate-200">Spam Trap Protection</td>
                                    <td className="p-3 text-emerald-700 bg-blue-50/20 font-semibold border border-slate-200">High (Filters bot domains & fake mailto)</td>
                                    <td className="p-3 border border-slate-200">Low (Recycled dead corporate mailboxes)</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </section>

                {/* Section 3: 5 Core Use Cases */}
                <section className="space-y-4 pt-8 border-t border-slate-200">
                    <h2 className="text-3xl font-bold text-slate-950 tracking-tight">
                        5 High-Converting Use Cases for Business Email Discovery
                    </h2>
                    <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                        Whether you are an SDR booking enterprise discovery calls, an SEO agency building authoritative backlinks, or a founder raising capital, extracting business emails unlocks targeted 1-to-1 conversations:
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
                        <div className="p-5 rounded-xl border border-slate-200 bg-white">
                            <h3 className="font-bold text-slate-900 text-sm mb-2 flex items-center gap-2">
                                <Send className="w-4 h-4 text-blue-600" /> 1. B2B Outbound Sales & Account-Based Marketing
                            </h3>
                            <p className="text-xs text-slate-600 leading-relaxed">
                                Identify decision-maker addresses for prospective client accounts. Pair discovered emails with our multi-inbox rotation platform to send 500+ personalized emails per day with zero deliverability degradation.
                            </p>
                        </div>

                        <div className="p-5 rounded-xl border border-slate-200 bg-white">
                            <h3 className="font-bold text-slate-900 text-sm mb-2 flex items-center gap-2">
                                <Globe className="w-4 h-4 text-indigo-600" /> 2. SEO Link Building & Digital PR Outreach
                            </h3>
                            <p className="text-xs text-slate-600 leading-relaxed">
                                Find the direct editorial and marketing contacts of top publications and niche blogs. Pitch guest contributions, resource link inclusions, and brand quotes directly to the editor's inbox instead of generic contact forms.
                            </p>
                        </div>

                        <div className="p-5 rounded-xl border border-slate-200 bg-white">
                            <h3 className="font-bold text-slate-900 text-sm mb-2 flex items-center gap-2">
                                <UserCheck className="w-4 h-4 text-emerald-600" /> 3. Executive Recruiting & Talent Acquisition
                            </h3>
                            <p className="text-xs text-slate-600 leading-relaxed">
                                Headhunters and hiring managers can bypass crowded LinkedIn InMail channels and reach candidate leadership directly with personalized compensation packages and opportunity briefs.
                            </p>
                        </div>

                        <div className="p-5 rounded-xl border border-slate-200 bg-white">
                            <h3 className="font-bold text-slate-900 text-sm mb-2 flex items-center gap-2">
                                <Sparkles className="w-4 h-4 text-purple-600" /> 4. Strategic Partnerships & Vendor Negotiation
                            </h3>
                            <p className="text-xs text-slate-600 leading-relaxed">
                                Connect with VP of Business Development, co-marketing leads, and strategic alliance coordinators without getting trapped in tier-1 customer support ticket queues.
                            </p>
                        </div>
                    </div>
                </section>

                {/* Section 4: Step-by-Step Playbook */}
                <section className="space-y-4 pt-8 border-t border-slate-200">
                    <h2 className="text-3xl font-bold text-slate-950 tracking-tight">
                        Step-by-Step: From Email Discovery to Closed Deals
                    </h2>
                    <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                        Finding the email address is only step one. Here is the proven 4-step outbound playbook used by high-growth startups to turn scraped emails into booked revenue:
                    </p>

                    <ol className="space-y-4 pt-2 text-xs sm:text-sm text-slate-700">
                        <li className="flex items-start gap-3">
                            <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center flex-shrink-0 mt-0.5">1</span>
                            <div>
                                <strong className="text-slate-900 block font-semibold mb-0.5">Extract and Validate Target Domain Contacts</strong>
                                Paste your target list into AutoMindz Free Email Finder. Download the resulting CSV containing contact emails, editorial addresses, and social handles.
                            </div>
                        </li>
                        <li className="flex items-start gap-3">
                            <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center flex-shrink-0 mt-0.5">2</span>
                            <div>
                                <strong className="text-slate-900 block font-semibold mb-0.5">Configure Secondary Inboxes with Horizontal Rotation</strong>
                                Never send cold campaigns from your primary corporate domain. Set up 3–5 secondary domains (e.g., <code className="text-blue-600 font-mono text-[11px]">companyoutreach.com</code>) on Google Workspace with full SPF, DKIM, and DMARC authentication.
                            </div>
                        </li>
                        <li className="flex items-start gap-3">
                            <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center flex-shrink-0 mt-0.5">3</span>
                            <div>
                                <strong className="text-slate-900 block font-semibold mb-0.5">Craft Hyper-Specific Cold Email Sequences</strong>
                                Use psychological copywriting frameworks like PAS (Problem-Agitation-Solution) or BAB (Before-After-Bridge). Keep the email under 90 words with one frictionless call to action.
                            </div>
                        </li>
                        <li className="flex items-start gap-3">
                            <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center flex-shrink-0 mt-0.5">4</span>
                            <div>
                                <strong className="text-slate-900 block font-semibold mb-0.5">Automate 2-Step Follow-Ups with Reply Detection</strong>
                                70% of replies occur on the second or third touchpoint. AutoMindz automatically stops follow-up sequences the exact second a prospect responds.
                            </div>
                        </li>
                    </ol>
                </section>

                {/* Section 5: FAQ Section */}
                <section className="space-y-6 pt-8 border-t border-slate-200">
                    <div>
                        <h2 className="text-3xl font-bold text-slate-950 tracking-tight mb-2">
                            Frequently Asked Questions (FAQ)
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-500">
                            Clear answers regarding accuracy, privacy, bot protection, and email outreach rules.
                        </p>
                    </div>

                    <div className="space-y-4">
                        {faqs.map((faq, idx) => (
                            <div key={idx} className="bg-slate-50/70 border border-slate-200 rounded-xl p-6">
                                <h3 className="font-semibold text-slate-900 text-sm sm:text-base mb-2 flex items-center gap-2">
                                    <HelpCircle className="w-4 h-4 text-blue-600 flex-shrink-0" />
                                    {faq.q}
                                </h3>
                                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed pl-6">
                                    {faq.a}
                                </p>
                            </div>
                        ))}
                    </div>
                </section>

                {/* Related Resources & Internal Linking */}
                <section className="pt-8 border-t border-slate-200">
                    <h3 className="text-xl font-bold text-slate-950 mb-4">
                        Recommended Outbound Playbooks & Guides
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Link
                            to="/blog/how-to-find-business-emails-from-website"
                            className="p-4 rounded-xl border border-slate-200 hover:border-blue-400 bg-white transition-all group"
                        >
                            <h4 className="font-bold text-sm text-slate-900 group-hover:text-blue-600 flex items-center justify-between">
                                How to Find Business Emails From Website (2026 Guide) <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600" />
                            </h4>
                            <p className="text-xs text-slate-500 mt-1">
                                Complete manual scraping tricks, Google dorks, and automated web crawler tactics.
                            </p>
                        </Link>

                        <Link
                            to="/blog/how-to-write-cold-emails-that-get-replies"
                            className="p-4 rounded-xl border border-slate-200 hover:border-blue-400 bg-white transition-all group"
                        >
                            <h4 className="font-bold text-sm text-slate-900 group-hover:text-blue-600 flex items-center justify-between">
                                Cold Emails That Get Replies (5 Frameworks) <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600" />
                            </h4>
                            <p className="text-xs text-slate-500 mt-1">
                                Proven psychological email templates that convert cold prospects into booked discovery calls.
                            </p>
                        </Link>

                        <Link
                            to="/blog/cold-email-deliverability-checklist"
                            className="p-4 rounded-xl border border-slate-200 hover:border-blue-400 bg-white transition-all group"
                        >
                            <h4 className="font-bold text-sm text-slate-900 group-hover:text-blue-600 flex items-center justify-between">
                                Cold Email Deliverability Checklist <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600" />
                            </h4>
                            <p className="text-xs text-slate-500 mt-1">
                                15-point technical audit covering SPF, DKIM, DMARC, warmup, and mailbox health.
                            </p>
                        </Link>

                        <Link
                            to="/blog/top-link-building-agencies"
                            className="p-4 rounded-xl border border-slate-200 hover:border-blue-400 bg-white transition-all group"
                        >
                            <h4 className="font-bold text-sm text-slate-900 group-hover:text-blue-600 flex items-center justify-between">
                                Top 10 Link Building Agencies (2027 Audit) <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600" />
                            </h4>
                            <p className="text-xs text-slate-500 mt-1">
                                Comprehensive ranking of best outreach and guest posting agencies for organic growth.
                            </p>
                        </Link>
                    </div>
                </section>
            </main>

            {/* Bottom Call to Action */}
            <section className="py-14 bg-gradient-to-r from-blue-600 to-indigo-700 text-white text-center">
                <div className="max-w-4xl mx-auto px-6">
                    <h2 className="text-3xl font-bold tracking-tight mb-3">
                        Turn Discovered Emails into Customers
                    </h2>
                    <p className="text-blue-100 text-sm max-w-xl mx-auto mb-6 leading-relaxed">
                        Start sending high-deliverability cold email campaigns today. Connect your Google Workspace accounts and get 50 sends/day free forever.
                    </p>
                    <Link
                        to="/register"
                        className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white text-blue-600 font-bold text-sm shadow-md hover:bg-blue-50 transition-colors"
                    >
                        Start Free Outreach <ArrowRight className="w-4 h-4" />
                    </Link>
                </div>
            </section>

            {/* Enterprise Footer */}
            <footer className="border-t border-slate-200 bg-slate-50 py-12">
                <div className="max-w-7xl mx-auto px-6">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-8 pb-10 border-b border-slate-200">
                        <div className="space-y-3">
                            <div className="flex items-center gap-2.5">
                                <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center text-white">
                                    <Zap className="w-4 h-4 fill-white" />
                                </div>
                                <span className="font-bold text-slate-900 text-base">AutoMindz Digital Labs</span>
                            </div>
                            <p className="text-xs text-slate-500 leading-relaxed">
                                AI-powered cold email outreach, multi-inbox deliverability rotation, and free B2B lead generation infrastructure built for scaling businesses.
                            </p>
                            <p className="text-xs text-slate-400">
                                &copy; {new Date().getFullYear()} AutoMindz Digital Labs. All rights reserved.
                            </p>
                        </div>

                        <div>
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-3">Free Tools</h4>
                            <ul className="space-y-2 text-xs text-slate-600">
                                <li>
                                    <Link to="/free-tools/email-finder" className="text-blue-600 hover:text-blue-700 font-medium transition-colors">
                                        Free B2B Email Finder
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/free-tools" className="hover:text-blue-600 transition-colors">
                                        Free Tools Hub
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/blog/cold-email-deliverability-checklist" className="hover:text-blue-600 transition-colors">
                                        Email Deliverability Audit
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/blog/how-to-write-cold-emails-that-get-replies" className="hover:text-blue-600 transition-colors">
                                        Subject Line Templates
                                    </Link>
                                </li>
                            </ul>
                        </div>

                        <div>
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-3">Outbound Guides</h4>
                            <ul className="space-y-2 text-xs text-slate-600">
                                <li>
                                    <Link to="/blog/how-to-find-business-emails-from-website" className="hover:text-blue-600 transition-colors">
                                        How to Find Business Emails from Website
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/blog/top-link-building-agencies" className="hover:text-blue-600 transition-colors">
                                        Top 10 Link Building Agencies 2027
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/blog/ai-cold-email-outreach-complete-guide" className="hover:text-blue-600 transition-colors">
                                        AI Cold Email Guide
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/blog/best-cold-email-tools-for-startups" className="hover:text-blue-600 transition-colors">
                                        Best Cold Email Software
                                    </Link>
                                </li>
                            </ul>
                        </div>

                        <div>
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-3">Platform & Legal</h4>
                            <ul className="space-y-2 text-xs text-slate-600">
                                <li>
                                    <Link to="/login" className="hover:text-blue-600 transition-colors">Client Sign In</Link>
                                </li>
                                <li>
                                    <Link to="/register" className="hover:text-blue-600 transition-colors">Start Free (50 Sends/Day)</Link>
                                </li>
                                <li>
                                    <Link to="/privacy-policy" className="hover:text-blue-600 transition-colors">Privacy Policy</Link>
                                </li>
                                <li>
                                    <Link to="/terms" className="hover:text-blue-600 transition-colors">Terms of Service</Link>
                                </li>
                            </ul>
                        </div>
                    </div>
                </div>
            </footer>
        </div>
    );
}

