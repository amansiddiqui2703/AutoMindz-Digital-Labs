import React from 'react';
import { Link } from 'react-router-dom';
import SEO from '../components/SEO.jsx';
import { 
    Zap, 
    Search, 
    Mail, 
    ShieldCheck, 
    Sparkles, 
    ArrowRight, 
    CheckCircle2, 
    FileText, 
    Globe, 
    Send,
    HelpCircle,
    ChevronRight,
    Users
} from 'lucide-react';

export default function FreeTools() {
    const CANONICAL_URL = "https://automindzdigitallabs.online/free-tools";

    const toolsList = [
        {
            id: 'email-finder',
            title: 'Free B2B Email Finder',
            badge: 'Live & 100% Free',
            badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
            description: 'Extract verified business emails, direct contact details, phone numbers, and LinkedIn profiles directly from any company website or domain URL.',
            icon: Search,
            href: '/free-tools/email-finder',
            ctaText: 'Use Free Email Finder',
            isAvailable: true,
            features: [
                'Live website crawler (no stale database)',
                'Classifies emails: Contact, Editorial, Support & Executive',
                'Bypasses Cloudflare & Bot Protection',
                '1-Click CSV export & clipboard copy'
            ]
        },
        {
            id: 'subject-line-generator',
            title: 'AI Cold Email Subject Line Scorer',
            badge: 'Free Utility',
            badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
            description: 'Generate and score high-converting B2B cold email subject lines based on psychology frameworks (AIDA, Curiosity, PAS) and test spam triggers.',
            icon: Sparkles,
            href: '/blog/how-to-write-cold-emails-that-get-replies',
            ctaText: 'View Subject Line Playbook',
            isAvailable: true,
            features: [
                'Spam trigger word detection',
                'Curiosity vs. direct pitch benchmarking',
                'Mobile character length checker (<45 chars)',
                'Framework generator based on 10,000+ sent emails'
            ]
        },
        {
            id: 'deliverability-checklist',
            title: 'Email Deliverability & DNS Auditor',
            badge: 'Free Checklist & Guide',
            badgeColor: 'bg-purple-50 text-purple-700 border-purple-200',
            description: 'Audit your cold email infrastructure: step-by-step SPF, DKIM, DMARC, and custom tracking domain configuration to guarantee 99%+ inbox placement.',
            icon: ShieldCheck,
            href: '/blog/cold-email-deliverability-checklist',
            ctaText: 'Run Deliverability Audit',
            isAvailable: true,
            features: [
                'SPF record format validator',
                'DMARC p=none to p=reject policy roadmap',
                'Google & Yahoo 2024+ sender requirement rules',
                'Horizontal inbox warmup protocol'
            ]
        },
        {
            id: 'multi-inbox-calculator',
            title: 'Multi-Inbox Sending Capacity Calculator',
            badge: 'Free Guide',
            badgeColor: 'bg-amber-50 text-amber-700 border-amber-200',
            description: 'Calculate exactly how many secondary Google Workspace accounts you need to safely hit 1,000+ cold emails per day without risking domain blacklisting.',
            icon: Mail,
            href: '/blog/multi-inbox-cold-email-rotation',
            ctaText: 'Calculate Sender Capacity',
            isAvailable: true,
            features: [
                'Safe daily limits per mailbox (30-50 sends)',
                'Gradual ramp-up scheduling formula',
                'Domain separation strategies',
                'Spam score risk estimation'
            ]
        }
    ];

    const faqs = [
        {
            q: "Are these tools completely free to use?",
            a: "Yes. All tools on AutoMindz Free Tools are 100% free with no credit card, trial expiration, or mandatory sign-up required. Anyone can extract business emails, audit deliverability, and use our growth frameworks immediately."
        },
        {
            q: "How does the Free B2B Email Finder extract emails?",
            a: "Unlike static B2B databases (like Apollo or ZoomInfo) which often have 30%+ bounce rates from stale employee records, our crawler scans the live website in real-time, decrypts protected email addresses, follows contact and about pages, and returns verified emails published by the company."
        },
        {
            q: "Can I export the emails I find into a CSV?",
            a: "Yes! Once the scan completes, you can download a structured CSV file with all extracted emails, domains, phone numbers, and social profiles with one click."
        },
        {
            q: "How does AutoMindz protect my email domain reputation?",
            a: "AutoMindz specializes in horizontal multi-inbox rotation. Rather than sending 500 emails from one address, AutoMindz splits sending volume across 10-20 secondary Google Workspace accounts with randomized delays, protecting your primary company domain."
        }
    ];

    return (
        <div className="min-h-screen bg-white text-slate-900 selection:bg-blue-100 selection:text-blue-900 font-sans">
            <SEO
                title="Free B2B Outreach & Lead Generation Tools | AutoMindz"
                description="Explore free B2B growth and cold outreach tools by AutoMindz. Extract verified business emails from websites, audit email deliverability, and scale sales pipeline."
                url={CANONICAL_URL}
                canonical={CANONICAL_URL}
                customSchema={{
                    "@context": "https://schema.org",
                    "@type": "CollectionPage",
                    "name": "AutoMindz Free B2B Outreach Tools Hub",
                    "url": CANONICAL_URL,
                    "description": "Collection of free B2B cold email outreach, website email finder, and deliverability audit tools.",
                    "provider": {
                        "@type": "Organization",
                        "name": "AutoMindz Digital Labs",
                        "url": "https://automindzdigitallabs.online"
                    }
                }}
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
                        <Link to="/free-tools" className="text-blue-600 font-semibold transition-colors">Free Tools</Link>
                        <Link to="/free-tools/email-finder" className="hover:text-blue-600 transition-colors">Email Finder</Link>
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
                        <span className="text-slate-900 font-semibold">Free Tools</span>
                    </nav>
                </div>
            </div>

            {/* Hero Section */}
            <section className="pt-12 pb-14 bg-gradient-to-b from-blue-50/50 via-white to-slate-50/30 border-b border-slate-200">
                <div className="max-w-5xl mx-auto px-6 text-center">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-100/70 border border-blue-200 text-xs font-semibold text-blue-800 uppercase tracking-wider mb-4 shadow-2xs">
                        <Sparkles className="w-3.5 h-3.5 text-blue-600" /> Free B2B Outreach Software & Growth Utilities
                    </div>
                    <h1 className="text-4xl sm:text-5xl font-black text-slate-950 tracking-tight leading-tight mb-4">
                        Free Outbound Marketing & <br />
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">
                            B2B Lead Generation Tools
                        </span>
                    </h1>
                    <p className="text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed">
                        Discover verified decision-maker emails, audit cold email deliverability, and optimize conversion rates. Free forever with zero sign-in required.
                    </p>
                </div>
            </section>

            {/* Tools Grid */}
            <section className="py-16 max-w-7xl mx-auto px-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    {toolsList.map((tool) => {
                        const Icon = tool.icon;
                        return (
                            <div 
                                key={tool.id} 
                                className="bg-white rounded-2xl border border-slate-200/90 p-8 shadow-xs hover:shadow-md hover:border-blue-300 transition-all duration-200 flex flex-col justify-between"
                            >
                                <div>
                                    <div className="flex items-center justify-between gap-4 mb-4">
                                        <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shadow-2xs">
                                            <Icon className="w-6 h-6" />
                                        </div>
                                        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${tool.badgeColor}`}>
                                            {tool.badge}
                                        </span>
                                    </div>
                                    <h2 className="text-2xl font-bold text-slate-950 tracking-tight mb-2">
                                        {tool.title}
                                    </h2>
                                    <p className="text-sm text-slate-600 leading-relaxed mb-6">
                                        {tool.description}
                                    </p>

                                    <div className="space-y-2.5 mb-8">
                                        {tool.features.map((feat, idx) => (
                                            <div key={idx} className="flex items-start gap-2.5 text-xs text-slate-700">
                                                <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                                                <span>{feat}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <Link
                                    to={tool.href}
                                    className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-xl font-semibold text-sm bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-colors"
                                >
                                    {tool.ctaText} <ArrowRight className="w-4 h-4" />
                                </Link>
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* Why Use AutoMindz Free Tools */}
            <section className="py-16 bg-slate-50 border-y border-slate-200">
                <div className="max-w-5xl mx-auto px-6">
                    <div className="text-center mb-12">
                        <h2 className="text-3xl font-bold text-slate-950 tracking-tight mb-3">
                            Why B2B Teams Choose AutoMindz Tools
                        </h2>
                        <p className="text-sm text-slate-600 max-w-xl mx-auto">
                            Modern cold outreach requires fresh data and protected sender reputation. Here is how our free tools give you an unfair advantage.
                        </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="bg-white p-6 rounded-xl border border-slate-200">
                            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-sm mb-4">
                                0%
                            </div>
                            <h3 className="font-bold text-slate-900 mb-2">Zero Stale Data</h3>
                            <p className="text-xs text-slate-600 leading-relaxed">
                                Traditional B2B contact lists are updated quarterly, leading to 25-40% bounce rates. Our tools scrape the live company domain on demand.
                            </p>
                        </div>

                        <div className="bg-white p-6 rounded-xl border border-slate-200">
                            <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-sm mb-4">
                                99%
                            </div>
                            <h3 className="font-bold text-slate-900 mb-2">Inbox Deliverability</h3>
                            <p className="text-xs text-slate-600 leading-relaxed">
                                Avoid the spam folder with multi-inbox sender rotation, SPF/DKIM verification, and human-like send pacing.
                            </p>
                        </div>

                        <div className="bg-white p-6 rounded-xl border border-slate-200">
                            <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-sm mb-4">
                                1-Click
                            </div>
                            <h3 className="font-bold text-slate-900 mb-2">Seamless Automation</h3>
                            <p className="text-xs text-slate-600 leading-relaxed">
                                Discovered emails can be exported to CSV or pushed directly to automated multi-stage follow-up campaigns.
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            {/* FAQ Section */}
            <section className="py-16 max-w-4xl mx-auto px-6">
                <div className="text-center mb-10">
                    <h2 className="text-2xl sm:text-3xl font-bold text-slate-950 tracking-tight mb-2">
                        Frequently Asked Questions
                    </h2>
                    <p className="text-xs text-slate-500">
                        Everything you need to know about AutoMindz Free Tools
                    </p>
                </div>

                <div className="space-y-4">
                    {faqs.map((faq, idx) => (
                        <div key={idx} className="bg-slate-50/70 border border-slate-200 rounded-xl p-6">
                            <h3 className="font-semibold text-slate-900 text-sm mb-2 flex items-center gap-2">
                                <HelpCircle className="w-4 h-4 text-blue-600 flex-shrink-0" />
                                {faq.q}
                            </h3>
                            <p className="text-xs text-slate-600 leading-relaxed pl-6">
                                {faq.a}
                            </p>
                        </div>
                    ))}
                </div>
            </section>

            {/* Bottom CTA Banner */}
            <section className="py-14 bg-gradient-to-r from-blue-600 to-indigo-700 text-white text-center">
                <div className="max-w-4xl mx-auto px-6">
                    <h2 className="text-3xl font-bold tracking-tight mb-3">
                        Ready to Scale Your Cold Outreach?
                    </h2>
                    <p className="text-blue-100 text-sm max-w-xl mx-auto mb-6 leading-relaxed">
                        Sign up for our Free Tier (50 emails/day, 200 contacts, Gmail integration) — free forever with no credit card required.
                    </p>
                    <Link
                        to="/register"
                        className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white text-blue-600 font-bold text-sm shadow-md hover:bg-blue-50 transition-colors"
                    >
                        Create Free Account <ArrowRight className="w-4 h-4" />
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

