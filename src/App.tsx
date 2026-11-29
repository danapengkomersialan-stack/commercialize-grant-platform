import React, { useState, useEffect, Suspense, lazy } from 'react';
import { GrantStore } from './services/grantStore';
import { GrantApplication, EmailNotification, GrantStatus, AnalystProfile } from './types/grant';
import { GrantCRM } from './components/crm/GrantCRM';
import { DualReviewerModal } from './components/review/DualReviewerModal';
import { isSupabaseConfigured } from './services/supabase';

const AnalystDirectory = lazy(() =>
  import('./components/crm/AnalystDirectory').then((m) => ({ default: m.AnalystDirectory }))
);
const TreemapChart = lazy(() =>
  import('./components/dashboard/TreemapChart').then((m) => ({ default: m.TreemapChart }))
);
const ApplicantPortal = lazy(() =>
  import('./components/applicant/ApplicantPortal').then((m) => ({ default: m.ApplicantPortal }))
);
const EmailCenter = lazy(() =>
  import('./components/email/EmailCenter').then((m) => ({ default: m.EmailCenter }))
);
const JotformHub = lazy(() =>
  import('./components/jotform/JotformHub').then((m) => ({ default: m.JotformHub }))
);
const DocumentationHub = lazy(() =>
  import('./components/docs/DocumentationHub').then((m) => ({ default: m.DocumentationHub }))
);
const DatabaseConfigModal = lazy(() =>
  import('./components/common/DatabaseConfigModal').then((m) => ({ default: m.DatabaseConfigModal }))
);
import {
  Building2,
  PieChart,
  UserCheck,
  Mail,
  Webhook,
  BookOpen,
  FileSpreadsheet,
  RotateCcw,
  Download,
  CheckCircle2,
  HelpCircle,
  Database,
  Languages,
} from 'lucide-react';
import { AppLanguage, UI_COPY } from './constants/i18n';

