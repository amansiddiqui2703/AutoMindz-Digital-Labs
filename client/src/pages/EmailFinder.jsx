import { useState, useRef, useMemo } from 'react';
import api from '../api/client';
import toast from 'react-hot-toast';
import { parseWebsiteList, exportFinderResultsCSV } from '../utils/domainParser';
import {
    Globe, Plus, Download, Loader2, CheckCircle, AlertCircle, Mail, XCircle, FileText,
    Play, StopCircle, PieChart, Phone, Facebook, Linkedin, Twitter, Instagram, Info,
    Copy, Check, RotateCw, Upload, Trash2, Shield
} from 'lucide-react';

export default function EmailFinder() {
    const [domainInput, setDomainInput] = useState('');
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [advancedMode, setAdvancedMode] = useState(false);
    const [selectedEmails, setSelectedEmails] = useState(new Set());
    const [progress, setProgress] = useState({ current: 0, total: 0, scanningUrl: '' });
    const [statusFilter, setStatusFilter] = useState('all'); // all | found | contact_form_only | not_found
    const [copiedAll, setCopiedAll] = useState(false);

    const stopRef = useRef(false);
    const fileInputRef = useRef(null);

    const parsedInput = useMemo(() => parseWebsiteList(domainInput, 100), [domainInput]);

    const visitSingleWebsite = async (domain) => {
        try {
            const endpoint = advancedMode ? '/advanced-finder/search' : '/finder/search';
            const res = await api.post(endpoint, { domain });
            return res.data.result;
        } catch (e) {
            return {
                url: domain,
                domain,
                status: 'error',
                error: e.response?.data?.error || 'Search failed',
                emails: { contact: [], editorial: [], advertising: [], support: [], other: [] },
                all_emails_flat: [],
                pages_checked: [],
                phones: [],
                socials: { linkedin: '', twitter: '', facebook: '', instagram: '' },
                title: '',
                description: '',
                notes: e.response?.data?.error || 'Could not visit website.',
            };
        }
    };

    const processDomainsOneByOne = async (domains, appendToExisting = false) => {
        setLoading(true);
        stopRef.current = false;
        setProgress({ current: 0, total: domains.length, scanningUrl: domains[0] || '' });

        let workingResults = appendToExisting ? [...results] : [];
        if (!appendToExisting) {
            setResults([]);
            setSelectedEmails(new Set());
        }

        for (let i = 0; i < domains.length; i++) {
            if (stopRef.current) break;

            const currentDomain = domains[i];
            setProgress({ current: i, total: domains.length, scanningUrl: currentDomain });

            const item = await visitSingleWebsite(currentDomain);
            if (stopRef.current) break;

            if (appendToExisting) {
                const idx = workingResults.findIndex((r) => (r.url === item.url || r.domain === item.domain || r.domain === currentDomain));
                if (idx >= 0) workingResults[idx] = item;
                else workingResults.push(item);
            } else {
                workingResults.push(item);
            }

            setResults([...workingResults]);
            setProgress({
                current: i + 1,
                total: domains.length,
                scanningUrl: i + 1 < domains.length ? domains[i + 1] : 'Done',
            });
        }

        setLoading(false);
        if (!stopRef.current && domains.length > 0) {
            const foundSites = workingResults.filter((r) => r.status === 'found').length;
            const totalEmails = workingResults.reduce((sum, r) => sum + (r.all_emails_flat?.length || 0), 0);
            toast.success(`Visited ${domains.length} website(s) 1-by-1. Found ${totalEmails} emails across ${foundSites} sites!`);
        }
    };

    const handleSearch = () => {
        if (!parsedInput.websites.length) {
            return toast.error('Paste at least 1 valid website URL or domain');
        }
        if (parsedInput.truncated) {
            toast(`Scanning first 100 unique websites (${parsedInput.totalUnique} entered).`, { icon: 'ℹ️' });
        }
        processDomainsOneByOne(parsedInput.websites, false);
    };

    const handleRetryFailed = () => {
        const failedDomains = results
            .filter((r) => ['error', 'timeout', 'blocked', 'not_found'].includes(r.status))
            .map((r) => r.url || r.domain)
            .filter(Boolean);
        if (!failedDomains.length) return toast('No failed or empty websites to retry');
        processDomainsOneByOne(failedDomains, true);
    };

    const stopSearch = () => {
        stopRef.current = true;
        setLoading(false);
        toast('Stopped visiting remaining websites');
    };

    const handleFileUpload = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (evt) => {
            const content = String(evt.target?.result || '');
            const parsed = parseWebsiteList(content, 100);
            if (!parsed.websites.length) {
                toast.error('No valid website URLs found in file');
                return;
            }
            setDomainInput(parsed.websites.join('\n'));
            toast.success(`Loaded ${parsed.websites.length} unique websites from ${file.name}`);
        };
        reader.readAsText(file);
        e.target.value = '';
    };

    const toggleEmail = (email) => {
        setSelectedEmails((prev) => {
            const next = new Set(prev);
            if (next.has(email)) next.delete(email);
            else next.add(email);
            return next;
        });
    };

    const selectAll = () => {
        const allEmails = results.flatMap((r) => r.all_emails_flat || []);
        setSelectedEmails(new Set(allEmails));
    };

    const copyAllEmails = () => {
        const allEmails = [...new Set(results.flatMap((r) => r.all_emails_flat || []))];
        if (!allEmails.length) return toast.error('No emails found to copy');
        navigator.clipboard.writeText(allEmails.join('\n'));
        setCopiedAll(true);
        toast.success(`Copied ${allEmails.length} unique emails!`);
        setTimeout(() => setCopiedAll(false), 2000);
    };

    const addToContacts = async () => {
        if (selectedEmails.size === 0) return toast.error('Select emails first');
        try {
            const emailsMapping = [...selectedEmails].map((email) => {
                const result = results.find((r) => (r.all_emails_flat || []).includes(email));
                return {
                    email,
                    domain: result?.domain || '',
                    phone: result?.phones?.[0] || '',
                    linkedin: result?.socials?.linkedin || '',
                    twitter: result?.socials?.twitter || '',
                    facebook: result?.socials?.facebook || '',
                    instagram: result?.socials?.instagram || '',
                    title: result?.title || '',
                    description: result?.description || '',
                };
            });
            const res = await api.post('/finder/add-to-contacts', { emails: emailsMapping });
            toast.success(`Added ${res.data.added} contacts`);
            setSelectedEmails(new Set());
        } catch (err) {
            toast.error(err.response?.data?.error || 'Failed to add contacts');
        }
    };

    const exportCSV = () => {
        if (!results.length) return;
        exportFinderResultsCSV(results, 'email_finder_results');
        toast.success('CSV exported!');
    };

    const getStatusBadge = (status) => {
        switch (status) {
            case 'found': return <span className="badge badge-success"><CheckCircle className="w-3 h-3 mr-1" /> Found</span>;
            case 'contact_form_only': return <span className="badge badge-warning"><FileText className="w-3 h-3 mr-1" /> Form Only</span>;
            case 'not_found': return <span className="badge bg-surface-200 text-surface-600"><XCircle className="w-3 h-3 mr-1" /> Not Found</span>;
            case 'timeout': return <span className="badge badge-danger"><AlertCircle className="w-3 h-3 mr-1" /> Timeout</span>;
            case 'blocked': return <span className="badge badge-danger"><XCircle className="w-3 h-3 mr-1" /> Blocked</span>;
            case 'error': return <span className="badge badge-danger"><AlertCircle className="w-3 h-3 mr-1" /> Error</span>;
            default: return <span className="badge badge-info"><Loader2 className="w-3 h-3 mr-1 animate-spin" /> Visiting</span>;
        }
    };

    const totalFound = results.filter((r) => r.status === 'found').length;
    const totalForms = results.filter((r) => r.status === 'contact_form_only').length;
    const totalNotFound = results.filter((r) => ['not_found', 'error', 'timeout', 'blocked'].includes(r.status)).length;
    const successRate = results.length > 0 ? Math.round(((totalFound + totalForms) / results.length) * 100) : 0;
    const totalEmailsScraped = results.reduce((sum, r) => sum + (r.all_emails_flat?.length || 0), 0);
    const progressPercent = progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0;

    const filteredResults = results.filter((r) => {
        if (statusFilter === 'all') return true;
        if (statusFilter === 'found') return r.status === 'found';
        if (statusFilter === 'contact_form_only') return r.status === 'contact_form_only';
        return ['not_found', 'error', 'timeout', 'blocked'].includes(r.status);
    });

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-3xl font-bold text-surface-900 dark:text-white">Email Hunter Agent</h1>
                <p className="text-surface-500 mt-1">Paste up to 100 websites — our crawler visits each site one-by-one (homepage, contact, about, team, privacy) to extract MX-verified emails.</p>
            </div>

            <div className="glass-card p-6">
                <div className="flex flex-wrap items-center gap-2 mb-4">
                    <Globe className="w-5 h-5 text-primary-500" />
                    <h3 className="font-semibold text-surface-900 dark:text-white">Paste up to 100 Website URLs</h3>
                    <div className="ml-auto flex items-center gap-3">
                        <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${parsedInput.truncated ? 'bg-amber-100 text-amber-700' : 'bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300'}`}>
                            {parsedInput.websites.length} / 100 websites ready
                            {parsedInput.duplicatesRemoved > 0 && ` (${parsedInput.duplicatesRemoved} duplicates removed)`}
                        </span>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".csv,.txt"
                            onChange={handleFileUpload}
                            className="hidden"
                        />
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={loading}
                            className="btn-secondary !py-1 !px-2.5 !text-xs"
                        >
                            <Upload className="w-3.5 h-3.5" /> Import CSV/TXT
                        </button>
                        {domainInput && !loading && (
                            <button
                                type="button"
                                onClick={() => setDomainInput('')}
                                className="text-xs text-surface-400 hover:text-red-500 flex items-center gap-1"
                            >
                                <Trash2 className="w-3.5 h-3.5" /> Clear
                            </button>
                        )}
                    </div>
                </div>

                <textarea
                    value={domainInput}
                    onChange={(e) => setDomainInput(e.target.value)}
                    className="input resize-y min-h-[160px] font-mono text-sm leading-relaxed"
                    placeholder={"Paste up to 100 websites (one per line or comma-separated):\nexample.com\nhttps://another-domain.com/contact\ntechnewsworld.com"}
                    rows={7}
                    disabled={loading}
                />

                {parsedInput.truncated && (
                    <p className="text-xs text-amber-600 mt-2">
                        You pasted {parsedInput.totalUnique} unique websites. The first 100 websites will be visited sequentially.
                    </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-4 mt-4">
                    <label className="flex items-center gap-2 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={advancedMode}
                            onChange={(e) => setAdvancedMode(e.target.checked)}
                            className="w-4 h-4 rounded border-surface-300 text-primary-500 focus:ring-primary-500"
                            disabled={loading}
                        />
                        <span className="text-sm font-medium text-surface-700 dark:text-surface-300 flex items-center gap-1.5">
                            <Shield className="w-4 h-4 text-primary-500" />
                            Enable Stealth Browser Mode (Auto-bypasses Cloudflare &amp; JS-rendered sites)
                        </span>
                    </label>

                    <div className="flex gap-3">
                        {!loading ? (
                            <button onClick={handleSearch} className="btn-primary w-full sm:w-auto px-8">
                                <Play className="w-4 h-4 mr-2" fill="currentColor" />
                                Visit Websites 1-by-1 ({parsedInput.websites.length})
                            </button>
                        ) : (
                            <button onClick={stopSearch} className="btn-danger w-full sm:w-auto px-8">
                                <StopCircle className="w-4 h-4 mr-2" />
                                Stop Scanning
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* Live Progress Panel */}
            {(loading || results.length > 0) && (
                <div className="glass-card p-6 border-l-4 border-l-primary-500">
                    <div className="flex flex-wrap justify-between items-end gap-4 mb-4">
                        <div>
                            <h3 className="font-semibold text-surface-900 dark:text-white flex items-center gap-2">
                                <PieChart className="w-4 h-4 text-primary-500" />
                                Live Sequential Crawler Dashboard
                            </h3>
                            {loading ? (
                                <p className="text-sm text-surface-500 mt-1 flex items-center gap-2 animate-pulse">
                                    <Loader2 className="w-3.5 h-3.5 animate-spin text-primary-500" />
                                    Visiting website {Math.min(progress.current + 1, progress.total)} / {progress.total}:{' '}
                                    <span className="font-mono font-semibold text-primary-600 dark:text-primary-400">{progress.scanningUrl}</span>
                                </p>
                            ) : (
                                <p className="text-xs text-surface-500 mt-1">
                                    Completed visiting {results.length} of {progress.total} websites.
                                </p>
                            )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {!loading && totalNotFound > 0 && (
                                <button onClick={handleRetryFailed} className="btn-secondary !text-sm">
                                    <RotateCw className="w-3.5 h-3.5" /> Retry Failed ({totalNotFound})
                                </button>
                            )}
                            <button onClick={selectAll} disabled={totalEmailsScraped === 0} className="btn-secondary !text-sm">Select All</button>
                            <button onClick={copyAllEmails} disabled={totalEmailsScraped === 0} className="btn-secondary !text-sm">
                                {copiedAll ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                                {copiedAll ? 'Copied!' : 'Copy All Emails'}
                            </button>
                            <button onClick={addToContacts} disabled={selectedEmails.size === 0} className="btn-primary !text-sm">
                                <Plus className="w-3.5 h-3.5" /> Add Contacts ({selectedEmails.size})
                            </button>
                            <button onClick={exportCSV} disabled={results.length === 0} className="btn-secondary !text-sm">
                                <Download className="w-3.5 h-3.5 text-primary-600" /> Export CSV
                            </button>
                        </div>
                    </div>

                    {/* Summary Stats Bar */}
                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-4 pt-4 border-t border-surface-200 dark:border-surface-700">
                        <div className="p-3 bg-surface-50 dark:bg-surface-800 rounded-lg">
                            <div className="text-xs text-surface-500 uppercase tracking-wider font-semibold">Sites Visited</div>
                            <div className="text-xl font-bold text-surface-900 dark:text-white mt-1">{results.length} / {progress.total}</div>
                        </div>
                        <div className="p-3 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-100 dark:border-green-800/30">
                            <div className="text-xs text-green-600 dark:text-green-400 uppercase tracking-wider font-semibold">Emails Found</div>
                            <div className="text-xl font-bold text-green-700 dark:text-green-300 mt-1">{totalEmailsScraped}</div>
                        </div>
                        <div className="p-3 bg-amber-50 dark:bg-amber-900/20 rounded-lg border border-amber-100 dark:border-amber-800/30">
                            <div className="text-xs text-amber-600 dark:text-amber-400 uppercase tracking-wider font-semibold">Contact Forms</div>
                            <div className="text-xl font-bold text-amber-700 dark:text-amber-300 mt-1">{totalForms}</div>
                        </div>
                        <div className="p-3 bg-red-50 dark:bg-red-900/20 rounded-lg border border-red-100 dark:border-red-800/30">
                            <div className="text-xs text-red-600 dark:text-red-400 uppercase tracking-wider font-semibold">Not Found</div>
                            <div className="text-xl font-bold text-red-700 dark:text-red-300 mt-1">{totalNotFound}</div>
                        </div>
                        <div className="p-3 bg-primary-50 dark:bg-primary-900/20 rounded-lg border border-primary-100 dark:border-primary-800/30">
                            <div className="text-xs text-primary-600 dark:text-primary-400 uppercase tracking-wider font-semibold">Success Rate</div>
                            <div className="text-xl font-bold text-primary-700 dark:text-primary-300 mt-1">{successRate}%</div>
                        </div>
                    </div>

                    {/* Progress Bar */}
                    {loading && (
                        <div className="w-full bg-surface-200 dark:bg-surface-800 rounded-full h-2.5 mb-4 overflow-hidden">
                            <div className="bg-primary-500 h-2.5 rounded-full transition-all duration-300 ease-out relative" style={{ width: `${progressPercent}%` }}>
                                <div className="absolute inset-0 bg-white/20 animate-pulse" />
                            </div>
                        </div>
                    )}

                    {/* Filter Pills */}
                    {results.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-2">
                            {[
                                { id: 'all', label: `All (${results.length})` },
                                { id: 'found', label: `Emails Found (${totalFound})` },
                                { id: 'contact_form_only', label: `Form Only (${totalForms})` },
                                { id: 'not_found', label: `Not Found / Errors (${totalNotFound})` },
                            ].map((tab) => (
                                <button
                                    key={tab.id}
                                    onClick={() => setStatusFilter(tab.id)}
                                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${statusFilter === tab.id
                                        ? 'bg-primary-500 text-white'
                                        : 'bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-300 hover:bg-surface-200'}`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* Results List */}
            {filteredResults.length > 0 && (
                <div className="space-y-4">
                    {[...filteredResults].reverse().map((r, i) => (
                        <div key={`${r.domain}-${i}`} className="glass-card p-5 animate-in slide-in-from-left max-h-[500px] overflow-auto">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 border-b border-surface-100 dark:border-surface-800 pb-3">
                                <div className="flex items-center gap-2 min-w-0">
                                    <Globe className="w-4 h-4 text-primary-500 flex-shrink-0" />
                                    <span className="font-semibold text-surface-900 dark:text-white truncate">{r.domain}</span>
                                    {r.pages_checked?.length > 0 && (
                                        <span className="text-xs text-surface-400 hidden sm:inline-block" title={r.pages_checked.join(', ')}>
                                            ({r.pages_checked.length} pages: {r.pages_checked.slice(0, 4).join(', ')}{r.pages_checked.length > 4 ? '…' : ''})
                                        </span>
                                    )}
                                </div>
                                <div className="flex items-center gap-3">
                                    {r.confidence && (
                                        <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${r.confidence === 'high' ? 'bg-green-100 text-green-700' : r.confidence === 'medium' ? 'bg-blue-100 text-blue-700' : 'bg-surface-200 text-surface-600'}`}>
                                            {r.confidence} Conf
                                        </span>
                                    )}
                                    {getStatusBadge(r.status)}
                                </div>
                            </div>

                            {(r.title || r.description || (r.phones && r.phones.length > 0) || (r.socials && Object.values(r.socials).some(Boolean))) && (
                                <div className="mb-4 p-4 bg-surface-50 dark:bg-surface-800/50 rounded-lg border border-surface-100 dark:border-surface-700">
                                    {r.title && <h4 className="font-bold text-surface-900 dark:text-white mb-1 flex items-center gap-2"><Info className="w-4 h-4 text-primary-500" /> {r.title}</h4>}
                                    {r.description && <p className="text-sm text-surface-600 dark:text-surface-400 mb-3">{r.description}</p>}

                                    <div className="flex flex-wrap gap-4 mt-2">
                                        {r.phones && r.phones.length > 0 && (
                                            <div className="flex items-center gap-2 text-sm text-surface-700 dark:text-surface-300">
                                                <Phone className="w-4 h-4 text-emerald-500" />
                                                <span>{r.phones.join(', ')}</span>
                                            </div>
                                        )}
                                        {r.socials && Object.values(r.socials).some(Boolean) && (
                                            <div className="flex items-center gap-2">
                                                {r.socials.linkedin && <a href={r.socials.linkedin} target="_blank" rel="noreferrer" className="text-blue-600 hover:text-blue-700"><Linkedin className="w-4 h-4" /></a>}
                                                {r.socials.twitter && <a href={r.socials.twitter} target="_blank" rel="noreferrer" className="text-sky-500 hover:text-sky-600"><Twitter className="w-4 h-4" /></a>}
                                                {r.socials.facebook && <a href={r.socials.facebook} target="_blank" rel="noreferrer" className="text-blue-700 hover:text-blue-800"><Facebook className="w-4 h-4" /></a>}
                                                {r.socials.instagram && <a href={r.socials.instagram} target="_blank" rel="noreferrer" className="text-pink-600 hover:text-pink-700"><Instagram className="w-4 h-4" /></a>}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {r.notes && <p className="text-xs leading-relaxed text-surface-500 mb-4">{r.notes}</p>}

                            {r.status === 'contact_form_only' && r.contact_form_url && (
                                <div className="p-3 bg-amber-50 dark:bg-amber-900/10 rounded border border-amber-100 dark:border-amber-800/30 text-sm">
                                    <span className="font-semibold text-amber-800 dark:text-amber-400 mr-2">Contact Form found:</span>
                                    <a href={r.contact_form_url} target="_blank" rel="noreferrer" className="text-primary-600 hover:underline">{r.contact_form_url}</a>
                                </div>
                            )}

                            {r.all_emails_flat?.length > 0 && (
                                <div className="space-y-4">
                                    {['contact', 'editorial', 'advertising', 'support', 'other'].map((category) => (
                                        r.emails?.[category]?.length > 0 && (
                                            <div key={category} className="space-y-1">
                                                <h4 className="text-xs font-semibold uppercase text-surface-400 pl-1">{category}</h4>
                                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                                                    {r.emails[category].map((email, j) => (
                                                        <label key={j} className="flex items-center gap-3 p-2.5 rounded-lg border border-surface-200 dark:border-surface-700 hover:border-primary-300 dark:hover:border-primary-700 bg-white dark:bg-surface-800/50 cursor-pointer transition-all">
                                                            <input
                                                                type="checkbox"
                                                                checked={selectedEmails.has(email)}
                                                                onChange={() => toggleEmail(email)}
                                                                className="w-4 h-4 rounded border-surface-300 text-primary-500 focus:ring-primary-500"
                                                            />
                                                            <Mail className="w-4 h-4 text-surface-400 flex-shrink-0" />
                                                            <span className="text-sm text-surface-900 dark:text-white font-medium truncate">{email}</span>
                                                        </label>
                                                    ))}
                                                </div>
                                            </div>
                                        )
                                    ))}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
