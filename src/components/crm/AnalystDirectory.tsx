import React, { useState } from 'react';
import { GrantApplication, AnalystProfile } from '../../types/grant';
import { GrantStore } from '../../services/grantStore';
import { isSupabaseConfigured } from '../../services/supabase';
import { AppLanguage, UI_COPY } from '../../constants/i18n';
import {
  getGoogleChatSpaceCode,
  validateGoogleChatWebhookUrl,
} from '../../services/googleChatWebhook';
import {
  Users,
  UserPlus,
  UserX,
  UserCheck,
  Pencil,
  RefreshCw,
  Database,
  X,
  Check,
  Lock,
  Unlock,
  MessageSquare,
  Send,
  ShieldCheck,
} from 'lucide-react';

interface AnalystDirectoryProps {
  applications: GrantApplication[];
  analysts: AnalystProfile[];
  onAddAnalyst: (input: {
    name: string;
    email: string;
    specialization?: string;
    googleChatWebhookUrl?: string;
  }) => Promise<{
    analyst?: AnalystProfile;
    analysts: AnalystProfile[];
    syncedToSupabase: boolean;
    error?: string;
  }>;
  onUpdateAnalyst: (
    id: string,
    updates: {
      name: string;
      email: string;
      specialization?: string;
      isActive?: boolean;
      googleChatWebhookUrl?: string;
    }
  ) => Promise<{
    analyst?: AnalystProfile;
    analysts: AnalystProfile[];
    syncedToSupabase: boolean;
    error?: string;
  }>;
  onToggleAnalystStatus: (
    id: string,
    isActive: boolean
  ) => Promise<{
    analyst?: AnalystProfile;
    analysts: AnalystProfile[];
    syncedToSupabase: boolean;
    error?: string;
  }>;
  onSyncAnalysts: () => Promise<{
    analysts: AnalystProfile[];
    syncedFromDb: boolean;
    error?: string;
  }>;
  onOpenDbModal: () => void;
  isCoordinatorUnlocked?: boolean;
  onUnlockCoordinator?: (passcode: string) => Promise<{ ok: boolean; error?: string }>;
  onLockCoordinator?: () => void;
  onTestAnalystWebhook?: (analyst: AnalystProfile) => Promise<{ ok: boolean; error?: string }>;
  lang?: AppLanguage;
}

