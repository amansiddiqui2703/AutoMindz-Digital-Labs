import { Link } from 'react-router-dom';
import { Zap, ArrowLeft } from 'lucide-react';
import SEO from '../components/SEO.jsx';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col items-center justify-center px-6 py-16">
      <SEO
        title="Page Not Found | AutoMindz"
        description="The requested page could not be found on AutoMindz."
        noIndex={true}
      />
      <div className="max-w-md text-center">
        <div className="w-12 h-12 rounded-xl bg-blue-600 flex items-center justify-center text-white mx-auto mb-5 shadow-sm">
          <Zap className="w-6 h-6 fill-white" />
        </div>
        <p className="text-xs font-bold uppercase tracking-wider text-blue-600 mb-2">404 Error</p>
        <h1 className="text-3xl font-extrabold text-slate-950 tracking-tight mb-3">Page Not Found</h1>
        <p className="text-sm text-slate-600 mb-8 leading-relaxed">
          The URL you requested does not exist or has moved. Explore our main platform, free B2B tools, or cold outreach guides below.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Home
          </Link>
          <Link
            to="/free-tools/email-finder"
            className="px-5 py-2.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors"
          >
            Free Email Finder
          </Link>
          <Link
            to="/blog"
            className="px-5 py-2.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors"
          >
            Blog
          </Link>
        </div>
      </div>
    </div>
  );
}
