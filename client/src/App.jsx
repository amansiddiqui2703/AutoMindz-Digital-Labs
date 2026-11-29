import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import ProtectedRoute from './components/layout/ProtectedRoute';
import ErrorBoundary from './components/ErrorBoundary'; // BUG FIX #35
import AnalyticsTracker from './components/AnalyticsTracker';
import { lazy, Suspense } from 'react';

// Lazy-loaded layout & page components for optimal code splitting & high PageSpeed
const AppLayout = lazy(() => import('./components/layout/AppLayout'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Pipeline = lazy(() => import('./pages/Pipeline'));
const SuppressionList = lazy(() => import('./pages/SuppressionList'));
const Campaigns = lazy(() => import('./pages/Campaigns'));
const CampaignDetail = lazy(() => import('./pages/CampaignDetail'));
const Compose = lazy(() => import('./pages/Compose'));
const Contacts = lazy(() => import('./pages/Contacts'));
const ContactDetail = lazy(() => import('./pages/ContactDetail'));
const EmailFinder = lazy(() => import('./pages/EmailFinder'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Accounts = lazy(() => import('./pages/Accounts'));
const Settings = lazy(() => import('./pages/Settings'));
const Billing = lazy(() => import('./pages/Billing'));
const Templates = lazy(() => import('./pages/Templates'));
const Landing = lazy(() => import('./pages/Landing'));
const VerifyEmail = lazy(() => import('./pages/VerifyEmail'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const Admin = lazy(() => import('./pages/Admin'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));
const Terms = lazy(() => import('./pages/Terms'));
const SmartLists = lazy(() => import('./pages/SmartLists'));
const Links = lazy(() => import('./pages/Links'));
const TeamPage = lazy(() => import('./pages/TeamPage'));
const TasksPage = lazy(() => import('./pages/TasksPage'));
const ActivityPage = lazy(() => import('./pages/ActivityPage'));
const InboxPage = lazy(() => import('./pages/InboxPage'));
const SeoTools = lazy(() => import('./pages/SeoTools'));
const TeamReports = lazy(() => import('./pages/TeamReports'));
const Sequences = lazy(() => import('./pages/Sequences'));
const Tools = lazy(() => import('./pages/Tools'));
const GoogleAuthSuccess = lazy(() => import('./pages/GoogleAuthSuccess'));
const BlogPost = lazy(() => import('./pages/BlogPost'));
const BlogIndex = lazy(() => import('./pages/BlogIndex'));
const BlogDeliverability = lazy(() => import('./pages/BlogDeliverability'));
const BlogSolveDroughts = lazy(() => import('./pages/BlogSolveDroughts'));
const BlogSpamIssues = lazy(() => import('./pages/BlogSpamIssues'));
const BlogEmailFinder = lazy(() => import('./pages/BlogEmailFinder'));
const BlogAiOutreach = lazy(() => import('./pages/BlogAiOutreach'));
const BlogMultiInbox = lazy(() => import('./pages/BlogMultiInbox'));
const BlogBuzzstreamAlternative = lazy(() => import('./pages/BlogBuzzstreamAlternative'));
const BlogBrevoAlternative = lazy(() => import('./pages/BlogBrevoAlternative'));
const BlogTopLinkBuildingAgenciesIndia = lazy(() => import('./pages/BlogTopLinkBuildingAgenciesIndia'));
const BlogGuestPostingFirms = lazy(() => import('./pages/BlogGuestPostingFirms'));
const BlogWriteColdEmailsReplies = lazy(() => import('./pages/BlogWriteColdEmailsReplies'));
const BlogAiOutreachCompleteGuide = lazy(() => import('./pages/BlogAiOutreachCompleteGuide'));
const BlogDeliverabilityChecklist = lazy(() => import('./pages/BlogDeliverabilityChecklist'));
const BlogBestColdEmailToolsStartups = lazy(() => import('./pages/BlogBestColdEmailToolsStartups'));
const BlogColdEmailVsLinkedin = lazy(() => import('./pages/BlogColdEmailVsLinkedin'));
const FreeTools = lazy(() => import('./pages/FreeTools'));
const FreeEmailFinder = lazy(() => import('./pages/FreeEmailFinder'));
const NotFound = lazy(() => import('./pages/NotFound'));

// Loading spinner for lazy-loaded routes
function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-50 dark:bg-surface-950">
      <div className="flex flex-col items-center gap-3">
        <div className="w-10 h-10 border-4 border-primary-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-surface-400">Loading...</p>
      </div>
    </div>
  );
}

function RootRoute() {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return <PageLoader />;
  }
  return isAuthenticated ? <Navigate to="/dashboard" replace /> : <Landing />;
}

export default function App() {
  return (
    <HelmetProvider>
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <AnalyticsTracker />
          {/* BUG FIX #35: Wrap with ErrorBoundary to catch page-level crashes */}
          <ErrorBoundary>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<RootRoute />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/verify/:token" element={<VerifyEmail />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password/:token" element={<ResetPassword />} />
              <Route path="/privacy-policy" element={<PrivacyPolicy />} />
              <Route path="/terms" element={<Terms />} />
              <Route path="/auth/google/success" element={<GoogleAuthSuccess />} />

              {/* Blog Routes */}
              <Route path="/blog" element={<BlogIndex />} />
              <Route path="/blog/top-link-building-agencies" element={<BlogTopLinkBuildingAgenciesIndia />} />
              <Route path="/blog/top-link-building-agencies-in-india" element={<Navigate to="/blog/top-link-building-agencies" replace />} />
              <Route path="/top-link-building-agencies" element={<Navigate to="/blog/top-link-building-agencies" replace />} />
              <Route path="/top-link-building-agencies-in-india" element={<Navigate to="/blog/top-link-building-agencies" replace />} />

              <Route path="/blog/guest-posting-and-content-writing-firms" element={<BlogGuestPostingFirms />} />
              <Route path="/blog/top-guest-posting-content-writing-firms" element={<Navigate to="/blog/guest-posting-and-content-writing-firms" replace />} />
              <Route path="/blog/guest-posting-content-writing-firms-west-virginia" element={<Navigate to="/blog/guest-posting-and-content-writing-firms" replace />} />
              <Route path="/guest-posting-and-content-writing-firms" element={<Navigate to="/blog/guest-posting-and-content-writing-firms" replace />} />

              <Route path="/blog/buzzstream-alternative-cold-outreach-link-building" element={<BlogBuzzstreamAlternative />} />
              <Route path="/buzzstream-alternative-cold-outreach-link-building" element={<Navigate to="/blog/buzzstream-alternative-cold-outreach-link-building" replace />} />

              <Route path="/blog/brevo-alternative-cold-email-outreach" element={<BlogBrevoAlternative />} />
              <Route path="/brevo-alternative-cold-email-outreach" element={<Navigate to="/blog/brevo-alternative-cold-email-outreach" replace />} />

              <Route path="/blog/how-to-find-business-emails-from-website" element={<BlogEmailFinder />} />
              <Route path="/how-to-find-business-emails-from-website" element={<Navigate to="/blog/how-to-find-business-emails-from-website" replace />} />

              <Route path="/blog/ai-cold-email-outreach-strategy" element={<BlogAiOutreach />} />
              <Route path="/ai-cold-email-outreach-strategy" element={<Navigate to="/blog/ai-cold-email-outreach-strategy" replace />} />

              <Route path="/blog/multi-inbox-cold-email-rotation" element={<BlogMultiInbox />} />
              <Route path="/multi-inbox-cold-email-rotation" element={<Navigate to="/blog/multi-inbox-cold-email-rotation" replace />} />

              <Route path="/blog/best-free-cold-email-software" element={<BlogPost />} />
              <Route path="/best-free-cold-email-software" element={<Navigate to="/blog/best-free-cold-email-software" replace />} />

              <Route path="/blog/deliverability-hacks" element={<BlogDeliverability />} />
              <Route path="/deliverability-hacks" element={<Navigate to="/blog/deliverability-hacks" replace />} />

              <Route path="/blog/solve-b2b-sales-droughts" element={<BlogSolveDroughts />} />
              <Route path="/solve-b2b-sales-droughts" element={<Navigate to="/blog/solve-b2b-sales-droughts" replace />} />

              <Route path="/blog/escaping-spam-folder" element={<BlogSpamIssues />} />
              <Route path="/escaping-spam-folder" element={<Navigate to="/blog/escaping-spam-folder" replace />} />

              <Route path="/blog/how-to-write-cold-emails-that-get-replies" element={<BlogWriteColdEmailsReplies />} />
              <Route path="/how-to-write-cold-emails-that-get-replies" element={<Navigate to="/blog/how-to-write-cold-emails-that-get-replies" replace />} />

              <Route path="/blog/ai-cold-email-outreach-complete-guide" element={<BlogAiOutreachCompleteGuide />} />
              <Route path="/ai-cold-email-outreach-complete-guide" element={<Navigate to="/blog/ai-cold-email-outreach-complete-guide" replace />} />

              <Route path="/blog/cold-email-deliverability-checklist" element={<BlogDeliverabilityChecklist />} />
              <Route path="/cold-email-deliverability-checklist" element={<Navigate to="/blog/cold-email-deliverability-checklist" replace />} />

              <Route path="/blog/best-cold-email-tools-for-startups" element={<BlogBestColdEmailToolsStartups />} />
              <Route path="/best-cold-email-tools-for-startups" element={<Navigate to="/blog/best-cold-email-tools-for-startups" replace />} />

              <Route path="/blog/cold-email-vs-linkedin-outreach" element={<BlogColdEmailVsLinkedin />} />
              <Route path="/cold-email-vs-linkedin-outreach" element={<Navigate to="/blog/cold-email-vs-linkedin-outreach" replace />} />

              {/* Free Public B2B Lead Generation & Outreach Tools */}
              <Route path="/free-tools" element={<FreeTools />} />
              <Route path="/free-tools/email-finder" element={<FreeEmailFinder />} />
              <Route path="/free-tools/b2b-email-finder" element={<Navigate to="/free-tools/email-finder" replace />} />
              <Route path="/free-email-finder" element={<Navigate to="/free-tools/email-finder" replace />} />
              <Route path="/tools/free-email-finder" element={<Navigate to="/free-tools/email-finder" replace />} />
              <Route element={<AppLayout />}>
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/pipeline" element={<Pipeline />} />
                <Route path="/campaigns" element={<Campaigns />} />
                <Route path="/campaigns/:id" element={<CampaignDetail />} />
                <Route path="/compose" element={<Compose />} />
                <Route path="/contacts" element={<Contacts />} />
                <Route path="/suppression" element={<SuppressionList />} />
                <Route path="/contacts/:id" element={<ContactDetail />} />
                <Route path="/sequences" element={<Sequences />} />

                <Route path="/inbox" element={<InboxPage />} />
                <Route path="/tools" element={<Tools />} />
                <Route path="/finder" element={<EmailFinder />} />
                <Route path="/analytics" element={<Analytics />} />
                <Route path="/accounts" element={<ProtectedRoute allowedRoles={['admin', 'manager', 'user']}><Accounts /></ProtectedRoute>} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/billing" element={<ProtectedRoute allowedRoles={['admin', 'manager', 'user']}><Billing /></ProtectedRoute>} />
                <Route path="/team-reports" element={<ProtectedRoute allowedRoles={['admin', 'manager']}><TeamReports /></ProtectedRoute>} />
                <Route path="/templates" element={<Templates />} />
                <Route path="/smart-lists" element={<SmartLists />} />
                <Route path="/links" element={<Links />} />
                <Route path="/team" element={<ProtectedRoute allowedRoles={['admin', 'manager', 'user']}><TeamPage /></ProtectedRoute>} />
                <Route path="/tasks" element={<TasksPage />} />
                <Route path="/activity" element={<ActivityPage />} />
                <Route path="/seo" element={<SeoTools />} />
                <Route path="/admin" element={<ProtectedRoute allowedRoles={['admin']}><Admin /></ProtectedRoute>} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
          </ErrorBoundary>
        </BrowserRouter>
        <Toaster position="top-right" toastOptions={{
          style: { background: '#1e293b', color: '#fff', borderRadius: '12px', fontSize: '14px' },
          success: { iconTheme: { primary: '#22c55e', secondary: '#fff' } },
          error: { iconTheme: { primary: '#ef4444', secondary: '#fff' } },
        }} />
      </AuthProvider>
    </ThemeProvider>
    </HelmetProvider>
  );
}