export const AnalystDirectory: React.FC<AnalystDirectoryProps> = ({
  applications,
  analysts,
  onAddAnalyst,
  onUpdateAnalyst,
  onToggleAnalystStatus,
  onSyncAnalysts,
  onOpenDbModal,
  isCoordinatorUnlocked = false,
  onUnlockCoordinator,
  onLockCoordinator,
  onTestAnalystWebhook,
  lang = 'en',
}) => {
  const t = UI_COPY[lang].crm.analysts;

  // Add Analyst form state
  const [newAnalystName, setNewAnalystName] = useState('');
  const [newAnalystEmail, setNewAnalystEmail] = useState('');
  const [newAnalystSpec, setNewAnalystSpec] = useState('');
  const [newAnalystWebhook, setNewAnalystWebhook] = useState('');
  const [analystSaving, setAnalystSaving] = useState(false);
  const [analystSyncing, setAnalystSyncing] = useState(false);

  // Coordinator passcode unlock state
  const [showPasscodeBox, setShowPasscodeBox] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [passcodeError, setPasscodeError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  // Filter & feedback state
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [analystFeedback, setAnalystFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);
  const [confirmDeactivateId, setConfirmDeactivateId] = useState<string | null>(null);
  const [testingAnalystId, setTestingAnalystId] = useState<string | null>(null);

  // Edit Analyst modal state
  const [editingAnalyst, setEditingAnalyst] = useState<AnalystProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editSpec, setEditSpec] = useState('');
  const [editWebhook, setEditWebhook] = useState('');
  const [editIsActive, setEditIsActive] = useState<boolean>(true);
  const [editSaving, setEditSaving] = useState(false);
  const [editTesting, setEditTesting] = useState(false);

  const activeAnalysts = analysts.filter((a) => a.isActive !== false);
  const activeCount = activeAnalysts.length;
  const inactiveCount = analysts.length - activeCount;
  const connectedPrivateCount = activeAnalysts.filter((a) =>
    Boolean(getGoogleChatSpaceCode(a.googleChatWebhookUrl))
  ).length;

  const filteredAnalysts = analysts.filter((a) => {
    const active = a.isActive !== false;
    if (statusFilter === 'active') return active;
    if (statusFilter === 'inactive') return !active;
    return true;
  });

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUnlockCoordinator) return;
    setPasscodeError(null);
    setUnlocking(true);
    try {
      const res = await onUnlockCoordinator(passcodeInput);
      if (res.ok) {
        setPasscodeInput('');
        setShowPasscodeBox(false);
        if (editingAnalyst) {
          setEditWebhook(editingAnalyst.googleChatWebhookUrl || '');
        }
      } else {
        setPasscodeError(res.error || 'Incorrect coordinator passcode.');
      }
    } finally {
      setUnlocking(false);
    }
  };

  const handleCreateAnalystSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAnalystFeedback(null);
    if (!newAnalystName.trim() || !newAnalystEmail.trim()) {
      setAnalystFeedback({
        type: 'error',
        message: 'Please enter both analyst full name and MRANTI email.',
      });
      return;
    }

    if (isCoordinatorUnlocked && newAnalystWebhook.trim()) {
      const check = validateGoogleChatWebhookUrl(newAnalystWebhook);
      if (!check.valid) {
        setAnalystFeedback({
          type: 'error',
          message: check.error || 'Invalid Google Chat webhook URL.',
        });
        return;
      }
    }

    setAnalystSaving(true);
    try {
      const res = await onAddAnalyst({
        name: newAnalystName,
        email: newAnalystEmail,
        specialization: newAnalystSpec,
        googleChatWebhookUrl: isCoordinatorUnlocked ? newAnalystWebhook : undefined,
      });

      if (!res.analyst && res.error) {
        setAnalystFeedback({ type: 'error', message: res.error });
        return;
      }

      setNewAnalystName('');
      setNewAnalystEmail('');
      setNewAnalystSpec('');
      setNewAnalystWebhook('');

      if (res.syncedToSupabase && !res.error) {
        setAnalystFeedback({
          type: 'success',
          message: `${res.analyst?.name} (${res.analyst?.email}) saved to Supabase database and CRM directory.`,
        });
      } else if (res.error) {
        setAnalystFeedback({
          type: 'warning',
          message: res.error,
        });
      } else {
        setAnalystFeedback({
          type: 'warning',
          message: `${res.analyst?.name} added to local CRM. Connect Supabase in "DB / Env" to store in cloud PostgreSQL.`,
        });
      }
    } finally {
      setAnalystSaving(false);
    }
  };

  const handleOpenEditModal = (analyst: AnalystProfile) => {
    setConfirmDeactivateId(null);
    setEditingAnalyst(analyst);
    setEditName(analyst.name);
    setEditEmail(analyst.email);
    setEditSpec(analyst.specialization || '');
    setEditWebhook(analyst.googleChatWebhookUrl || '');
    setEditIsActive(analyst.isActive !== false);
  };

  const handleSaveEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAnalyst) return;
    setAnalystFeedback(null);

    if (!editName.trim() || !editEmail.trim()) {
      setAnalystFeedback({
        type: 'error',
        message: 'Full name and work email cannot be empty.',
      });
      return;
    }

    if (isCoordinatorUnlocked && editWebhook.trim()) {
      const check = validateGoogleChatWebhookUrl(editWebhook);
      if (!check.valid) {
        setAnalystFeedback({
          type: 'error',
          message: check.error || 'Invalid Google Chat webhook URL.',
        });
        return;
      }
    }

    setEditSaving(true);
    try {
      const res = await onUpdateAnalyst(editingAnalyst.id, {
        name: editName,
        email: editEmail,
        specialization: editSpec,
        isActive: editIsActive,
        ...(isCoordinatorUnlocked ? { googleChatWebhookUrl: editWebhook.trim() } : {}),
      });

      if (res.error && !res.analyst) {
        setAnalystFeedback({ type: 'error', message: res.error });
        return;
      }

      setEditingAnalyst(null);
      if (res.error) {
        setAnalystFeedback({ type: 'warning', message: res.error });
      } else {
        setAnalystFeedback({
          type: 'success',
          message: res.syncedToSupabase
            ? `${res.analyst?.name} updated in Supabase database and CRM.`
            : `${res.analyst?.name} updated in CRM directory.`,
        });
      }
    } finally {
      setEditSaving(false);
    }
  };

  const handleTestPrivatePing = async (
    analyst: AnalystProfile,
    overrideWebhook?: string,
    fromModal = false
  ) => {
    if (!onTestAnalystWebhook) return;
    const candidateUrl = overrideWebhook !== undefined ? overrideWebhook : analyst.googleChatWebhookUrl;
    const check = validateGoogleChatWebhookUrl(candidateUrl);
    if (!check.valid || !check.normalized) {
      setAnalystFeedback({
        type: 'error',
        message:
          check.error || 'Please paste a valid Google Chat webhook URL first before testing.',
      });
      return;
    }

    if (fromModal) setEditTesting(true);
    else setTestingAnalystId(analyst.id);

    try {
      const res = await onTestAnalystWebhook({
        ...analyst,
        googleChatWebhookUrl: check.normalized,
      });
      if (res.ok) {
        setAnalystFeedback({
          type: 'success',
          message: `Test alert sent directly to ${analyst.name}'s private Google Chat Space!`,
        });
      } else {
        setAnalystFeedback({
          type: 'error',
          message: res.error || `Failed to ping ${analyst.name}'s Google Chat Space.`,
        });
      }
    } finally {
      if (fromModal) setEditTesting(false);
      else setTestingAnalystId(null);
    }
  };

  const handleToggleStatus = async (analyst: AnalystProfile, nextActive: boolean) => {
    const res = await onToggleAnalystStatus(analyst.id, nextActive);
    setConfirmDeactivateId(null);
    if (res.error) {
      setAnalystFeedback({ type: 'warning', message: res.error });
    } else {
      const statusLabel = nextActive ? 'Active' : 'Inactive';
      setAnalystFeedback({
        type: 'success',
        message: res.syncedToSupabase
          ? `${analyst.name} marked as ${statusLabel} in Supabase (data preserved).`
          : `${analyst.name} marked as ${statusLabel} (record preserved).`,
      });
    }
  };

  const handleSyncAnalystsClick = async () => {
    setAnalystSyncing(true);
    setAnalystFeedback(null);
    try {
      const res = onSyncAnalysts
        ? await onSyncAnalysts()
        : await GrantStore.syncAnalystsFromSupabase();
      if (res.syncedFromDb) {
        setAnalystFeedback({
          type: 'success',
          message: `Synced ${res.analysts.length} analysts directly from Supabase.`,
        });
      } else if (res.error) {
        setAnalystFeedback({
          type: 'warning',
          message: `Supabase sync note: ${res.error}. Run the Safe Upgrade Migration in DB / Env if the analysts table has not been created yet.`,
        });
      } else {
        setAnalystFeedback({
          type: 'warning',
          message: 'Supabase key is not configured yet. Showing local directory.',
        });
      }
    } finally {
      setAnalystSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Supabase Sync Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-4 h-4 text-sky-600" />
            {t.title}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">{t.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border flex items-center gap-1.5 ${
              connectedPrivateCount === activeCount && activeCount > 0
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-sky-50 text-sky-800 border-sky-200'
            }`}
            title="Active analysts with a private Google Chat Space webhook configured"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Private Alerts: {connectedPrivateCount}/{activeCount} Active
          </span>

          {onUnlockCoordinator && (
            isCoordinatorUnlocked ? (
              <button
                type="button"
                onClick={onLockCoordinator}
                className="px-2.5 py-1 rounded-md text-[11px] font-semibold border bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100 flex items-center gap-1.5 transition-colors"
                title="Coordinator mode unlocked — click to lock private webhook editing"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>Coordinator Unlocked</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setShowPasscodeBox((prev) => !prev);
                  setPasscodeError(null);
                }}
                className="px-2.5 py-1 rounded-md text-[11px] font-semibold border bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100 flex items-center gap-1.5 transition-colors"
                title="Unlock with Coordinator Passcode to add or edit private Google Chat links"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Unlock Coordinator (Add Space Links)</span>
              </button>
            )
          )}

          <span
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border flex items-center gap-1.5 ${
              isSupabaseConfigured()
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            {isSupabaseConfigured() ? 'Supabase Sync Active' : 'Local Mode (Connect DB / Env)'}
          </span>
          <button
            type="button"
            onClick={onOpenDbModal}
            className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
          >
            SQL / DB Setup
          </button>
          <button
            type="button"
            onClick={handleSyncAnalystsClick}
            disabled={analystSyncing}
            className="px-3 py-1.5 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${analystSyncing ? 'animate-spin' : ''}`} />
            <span>{t.syncBtn}</span>
          </button>
        </div>
      </div>

      {/* Inline Coordinator Passcode Unlock Box */}
      {!isCoordinatorUnlocked && showPasscodeBox && onUnlockCoordinator && (
        <form
          onSubmit={handlePasscodeSubmit}
          className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-2 text-amber-950">
            <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
            <div>
              <span className="font-bold">Coordinator Verification Required:</span>{' '}
              Enter your passcode to add, edit, or test private analyst Google Chat webhook links.
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="password"
              value={passcodeInput}
              onChange={(e) => setPasscodeInput(e.target.value)}
              placeholder="Coordinator passcode"
              className="border border-amber-300 bg-white rounded-lg px-3 py-1.5 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-amber-500"
              autoFocus
            />
            <button
              type="submit"
              disabled={unlocking || !passcodeInput.trim()}
              className="px-3 py-1.5 bg-amber-700 hover:bg-amber-800 text-white font-semibold rounded-lg disabled:opacity-50"
            >
              {unlocking ? 'Verifying...' : 'Unlock'}
            </button>
            <button
              type="button"
              onClick={() => setShowPasscodeBox(false)}
              className="px-2.5 py-1.5 text-amber-800 hover:bg-amber-100 rounded-lg font-medium"
            >
              Cancel
            </button>
          </div>
          {passcodeError && (
            <div className="w-full text-rose-700 font-semibold">{passcodeError}</div>
          )}
        </form>
      )}

      {analystFeedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            analystFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : analystFeedback.type === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{analystFeedback.message}</span>
          <button
            type="button"
            onClick={() => setAnalystFeedback(null)}
            className="font-bold opacity-70 hover:opacity-100 px-1.5"
          >
            ✕
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Add New Analyst Form */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4 h-fit">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <UserPlus className="w-4 h-4 text-sky-600" />
            {t.addTitle}
          </h3>

          <form onSubmit={handleCreateAnalystSubmit} className="space-y-3.5 text-xs">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                {t.nameLabel} *
              </label>
              <input
                type="text"
                required
                value={newAnalystName}
                onChange={(e) => setNewAnalystName(e.target.value)}
                placeholder={t.namePlaceholder}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                {t.emailLabel} *
              </label>
              <input
                type="email"
                required
                value={newAnalystEmail}
                onChange={(e) => setNewAnalystEmail(e.target.value)}
                placeholder={t.emailPlaceholder}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 font-mono focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                {t.specLabel}
              </label>
              <input
                type="text"
                value={newAnalystSpec}
                onChange={(e) => setNewAnalystSpec(e.target.value)}
                placeholder={t.specPlaceholder}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 flex items-center justify-between mb-1">
                <span>{t.webhookLabel}</span>
                {!isCoordinatorUnlocked && (
                  <span className="text-[10px] text-amber-700 font-medium inline-flex items-center gap-0.5">
                    <Lock className="w-3 h-3" /> Coordinator Only
                  </span>
                )}
              </label>
              {isCoordinatorUnlocked ? (
                <>
                  <input
                    type="password"
                    value={newAnalystWebhook}
                    onChange={(e) => setNewAnalystWebhook(e.target.value)}
                    placeholder={t.webhookPlaceholder}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 font-mono text-[11px] focus:outline-none focus:ring-1 focus:ring-sky-500"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    Optional. Paste the analyst&apos;s private Space webhook so assignments &amp; sealed links go only to them.
                  </p>
                </>
              ) : (
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-500">
                  Unlock Coordinator mode above to attach a private Google Chat Space link.
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={analystSaving}
              className="w-full py-2.5 px-4 bg-sky-700 hover:bg-sky-800 text-white font-semibold rounded-lg shadow-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <UserPlus className="w-4 h-4" />
              <span>{analystSaving ? 'Saving...' : t.addBtn}</span>
            </button>
          </form>
        </div>

        {/* Analysts Directory Table */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                MRANTI Analysts ({activeCount} {t.activeStatus} · {inactiveCount} {t.inactiveStatus})
              </span>
              <span className="text-[11px] text-slate-500 font-mono block mt-0.5">
                Auto-distributes Form 1 reviews (R1 &ne; R2) and routes private blind links per analyst Space
              </span>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  statusFilter === 'all' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.filterAll} ({analysts.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('active')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  statusFilter === 'active' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.filterActive} ({activeCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('inactive')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  statusFilter === 'inactive' ? 'bg-white text-slate-800 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.filterInactive} ({inactiveCount})
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/70 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="p-3">{t.nameLabel}</th>
                  <th className="p-3">{t.emailLabel}</th>
                  <th className="p-3 text-center">{t.privateChatLabel}</th>
                  <th className="p-3 text-center">{t.statusLabel}</th>
                  <th className="p-3 text-center">{t.assignedCases}</th>
                  <th className="p-3 text-right">{t.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAnalysts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-400">
                      {t.empty}
                    </td>
                  </tr>
                ) : (
                  filteredAnalysts.map((analyst) => {
                    const isActive = analyst.isActive !== false;
                    const spaceCode = getGoogleChatSpaceCode(analyst.googleChatWebhookUrl);
                    const form1ReviewsCount = applications.filter(
                      (app) =>
                        app.assignedReviewers?.[0] === analyst.id ||
                        app.assignedReviewers?.[1] === analyst.id
                    ).length;
                    const pendingVotesCount = applications.filter(
                      (app) =>
                        (app.assignedReviewers?.[0] === analyst.id && !app.reviewer1Vote) ||
                        (app.assignedReviewers?.[1] === analyst.id && !app.reviewer2Vote)
                    ).length;
                    const dueDiligenceCount = applications.filter(
                      (app) =>
                        (app.status === 'analyst_due_diligence' || app.status === 'awarded') &&
                        (app.assignedAnalystId === analyst.id ||
                          app.assignedAnalystName?.toLowerCase() === analyst.name.toLowerCase())
                    ).length;

                    return (
                      <tr
                        key={analyst.id}
                        className={`transition-colors ${
                          isActive
                            ? 'hover:bg-slate-50/80'
                            : 'bg-slate-50/70 text-slate-500 hover:bg-slate-100/70'
                        }`}
                      >
                        <td className="p-3 font-bold text-slate-900">
                          <div className={isActive ? 'text-slate-900' : 'text-slate-500'}>
                            {analyst.name}
                          </div>
                          <div className="text-[10px] font-normal text-slate-500 truncate max-w-[190px]">
                            {analyst.specialization}
                          </div>
                        </td>
                        <td className="p-3 font-mono text-sky-700">{analyst.email}</td>
                        <td className="p-3 text-center">
                          {spaceCode ? (
                            <div className="inline-flex items-center gap-1">
                              <span
                                className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 inline-flex items-center gap-1"
                                title={`Private Google Chat Space connected (Space: ${spaceCode})`}
                              >
                                <Lock className="w-3 h-3" />
                                <span>{t.chatConnected}</span>
                              </span>
                              {isCoordinatorUnlocked && onTestAnalystWebhook && (
                                <button
                                  type="button"
                                  disabled={testingAnalystId === analyst.id}
                                  onClick={() => void handleTestPrivatePing(analyst)}
                                  title="Send a test alert to this analyst's private Space"
                                  className="p-1 text-emerald-700 hover:text-emerald-900 hover:bg-emerald-100 rounded border border-emerald-200 transition-colors disabled:opacity-50"
                                >
                                  <Send className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          ) : (
                            <span
                              className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200 inline-flex items-center gap-1"
                              title="No personal webhook linked yet; assignments fall back to shared Space"
                            >
                              {t.chatSharedOnly}
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border inline-flex items-center gap-1 ${
                              isActive
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border-slate-300'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isActive ? 'bg-emerald-500' : 'bg-slate-400'
                              }`}
                            />
                            {isActive ? t.activeStatus : t.inactiveStatus}
                          </span>
                        </td>
                        <td className="p-3 text-center">
                          <div className="inline-flex flex-wrap items-center justify-center gap-1">
                            <span
                              className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200 font-mono font-bold text-[11px]"
                              title="Assigned Form 1 Reviews (Reviewer 1 / Reviewer 2)"
                            >
                              {form1ReviewsCount} F1
                            </span>
                            {pendingVotesCount > 0 && (
                              <span
                                className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300 font-mono font-bold text-[11px]"
                                title="Form 1 applications awaiting this analyst's Section A–F vote"
                              >
                                {pendingVotesCount} Pending
                              </span>
                            )}
                            <span
                              className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 font-mono font-bold text-[11px]"
                              title="Assigned Due Diligence Cases"
                            >
                              {dueDiligenceCount} DD
                            </span>
                          </div>
                        </td>
                        <td className="p-3 text-right">
                          {confirmDeactivateId === analyst.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleToggleStatus(analyst, false)}
                                className="px-2 py-1 text-[11px] font-bold bg-amber-600 text-white rounded hover:bg-amber-700"
                              >
                                {t.confirmDeactivate}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeactivateId(null)}
                                className="px-2 py-1 text-[11px] font-medium bg-slate-100 text-slate-700 rounded hover:bg-slate-200"
                              >
                                {t.cancel}
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEditModal(analyst)}
                                className="px-2 py-1 text-[11px] font-semibold text-sky-700 hover:text-sky-900 bg-sky-50 hover:bg-sky-100 rounded border border-sky-200 inline-flex items-center gap-1 transition-colors"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>{t.edit}</span>
                              </button>

                              {isActive ? (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeactivateId(analyst.id)}
                                  className="px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-amber-800 hover:bg-amber-50 rounded border border-slate-200 hover:border-amber-200 inline-flex items-center gap-1 transition-colors"
                                  title="Set analyst status to Inactive without deleting data"
                                >
                                  <UserX className="w-3 h-3" />
                                  <span>{t.deactivate}</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleToggleStatus(analyst, true)}
                                  className="px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 rounded border border-emerald-200 inline-flex items-center gap-1 transition-colors"
                                  title="Restore analyst status to Active"
                                >
                                  <UserCheck className="w-3 h-3" />
                                  <span>{t.activate}</span>
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Edit Analyst Modal */}
      {editingAnalyst && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Pencil className="w-4 h-4 text-sky-600" />
                  <span>{t.editTitle}</span>
                </h3>
                <p className="text-[11px] font-mono text-slate-500 mt-0.5">{editingAnalyst.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingAnalyst(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/70 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditSubmit} className="p-5 space-y-4 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  {t.nameLabel} *
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  {t.emailLabel} *
                </label>
                <input
                  type="email"
                  required
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 font-mono focus:outline-none focus:ring-1 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  {t.specLabel}
                </label>
                <input
                  type="text"
                  value={editSpec}
                  onChange={(e) => setEditSpec(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-sky-500"
                />
              </div>

              {/* Private Google Chat Space Webhook URL */}
              <div>
                <label className="font-semibold text-slate-700 flex items-center justify-between mb-1">
                  <span className="flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{t.webhookLabel}</span>
                  </span>
                  {getGoogleChatSpaceCode(
                    isCoordinatorUnlocked ? editWebhook : editingAnalyst.googleChatWebhookUrl
                  ) && (
                    <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                      Space:{' '}
                      {getGoogleChatSpaceCode(
                        isCoordinatorUnlocked ? editWebhook : editingAnalyst.googleChatWebhookUrl
                      )}
                    </span>
                  )}
                </label>

                {isCoordinatorUnlocked ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={editWebhook}
                      onChange={(e) => setEditWebhook(e.target.value)}
                      placeholder={t.webhookPlaceholder}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 font-mono text-[11px] focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-slate-500">
                        Only this analyst receives their private assignments &amp; sealed links.
                      </span>
                      {onTestAnalystWebhook && (
                        <button
                          type="button"
                          disabled={editTesting || !editWebhook.trim()}
                          onClick={() =>
                            void handleTestPrivatePing(
                              {
                                ...editingAnalyst,
                                name: editName || editingAnalyst.name,
                                email: editEmail || editingAnalyst.email,
                              },
                              editWebhook,
                              true
                            )
                          }
                          className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-md font-semibold text-[11px] inline-flex items-center gap-1 shrink-0 disabled:opacity-50"
                        >
                          <Send className="w-3 h-3" />
                          <span>{editTesting ? 'Sending...' : 'Test Ping'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 space-y-2">
                    <div className="text-[11px] text-amber-900 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      <span>
                        {editingAnalyst.googleChatWebhookUrl
                          ? 'Private Space link is saved & hidden. Unlock Coordinator mode to edit or test.'
                          : 'Unlock Coordinator mode to paste this analyst’s private Google Chat Space link.'}
                      </span>
                    </div>
                    {onUnlockCoordinator && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="password"
                          value={passcodeInput}
                          onChange={(e) => setPasscodeInput(e.target.value)}
                          placeholder="Passcode (123456)"
                          className="flex-1 border border-amber-300 bg-white rounded-md px-2.5 py-1 text-[11px] font-mono focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={unlocking || !passcodeInput.trim()}
                          onClick={async () => {
                            setPasscodeError(null);
                            setUnlocking(true);
                            try {
                              const res = await onUnlockCoordinator(passcodeInput);
                              if (res.ok) {
                                setPasscodeInput('');
                                setEditWebhook(editingAnalyst.googleChatWebhookUrl || '');
                              } else {
                                setPasscodeError(res.error || 'Incorrect passcode.');
                              }
                            } finally {
                              setUnlocking(false);
                            }
                          }}
                          className="px-2.5 py-1 bg-amber-700 hover:bg-amber-800 text-white rounded-md font-semibold text-[11px] disabled:opacity-50"
                        >
                          {unlocking ? '...' : 'Unlock'}
                        </button>
                      </div>
                    )}
                    {passcodeError && (
                      <div className="text-[11px] text-rose-700 font-semibold">{passcodeError}</div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  {t.statusLabel}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditIsActive(true)}
                    className={`py-2 px-3 rounded-lg border font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      editIsActive
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>{t.activeStatus}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditIsActive(false)}
                    className={`py-2 px-3 rounded-lg border font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      !editIsActive
                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <UserX className="w-3.5 h-3.5" />
                    <span>{t.inactiveStatus}</span>
                  </button>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingAnalyst(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg shadow-xs inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{editSaving ? 'Saving...' : t.saveChanges}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
