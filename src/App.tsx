import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { GrantStore } from './services/grantStore';
import { GrantApplication, EmailNotification, GrantStatus, AnalystProfile } from './types/grant';
import { GrantCRM } from './components/crm/GrantCRM';
import { DualReviewerModal } from './components/review/DualReviewerModal';
import { isSupabaseConfigured } from './services/supabase';
import { resolveReviewerIdentity } from './services/reviewerAssignment';
import { resolveReviewTokenSlot } from './services/reviewTokens';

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
  Lock,
  Unlock,
} from 'lucide-react';
import { AppLanguage, UI_COPY } from './constants/i18n';

export default function App() {
  const [activeTab, setActiveTab] = useState<
    'applications' | 'crm' | 'treemap' | 'analysts' | 'applicant' | 'email' | 'jotform' | 'docs'
  >('applications');

  const [applications, setApplications] = useState<GrantApplication[]>([]);
  const [analysts, setAnalysts] = useState<AnalystProfile[]>([]);
  const [notifications, setNotifications] = useState<EmailNotification[]>([]);

  // Active modal for review
  const [reviewingApp, setReviewingApp] = useState<GrantApplication | null>(null);
  const [lockedReviewerSlot, setLockedReviewerSlot] = useState<'r1' | 'r2' | null>(null);
  const [isCoordinatorUnlocked, setIsCoordinatorUnlocked] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return sessionStorage.getItem('grant_coordinator_unlocked') === '1';
  });
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [preselectedEmailApp, setPreselectedEmailApp] = useState<GrantApplication | null>(null);
  const [showDbModal, setShowDbModal] = useState<boolean>(false);
  const [isSyncingDb, setIsSyncingDb] = useState<boolean>(false);
  const deepLinkAppIdRef = useRef<string | null>(
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('app')?.trim() || null
      : null
  );
  const deepLinkTokenRef = useRef<string | null>(
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('token')?.trim() || null
      : null
  );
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

  // Auto-open application review modal when arriving via Google Chat ?app=<ID>&token=<TOKEN> deep link
  useEffect(() => {
    const targetId = deepLinkAppIdRef.current;
    if (!targetId || applications.length === 0) return;

    const matched = applications.find(
      (a) => a.id.toLowerCase() === targetId.toLowerCase()
    );
    if (!matched) return;

    const matchedSlot = resolveReviewTokenSlot(matched.reviewTokens, deepLinkTokenRef.current);
    deepLinkAppIdRef.current = null;
    deepLinkTokenRef.current = null;
    setActiveTab('applications');
    setLockedReviewerSlot(matchedSlot);
    setReviewingApp(matched);
    showToast(
      matchedSlot
        ? `Opened ${matched.id} in Blind Review Mode (${matchedSlot === 'r1' ? 'Analyst 1' : 'Analyst 2'}).`
        : `Opened assigned application ${matched.id} for Prescreening A–F.`
    );

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('app');
      url.searchParams.delete('token');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  }, [applications]);

  const handleUnlockCoordinator = async (
    passcode: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const clean = passcode.trim();
    if (!clean) {
      return { ok: false, error: 'Please enter the coordinator passcode.' };
    }
    try {
      const resp = await fetch('/api/coordinator-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: clean }),
      });
      const data = await resp.json().catch(() => ({ ok: false }));
      if (resp.ok && data?.ok) {
        setIsCoordinatorUnlocked(true);
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('grant_coordinator_unlocked', '1');
        }
        showToast('Coordinator mode unlocked. You can now reassign analysts & copy review links.');
        return { ok: true };
      }
      return { ok: false, error: data?.error || 'Incorrect coordinator passcode.' };
    } catch {
      return { ok: false, error: 'Unable to verify passcode on server.' };
    }
  };

  const handleLockCoordinator = () => {
    setIsCoordinatorUnlocked(false);
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('grant_coordinator_unlocked');
    }
    showToast('Coordinator mode locked.');
  };

  const buildChatReviewerPayload = (
    app: GrantApplication,
    analystList: AnalystProfile[],
    includePrivateTokens = true
  ) => {
    const r1Id = app.assignedReviewers?.[0];
    const r2Id = app.assignedReviewers?.[1];
    const r1Info = resolveReviewerIdentity(r1Id, analystList);
    const r2Info = resolveReviewerIdentity(r2Id, analystList);

    return {
      reviewer1: r1Info || app.reviewer1Vote
        ? {
            id: r1Id,
            name: r1Info?.name || app.reviewer1Vote?.reviewerName || r1Id || 'Analyst 1',
            email: r1Info?.email,
            voted: Boolean(app.reviewer1Vote),
            overallVote: app.reviewer1Vote?.overallVote,
            justification: app.reviewer1Vote?.justification,
            webhookUrl: r1Info?.googleChatWebhookUrl,
            reviewToken: includePrivateTokens ? app.reviewTokens?.r1 : undefined,
          }
        : undefined,
      reviewer2: r2Info || app.reviewer2Vote
        ? {
            id: r2Id,
            name: r2Info?.name || app.reviewer2Vote?.reviewerName || r2Id || 'Analyst 2',
            email: r2Info?.email,
            voted: Boolean(app.reviewer2Vote),
            overallVote: app.reviewer2Vote?.overallVote,
            justification: app.reviewer2Vote?.justification,
            webhookUrl: r2Info?.googleChatWebhookUrl,
            reviewToken: includePrivateTokens ? app.reviewTokens?.r2 : undefined,
          }
        : undefined,
    };
  };

  const postGoogleChatEvent = async (payload: Record<string, any>) => {
    try {
      const response = await fetch('/api/notify-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          appUrl: typeof window !== 'undefined' ? window.location.origin : undefined,
        }),
      });
      return (await response.json().catch(() => ({ ok: response.ok }))) as {
        ok?: boolean;
        skipped?: boolean;
        error?: string;
        mode?: 'private_analysts' | 'shared_space' | 'mixed';
        deliveredTargets?: string[];
      };
    } catch {
      return { ok: false, error: 'Unable to reach notification endpoint.' };
    }
  };

  const handleCreateApplication = (appData: any) => {
    const created = GrantStore.createApplication(appData);
    reloadData();
    showToast(`Application ${created.id} submitted successfully! Confirmation email dispatched.`);
    const currentAnalysts = GrantStore.getAnalysts();
    if (created.assignedReviewers?.length) {
      void postGoogleChatEvent({
        event: 'new_assignment',
        applicationId: created.id,
        companyName: created.company.name,
        productName: created.technology.productName,
        fundingRequested: created.market.fundingRequested,
        trlLevel: created.technology.trlLevel,
        crlLevel: created.technology.crlValidation?.crlLevel,
        ...buildChatReviewerPayload(created, currentAnalysts),
      });
    }
    return created;
  };

  const handleAssignReviewers = (appId: string, r1Id: string, r2Id: string) => {
    if (!r1Id || !r2Id || r1Id === r2Id) {
      showToast('Reviewer 1 and Reviewer 2 cannot be the same analyst.');
      return;
    }
    GrantStore.assignReviewers(appId, r1Id, r2Id);
    reloadData();
    const updatedApp = GrantStore.getApplications().find((a) => a.id === appId);
    const currentAnalysts = GrantStore.getAnalysts();
    if (updatedApp) {
      void postGoogleChatEvent({
        event: 'new_assignment',
        reassigned: true,
        applicationId: updatedApp.id,
        companyName: updatedApp.company.name,
        productName: updatedApp.technology.productName,
        fundingRequested: updatedApp.market.fundingRequested,
        trlLevel: updatedApp.technology.trlLevel,
        crlLevel: updatedApp.technology.crlValidation?.crlLevel,
        ...buildChatReviewerPayload(updatedApp, currentAnalysts),
      });
    }
    showToast(`Reviewers assigned for ${appId}. Notification sent to Google Chat & Email Log.`);
    setReviewingApp(null);
  };

  const handleSubmitPrescreeningVote = (
    appId: string,
    reviewerId: string,
    voteData: any
  ) => {
    const updated = GrantStore.submitPrescreeningVote(appId, reviewerId, voteData);
    reloadData();
    const currentAnalysts = GrantStore.getAnalysts();
    if (updated) {
      const bothDone = Boolean(updated.reviewer1Vote && updated.reviewer2Vote);
      const chatPayload = buildChatReviewerPayload(updated, currentAnalysts, !bothDone);
      if (!bothDone) {
        if (chatPayload.reviewer1) {
          delete chatPayload.reviewer1.overallVote;
          delete chatPayload.reviewer1.justification;
        }
        if (chatPayload.reviewer2) {
          delete chatPayload.reviewer2.overallVote;
          delete chatPayload.reviewer2.justification;
        }
      }
      void postGoogleChatEvent({
        event: 'prescreening_outcome',
        applicationId: updated.id,
        companyName: updated.company.name,
        productName: updated.technology.productName,
        fundingRequested: updated.market.fundingRequested,
        trlLevel: updated.technology.trlLevel,
        crlLevel: updated.technology.crlValidation?.crlLevel,
        outcome: updated.prescreeningOutcome || 'pending',
        rejectionReason: updated.rejectionReason,
        ...chatPayload,
      });
    }
    if (updated?.prescreeningOutcome === 'shortlisted') {
      showToast(`2 Shortlist votes recorded! ${appId} has been Shortlisted.`);
    } else if (updated?.prescreeningOutcome === 'group_discussion') {
      showToast(`Split vote (1-1) recorded for ${appId}. Flagged for Group Discussion.`);
    } else if (updated?.prescreeningOutcome === 'rejected') {
      showToast(`2 Do not shortlist votes recorded. ${appId} marked Rejected & applicant emailed.`);
    } else {
      showToast(`Vote submitted & sealed for ${appId}. Results unseal once the 2nd analyst votes.`);
    }
    setReviewingApp(null);
    setLockedReviewerSlot(null);
  };

  const handlePingGoogleChat = async (app: GrantApplication) => {
    const currentAnalysts = GrantStore.getAnalysts();
    const res = await postGoogleChatEvent({
      event: 'reminder',
      applicationId: app.id,
      companyName: app.company.name,
      productName: app.technology.productName,
      fundingRequested: app.market.fundingRequested,
      trlLevel: app.technology.trlLevel,
      crlLevel: app.technology.crlValidation?.crlLevel,
      ...buildChatReviewerPayload(app, currentAnalysts, true),
    });

    if (res.ok && !res.skipped) {
      const targets = res.deliveredTargets?.length ? ` (${res.deliveredTargets.join(', ')})` : '';
      showToast(`Google Chat reminder sent for ${app.id}${targets}!`);
    } else if (res.skipped) {
      showToast('No private analyst webhook or GOOGLE_CHAT_WEBHOOK_URL is configured yet.');
    } else {
      showToast(`Google Chat alert failed: ${res.error || 'Unknown error'}`);
    }
  };

  const handleTestAnalystWebhook = async (
    analyst: AnalystProfile
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await postGoogleChatEvent({
      event: 'test_analyst',
      applicationId: 'TEST-PING',
      companyName: 'MRANTI Private Space Check',
      reviewer1: {
        id: analyst.id,
        name: analyst.name,
        email: analyst.email,
        webhookUrl: analyst.googleChatWebhookUrl,
      },
    });
    if (res.ok) {
      showToast(`Private test alert sent to ${analyst.name}'s Google Chat Space!`);
      return { ok: true };
    }
    return { ok: false, error: res.error || 'Failed to send test alert.' };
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
    googleChatWebhookUrl?: string;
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
    updates: {
      name: string;
      email: string;
      specialization?: string;
      isActive?: boolean;
      googleChatWebhookUrl?: string;
    }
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
              onOpenReviewModal={(app) => {
                setLockedReviewerSlot(null);
                setReviewingApp(app);
              }}
              onAssignAnalyst={handleAssignAnalyst}
              onUpdateStatus={handleUpdateStatus}
              onPingGoogleChat={handlePingGoogleChat}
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
                setLockedReviewerSlot(null);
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
              isCoordinatorUnlocked={isCoordinatorUnlocked}
              onUnlockCoordinator={handleUnlockCoordinator}
              onLockCoordinator={handleLockCoordinator}
              onTestAnalystWebhook={handleTestAnalystWebhook}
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

      {/* Two-Analyst Prescreening Modal */}
      {reviewingApp && (
        <DualReviewerModal
          application={reviewingApp}
          analysts={analysts}
          lockedReviewerSlot={lockedReviewerSlot}
          isCoordinatorUnlocked={isCoordinatorUnlocked}
          onUnlockCoordinator={handleUnlockCoordinator}
          onLockCoordinator={handleLockCoordinator}
          onClose={() => {
            setReviewingApp(null);
            setLockedReviewerSlot(null);
          }}
          onSubmitReview={handleSubmitPrescreeningVote}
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
            <span>Review Workflow: <strong>2-Analyst Prescreening (A–F)</strong></span>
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