export default function App() {
  const [activeTab, setActiveTab] = useState<
    'applications' | 'crm' | 'treemap' | 'analysts' | 'applicant' | 'email' | 'jotform' | 'docs'
  >('applications');

  const [applications, setApplications] = useState<GrantApplication[]>([]);
  const [analysts, setAnalysts] = useState<AnalystProfile[]>([]);
  const [notifications, setNotifications] = useState<EmailNotification[]>([]);
  const [baselineThreshold, setBaselineThreshold] = useState<number>(75.0);

  // Active modal for review
  const [reviewingApp, setReviewingApp] = useState<GrantApplication | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [preselectedEmailApp, setPreselectedEmailApp] = useState<GrantApplication | null>(null);
  const [showDbModal, setShowDbModal] = useState<boolean>(false);
  const [isSyncingDb, setIsSyncingDb] = useState<boolean>(false);
  const [lang, setLang] = useState<AppLanguage>(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('grant_ui_lang') : null;
    return saved === 'ms' ? 'ms' : 'en';
  });

  const handleToggleLang = (next: AppLanguage) => {
    setLang(next);
    localStorage.setItem('grant_ui_lang', next);
  };

  const t = UI_COPY[lang];

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const reloadData = () => {
    setApplications(GrantStore.getApplications());
    setAnalysts(GrantStore.getAnalysts());
    setNotifications(GrantStore.getNotifications());
    setBaselineThreshold(GrantStore.getBaselineThreshold());
  };

  const handleSyncFromSupabase = async (showFeedback = false) => {
    setIsSyncingDb(true);
    try {
      const [appRes, analystRes] = await Promise.all([
        GrantStore.syncApplicationsFromSupabase(),
        GrantStore.syncAnalystsFromSupabase(),
      ]);
      setApplications(appRes.applications);
      setNotifications(appRes.notifications);
      setBaselineThreshold(appRes.baselineThreshold);
      setAnalysts(analystRes.analysts);

      if (showFeedback) {
        if (appRes.error) {
          showToast(`Supabase sync warning: ${appRes.error}`);
        } else if (!appRes.syncedFromDb && !isSupabaseConfigured()) {
          showToast('Supabase env vars not set in browser. Click "DB / Env" to check setup.');
        } else if (appRes.dbCount > 0) {
          showToast(
            `Synced ${appRes.dbCount} application${appRes.dbCount === 1 ? '' : 's'} & ${analystRes.analysts.length} analysts from Supabase.`
          );
        } else {
          showToast(
            `Supabase connected (0 applications in DB yet). ${analystRes.analysts.length} analysts synced.`
          );
        }
      }
      return appRes;
    } finally {
      setIsSyncingDb(false);
    }
  };

  const handleClearAllApplications = async () => {
    const res = await GrantStore.clearAllApplications();
    setApplications([]);
    setNotifications([]);
    if (res.ok) {
      showToast('All applications cleared from database & CRM. Analysts preserved.');
    } else {
      showToast(`Cleared local CRM cache; DB warning: ${res.error || 'Unknown error'}`);
    }
    return res;
  };

  useEffect(() => {
    reloadData();
    void handleSyncFromSupabase(false);

    const interval = window.setInterval(async () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      try {
        const [appRes, analystRes] = await Promise.all([
          GrantStore.syncApplicationsFromSupabase(),
          GrantStore.syncAnalystsFromSupabase(),
        ]);
        if (appRes.syncedFromDb) {
          setApplications(appRes.applications);
          setNotifications(appRes.notifications);
          setBaselineThreshold(appRes.baselineThreshold);
        }
        if (analystRes.syncedFromDb) {
          setAnalysts(analystRes.analysts);
        }
      } catch {
        // silent background poll
      }
    }, 10000);

    return () => window.clearInterval(interval);
  }, []);

  const handleCreateApplication = (appData: any) => {
    const created = GrantStore.createApplication(appData);
    reloadData();
    showToast(`Application ${created.id} submitted successfully! Confirmation email dispatched.`);
    return created;
  };

  const handleAssignReviewers = (appId: string, r1Id: string, r2Id: string) => {
    if (!r1Id || !r2Id || r1Id === r2Id) {
      showToast('Reviewer 1 and Reviewer 2 cannot be the same analyst.');
      return;
    }
    GrantStore.assignReviewers(appId, r1Id, r2Id);
    reloadData();
    showToast(`Reviewers assigned for ${appId}. Review invitations dispatched via email.`);
    setReviewingApp(null);
  };

  const handleSubmitReviewScore = (
    appId: string,
    reviewerId: string,
    scoreData: any
  ) => {
    const updated = GrantStore.submitReviewScore(appId, reviewerId, scoreData);
    reloadData();
    if (updated?.baselinePassed && updated?.status === 'shortlisted') {
      showToast(`Review saved! Composite score (${updated.compositeScore}%) hit baseline. Promoted to Shortlisted!`);
    } else {
      showToast(`Reviewer evaluation recorded successfully for ${appId}.`);
    }
    setReviewingApp(null);
  };

  const handleAssignAnalyst = (appId: string, analystId: string) => {
    GrantStore.assignAnalyst(appId, analystId);
    reloadData();
    showToast(`Analyst assigned for application ${appId}. Due diligence phase started.`);
  };

  const handleAddAnalyst = async (input: {
    name: string;
    email: string;
    specialization?: string;
  }) => {
    const res = await GrantStore.createAnalyst(input);
    setAnalysts(res.analysts);
    if (res.analyst) {
      showToast(
        res.syncedToSupabase
          ? `Analyst ${res.analyst.name} added & saved to Supabase!`
          : `Analyst ${res.analyst.name} added to CRM.`
      );
    }
    return res;
  };

  const handleUpdateAnalyst = async (
    id: string,
    updates: { name: string; email: string; specialization?: string; isActive?: boolean }
  ) => {
    const res = await GrantStore.updateAnalyst(id, updates);
    setAnalysts(res.analysts);
    setApplications(GrantStore.getApplications());
    if (res.analyst && !res.error) {
      showToast(
        res.syncedToSupabase
          ? `Analyst ${res.analyst.name} updated in Supabase & CRM.`
          : `Analyst ${res.analyst.name} updated in CRM.`
      );
    }
    return res;
  };

  const handleToggleAnalystStatus = async (id: string, isActive: boolean) => {
    const res = await GrantStore.setAnalystStatus(id, isActive);
    setAnalysts(res.analysts);
    if (res.analyst && !res.error) {
      const label = isActive ? 'Active' : 'Inactive';
      showToast(
        res.syncedToSupabase
          ? `${res.analyst.name} set to ${label} in Supabase (data preserved).`
          : `${res.analyst.name} set to ${label} (data preserved).`
      );
    }
    return res;
  };

  const handleSyncAnalysts = async () => {
    const res = await GrantStore.syncAnalystsFromSupabase();
    setAnalysts(res.analysts);
    if (res.syncedFromDb) {
      showToast(`Synced ${res.analysts.length} analysts from Supabase.`);
    }
    return res;
  };

  const handleUpdateStatus = (appId: string, status: GrantStatus) => {
    GrantStore.updateApplication(appId, { status });
    reloadData();
    showToast(`Application status updated to ${status.replace(/_/g, ' ')}.`);
  };

  const handleUpdateBaseline = (val: number) => {
    GrantStore.setBaselineThreshold(val);
    setBaselineThreshold(val);
    showToast(`Shortlist baseline threshold updated to ${val}%.`);
  };

  const handleProcessJotform = (payload: any) => {
    const created = GrantStore.parseJotformWebhookPayload(payload);
    reloadData();
    showToast(`Jotform submission ingested! Reference ID: ${created.id}`);
    return created;
  };

  const handleDispatchEmail = (emailData: any) => {
    GrantStore.dispatchEmail(emailData);
    reloadData();
    showToast(`Notification email successfully delivered.`);
  };

  const handleResetData = () => {
    if (confirm('Reset application database to initial mock dataset?')) {
      GrantStore.resetToDefault();
      reloadData();
      showToast('Database reset to initial demo state.');
    }
  };

  const handleExportData = () => {
    const data = {
      applications: GrantStore.getApplications(),
      notifications: GrantStore.getNotifications(),
      baselineThreshold: GrantStore.getBaselineThreshold(),
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `commercialize_grant_backup_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="fixed top-4 right-4 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl border border-slate-700 flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Bar Contract (3 Zones: Brand, Nav Links, Primary CTA) */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40 px-6 py-3.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-bold text-base tracking-tight text-slate-900 whitespace-nowrap">
              Commercialize Grant Platform
            </span>
            <span className="text-slate-300">/</span>
            <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">
              Dana Pengkomersialan
            </span>
          </div>

          {/* Zone 2: Navigation Links */}
          <nav className="hidden lg:flex items-center gap-5 text-xs font-semibold text-slate-600">
            <button
              onClick={() => setActiveTab('applications')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 pb-1 ${
                activeTab === 'applications' ? 'text-sky-700 border-b-2 border-sky-600 font-bold' : ''
              }`}
            >
              {t.nav.applications}
            </button>
            <button
              onClick={() => setActiveTab('crm')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 pb-1 ${
                activeTab === 'crm' ? 'text-sky-700 border-b-2 border-sky-600 font-bold' : ''
              }`}
            >
              {t.nav.crm}
            </button>
            <button
              onClick={() => setActiveTab('treemap')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 pb-1 ${
                activeTab === 'treemap' ? 'text-sky-700 border-b-2 border-sky-600 font-bold' : ''
              }`}
            >
              {t.nav.treemap}
            </button>
            <button
              onClick={() => setActiveTab('analysts')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 pb-1 ${
                activeTab === 'analysts' ? 'text-sky-700 border-b-2 border-sky-600 font-bold' : ''
              }`}
            >
              {t.nav.analysts} ({analysts.filter((a) => a.isActive !== false).length})
            </button>
            <button
              onClick={() => setActiveTab('applicant')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 pb-1 ${
                activeTab === 'applicant' ? 'text-sky-700 border-b-2 border-sky-600 font-bold' : ''
              }`}
            >
              {t.nav.applicant}
            </button>
            <button
              onClick={() => setActiveTab('email')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 pb-1 ${
                activeTab === 'email' ? 'text-sky-700 border-b-2 border-sky-600 font-bold' : ''
              }`}
            >
              {t.nav.email} ({notifications.length})
            </button>
            <button
              onClick={() => setActiveTab('jotform')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 pb-1 ${
                activeTab === 'jotform' ? 'text-sky-700 border-b-2 border-sky-600 font-bold' : ''
              }`}
            >
              {t.nav.jotform}
            </button>
            <button
              onClick={() => setActiveTab('docs')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 pb-1 ${
                activeTab === 'docs' ? 'text-sky-700 border-b-2 border-sky-600 font-bold' : ''
              }`}
            >
              {t.nav.docs}
            </button>
          </nav>

          {/* Zone 3: Primary Action & Utilities */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Language Switcher (EN / BM) */}
            <div
              className="flex items-center bg-slate-100 border border-slate-200 rounded-lg p-0.5 text-[11px] font-bold"
              title="Switch UI Language (English / Bahasa Melayu)"
            >
              <Languages className="w-3.5 h-3.5 text-slate-500 ml-1.5 mr-1 hidden sm:block" />
              <button
                type="button"
                onClick={() => handleToggleLang('en')}
                className={`px-2 py-1 rounded-md transition-all ${
                  lang === 'en' ? 'bg-white text-sky-800 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => handleToggleLang('ms')}
                className={`px-2 py-1 rounded-md transition-all ${
                  lang === 'ms' ? 'bg-white text-sky-800 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                BM
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowDbModal(true)}
              title="Supabase Database & Environment Configuration"
              className={`px-2.5 py-1.5 border rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                isSupabaseConfigured()
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Database className="w-3.5 h-3.5 text-slate-600" />
              <span className="hidden sm:inline">
                {isSupabaseConfigured() ? 'Supabase: Active' : 'DB / Env'}
              </span>
              <span
                className={`w-2 h-2 rounded-full ${
                  isSupabaseConfigured() ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'
                }`}
              />
            </button>
            <button
              type="button"
              onClick={handleExportData}
              title="Download JSON Database Backup"
              className="p-2 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetData}
              title="Reset Database to Mock Sample"
              className="p-2 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('applicant')}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg shadow-sm transition-colors whitespace-nowrap shrink-0"
            >
              + New Application
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Tab Selector */}
      <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-2 overflow-x-auto flex items-center gap-2 text-xs">
        {[
          { key: 'applications', label: 'Applications' },
          { key: 'crm', label: 'Pipeline' },
          { key: 'treemap', label: 'Treemap' },
          { key: 'analysts', label: 'Analysts' },
          { key: 'applicant', label: 'Applicant' },
          { key: 'email', label: 'Emails' },
          { key: 'jotform', label: 'Jotform' },
          { key: 'docs', label: 'Docs (.md)' },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key as any)}
            className={`px-3 py-1 rounded-md whitespace-nowrap font-medium ${
              activeTab === t.key ? 'bg-sky-50 text-sky-700 font-bold' : 'text-slate-600'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-6">
        <Suspense
          fallback={
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
              Loading module...
            </div>
          }
        >
          {(activeTab === 'applications' || activeTab === 'crm') && (
            <GrantCRM
              applications={applications}
              analysts={analysts}
              baselineThreshold={baselineThreshold}
              onUpdateBaseline={handleUpdateBaseline}
              onOpenReviewModal={(app) => setReviewingApp(app)}
              onAssignAnalyst={handleAssignAnalyst}
              onUpdateStatus={handleUpdateStatus}
              onOpenEmailCenterWithRecipient={(app) => {
                setPreselectedEmailApp(app);
                setActiveTab('email');
              }}
              onDataRefresh={reloadData}
              onSyncFromSupabase={() => handleSyncFromSupabase(true)}
              isSyncingDb={isSyncingDb}
              lang={lang}
              forcedViewMode={activeTab === 'applications' ? 'table' : 'kanban'}
            />
          )}

          {activeTab === 'treemap' && (
            <TreemapChart
              applications={applications}
              onSelectApplication={(app) => {
                setReviewingApp(app);
              }}
            />
          )}

          {activeTab === 'analysts' && (
            <AnalystDirectory
              applications={applications}
              analysts={analysts}
              onAddAnalyst={handleAddAnalyst}
              onUpdateAnalyst={handleUpdateAnalyst}
              onToggleAnalystStatus={handleToggleAnalystStatus}
              onSyncAnalysts={handleSyncAnalysts}
              onOpenDbModal={() => setShowDbModal(true)}
              lang={lang}
            />
          )}

          {activeTab === 'applicant' && (
            <ApplicantPortal
              onSubmitApplication={handleCreateApplication}
              existingApplications={applications}
            />
          )}

          {activeTab === 'email' && (
            <EmailCenter
              notifications={notifications}
              applications={applications}
              onDispatchEmail={handleDispatchEmail}
              preselectedApp={preselectedEmailApp}
            />
          )}

          {activeTab === 'jotform' && (
            <JotformHub
              onProcessWebhook={handleProcessJotform}
              onViewApplication={() => {
                setActiveTab('crm');
              }}
              onSyncFromSupabase={() => handleSyncFromSupabase(false)}
            />
          )}

          {activeTab === 'docs' && <DocumentationHub />}
        </Suspense>
      </main>

      {/* Dual Reviewer Scoring Modal */}
      {reviewingApp && (
        <DualReviewerModal
          application={reviewingApp}
          analysts={analysts}
          baselineThreshold={baselineThreshold}
          onClose={() => setReviewingApp(null)}
          onSubmitReview={handleSubmitReviewScore}
          onAssignReviewers={handleAssignReviewers}
        />
      )}

      {/* Supabase Environment & Connectivity Modal */}
      {showDbModal && (
        <Suspense fallback={null}>
          <DatabaseConfigModal
            isOpen={showDbModal}
            applicationCount={applications.length}
            onClearAllApplications={handleClearAllApplications}
            onClose={() => {
              setShowDbModal(false);
              void handleSyncFromSupabase(true);
            }}
          />
        </Suspense>
      )}

      {/* Clean Institutional Footer */}
      <footer className="bg-white border-t border-slate-200 px-6 py-4 mt-auto">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <div>
            Commercialize Grant Platform &copy; 2026. Built for national commercialization grant governance and innovation acceleration.
          </div>
          <div className="flex items-center gap-4">
            <span>Baseline Threshold: <strong>{baselineThreshold}%</strong></span>
            <span>·</span>
            <span>Active Pipeline: <strong>{applications.length} Grants</strong></span>
            <span>·</span>
            <span>Stack: <strong>TypeScript / React / Node.js</strong></span>
          </div>
        </div>
      </footer>
    </div>
  );
}
