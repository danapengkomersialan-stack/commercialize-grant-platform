import React, { useState, useMemo } from 'react';
import {
  GrantApplication,
  GrantStatus,
  IndustrySector,
  AnalystProfile,
} from '../../types/grant';
import { MOCK_ANALYSTS } from '../../data/mockData';
import { GrantStore } from '../../services/grantStore';
import { resolveReviewerIdentity } from '../../services/reviewerAssignment';
import {
  PRESCREENING_SECTIONS,
  evaluatePrescreeningOutcome,
} from '../../services/prescreeningOutcome';
import {
  Search,
  Filter,
  UserCheck,
  Award,
  ChevronRight,
  Eye,
  CheckCircle2,
  Clock,
  Layers,
  ArrowRight,
  TrendingUp,
  Mail,
  FileText,
  Paperclip,
  ExternalLink,
  Download,
  Link as LinkIcon,
  Copy,
  Check,
  Send,
  Sparkles,
  FileSpreadsheet,
  Building2,
  User,
  Cpu,
  Globe,
  MapPin,
  Calendar,
  DollarSign,
  ShieldCheck,
  FileCode,
  Users,
  ClipboardCheck,
  AlertTriangle,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import {
  FORM1_DECLARATION_ITEMS,
  JOTFORM_FORM_1_ID,
  JOTFORM_FORM_1_URL,
  MAX_DP_FUNDING_RM,
} from '../../constants/form1Config';
import { AppLanguage, UI_COPY, formatYesNo } from '../../constants/i18n';

interface GrantCRMProps {
  applications: GrantApplication[];
  analysts?: AnalystProfile[];
  onOpenReviewModal: (app: GrantApplication) => void;
  onAssignAnalyst: (appId: string, analystId: string) => void;
  onUpdateStatus: (appId: string, status: GrantStatus) => void;
  onOpenEmailCenterWithRecipient?: (app: GrantApplication) => void;
  onSendEmailReminder?: (app: GrantApplication) => Promise<void> | void;
  onDataRefresh?: () => void;
  onSyncFromSupabase?: () => Promise<any> | void;
  isSyncingDb?: boolean;
  lang?: AppLanguage;
  forcedViewMode?: 'table' | 'kanban';
}

const PIPELINE_STAGES: { key: GrantStatus; label: string; countColor: string }[] = [
  { key: 'submitted', label: '1. New Submissions', countColor: 'bg-slate-200 text-slate-800' },
  { key: 'prescreening_review', label: '2. Prescreening (2 Analysts)', countColor: 'bg-amber-100 text-amber-800' },
  { key: 'group_deliberation', label: '3. Group Discussion (Split Vote)', countColor: 'bg-orange-100 text-orange-800' },
  { key: 'shortlisted', label: '4. Shortlisted', countColor: 'bg-sky-100 text-sky-800' },
  { key: 'analyst_due_diligence', label: '5. Analyst Due Diligence', countColor: 'bg-indigo-100 text-indigo-800' },
  { key: 'awarded', label: '6. Grant Awarded', countColor: 'bg-emerald-100 text-emerald-800' },
  { key: 'rejected', label: '7. Rejected', countColor: 'bg-rose-100 text-rose-800' },
];

function getPrescreeningSummary(app: GrantApplication) {
  const evaluated = evaluatePrescreeningOutcome(app.reviewer1Vote, app.reviewer2Vote);
  const outcome =
    evaluated.bothSubmitted
      ? evaluated.outcome
      : app.prescreeningOutcome && app.prescreeningOutcome !== 'pending'
      ? app.prescreeningOutcome
      : evaluated.outcome;
  const voteCount = [app.reviewer1Vote, app.reviewer2Vote].filter(Boolean).length;

  if (outcome === 'shortlisted') {
    return {
      outcome,
      voteCount,
      shortLabel: 'Shortlisted (2/2)',
      badgeClass: 'text-emerald-800 bg-emerald-50 border-emerald-200',
    };
  }
  if (outcome === 'group_discussion') {
    return {
      outcome,
      voteCount,
      shortLabel: 'Group Discussion (1-1)',
      badgeClass: 'text-amber-800 bg-amber-50 border-amber-200',
    };
  }
  if (outcome === 'rejected') {
    return {
      outcome,
      voteCount,
      shortLabel: 'Rejected at Prescreening (2/2)',
      badgeClass: 'text-rose-800 bg-rose-50 border-rose-200',
    };
  }
  return {
    outcome: 'pending' as const,
    voteCount,
    shortLabel: `Pending (${voteCount}/2)`,
    badgeClass: 'text-slate-600 bg-slate-100 border-slate-200',
  };
}

export const GrantCRM: React.FC<GrantCRMProps> = ({
  applications,
  analysts = MOCK_ANALYSTS,
  onOpenReviewModal,
  onAssignAnalyst,
  onUpdateStatus,
  onOpenEmailCenterWithRecipient,
  onSendEmailReminder,
  onDataRefresh,
  onSyncFromSupabase,
  isSyncingDb = false,
  lang = 'en',
  forcedViewMode,
}) => {
  const t = UI_COPY[lang].crm;
  const [viewMode, setViewMode] = useState<'kanban' | 'table'>(forcedViewMode || 'kanban');
  const activeViewMode = forcedViewMode || viewMode;
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSector, setFilterSector] = useState<string>('all');
  const [selectedAnalystId, setSelectedAnalystId] = useState<string>(() => {
    if (typeof window === 'undefined') return 'all';
    return localStorage.getItem('grant_selected_analyst_id') || 'all';
  });
  const [queueFilter, setQueueFilter] = useState<
    | 'all'
    | 'needs_my_vote'
    | 'waiting_co_analyst'
    | 'pending_prescreening'
    | 'group_discussion'
    | 'shortlisted'
    | 'rejected_prescreening'
  >('all');
  const [remindingAppId, setRemindingAppId] = useState<string | null>(null);
  const [selectedAppForDetail, setSelectedAppForDetail] = useState<GrantApplication | null>(null);
  const [copiedForm2Link, setCopiedForm2Link] = useState(false);
  const [dossierTab, setDossierTab] = useState<'overview' | 'form1' | 'scoring' | 'form2' | 'documents' | 'raw'>('overview');
  const [scoringViewMode, setScoringViewMode] = useState<'cards' | 'comparison'>('cards');

  const handleSelectAnalystView = (nextAnalystId: string) => {
    setSelectedAnalystId(nextAnalystId);
    if (typeof window !== 'undefined') {
      localStorage.setItem('grant_selected_analyst_id', nextAnalystId);
    }
    setQueueFilter('all');
  };

  const triggerEmailReminder = async (app: GrantApplication) => {
    if (!onSendEmailReminder) return;
    setRemindingAppId(app.id);
    try {
      await onSendEmailReminder(app);
    } finally {
      setRemindingAppId(null);
    }
  };

  const doesAnalystNeedVote = (app: GrantApplication, analystId: string) =>
    (app.assignedReviewers?.[0] === analystId && !app.reviewer1Vote) ||
    (app.assignedReviewers?.[1] === analystId && !app.reviewer2Vote);

  const isWaitingOnCoAnalyst = (app: GrantApplication, analystId: string) =>
    (app.assignedReviewers?.[0] === analystId && Boolean(app.reviewer1Vote) && !app.reviewer2Vote) ||
    (app.assignedReviewers?.[1] === analystId && Boolean(app.reviewer2Vote) && !app.reviewer1Vote);

  const selectedAnalystObj = useMemo(
    () => analysts.find((a) => a.id === selectedAnalystId),
    [analysts, selectedAnalystId]
  );

  const pendingCountByAnalyst = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of analysts) counts.set(a.id, 0);
    for (const app of applications) {
      const r1 = app.assignedReviewers?.[0];
      const r2 = app.assignedReviewers?.[1];
      if (r1 && !app.reviewer1Vote) {
        counts.set(r1, (counts.get(r1) || 0) + 1);
      }
      if (r2 && r2 !== r1 && !app.reviewer2Vote) {
        counts.set(r2, (counts.get(r2) || 0) + 1);
      }
    }
    return counts;
  }, [applications, analysts]);

  const handleSimulateApplicantForm2 = (app: GrantApplication) => {
    const payload = {
      submissionID: `supp-${Date.now()}`,
      formID: '241088492019',
      applicationId: app.id,
      rawRequest: {
        applicationId: app.id,
        form_title: 'Stage 2 Supplementary Due Diligence (Market Traction & Future Plans)',
        market_traction_summary: `Validated industrial pilot with 3 semiconductor fabs in Penang. Achieved RM 480,000 in early commercial membrane cartridges delivered, 100% client reorder rate over past 6 months.`,
        future_plan_summary: `3-Year Commercial Expansion: Scaled manufacturing output to 5,000 units/quarter, expanding distribution to Singapore & Vietnam, targeting RM 5.8M ARR by 2028.`,
        attachment_market_traction: 'https://files.jotform.com/uploads/NanoCarbon_Audited_Market_Traction_2026.pdf',
        attachment_market_traction_name: 'Audited_Traction_Client_Pilots_2026.pdf',
        attachment_future_plans: 'https://files.jotform.com/uploads/3Year_Commercialization_Financial_Model.xlsx',
        attachment_future_plans_name: '3Year_Expansion_Financial_Model.xlsx',
        attachment_loi: 'https://files.jotform.com/uploads/Customer_LOIs_Semiconductor_Fabs.pdf',
        attachment_loi_name: 'Customer_Binding_LOIs_2026.pdf',
      },
    };

    const updated = GrantStore.parseJotformWebhookPayload(payload);
    setSelectedAppForDetail(updated);
    if (onDataRefresh) {
      onDataRefresh();
    }
  };

  // Base search + sector + "Viewing as" analyst filter
  const analystScopedApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return applications.filter((app) => {
      const a1Name = resolveReviewerIdentity(app.assignedReviewers?.[0], analysts)?.name || '';
      const a2Name = resolveReviewerIdentity(app.assignedReviewers?.[1], analysts)?.name || '';

      const matchSearch =
        q === '' ||
        app.company.name.toLowerCase().includes(q) ||
        app.technology.productName.toLowerCase().includes(q) ||
        app.id.toLowerCase().includes(q) ||
        app.applicant.fullName.toLowerCase().includes(q) ||
        a1Name.toLowerCase().includes(q) ||
        a2Name.toLowerCase().includes(q) ||
        (app.assignedAnalystName || '').toLowerCase().includes(q);

      const matchSector = filterSector === 'all' || app.company.sector === filterSector;
      if (!matchSearch || !matchSector) return false;

      if (selectedAnalystId !== 'all') {
        const isR1 = app.assignedReviewers?.[0] === selectedAnalystId;
        const isR2 = app.assignedReviewers?.[1] === selectedAnalystId;
        const isDueDiligencePhase =
          app.status === 'analyst_due_diligence' || app.status === 'awarded';
        const isDd =
          isDueDiligencePhase &&
          (app.assignedAnalystId === selectedAnalystId ||
            (Boolean(selectedAnalystObj) &&
              app.assignedAnalystName?.toLowerCase() === selectedAnalystObj?.name.toLowerCase()));
        return isR1 || isR2 || isDd;
      }

      return true;
    });
  }, [applications, analysts, searchQuery, filterSector, selectedAnalystId, selectedAnalystObj]);

  const queueCounts = useMemo(() => {
    let pendingPrescreening = 0;
    let groupDiscussion = 0;
    let shortlisted = 0;
    let rejectedPrescreening = 0;
    let needsMyVote = 0;
    let waitingCoAnalyst = 0;

    for (const app of analystScopedApps) {
      const summary = getPrescreeningSummary(app);
      if (summary.outcome === 'pending') pendingPrescreening++;
      if (summary.outcome === 'group_discussion' || app.status === 'group_deliberation') groupDiscussion++;
      if (summary.outcome === 'shortlisted' || app.status === 'shortlisted') shortlisted++;
      if (summary.outcome === 'rejected') rejectedPrescreening++;
      if (selectedAnalystId !== 'all') {
        if (doesAnalystNeedVote(app, selectedAnalystId)) needsMyVote++;
        if (isWaitingOnCoAnalyst(app, selectedAnalystId)) waitingCoAnalyst++;
      }
    }

    return {
      all: analystScopedApps.length,
      pendingPrescreening,
      groupDiscussion,
      shortlisted,
      rejectedPrescreening,
      needsMyVote,
      waitingCoAnalyst,
    };
  }, [analystScopedApps, selectedAnalystId]);

  // Final queue-filtered applications
  const filteredApps = useMemo(() => {
    if (queueFilter === 'all') return analystScopedApps;

    return analystScopedApps.filter((app) => {
      const summary = getPrescreeningSummary(app);
      if (queueFilter === 'needs_my_vote' && selectedAnalystId !== 'all') {
        return doesAnalystNeedVote(app, selectedAnalystId);
      }
      if (queueFilter === 'waiting_co_analyst' && selectedAnalystId !== 'all') {
        return isWaitingOnCoAnalyst(app, selectedAnalystId);
      }
      if (queueFilter === 'pending_prescreening') {
        return summary.outcome === 'pending';
      }
      if (queueFilter === 'group_discussion') {
        return summary.outcome === 'group_discussion' || app.status === 'group_deliberation';
      }
      if (queueFilter === 'shortlisted') {
        return summary.outcome === 'shortlisted' || app.status === 'shortlisted';
      }
      if (queueFilter === 'rejected_prescreening') {
        return summary.outcome === 'rejected';
      }
      return true;
    });
  }, [analystScopedApps, queueFilter, selectedAnalystId]);

  return (
    <div className="space-y-4">
      {/* Top Controls & Analyst Queue Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
            <div className="relative flex-1 min-w-[210px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full text-xs pl-9 pr-3 py-2 border border-slate-200 rounded-md focus:ring-1 focus:ring-sky-500"
              />
            </div>

            <select
              value={filterSector}
              onChange={(e) => setFilterSector(e.target.value)}
              className="text-xs border border-slate-200 rounded-md px-3 py-2 bg-slate-50 font-medium text-slate-800"
            >
              <option value="all">{t.allSectors} ({applications.length})</option>
              <option value="AgriTech & Food Security">AgriTech & Food Security</option>
              <option value="Deep Tech & AI">Deep Tech & AI</option>
              <option value="Clean Energy & Mobility">Clean Energy & Mobility</option>
              <option value="Digital Health & Biotech">Digital Health & Biotech</option>
              <option value="Smart Manufacturing & IoT">Smart Manufacturing & IoT</option>
              <option value="Creative Multimedia & FinTech">Creative Multimedia & FinTech</option>
            </select>

            <div className="flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-sky-700 shrink-0" />
              <select
                value={selectedAnalystId}
                onChange={(e) => handleSelectAnalystView(e.target.value)}
                title="Filter applications assigned to a specific analyst"
                className={`text-xs border rounded-md px-2.5 py-2 font-semibold transition-colors ${
                  selectedAnalystId !== 'all'
                    ? 'border-sky-300 bg-sky-50 text-sky-900'
                    : 'border-slate-200 bg-slate-50 text-slate-800'
                }`}
              >
                <option value="all">Viewing as: All Analysts</option>
                {analysts
                  .filter((a) => a.isActive !== false || a.id === selectedAnalystId)
                  .map((a) => {
                    const pendingCount = pendingCountByAnalyst.get(a.id) || 0;
                    return (
                      <option key={a.id} value={a.id}>
                        {a.name} ({pendingCount} pending)
                      </option>
                    );
                  })}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* View Toggle (hidden when page locks view mode) */}
            {!forcedViewMode && (
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setViewMode('kanban')}
                  className={`px-3 py-1.5 rounded transition-all ${
                    activeViewMode === 'kanban' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  {t.kanbanBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`px-3 py-1.5 rounded transition-all ${
                    activeViewMode === 'table' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  {t.tableBtn}
                </button>
              </div>
            )}

            {onSyncFromSupabase && (
              <button
                type="button"
                onClick={() => onSyncFromSupabase()}
                disabled={isSyncingDb}
                title="Fetch latest Jotform & CRM applications from Supabase"
                className="px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md flex items-center gap-1.5 transition-colors disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingDb ? 'animate-spin' : ''}`} />
                <span>{isSyncingDb ? 'Syncing...' : 'Sync Supabase'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Analyst Queue Counter Strip */}
        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setQueueFilter('all')}
              className={`px-2.5 py-1 rounded-md font-semibold border transition-all ${
                queueFilter === 'all'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {selectedAnalystId === 'all' ? 'All Applications' : 'All Assigned to Me'} ({queueCounts.all})
            </button>

            {selectedAnalystId !== 'all' ? (
              <>
                <button
                  type="button"
                  onClick={() => setQueueFilter('needs_my_vote')}
                  className={`px-2.5 py-1 rounded-md font-semibold border transition-all flex items-center gap-1.5 ${
                    queueFilter === 'needs_my_vote'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : queueCounts.needsMyVote > 0
                      ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                      : 'bg-slate-50 text-slate-500 border-slate-200'
                  }`}
                >
                  <Clock className="w-3 h-3" />
                  Needs My Vote ({queueCounts.needsMyVote})
                </button>
                <button
                  type="button"
                  onClick={() => setQueueFilter('waiting_co_analyst')}
                  className={`px-2.5 py-1 rounded-md font-semibold border transition-all ${
                    queueFilter === 'waiting_co_analyst'
                      ? 'bg-sky-700 text-white border-sky-700'
                      : 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100'
                  }`}
                >
                  Waiting on Co-Analyst ({queueCounts.waitingCoAnalyst})
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setQueueFilter('pending_prescreening')}
                className={`px-2.5 py-1 rounded-md font-semibold border transition-all flex items-center gap-1.5 ${
                  queueFilter === 'pending_prescreening'
                    ? 'bg-amber-600 text-white border-amber-600'
                    : queueCounts.pendingPrescreening > 0
                    ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                    : 'bg-slate-50 text-slate-500 border-slate-200'
                }`}
              >
                <Clock className="w-3 h-3" />
                Pending Prescreening ({queueCounts.pendingPrescreening})
              </button>
            )}

            <button
              type="button"
              onClick={() => setQueueFilter('group_discussion')}
              className={`px-2.5 py-1 rounded-md font-semibold border transition-all ${
                queueFilter === 'group_discussion'
                  ? 'bg-orange-600 text-white border-orange-600'
                  : 'bg-orange-50 text-orange-800 border-orange-200 hover:bg-orange-100'
              }`}
            >
              Group Discussion ({queueCounts.groupDiscussion})
            </button>

            {selectedAnalystId === 'all' && (
              <button
                type="button"
                onClick={() => setQueueFilter('shortlisted')}
                className={`px-2.5 py-1 rounded-md font-semibold border transition-all ${
                  queueFilter === 'shortlisted'
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                }`}
              >
                Shortlisted ({queueCounts.shortlisted})
              </button>
            )}

            <button
              type="button"
              onClick={() => setQueueFilter('rejected_prescreening')}
              className={`px-2.5 py-1 rounded-md font-semibold border transition-all flex items-center gap-1.5 ${
                queueFilter === 'rejected_prescreening'
                  ? 'bg-rose-700 text-white border-rose-700'
                  : 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
              }`}
            >
              <XCircle className="w-3 h-3" />
              Rejected at Prescreening ({queueCounts.rejectedPrescreening})
            </button>
          </div>

          {(selectedAnalystId !== 'all' || queueFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                handleSelectAnalystView('all');
                setQueueFilter('all');
              }}
              className="text-[11px] font-semibold text-sky-700 hover:text-sky-900 hover:underline"
            >
              Reset View
            </button>
          )}
        </div>
      </div>

      {/* KANBAN VIEW */}
      {activeViewMode === 'kanban' && (
        <div className="flex gap-3.5 overflow-x-auto pb-4">
          {PIPELINE_STAGES.map((col) => {
            const colApps = filteredApps.filter((a) => {
              const st = a.status as string;
              if (col.key === 'submitted') return st === 'submitted' || st === 'screening';
              if (col.key === 'prescreening_review') return st === 'prescreening_review' || st === 'scoring_review';
              if (col.key === 'group_deliberation') return st === 'group_deliberation';
              if (col.key === 'shortlisted') return st === 'shortlisted';
              if (col.key === 'analyst_due_diligence') return st === 'analyst_due_diligence' || st === 'committee_approval';
              if (col.key === 'awarded') return st === 'awarded';
              if (col.key === 'rejected') return st === 'rejected';
              return false;
            });

            const stageLabel =
              t.stages[col.key as keyof typeof t.stages] || col.label;

            return (
              <div key={col.key} className="bg-slate-100/70 border border-slate-200 rounded-lg p-3 flex flex-col w-[265px] shrink-0 max-h-[800px]">
                {/* Column Header */}
                <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 mb-3">
                  <span className="text-xs font-bold text-slate-900 truncate">{stageLabel}</span>
                  <span className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-full ${col.countColor}`}>
                    {colApps.length}
                  </span>
                </div>

                {/* Cards Container */}
                <div className="space-y-3 overflow-y-auto flex-1 pr-1">
                  {colApps.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded bg-white/50">
                      {t.noAppsInPhase}
                    </div>
                  ) : (
                    colApps.map((app) => {
                      const summary = getPrescreeningSummary(app);
                      return (
                      <div
                        key={app.id}
                        className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-2xs hover:border-slate-400 transition-all space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] font-bold text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded border border-sky-100">
                            {app.id}
                          </span>
                          <span className="text-[10px] text-slate-500 font-medium">
                            {app.company.state} · TRL {app.technology.trlLevel}
                            {app.technology.crlValidation?.crlLevel ? ` · CRL ${app.technology.crlValidation.crlLevel}` : ''}
                          </span>
                        </div>

                        <div>
                          <div className="font-bold text-slate-900 truncate">{app.company.name}</div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">{app.technology.productName}</div>
                          <div className="text-[10px] text-slate-400 truncate mt-0.5">
                            {app.company.organizationCategory || app.company.sector}
                            {app.company.industry ? ` · ${app.company.industry}` : ''}
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1">
                          <span className="font-mono font-bold text-slate-900">
                            RM {(app.market.fundingRequested / 1000).toLocaleString()}K
                          </span>
                          <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${summary.badgeClass}`}>
                            {summary.shortLabel}
                          </span>
                        </div>

                        {/* Reviewer / Analyst badges */}
                        <div className="pt-1 text-[11px] text-slate-500 space-y-0.5">
                          {summary.voteCount === 2 ? (
                            <div className="text-emerald-700 font-semibold flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> {t.bothReviewersDone}
                            </div>
                          ) : (
                            <div className="text-amber-700 flex items-center gap-1">
                              <Clock className="w-3 h-3" /> {t.reviewersProgress}: {summary.voteCount}/2
                            </div>
                          )}

                          {app.assignedReviewers?.length >= 2 && (
                            <div className="text-[10px] text-slate-600 truncate">
                              A1: {resolveReviewerIdentity(app.assignedReviewers[0], analysts)?.name || app.assignedReviewers[0]}
                              {app.reviewer1Vote
                                ? summary.voteCount === 2
                                  ? app.reviewer1Vote.overallVote === 'shortlist'
                                    ? ' (✓)'
                                    : ' (✗)'
                                  : ' (🔒)'
                                : ''}
                              {' · '}
                              A2: {resolveReviewerIdentity(app.assignedReviewers[1], analysts)?.name || app.assignedReviewers[1]}
                              {app.reviewer2Vote
                                ? summary.voteCount === 2
                                  ? app.reviewer2Vote.overallVote === 'shortlist'
                                    ? ' (✓)'
                                    : ' (✗)'
                                  : ' (🔒)'
                                : ''}
                            </div>
                          )}

                          {app.assignedAnalystName && (
                            <div className="text-indigo-800 font-medium truncate">
                              {t.analystLabel}: {app.assignedAnalystName}
                            </div>
                          )}
                        </div>

                        {/* Card Actions */}
                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenReviewModal(app)}
                            className="py-1 px-2 text-[11px] font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 rounded border border-sky-200 text-center"
                          >
                            {t.prescreenBtn}
                          </button>
                          <div className="flex items-center gap-1">
                            {onSendEmailReminder && summary.voteCount < 2 && (
                              <button
                                type="button"
                                onClick={() => void triggerEmailReminder(app)}
                                disabled={remindingAppId === app.id}
                                title="Send private email reminder to pending assigned analyst(s)"
                                className="p-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded border border-emerald-200 disabled:opacity-50"
                              >
                                <Mail className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedAppForDetail(app);
                                setDossierTab('overview');
                              }}
                              className="py-1 px-2.5 text-[11px] font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 rounded border border-slate-200 flex items-center gap-1 shadow-2xs"
                              title="View Full Application Dossier (Form 1 & Form 2)"
                            >
                              <Eye className="w-3.5 h-3.5 text-sky-600" />
                              <span>{t.viewDossierBtn}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* DENSE TABLE VIEW */}
      {activeViewMode === 'table' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                <tr>
                  <th className="p-3">{t.tableHeaders.refId}</th>
                  <th className="p-3">{t.tableHeaders.company}</th>
                  <th className="p-3">{t.tableHeaders.sector}</th>
                  <th className="p-3">{t.tableHeaders.category}</th>
                  <th className="p-3">{t.tableHeaders.trlCrl}</th>
                  <th className="p-3 text-right">{t.tableHeaders.requested}</th>
                  <th className="p-3 text-center">{t.tableHeaders.outcome}</th>
                  <th className="p-3">{t.tableHeaders.assignedAnalysts}</th>
                  <th className="p-3">{t.tableHeaders.status}</th>
                  <th className="p-3 text-right">{t.tableHeaders.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {filteredApps.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="p-8 text-center text-xs text-slate-400">
                      {t.noAppsInPhase}
                    </td>
                  </tr>
                ) : (
                  filteredApps.map((app) => {
                  const summary = getPrescreeningSummary(app);
                  const r1Id = app.assignedReviewers?.[0];
                  const r2Id = app.assignedReviewers?.[1];
                  const r1Name =
                    resolveReviewerIdentity(r1Id, analysts)?.name ||
                    app.reviewer1Vote?.reviewerName ||
                    r1Id ||
                    'Unassigned';
                  const r2Name =
                    resolveReviewerIdentity(r2Id, analysts)?.name ||
                    app.reviewer2Vote?.reviewerName ||
                    r2Id ||
                    'Unassigned';
                  const r1NeedsMe = selectedAnalystId !== 'all' && r1Id === selectedAnalystId && !app.reviewer1Vote;
                  const r2NeedsMe = selectedAnalystId !== 'all' && r2Id === selectedAnalystId && !app.reviewer2Vote;

                  return (
                  <tr key={app.id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAppForDetail(app);
                          setDossierTab('overview');
                        }}
                        className="font-mono font-bold text-sky-700 hover:text-sky-900 hover:underline flex items-center gap-1 text-left"
                        title="Click to view full Form 1 & Form 2 submissions"
                      >
                        <span>{app.id}</span>
                        <Eye className="w-3 h-3 text-sky-500 opacity-70" />
                      </button>
                    </td>
                    <td className="p-3">
                      <div className="font-bold text-slate-900">{app.company.name}</div>
                      <div className="text-[11px] text-slate-500 truncate max-w-xs">{app.technology.productName}</div>
                    </td>
                    <td className="p-3 text-slate-600">
                      <div className="font-medium text-slate-800">{app.company.industry || app.company.sector}</div>
                      <div className="text-[10px] text-slate-400">{app.company.sector}</div>
                    </td>
                    <td className="p-3 text-[11px] text-slate-700">
                      <div>{app.company.organizationCategory || app.company.turnoverTier}</div>
                      <div className="text-[10px] text-slate-400">{app.company.turnoverTier}</div>
                    </td>
                    <td className="p-3 font-semibold font-mono text-[11px]">
                      TRL {app.technology.trlLevel} / CRL {app.technology.crlValidation?.crlLevel ?? '-'}
                    </td>
                    <td className="p-3 text-right font-mono font-bold">
                      RM {app.market.fundingRequested.toLocaleString()}
                    </td>
                    <td className="p-3 text-center">
                      <span className={`inline-block font-semibold px-2 py-0.5 rounded border text-[11px] whitespace-nowrap ${summary.badgeClass}`}>
                        {summary.shortLabel}
                      </span>
                    </td>
                    <td className="p-3 text-[11px] min-w-[165px]">
                      <div className="space-y-1">
                        <div
                          className={`flex items-center justify-between gap-1.5 px-1.5 py-0.5 rounded ${
                            r1NeedsMe ? 'bg-amber-50 border border-amber-200 text-amber-950 font-semibold' : 'text-slate-700'
                          }`}
                        >
                          <span className="truncate max-w-[125px]" title={r1Name}>
                            A1: {r1Name}
                          </span>
                          <span className={app.reviewer1Vote ? 'text-emerald-600 font-bold' : 'text-amber-600 font-semibold'}>
                            {app.reviewer1Vote ? '✓' : '⏳'}
                          </span>
                        </div>
                        <div
                          className={`flex items-center justify-between gap-1.5 px-1.5 py-0.5 rounded ${
                            r2NeedsMe ? 'bg-amber-50 border border-amber-200 text-amber-950 font-semibold' : 'text-slate-700'
                          }`}
                        >
                          <span className="truncate max-w-[125px]" title={r2Name}>
                            A2: {r2Name}
                          </span>
                          <span className={app.reviewer2Vote ? 'text-emerald-600 font-bold' : 'text-amber-600 font-semibold'}>
                            {app.reviewer2Vote ? '✓' : '⏳'}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="p-3 capitalize font-medium">
                      {app.status === 'rejected' && summary.outcome === 'rejected' ? (
                        <span className="text-rose-700 font-semibold">Rejected at Prescreening</span>
                      ) : (
                        <span className="text-slate-700">{app.status.replace(/_/g, ' ')}</span>
                      )}
                    </td>
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenReviewModal(app)}
                          className="px-2 py-1 text-[11px] font-semibold text-sky-700 bg-sky-50 border border-sky-200 rounded hover:bg-sky-100"
                        >
                          {t.reviewBtn}
                        </button>
                        {onSendEmailReminder && summary.voteCount < 2 && (
                          <button
                            type="button"
                            onClick={() => void triggerEmailReminder(app)}
                            disabled={remindingAppId === app.id}
                            title="Send private email reminder to pending analyst(s)"
                            className="p-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 disabled:opacity-50"
                          >
                            <Mail className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAppForDetail(app);
                            setDossierTab('overview');
                          }}
                          className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 hover:border-slate-400 flex items-center gap-1 shadow-2xs"
                          title="View Full Form 1 & Form 2 Submissions"
                        >
                          <Eye className="w-3.5 h-3.5 text-sky-600" />
                          <span>{t.viewFullBtn}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DETAIL DOSSIER MODAL (FORM 1 & FORM 2 FULL INFORMATION) */}
      {selectedAppForDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in duration-150">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-200 bg-slate-50/80 shrink-0 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-sky-800 bg-sky-100 px-2.5 py-1 rounded-md border border-sky-300 shadow-2xs">
                    {selectedAppForDetail.id}
                  </span>
                  <span className="text-xs font-bold capitalize px-2.5 py-1 rounded-md bg-slate-200 text-slate-800">
                    Status: {selectedAppForDetail.status.replace(/_/g, ' ')}
                  </span>
                  <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Form 1: Complete
                  </span>
                  {selectedAppForDetail.supplementarySubmissions && selectedAppForDetail.supplementarySubmissions.length > 0 ? (
                    <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-indigo-100 text-indigo-900 border border-indigo-200 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-indigo-700" />
                      Form 2: Linked ({selectedAppForDetail.supplementarySubmissions.length} Submission)
                    </span>
                  ) : (
                    <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-amber-100 text-amber-900 border border-amber-200 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-amber-700" />
                      Form 2: Awaiting Submission
                    </span>
                  )}
                  {(() => {
                    const summary = getPrescreeningSummary(selectedAppForDetail);
                    return (
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-md border ${summary.badgeClass}`}>
                        Outcome: {summary.shortLabel}
                      </span>
                    );
                  })()}
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedAppForDetail(null)}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-200 p-1.5 rounded-lg transition-colors"
                  title="Close modal"
                >
                  <span className="text-sm font-bold px-2">✕ Close</span>
                </button>
              </div>

              <div>
                <h2 className="text-xl font-bold text-slate-900">{selectedAppForDetail.company.name}</h2>
                <p className="text-xs text-slate-600 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-semibold text-slate-800">{selectedAppForDetail.technology.productName}</span>
                  <span className="text-slate-300">|</span>
                  <span className="font-semibold text-sky-700">
                    TRL {selectedAppForDetail.technology.trlLevel}
                    {selectedAppForDetail.technology.crlValidation?.crlLevel
                      ? ` · CRL ${selectedAppForDetail.technology.crlValidation.crlLevel}`
                      : ''}
                  </span>
                  <span className="text-slate-300">|</span>
                  <span>{selectedAppForDetail.company.organizationCategory || selectedAppForDetail.company.sector}</span>
                  <span className="text-slate-300">|</span>
                  <span>{selectedAppForDetail.company.industry || selectedAppForDetail.company.sector}</span>
                  <span className="text-slate-300">|</span>
                  <span>{selectedAppForDetail.company.registeredStateRaw || selectedAppForDetail.company.state}</span>
                </p>
              </div>

              {/* Navigation Tabs */}
              <div className="flex items-center gap-1 border-b border-slate-200 -mb-5 pt-1 overflow-x-auto text-xs font-semibold">
                {[
                  { key: 'overview', label: t.tabs.overview },
                  { key: 'form1', label: t.tabs.form1 },
                  { key: 'scoring', label: t.tabs.scoring },
                  {
                    key: 'form2',
                    label: `${t.tabs.form2} ${
                      selectedAppForDetail.supplementarySubmissions?.length ? '✓' : '(Pending)'
                    }`,
                  },
                  {
                    key: 'documents',
                    label: `${t.tabs.documents} (${
                      (selectedAppForDetail.documents?.length || 0) +
                      (selectedAppForDetail.supplementarySubmissions?.reduce(
                        (sum, s) => sum + (s.documents?.length || 0),
                        0
                      ) || 0)
                    })`,
                  },
                  { key: 'raw', label: t.tabs.raw },
                ].map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setDossierTab(t.key as any)}
                    className={`px-3.5 py-2.5 border-b-2 transition-all whitespace-nowrap ${
                      dossierTab === t.key
                        ? 'border-sky-600 text-sky-800 bg-white font-bold rounded-t-md'
                        : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Modal Body with Tab Contents */}
            <div className="p-6 overflow-y-auto flex-1 space-y-6 text-xs text-slate-700">
              {/* TAB 1: CONSOLIDATED OVERVIEW */}
              {dossierTab === 'overview' && (
                <div className="space-y-5">
                  {/* Pipeline Lifecycle Stepper */}
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                    <span className="font-bold text-slate-800 text-[11px] uppercase tracking-wider block">
                      {t.overview.lifecycleTitle}
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-center text-xs pt-1">
                      <div className="p-2.5 rounded-lg border bg-emerald-50 border-emerald-300 text-emerald-950 text-left">
                        <div className="font-bold flex items-center gap-1 text-[11px]">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>1. Form 1: Intake</span>
                        </div>
                        <p className="text-[10px] text-slate-500 mt-0.5">Primary profile, TRL & Capex</p>
                      </div>

                      {(() => {
                        const summary = getPrescreeningSummary(selectedAppForDetail);
                        const boxClass =
                          summary.outcome === 'shortlisted'
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                            : summary.outcome === 'group_discussion'
                            ? 'bg-amber-50 border-amber-300 text-amber-950'
                            : summary.outcome === 'rejected'
                            ? 'bg-rose-50 border-rose-300 text-rose-950'
                            : 'bg-slate-100 border-slate-200';
                        return (
                          <div className={`p-2.5 rounded-lg border text-left ${boxClass}`}>
                            <div className="font-bold flex items-center gap-1 text-[11px]">
                              {summary.outcome === 'shortlisted' ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              ) : summary.outcome === 'rejected' ? (
                                <XCircle className="w-3.5 h-3.5 text-rose-600" />
                              ) : summary.outcome === 'group_discussion' ? (
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                              ) : (
                                <Clock className="w-3.5 h-3.5 text-slate-400" />
                              )}
                              <span>2. Prescreening (A–F)</span>
                            </div>
                            <p className="text-[10px] text-slate-600 mt-0.5">
                              {summary.shortLabel}
                            </p>
                          </div>
                        );
                      })()}

                      <div className={`p-2.5 rounded-lg border text-left ${
                        selectedAppForDetail.supplementarySubmissions?.length ? 'bg-indigo-50 border-indigo-300 text-indigo-950' : 'bg-amber-50 border-amber-300 text-amber-950'
                      }`}>
                        <div className="font-bold flex items-center gap-1 text-[11px]">
                          {selectedAppForDetail.supplementarySubmissions?.length ? <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600" /> : <Clock className="w-3.5 h-3.5 text-amber-600" />}
                          <span>3. Form 2: Due Diligence</span>
                        </div>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          {selectedAppForDetail.supplementarySubmissions?.length ? 'Market traction submitted' : 'Assigned analyst verification'}
                        </p>
                      </div>

                      <div className={`p-2.5 rounded-lg border text-left ${
                        selectedAppForDetail.status === 'awarded' ? 'bg-emerald-50 border-emerald-300 text-emerald-950' : 'bg-slate-100 border-slate-200'
                      }`}>
                        <div className="font-bold flex items-center gap-1 text-[11px]">
                          {selectedAppForDetail.status === 'awarded' ? <Award className="w-3.5 h-3.5 text-emerald-600" /> : <Clock className="w-3.5 h-3.5 text-slate-400" />}
                          <span>4. Committee Award</span>
                        </div>
                        <p className="text-[10px] text-slate-500 mt-0.5">Final grant disbursement</p>
                      </div>
                    </div>
                  </div>

                  {/* Stage Advance & Analyst Assignment Bar */}
                  <div className="bg-white border border-slate-200 p-4 rounded-xl space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <span className="text-slate-500 block text-[11px]">{t.overview.currentPhase}</span>
                        <span className="font-bold text-slate-900 capitalize text-sm">
                          {selectedAppForDetail.status.replace(/_/g, ' ')}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-slate-500 text-[11px]">{t.overview.advancePhase}</span>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateStatus(selectedAppForDetail.id, 'group_deliberation');
                            setSelectedAppForDetail((prev) => (prev ? { ...prev, status: 'group_deliberation' } : null));
                          }}
                          className="px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-200 rounded font-semibold hover:bg-amber-100"
                        >
                          Group Discussion
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateStatus(selectedAppForDetail.id, 'shortlisted');
                            setSelectedAppForDetail((prev) => (prev ? { ...prev, status: 'shortlisted' } : null));
                          }}
                          className="px-2.5 py-1 bg-sky-50 text-sky-800 border border-sky-200 rounded font-semibold hover:bg-sky-100"
                        >
                          {t.overview.shortlistedBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateStatus(selectedAppForDetail.id, 'analyst_due_diligence');
                            setSelectedAppForDetail((prev) => (prev ? { ...prev, status: 'analyst_due_diligence' } : null));
                          }}
                          className="px-2.5 py-1 bg-indigo-50 text-indigo-800 border border-indigo-200 rounded font-semibold hover:bg-indigo-100"
                        >
                          {t.overview.dueDiligenceBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateStatus(selectedAppForDetail.id, 'awarded');
                            setSelectedAppForDetail((prev) => (prev ? { ...prev, status: 'awarded' } : null));
                          }}
                          className="px-3 py-1 bg-emerald-600 text-white rounded font-bold hover:bg-emerald-700 shadow-2xs"
                        >
                          {t.overview.awardGrantBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateStatus(selectedAppForDetail.id, 'rejected');
                            setSelectedAppForDetail((prev) => (prev ? { ...prev, status: 'rejected' } : null));
                          }}
                          className="px-2.5 py-1 bg-rose-50 text-rose-800 border border-rose-200 rounded font-semibold hover:bg-rose-100"
                        >
                          Reject
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-slate-500 text-[11px]">{t.overview.assignedAnalyst}</span>
                        <select
                          value={selectedAppForDetail.assignedAnalystId || ''}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            const chosen = analysts.find((a) => a.id === nextId);
                            onAssignAnalyst(selectedAppForDetail.id, nextId);
                            if (chosen) {
                              setSelectedAppForDetail((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      assignedAnalystId: chosen.id,
                                      assignedAnalystName: chosen.name,
                                      status: 'analyst_due_diligence',
                                    }
                                  : null
                              );
                            }
                          }}
                          className="border border-slate-300 rounded px-2 py-1 bg-white font-medium"
                        >
                          <option value="" disabled>{t.overview.assignAnalystPlaceholder}</option>
                          {analysts
                            .filter(
                              (a) =>
                                a.isActive !== false ||
                                a.id === selectedAppForDetail.assignedAnalystId
                            )
                            .map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.name} ({a.email})
                                {a.isActive === false ? ' [Inactive]' : ''}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* 3 Executive Summary Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Card 1: Form 1 Summary */}
                    <div className="p-4 border border-slate-200 rounded-xl bg-slate-50/50 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 flex items-center gap-1">
                          <Building2 className="w-4 h-4 text-sky-600" /> Form 1: Intake Summary
                        </span>
                        <button
                          type="button"
                          onClick={() => setDossierTab('form1')}
                          className="text-[11px] font-bold text-sky-700 hover:underline"
                        >
                          View Full Form 1 →
                        </button>
                      </div>
                      <div className="space-y-1 text-slate-600">
                        <div><strong>Org Category:</strong> {selectedAppForDetail.company.organizationCategory || 'PKS / Startup'}</div>
                        <div><strong>SSM / Reg No:</strong> <span className="font-mono">{selectedAppForDetail.company.ssmNumber}</span></div>
                        <div><strong>Industry:</strong> {selectedAppForDetail.company.industry || selectedAppForDetail.company.sector}</div>
                        <div>
                          <strong>Local Equity (&gt;51%):</strong>{' '}
                          <span className={`font-bold ${selectedAppForDetail.company.ownership?.majorityMalaysianOwned === 'Ya' ? 'text-emerald-700' : 'text-amber-700'}`}>
                            {selectedAppForDetail.company.ownership
                              ? `${selectedAppForDetail.company.ownership.majorityMalaysianOwned} (${selectedAppForDetail.company.ownership.malaysianIndividualPct}% MY)`
                              : 'Verified Local'}
                          </span>
                        </div>
                        <div>
                          <strong>Grant Requested:</strong>{' '}
                          <span className="font-mono font-bold text-sky-900">
                            RM {selectedAppForDetail.market.fundingRequested.toLocaleString()}
                          </span>
                          <span className="text-[10px] text-slate-400"> (Max RM 1M)</span>
                        </div>
                        <div>
                          <strong>TRL / CRL &amp; IP:</strong> TRL {selectedAppForDetail.technology.trlLevel} · CRL {selectedAppForDetail.technology.crlValidation?.crlLevel ?? '-'} · {selectedAppForDetail.technology.hasIp === 'Ya' ? `IP (${selectedAppForDetail.technology.ipOwner || selectedAppForDetail.technology.ipStatus})` : selectedAppForDetail.technology.ipStatus}
                        </div>
                        <div><strong>Intake Files:</strong> {selectedAppForDetail.documents?.length || 0} files attached</div>
                      </div>
                    </div>

                    {/* Card 2: Two-Analyst Prescreening Decision Summary */}
                    {(() => {
                      const summary = getPrescreeningSummary(selectedAppForDetail);
                      const v1 = selectedAppForDetail.reviewer1Vote;
                      const v2 = selectedAppForDetail.reviewer2Vote;
                      return (
                        <div className="p-4 border border-slate-200 rounded-xl bg-slate-50/50 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900 flex items-center gap-1">
                              <UserCheck className="w-4 h-4 text-emerald-600" /> Prescreening (A–F)
                            </span>
                            <button
                              type="button"
                              onClick={() => setDossierTab('scoring')}
                              className="text-[11px] font-bold text-sky-700 hover:underline"
                            >
                              View Votes (A–F) →
                            </button>
                          </div>
                          <div className="space-y-1 text-slate-600">
                            <div className="flex justify-between items-center">
                              <span>Decision Outcome:</span>
                              <span className={`font-bold text-[11px] px-2 py-0.5 rounded border ${summary.badgeClass}`}>
                                {summary.shortLabel}
                              </span>
                            </div>
                            <div>
                              <strong>Analyst 1:</strong>{' '}
                              {v1
                                ? summary.voteCount === 2
                                  ? `${v1.reviewerName} — ${v1.overallVote === 'shortlist' ? 'Shortlist' : 'Do not shortlist'}`
                                  : `${v1.reviewerName} — Submitted (Vote sealed until 2/2)`
                                : 'Pending'}
                            </div>
                            <div>
                              <strong>Analyst 2:</strong>{' '}
                              {v2
                                ? summary.voteCount === 2
                                  ? `${v2.reviewerName} — ${v2.overallVote === 'shortlist' ? 'Shortlist' : 'Do not shortlist'}`
                                  : `${v2.reviewerName} — Submitted (Vote sealed until 2/2)`
                                : 'Pending'}
                            </div>
                            {selectedAppForDetail.rejectionReason && summary.voteCount === 2 && (
                              <div className="text-[10px] text-rose-700 bg-rose-50 border border-rose-200 rounded p-1.5 mt-1">
                                <strong>Rejection Reason:</strong> {selectedAppForDetail.rejectionReason}
                              </div>
                            )}
                            {onOpenEmailCenterWithRecipient &&
                              (summary.outcome === 'rejected' || selectedAppForDetail.status === 'rejected') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const target = selectedAppForDetail;
                                    setSelectedAppForDetail(null);
                                    onOpenEmailCenterWithRecipient(target);
                                  }}
                                  className="mt-2 w-full py-1.5 px-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-md font-bold text-[11px] flex items-center justify-center gap-1.5 shadow-2xs transition-colors"
                                >
                                  <Mail className="w-3.5 h-3.5" />
                                  <span>Send Rejection Email (Manual)</span>
                                </button>
                              )}
                            {v1?.justification && summary.voteCount === 2 && !selectedAppForDetail.rejectionReason && (
                              <div className="text-[10px] text-slate-500 italic mt-1 line-clamp-2">
                                "{v1.justification}"
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Card 3: Form 2 Due Diligence Summary */}
                    <div className="p-4 border border-indigo-200 rounded-xl bg-indigo-50/40 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 flex items-center gap-1">
                          <TrendingUp className="w-4 h-4 text-indigo-600" /> Form 2: Due Diligence
                        </span>
                        <button
                          type="button"
                          onClick={() => setDossierTab('form2')}
                          className="text-[11px] font-bold text-indigo-700 hover:underline"
                        >
                          View Full Form 2 →
                        </button>
                      </div>
                      {selectedAppForDetail.supplementarySubmissions && selectedAppForDetail.supplementarySubmissions.length > 0 ? (
                        <div className="space-y-1 text-slate-600">
                          <div className="text-emerald-700 font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Stage 2 Information Linked!
                          </div>
                          <div><strong>Submission:</strong> {new Date(selectedAppForDetail.supplementarySubmissions[0].submittedAt).toLocaleDateString()}</div>
                          {selectedAppForDetail.supplementarySubmissions[0].data?.market_traction_summary && (
                            <div className="line-clamp-2 text-[11px] text-slate-700 font-medium">
                              "{selectedAppForDetail.supplementarySubmissions[0].data.market_traction_summary}"
                            </div>
                          )}
                          <div><strong>Due Diligence Files:</strong> {selectedAppForDetail.supplementarySubmissions[0].documents?.length || 0} attached</div>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <p className="text-slate-500 text-[11px]">
                            Form 2 has not yet been submitted by the applicant.
                          </p>
                          <button
                            type="button"
                            onClick={() => handleSimulateApplicantForm2(selectedAppForDetail)}
                            className="w-full py-1.5 px-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded shadow-2xs flex items-center justify-center gap-1"
                          >
                            <Sparkles className="w-3.5 h-3.5" /> Simulate Form 2 Submission
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: DETAILED FORM 1 INTAKE INFORMATION (JOTFORM 263282989040060 SECTIONS A-G) */}
              {dossierTab === 'form1' && (
                <div className="space-y-5">
                  {/* Form 1 Header Banner */}
                  <div className="p-3.5 bg-sky-50 border border-sky-200 rounded-xl flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-sky-950 block text-xs">
                        Form 1: BORANG PRA-SARINGAN DANA PENGKORMERSIALAN (Jotform ID: {JOTFORM_FORM_1_ID})
                      </span>
                      <span className="text-[11px] text-sky-800">
                        Submitted via {selectedAppForDetail.submissionSource === 'jotform_webhook' ? 'Jotform Webhook Integration' : 'Applicant Portal Wizard'} • Ref ID: <strong>{selectedAppForDetail.id}</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {selectedAppForDetail.jotformSubmissionId && (
                        <span className="font-mono text-[11px] bg-white text-sky-800 px-2.5 py-1 rounded border border-sky-200">
                          Jotform Sub: {selectedAppForDetail.jotformSubmissionId}
                        </span>
                      )}
                      <a
                        href={JOTFORM_FORM_1_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 text-[11px] font-bold bg-white text-sky-700 border border-sky-300 rounded hover:bg-sky-100 flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" /> Live Jotform
                      </a>
                    </div>
                  </div>

                  {/* SECTION A: Applicant and Organisation */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
                    <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-2">
                      <Building2 className="w-4 h-4 text-sky-600" />
                      A. Maklumat Pemohon &amp; Organisasi (Applicant &amp; Organisation)
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50/70 p-3 rounded-lg border border-slate-100">
                      <div>
                        <span className="text-slate-500 block text-[10px]">Nama Pemohon (q5)</span>
                        <span className="font-bold text-slate-900">{selectedAppForDetail.applicant.fullName}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">Jawatan (q10)</span>
                        <span className="font-semibold text-slate-800">{selectedAppForDetail.applicant.designation}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">Alamat Emel (q11)</span>
                        <span className="font-mono text-sky-700">{selectedAppForDetail.applicant.email}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">Nombor Telefon (q12)</span>
                        <span className="font-mono text-slate-800">{selectedAppForDetail.applicant.phone}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <span className="text-slate-500 block text-[10px]">Kategori Organisasi (q13)</span>
                        <span className="font-bold text-sky-900">{selectedAppForDetail.company.organizationCategory || 'PKS'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">Nama Syarikat / Institusi (q14)</span>
                        <span className="font-bold text-slate-900">{selectedAppForDetail.company.name}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">Tarikh Penubuhan &amp; SSM (q15)</span>
                        <span className="font-mono font-semibold text-slate-800">
                          {selectedAppForDetail.company.incorporationDate || selectedAppForDetail.company.incorporationYear} · {selectedAppForDetail.company.ssmNumber}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">Industri (q19) &amp; Sektor</span>
                        <span className="font-semibold text-slate-800">{selectedAppForDetail.company.industry || selectedAppForDetail.company.sector}</span>
                        <span className="block text-[10px] text-slate-400">Macro: {selectedAppForDetail.company.sector}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">Negeri Berdaftar (q17)</span>
                        <span className="font-semibold text-slate-800">{selectedAppForDetail.company.registeredStateRaw || selectedAppForDetail.company.state}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">Laman Sesawang (q18)</span>
                        <span className="text-sky-700 truncate block">{selectedAppForDetail.company.website || '-'}</span>
                      </div>
                      <div className="sm:col-span-2">
                        <span className="text-slate-500 block text-[10px]">Alamat Berdaftar (q16)</span>
                        <span className="text-slate-800">{selectedAppForDetail.company.address || 'Registered HQ'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">Status Bumiputera (q21)</span>
                        <span className={`inline-block font-bold px-2 py-0.5 rounded border text-[11px] ${
                          selectedAppForDetail.company.bumiputeraStatus === 'Ya'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}>
                          {formatYesNo(selectedAppForDetail.company.bumiputeraStatus || 'Tidak', lang)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">Mempunyai Harta Intelek / IP? (q22)</span>
                        <span className="font-semibold text-slate-800">
                          {formatYesNo(selectedAppForDetail.technology.hasIp || (selectedAppForDetail.technology.ipStatus !== 'None' ? 'Ya' : 'Tidak'), lang)} ({selectedAppForDetail.technology.ipStatus})
                        </span>
                      </div>
                      <div className="sm:col-span-2">
                        <span className="text-slate-500 block text-[10px]">Pemilik IP (q23)</span>
                        <span className="font-semibold text-slate-800">
                          {selectedAppForDetail.technology.ipOwner || selectedAppForDetail.company.name}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* SECTION B: Entiti Tempatan – Pemilikan Saham */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-sky-600" />
                        B. Entiti Tempatan – Pemilikan Saham (Shareholding &amp; Local Equity)
                      </h3>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                        selectedAppForDetail.company.ownership?.majorityMalaysianOwned === 'Ya'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : 'bg-amber-50 text-amber-800 border-amber-300'
                      }`}>
                        Melebihi 51% Pegangan Warganegara Malaysia (q45): {formatYesNo(selectedAppForDetail.company.ownership?.majorityMalaysianOwned || 'Ya', lang)}
                      </span>
                    </div>

                    {selectedAppForDetail.company.ownership ? (
                      <div className="space-y-3">
                        <div className="border border-slate-200 rounded-lg overflow-hidden">
                          <table className="w-full text-[11px] text-left">
                            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                              <tr>
                                <th className="p-2">Kategori Pemegang Saham (q36)</th>
                                <th className="p-2 text-right">Peratus Pegangan (%)</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              <tr>
                                <td className="p-2">Individu Warganegara Malaysia</td>
                                <td className="p-2 text-right font-mono font-bold text-emerald-800">
                                  {selectedAppForDetail.company.ownership.malaysianIndividualPct}%
                                </td>
                              </tr>
                              <tr>
                                <td className="p-2">Individu Bukan Warganegara (Asing)</td>
                                <td className="p-2 text-right font-mono">
                                  {selectedAppForDetail.company.ownership.foreignIndividualPct}%
                                </td>
                              </tr>
                              <tr>
                                <td className="p-2">Pemegang Saham Korporat / Syarikat</td>
                                <td className="p-2 text-right font-mono">
                                  {selectedAppForDetail.company.ownership.corporateShareholderPct}%
                                </td>
                              </tr>
                              <tr className="bg-slate-50 font-bold">
                                <td className="p-2">Jumlah Keseluruhan (Total Equity)</td>
                                <td className="p-2 text-right font-mono text-sky-900">
                                  {selectedAppForDetail.company.ownership.totalShareholdingPct}%
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        {selectedAppForDetail.company.ownership.corporateShareholder &&
                          selectedAppForDetail.company.ownership.corporateShareholder.name && (
                            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 grid grid-cols-1 sm:grid-cols-5 gap-2 text-[11px]">
                              <div className="sm:col-span-2">
                                <span className="text-slate-500 block text-[10px]">Nama Pemegang Saham Korporat (q41)</span>
                                <span className="font-bold text-slate-900">
                                  {selectedAppForDetail.company.ownership.corporateShareholder.name}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-500 block text-[10px]">Negara Pemerbadanan (q42)</span>
                                <span className="font-semibold text-slate-800">
                                  {selectedAppForDetail.company.ownership.corporateShareholder.countryOfIncorporation}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-500 block text-[10px]">No. Pendaftaran &amp; % (q43/q44)</span>
                                <span className="font-mono text-slate-800">
                                  {selectedAppForDetail.company.ownership.corporateShareholder.registrationNo} ({selectedAppForDetail.company.ownership.corporateShareholder.equityPercent}%)
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-500 block text-[10px]">Kawalan Ke Atas Pemohon? (q44)</span>
                                <span className="font-bold text-slate-900">
                                  {formatYesNo(selectedAppForDetail.company.ownership.corporateShareholder.hasControlOverApplicant, lang)}
                                </span>
                              </div>
                            </div>
                          )}
                      </div>
                    ) : (
                      <p className="text-slate-500 italic text-[11px]">No shareholding breakdown recorded.</p>
                    )}
                  </div>

                  {/* SECTION C: Kesediaan Teknologi (TRL 1-9) */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                        <Cpu className="w-4 h-4 text-sky-600" />
                        C. Kesediaan Teknologi (TRL 1–9) &amp; Bukti Demonstrasi
                      </h3>
                      <span className="px-2.5 py-0.5 bg-sky-100 text-sky-900 font-bold rounded-md border border-sky-300 font-mono text-[11px]">
                        TRL {selectedAppForDetail.technology.trlLevel}
                      </span>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                      <div className="font-bold text-slate-900 text-sm">{selectedAppForDetail.technology.productName}</div>
                      {selectedAppForDetail.technology.trlValidation?.trlStatement && (
                        <div className="text-[11px] font-semibold text-sky-800">
                          {selectedAppForDetail.technology.trlValidation.trlStatement}
                        </div>
                      )}
                      <p className="text-slate-700 leading-relaxed pt-1">{selectedAppForDetail.technology.productDescription}</p>
                    </div>

                    {selectedAppForDetail.technology.trlValidation && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                        <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                          <span className="text-slate-500 block text-[10px]">Didemonstrasi dalam persekitaran operasi sebenar? (q48)</span>
                          <span className="font-bold text-slate-900">{formatYesNo(selectedAppForDetail.technology.trlValidation.demonstratedInOperationalEnv, lang)}</span>
                        </div>
                        <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                          <span className="text-slate-500 block text-[10px]">Lokasi &amp; Tarikh Demonstrasi (q49, q50)</span>
                          <span className="font-semibold text-slate-800">
                            {selectedAppForDetail.technology.trlValidation.demoLocation} · {selectedAppForDetail.technology.trlValidation.demoDate || '-'}
                          </span>
                        </div>
                        <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                          <span className="text-slate-500 block text-[10px]">Pihak Menyaksikan Demonstrasi (q51)</span>
                          <span className="font-semibold text-slate-800">{selectedAppForDetail.technology.trlValidation.demoWitnesses}</span>
                        </div>
                        <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                          <span className="text-slate-500 block text-[10px]">Hasil Demonstrasi (q52)</span>
                          <span className="text-slate-800">{selectedAppForDetail.technology.trlValidation.demoOutcome}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* SECTION D: Kesediaan Komersial (CRL 1-9) */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                        <TrendingUp className="w-4 h-4 text-indigo-600" />
                        D. Kesediaan Komersial (CRL 1–9) &amp; Pengesahan Pasaran
                      </h3>
                      <span className="px-2.5 py-0.5 bg-indigo-100 text-indigo-900 font-bold rounded-md border border-indigo-300 font-mono text-[11px]">
                        CRL {selectedAppForDetail.technology.crlValidation?.crlLevel ?? '-'}
                      </span>
                    </div>

                    {selectedAppForDetail.technology.crlValidation ? (
                      <div className="space-y-3 text-[11px]">
                        {selectedAppForDetail.technology.crlValidation.crlStatement && (
                          <div className="p-2.5 bg-indigo-50/60 border border-indigo-200 rounded-lg font-semibold text-indigo-950">
                            {selectedAppForDetail.technology.crlValidation.crlStatement}
                          </div>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                            <span className="text-slate-500 block text-[10px]">Kenal Pasti Segmen Pelanggan? (q56)</span>
                            <span className="font-bold text-slate-900">{formatYesNo(selectedAppForDetail.technology.crlValidation.identifiedTargetSegment, lang)}</span>
                          </div>
                          <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                            <span className="text-slate-500 block text-[10px]">Diuji Bersama Pelanggan? (q57)</span>
                            <span className="font-bold text-slate-900">{formatYesNo(selectedAppForDetail.technology.crlValidation.testedWithCustomers, lang)}</span>
                          </div>
                          <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                            <span className="text-slate-500 block text-[10px]">Bilangan Bakal Pelanggan Dilibatkan (q58)</span>
                            <span className="font-mono font-bold text-slate-900">{selectedAppForDetail.technology.crlValidation.customersEngagedCount}</span>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                            <span className="text-slate-500 block text-[10px]">Aktiviti Pengesahan Pasaran (q59)</span>
                            <span className="font-semibold text-slate-800">{selectedAppForDetail.technology.crlValidation.marketValidationActivity}</span>
                          </div>
                          <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                            <span className="text-slate-500 block text-[10px]">Hasil Pengesahan Pasaran (q60)</span>
                            <span className="text-slate-800">{selectedAppForDetail.technology.crlValidation.marketValidationOutcome}</span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-slate-500 italic text-[11px]">Target Market: {selectedAppForDetail.market.targetMarket}</p>
                    )}
                  </div>

                  {/* SECTION E: Anggaran Peruntukan Pembiayaan DP (Budget Allocation) */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                        <DollarSign className="w-4 h-4 text-emerald-600" />
                        E. Anggaran Peruntukan Pembiayaan DP (Budget Allocation · Max RM {MAX_DP_FUNDING_RM.toLocaleString()})
                      </h3>
                      <span className={`font-mono font-bold text-sm px-2.5 py-0.5 rounded border ${
                        selectedAppForDetail.market.fundingRequested <= MAX_DP_FUNDING_RM
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : 'bg-rose-50 text-rose-800 border-rose-300'
                      }`}>
                        RM {selectedAppForDetail.market.fundingRequested.toLocaleString()}
                      </span>
                    </div>

                    {selectedAppForDetail.market.utilizationBreakdown && (
                      <div className="border border-slate-200 rounded-lg overflow-hidden">
                        <table className="w-full text-[11px] text-left">
                          <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                            <tr>
                              <th className="p-2">Kategori Perbelanjaan DP (q65)</th>
                              <th className="p-2 text-right">Jumlah Dipohon (RM)</th>
                              <th className="p-2 text-right">%</th>
                              <th className="p-2">Aktiviti Dirancang</th>
                              <th className="p-2">Catatan</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {selectedAppForDetail.market.utilizationBreakdown.map((item, idx) => (
                              <tr key={idx}>
                                <td className="p-2 font-semibold text-slate-900">{item.category}</td>
                                <td className="p-2 text-right font-mono font-bold">RM {item.amount.toLocaleString()}</td>
                                <td className="p-2 text-right font-mono text-slate-600">{item.percentage}%</td>
                                <td className="p-2 text-slate-700">{item.plannedActivities || '-'}</td>
                                <td className="p-2 text-slate-500">{item.notes || '-'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* SECTION F: Funding Justification (Justifikasi Pembiayaan) */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-2">
                      <FileText className="w-4 h-4 text-sky-600" />
                      F. Justifikasi Pembiayaan (Funding Justification)
                    </h3>

                    {selectedAppForDetail.market.justification ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                          <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                            Justifikasi Teknologi &amp; Keperluan DP (q68)
                          </span>
                          <p className="text-slate-800 text-[11px] leading-relaxed">
                            {selectedAppForDetail.market.justification.techAndReasonDP}
                          </p>
                        </div>
                        <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                          <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                            Huraian Jurang Pengkomersialan (q69)
                          </span>
                          <p className="text-slate-800 text-[11px] leading-relaxed">
                            {selectedAppForDetail.market.justification.commercializationGap}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-slate-500 italic text-[11px]">No funding justification recorded.</p>
                    )}
                  </div>

                  {/* SECTION G: Declaration and Submission (Perakuan & Penghantaran) */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                        <ClipboardCheck className="w-4 h-4 text-emerald-600" />
                        G. Perakuan &amp; Penghantaran (Declaration &amp; Submission · 7 Pengakuan Wajib)
                      </h3>
                      {selectedAppForDetail.declarations?.declarationDate && (
                        <span className="text-[11px] font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                          Tarikh Perakuan (q80): {selectedAppForDetail.declarations.declarationDate}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {FORM1_DECLARATION_ITEMS.map((item) => {
                        const checked = selectedAppForDetail.declarations?.[item.key] ?? true;
                        return (
                          <div
                            key={item.key}
                            className={`p-2 rounded-lg border text-[11px] flex items-start gap-2 ${
                              checked
                                ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                                : 'bg-amber-50 border-amber-200 text-amber-950'
                            }`}
                          >
                            {checked ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                            )}
                            <div>
                              <div className="font-bold">{item.title}</div>
                              <div className="text-[10px] text-slate-500">Jotform: {item.jotformKey}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="space-y-2 pt-1">
                      <span className="font-bold text-slate-800 text-[11px] flex items-center gap-1.5">
                        <Paperclip className="w-3.5 h-3.5 text-slate-600" />
                        Dokumen Seksyen C (TRL), Seksyen D (CRL) &amp; Seksyen G (Cop Syarikat) ({selectedAppForDetail.documents?.length || 0})
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {selectedAppForDetail.documents && selectedAppForDetail.documents.length > 0 ? (
                          selectedAppForDetail.documents.map((doc) => (
                            <div key={doc.id} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between">
                              <div className="flex items-center gap-2 min-w-0">
                                <FileText className="w-4 h-4 text-rose-500 shrink-0" />
                                <div className="truncate">
                                  <span className="font-semibold text-slate-900 truncate block text-[11px]">{doc.name}</span>
                                  <span className="text-[10px] text-slate-500">
                                    {doc.section || 'Form 1'} · {doc.size} · {doc.uploadedAt}
                                  </span>
                                </div>
                              </div>
                              {doc.url ? (
                                <a
                                  href={doc.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2.5 py-1 text-[11px] font-bold text-sky-700 bg-white border border-sky-200 rounded hover:bg-sky-50 flex items-center gap-1 ml-2 shrink-0"
                                >
                                  <ExternalLink className="w-3 h-3" /> View
                                </a>
                              ) : (
                                <span className="text-[10px] text-slate-400 italic">Archived</span>
                              )}
                            </div>
                          ))
                        ) : (
                          <p className="text-slate-400 italic text-[11px]">No initial documents uploaded.</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: MRANTI PRESCREENING VOTES (SECTIONS A-F) & DECISION OUTCOMES */}
              {dossierTab === 'scoring' && (() => {
                const summary = getPrescreeningSummary(selectedAppForDetail);
                const v1 = selectedAppForDetail.reviewer1Vote;
                const v2 = selectedAppForDetail.reviewer2Vote;
                const a1Name =
                  resolveReviewerIdentity(selectedAppForDetail.assignedReviewers?.[0], analysts)?.name ||
                  v1?.reviewerName ||
                  'Analyst 1';
                const a2Name =
                  resolveReviewerIdentity(selectedAppForDetail.assignedReviewers?.[1], analysts)?.name ||
                  v2?.reviewerName ||
                  'Analyst 2';

                const renderChoiceBadge = (val?: string) => {
                  if (!val) {
                    return <span className="text-[11px] text-slate-400 italic">Pending</span>;
                  }
                  const isPositive = val === 'Meets' || val === 'Sufficient';
                  return (
                    <span
                      className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${
                        isPositive
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-rose-50 text-rose-800 border-rose-200'
                      }`}
                    >
                      {val}
                    </span>
                  );
                };

                return (
                <div className="space-y-5">
                  {/* Executive Header Banner */}
                  <div className="p-4 bg-linear-to-r from-slate-900 via-sky-950 to-indigo-950 text-white rounded-xl shadow-xs flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-200 font-bold font-mono text-[11px] border border-sky-400/30">
                          MRANTI Prescreening
                        </span>
                        <h3 className="font-bold text-sm text-white">
                          Prescreening Vote &amp; Decision Outcomes (Sections A–F)
                        </h3>
                      </div>
                      <p className="text-[11px] text-slate-300 max-w-xl">
                        Two assigned analysts evaluate Sections A–F independently and vote Shortlist or Do not shortlist with written justification.
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <span className="text-[10px] text-slate-300 block uppercase tracking-wider">Decision Outcome</span>
                        <span className={`inline-block mt-0.5 text-xs font-bold px-2.5 py-1 rounded border ${summary.badgeClass}`}>
                          {summary.shortLabel}
                        </span>
                      </div>

                      {onSendEmailReminder && summary.voteCount < 2 && (
                        <button
                          type="button"
                          onClick={() => void triggerEmailReminder(selectedAppForDetail)}
                          disabled={remindingAppId === selectedAppForDetail.id}
                          className="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg shadow-xs flex items-center gap-1.5 transition-all disabled:opacity-50"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          {remindingAppId === selectedAppForDetail.id ? 'Sending...' : 'Email Reminder'}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onOpenReviewModal(selectedAppForDetail)}
                        className="px-3.5 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-lg shadow-xs flex items-center gap-1.5 transition-all"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        Prescreen / Edit Votes (A–F)
                      </button>
                    </div>
                  </div>

                  {/* Two-Analyst Decision Outcome Callout */}
                  {summary.outcome === 'shortlisted' && (
                    <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div className="text-xs space-y-0.5">
                        <div className="font-bold">2 Shortlist votes — Shortlisted</div>
                        <p className="text-[11px] text-emerald-800">
                          Both analysts voted Shortlist. Application advances to team deliberation and due diligence.
                        </p>
                      </div>
                    </div>
                  )}

                  {summary.outcome === 'group_discussion' && (
                    <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 space-y-2">
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div className="text-xs">
                          <div className="font-bold">1 Shortlist + 1 Do not shortlist — Discuss in Group (Split Vote Flagged)</div>
                          <p className="text-[11px] text-amber-800">
                            Advance to team deliberation. Both analyst reasons are included below for group review.
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                        <div className="p-2.5 bg-white rounded-lg border border-amber-200 text-[11px]">
                          <div className="font-bold text-slate-900">
                            {a1Name} ({v1?.overallVote === 'shortlist' ? 'Shortlist' : 'Do not shortlist'}):
                          </div>
                          <p className="text-slate-700 italic mt-0.5">"{v1?.justification || 'No justification provided.'}"</p>
                        </div>
                        <div className="p-2.5 bg-white rounded-lg border border-amber-200 text-[11px]">
                          <div className="font-bold text-slate-900">
                            {a2Name} ({v2?.overallVote === 'shortlist' ? 'Shortlist' : 'Do not shortlist'}):
                          </div>
                          <p className="text-slate-700 italic mt-0.5">"{v2?.justification || 'No justification provided.'}"</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {summary.outcome === 'rejected' && (
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-950 space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5">
                          <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          <div className="text-xs">
                            <div className="font-bold">2 Do not shortlist votes — Rejected</div>
                            <p className="text-[11px] text-rose-800">
                              Both analysts voted Do not shortlist. No automatic applicant email was sent — send manually when ready.
                            </p>
                          </div>
                        </div>
                        {onOpenEmailCenterWithRecipient && (
                          <button
                            type="button"
                            onClick={() => {
                              const target = selectedAppForDetail;
                              setSelectedAppForDetail(null);
                              onOpenEmailCenterWithRecipient(target);
                            }}
                            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-[11px] flex items-center gap-1.5 shadow-2xs shrink-0 transition-colors"
                          >
                            <Mail className="w-3.5 h-3.5" />
                            <span>Send Rejection Email (Manual)</span>
                          </button>
                        )}
                      </div>
                      {selectedAppForDetail.rejectionReason && (
                        <div className="p-2.5 bg-white rounded-lg border border-rose-200 text-[11px] text-rose-900 font-medium">
                          One-line Reason: "{selectedAppForDetail.rejectionReason}"
                        </div>
                      )}
                    </div>
                  )}

                  {summary.voteCount < 2 && (
                    <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-800 flex items-start gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
                      <div className="text-xs">
                        <div className="font-bold">Blind Review Active — Votes Sealed Until Both Analysts Submit ({summary.voteCount}/2)</div>
                        <p className="text-[11px] text-slate-600">
                          Section A–F ratings, overall decisions, and justifications remain hidden until both assigned analysts complete their reviews.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Sub-view toggle */}
                  <div className="flex flex-wrap items-center justify-between border-b border-slate-200 pb-2 gap-2">
                    <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs font-medium">
                      <button
                        type="button"
                        onClick={() => setScoringViewMode('comparison')}
                        className={`px-3 py-1.5 rounded-md font-semibold transition-all flex items-center gap-1.5 ${
                          scoringViewMode === 'comparison'
                            ? 'bg-white text-sky-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-sky-600" />
                        Sections A–F Side-by-Side
                      </button>
                      <button
                        type="button"
                        onClick={() => setScoringViewMode('cards')}
                        className={`px-3 py-1.5 rounded-md font-semibold transition-all flex items-center gap-1.5 ${
                          scoringViewMode === 'cards'
                            ? 'bg-white text-sky-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                        Full Analyst Vote Dossiers
                      </button>
                    </div>

                    <div className="text-[11px] text-slate-500">
                      Rule: <strong>2 Shortlist = Shortlisted</strong> · <strong>1-1 = Discuss in Group</strong> · <strong>2 Do not shortlist = Rejected</strong>
                    </div>
                  </div>

                  {/* VIEW MODE 1: SECTIONS A-F SIDE-BY-SIDE TABLE */}
                  {scoringViewMode === 'comparison' && (
                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-900 text-white">
                          <tr>
                            <th className="p-3 w-12 text-center">Sec</th>
                            <th className="p-3">Prescreening Criterion (Sections A–F)</th>
                            <th className="p-3 w-44 text-center">Analyst 1 ({a1Name})</th>
                            <th className="p-3 w-44 text-center">Analyst 2 ({a2Name})</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {PRESCREENING_SECTIONS.map((sec) => (
                            <tr key={sec.key} className="hover:bg-slate-50/70">
                              <td className="p-3 text-center font-bold text-emerald-800">{sec.code}</td>
                              <td className="p-3 text-slate-800 font-medium">{sec.label}</td>
                              <td className="p-3 text-center">
                                {v1 ? (
                                  summary.voteCount === 2 ? (
                                    renderChoiceBadge(v1.checklist?.[sec.key])
                                  ) : (
                                    <span className="text-[11px] text-slate-500 italic">Sealed</span>
                                  )
                                ) : (
                                  renderChoiceBadge(undefined)
                                )}
                              </td>
                              <td className="p-3 text-center">
                                {v2 ? (
                                  summary.voteCount === 2 ? (
                                    renderChoiceBadge(v2.checklist?.[sec.key])
                                  ) : (
                                    <span className="text-[11px] text-slate-500 italic">Sealed</span>
                                  )
                                ) : (
                                  renderChoiceBadge(undefined)
                                )}
                              </td>
                            </tr>
                          ))}
                          <tr className="bg-slate-50 font-semibold border-t-2 border-slate-200">
                            <td className="p-3 text-center text-slate-600">Vote</td>
                            <td className="p-3 text-slate-900">Overall Vote &amp; Justification</td>
                            <td className="p-3 text-center">
                              {v1 ? (
                                summary.voteCount === 2 ? (
                                  <div className="space-y-1">
                                    <span
                                      className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${
                                        v1.overallVote === 'shortlist'
                                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                          : 'bg-rose-100 text-rose-800 border-rose-300'
                                      }`}
                                    >
                                      {v1.overallVote === 'shortlist' ? 'Shortlist' : 'Do not shortlist'}
                                    </span>
                                    <p className="text-[10px] text-slate-600 font-normal italic text-left">
                                      "{v1.justification}"
                                    </p>
                                  </div>
                                ) : (
                                  <span className="inline-block px-2 py-0.5 rounded border border-slate-200 bg-white text-[11px] text-slate-600">
                                    🔒 Sealed until 2/2
                                  </span>
                                )
                              ) : (
                                <span className="text-slate-400 italic font-normal">Vote pending</span>
                              )}
                            </td>
                            <td className="p-3 text-center">
                              {v2 ? (
                                summary.voteCount === 2 ? (
                                  <div className="space-y-1">
                                    <span
                                      className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${
                                        v2.overallVote === 'shortlist'
                                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                          : 'bg-rose-100 text-rose-800 border-rose-300'
                                      }`}
                                    >
                                      {v2.overallVote === 'shortlist' ? 'Shortlist' : 'Do not shortlist'}
                                    </span>
                                    <p className="text-[10px] text-slate-600 font-normal italic text-left">
                                      "{v2.justification}"
                                    </p>
                                  </div>
                                ) : (
                                  <span className="inline-block px-2 py-0.5 rounded border border-slate-200 bg-white text-[11px] text-slate-600">
                                    🔒 Sealed until 2/2
                                  </span>
                                )
                              ) : (
                                <span className="text-slate-400 italic font-normal">Vote pending</span>
                              )}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* VIEW MODE 2: FULL ANALYST VOTE DOSSIERS */}
                  {scoringViewMode === 'cards' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {[
                        { label: 'Analyst 1 Evaluation', vote: v1, fallbackName: a1Name },
                        { label: 'Analyst 2 Evaluation', vote: v2, fallbackName: a2Name },
                      ].map((slot, idx) => (
                        <div key={idx} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-2xs">
                          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                            <div>
                              <span className="font-bold text-slate-900 block text-sm">
                                {slot.label} — {slot.fallbackName}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                {slot.vote?.reviewerRole || 'MRANTI Prescreening Analyst'}
                              </span>
                            </div>
                            {slot.vote && (
                              summary.voteCount === 2 ? (
                                <span
                                  className={`font-bold text-xs px-2.5 py-1 rounded border ${
                                    slot.vote.overallVote === 'shortlist'
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : 'bg-rose-50 text-rose-800 border-rose-200'
                                  }`}
                                >
                                  {slot.vote.overallVote === 'shortlist' ? 'Shortlist' : 'Do not shortlist'}
                                </span>
                              ) : (
                                <span className="font-bold text-xs px-2.5 py-1 rounded border bg-slate-100 text-slate-700 border-slate-200">
                                  🔒 Sealed until 2/2
                                </span>
                              )
                            )}
                          </div>

                          {slot.vote ? (
                            summary.voteCount === 2 ? (
                              <div className="space-y-3">
                                <div className="text-[11px] text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100 space-y-1">
                                  <div><strong>Analyst:</strong> {slot.vote.reviewerName}</div>
                                  <div><strong>Date Evaluated:</strong> {slot.vote.evaluatedAt}</div>
                                </div>

                                <div className="space-y-1.5">
                                  {PRESCREENING_SECTIONS.map((sec) => (
                                    <div
                                      key={sec.key}
                                      className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between gap-2 text-xs"
                                    >
                                      <span className="text-slate-800">
                                        <strong className="text-emerald-800 mr-1.5">{sec.code}</strong>
                                        {sec.label}
                                      </span>
                                      {renderChoiceBadge(slot.vote?.checklist?.[sec.key])}
                                    </div>
                                  ))}
                                </div>

                                <div className="pt-2 border-t border-slate-100">
                                  <span className="font-bold text-slate-800 block mb-1 text-xs">Written Justification:</span>
                                  <p className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 italic text-slate-700 text-xs leading-relaxed">
                                    "{slot.vote.justification}"
                                  </p>
                                </div>
                              </div>
                            ) : (
                              <div className="p-8 text-center text-slate-500 space-y-2 bg-slate-50/70 rounded-lg border border-slate-100">
                                <ShieldCheck className="w-6 h-6 mx-auto text-sky-600" />
                                <p className="font-semibold text-xs text-slate-800">Vote Submitted &amp; Sealed</p>
                                <p className="text-[11px] text-slate-500">
                                  Hidden to prevent bias until the second assigned analyst submits their review.
                                </p>
                              </div>
                            )
                          ) : (
                            <div className="p-8 text-center text-slate-400 space-y-2">
                              <Clock className="w-6 h-6 mx-auto text-slate-300" />
                              <p className="italic text-xs">{slot.label} has not yet been submitted.</p>
                              <button
                                type="button"
                                onClick={() => onOpenReviewModal(selectedAppForDetail)}
                                className="px-3 py-1.5 text-xs font-semibold text-sky-700 bg-sky-50 border border-sky-200 rounded-md hover:bg-sky-100"
                              >
                                Record Analyst Vote (A–F)
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                );
              })()}

              {/* TAB 4: DETAILED FORM 2 (ANALYST DUE DILIGENCE) */}
              {dossierTab === 'form2' && (
                <div className="space-y-6">
                  {/* Status Banner */}
                  <div className="p-4 bg-linear-to-r from-indigo-900 via-slate-900 to-indigo-950 text-white rounded-xl shadow-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-indigo-500 text-white flex items-center justify-center font-bold text-xs shadow-2xs">
                          F2
                        </div>
                        <div>
                          <h3 className="font-bold text-sm">Stage 2 Form: Analyst Supplementary Due Diligence</h3>
                          <p className="text-[11px] text-indigo-200">
                            Market Traction, Early Revenue Validation, 3-Year Future Plans & Financial Model
                          </p>
                        </div>
                      </div>

                      {selectedAppForDetail.supplementarySubmissions && selectedAppForDetail.supplementarySubmissions.length > 0 ? (
                        <span className="px-3 py-1 bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 rounded-full font-bold text-xs flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Linked to Application ID: {selectedAppForDetail.id}
                        </span>
                      ) : (
                        <span className="px-3 py-1 bg-amber-500/20 text-amber-300 border border-amber-400/40 rounded-full font-bold text-xs flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-amber-400" /> Awaiting Applicant Submission
                        </span>
                      )}
                    </div>
                  </div>

                  {/* If Form 2 Submissions exist */}
                  {selectedAppForDetail.supplementarySubmissions && selectedAppForDetail.supplementarySubmissions.length > 0 ? (
                    selectedAppForDetail.supplementarySubmissions.map((sub, sIdx) => (
                      <div key={sub.id || sIdx} className="space-y-5">
                        {/* Metadata Header */}
                        <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-bold text-indigo-950 text-xs block">{sub.formTitle}</span>
                            <span className="text-[11px] text-indigo-700">
                              Submission Timestamp: <strong>{new Date(sub.submittedAt).toLocaleString()}</strong> • Form ID: <code className="font-mono bg-white px-1 rounded">{sub.formId || '241088492019'}</code>
                            </span>
                          </div>
                          <span className="font-mono font-bold text-[11px] bg-white text-indigo-900 border border-indigo-200 px-2.5 py-1 rounded-md shadow-2xs">
                            Submission #{sIdx + 1}
                          </span>
                        </div>

                        {/* Section A: Commercial Market Traction */}
                        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                          <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-2">
                            <TrendingUp className="w-4 h-4 text-emerald-600" />
                            A. Commercial Market Traction & Customer Validation
                          </h4>

                          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                            <span className="text-[10px] font-bold text-slate-500 block mb-1 uppercase tracking-wider">
                              Executive Market Traction Summary:
                            </span>
                            <p className="text-slate-800 text-[11px] leading-relaxed font-medium">
                              {sub.data.market_traction_summary || 'Detailed commercial traction provided in attachments.'}
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-lg">
                              <span className="text-slate-500 block text-[10px]">Verified Pilot / Early Revenue</span>
                              <span className="font-mono font-bold text-emerald-800 text-sm">
                                {sub.data.early_revenue || 'RM 680,000 (Commercial Trials)'}
                              </span>
                            </div>
                            <div className="p-3 bg-sky-50/60 border border-sky-200 rounded-lg">
                              <span className="text-slate-500 block text-[10px]">Paying Clients / Pilot Sites</span>
                              <span className="font-bold text-sky-900 text-xs">
                                {sub.data.current_paying_clients || '4 Conglomerates (12 Estates)'}
                              </span>
                            </div>
                            <div className="p-3 bg-indigo-50/60 border border-indigo-200 rounded-lg">
                              <span className="text-slate-500 block text-[10px]">Monthly Recurring Telemetry (MRR)</span>
                              <span className="font-mono font-bold text-indigo-900 text-sm">
                                {sub.data.monthly_recurring_revenue || 'RM 54,000 / month'}
                              </span>
                            </div>
                          </div>

                          {sub.data.pilot_validation_metrics && (
                            <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-[11px] text-slate-700">
                              <strong>Operational Pilot Performance Benchmarks:</strong> {sub.data.pilot_validation_metrics}
                            </div>
                          )}
                        </div>

                        {/* Section B: 3-Year Commercialization Strategy & Future Expansion */}
                        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                          <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-2">
                            <Award className="w-4 h-4 text-indigo-600" />
                            B. 3-Year Commercialization Strategy & Future Expansion Plan
                          </h4>

                          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                            <span className="text-[10px] font-bold text-slate-500 block mb-1 uppercase tracking-wider">
                              Expansion Strategy & Revenue Roadmap:
                            </span>
                            <p className="text-slate-800 text-[11px] leading-relaxed">
                              {sub.data.future_plan_summary || '3-year rollout strategy submitted.'}
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {sub.data.capex_deployment_schedule && (
                              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                                <span className="font-bold text-slate-800 block text-[11px] mb-1">Capex Deployment Schedule:</span>
                                <p className="text-slate-600 text-[11px]">{sub.data.capex_deployment_schedule}</p>
                              </div>
                            )}

                            {sub.data.target_hiring_plan && (
                              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                                <span className="font-bold text-slate-800 block text-[11px] mb-1">Target Technical & Sales Hiring:</span>
                                <p className="text-slate-600 text-[11px]">{sub.data.target_hiring_plan}</p>
                              </div>
                            )}
                          </div>

                          {sub.data.regulatory_milestones && (
                            <div className="p-2.5 bg-sky-50 rounded-lg border border-sky-200 text-[11px] text-sky-950 flex items-center gap-1.5">
                              <ShieldCheck className="w-4 h-4 text-sky-700 shrink-0" />
                              <span><strong>Regulatory Update:</strong> {sub.data.regulatory_milestones}</span>
                            </div>
                          )}
                        </div>

                        {/* Section C: Form 2 Attached Due Diligence Documents */}
                        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                          <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-2">
                            <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
                            C. Form 2 Uploaded Due Diligence Documents ({sub.documents?.length || 0})
                          </h4>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {sub.documents && sub.documents.length > 0 ? (
                              sub.documents.map((d) => (
                                <div key={d.id} className="p-2.5 rounded-lg border border-indigo-100 bg-indigo-50/50 flex items-center justify-between">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <FileSpreadsheet className="w-4 h-4 text-indigo-600 shrink-0" />
                                    <div className="truncate">
                                      <span className="font-semibold text-slate-900 truncate block text-[11px]">{d.name}</span>
                                      <span className="text-[10px] text-slate-500">{d.size} • Uploaded with Form 2</span>
                                    </div>
                                  </div>
                                  <a
                                    href={d.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-2.5 py-1 text-[11px] font-bold text-indigo-700 bg-white border border-indigo-300 rounded hover:bg-indigo-50 flex items-center gap-1 ml-2 shrink-0 shadow-2xs"
                                  >
                                    <ExternalLink className="w-3 h-3" /> View
                                  </a>
                                </div>
                              ))
                            ) : (
                              <p className="text-slate-400 italic text-[11px]">No supplementary documents attached.</p>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    /* If Form 2 has not yet been submitted */
                    <div className="bg-white border border-indigo-200 rounded-xl p-5 space-y-4">
                      <div className="flex items-start gap-3">
                        <div className="p-2 bg-indigo-100 text-indigo-800 rounded-lg">
                          <Send className="w-5 h-5" />
                        </div>
                        <div className="space-y-1">
                          <h4 className="font-bold text-slate-900 text-sm">Form 2 Awaiting Applicant Submission</h4>
                          <p className="text-slate-600 text-[11px] leading-relaxed">
                            Once an applicant reaches the shortlist, the assigned analyst dispatches Form 2 to request commercial traction metrics, verified client contracts, and the 3-year commercialization financial model.
                          </p>
                        </div>
                      </div>

                      {/* Pre-linked URL info */}
                      <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-1.5">
                        <span className="font-bold text-slate-800 block text-[11px]">
                          Pre-linked Stage 2 Jotform URL with Hidden applicationId:
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            readOnly
                            value={`https://form.jotform.com/241088492019?applicationId=${encodeURIComponent(selectedAppForDetail.id)}&company=${encodeURIComponent(selectedAppForDetail.company.name)}&applicant=${encodeURIComponent(selectedAppForDetail.applicant.fullName)}`}
                            className="flex-1 bg-white border border-slate-300 rounded px-2.5 py-1.5 text-[11px] font-mono text-indigo-900"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const link = `https://form.jotform.com/241088492019?applicationId=${encodeURIComponent(selectedAppForDetail.id)}&company=${encodeURIComponent(selectedAppForDetail.company.name)}&applicant=${encodeURIComponent(selectedAppForDetail.applicant.fullName)}`;
                              navigator.clipboard.writeText(link);
                              setCopiedForm2Link(true);
                              setTimeout(() => setCopiedForm2Link(false), 2000);
                            }}
                            className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded text-slate-700 font-semibold text-[11px] flex items-center gap-1 shrink-0"
                          >
                            {copiedForm2Link ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedForm2Link ? 'Copied!' : 'Copy Link'}</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (onOpenEmailCenterWithRecipient) {
                              onOpenEmailCenterWithRecipient(selectedAppForDetail);
                            }
                            setSelectedAppForDetail(null);
                          }}
                          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-xs flex items-center gap-1.5 shadow-sm"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Dispatch Email Request to Applicant</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSimulateApplicantForm2(selectedAppForDetail)}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs flex items-center gap-1.5 shadow-sm ml-auto"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Simulate Applicant Submitting Form 2 Now</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 5: ALL ATTACHED DOCUMENTS ARCHIVE */}
              {dossierTab === 'documents' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                    <div>
                      <h4 className="font-bold text-slate-900 text-xs">Consolidated Application Dossier Archive</h4>
                      <p className="text-[11px] text-slate-500">
                        Combined document repository submitted across Form 1 (Intake) and Form 2 (Due Diligence).
                      </p>
                    </div>
                    <span className="font-mono text-xs font-bold bg-slate-100 px-2.5 py-1 rounded border border-slate-200">
                      Total Files: {(selectedAppForDetail.documents?.length || 0) + (selectedAppForDetail.supplementarySubmissions?.reduce((acc, s) => acc + (s.documents?.length || 0), 0) || 0)}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {/* Form 1 Files */}
                    {selectedAppForDetail.documents?.map((doc) => (
                      <div key={doc.id} className="p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between hover:border-slate-300">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FileText className="w-4 h-4 text-sky-600 shrink-0" />
                          <div className="truncate">
                            <span className="font-semibold text-slate-900 text-xs truncate block">{doc.name}</span>
                            <span className="text-[10px] text-slate-400">
                              {doc.size} • Uploaded on {doc.uploadedAt}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-100 text-sky-800 border border-sky-200">
                            Form 1 (Intake)
                          </span>
                          {doc.url ? (
                            <a
                              href={doc.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 text-[11px] font-bold text-sky-700 bg-white border border-sky-300 rounded hover:bg-sky-50 flex items-center gap-1 shadow-2xs"
                            >
                              <ExternalLink className="w-3 h-3" /> View
                            </a>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">Archived</span>
                          )}
                        </div>
                      </div>
                    ))}

                    {/* Form 2 Files */}
                    {selectedAppForDetail.supplementarySubmissions?.flatMap((s) => s.documents || []).map((doc) => (
                      <div key={doc.id} className="p-3 bg-indigo-50/40 border border-indigo-200 rounded-xl flex items-center justify-between hover:border-indigo-300">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FileSpreadsheet className="w-4 h-4 text-indigo-600 shrink-0" />
                          <div className="truncate">
                            <span className="font-semibold text-slate-900 text-xs truncate block">{doc.name}</span>
                            <span className="text-[10px] text-slate-500">
                              {doc.size} • Uploaded on {doc.uploadedAt}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-900 border border-indigo-200">
                            Form 2 (Due Diligence)
                          </span>
                          {doc.url ? (
                            <a
                              href={doc.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 text-[11px] font-bold text-indigo-700 bg-white border border-indigo-300 rounded hover:bg-indigo-50 flex items-center gap-1 shadow-2xs"
                            >
                              <ExternalLink className="w-3 h-3" /> View
                            </a>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">Archived</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 6: RAW FORM FIELDS & JSON */}
              {dossierTab === 'raw' && (
                <div className="space-y-4">
                  <div className="p-3 bg-slate-100 rounded-lg border border-slate-200">
                    <span className="font-bold text-slate-900 block text-xs">Raw Jotform Submissions & Dynamic JSON Storage</span>
                    <p className="text-[11px] text-slate-600">
                      Shows how dynamic questions or unconfirmed form modifications are stored in <code>form_data</code> and <code>supplementary_submissions</code> without requiring schema migrations.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Form 1 Raw */}
                    <div className="space-y-2">
                      <span className="font-bold text-slate-800 text-xs flex items-center gap-1">
                        <FileCode className="w-3.5 h-3.5 text-sky-600" /> Form 1 Raw Field Payload:
                      </span>
                      <pre className="bg-slate-950 text-emerald-400 p-3 rounded-xl font-mono text-[10px] overflow-x-auto max-h-72 border border-slate-800">
                        {JSON.stringify(
                          {
                            id: selectedAppForDetail.id,
                            company: selectedAppForDetail.company,
                            technology: selectedAppForDetail.technology,
                            market: selectedAppForDetail.market,
                            formData: selectedAppForDetail.formData || {},
                          },
                          null,
                          2
                        )}
                      </pre>
                    </div>

                    {/* Form 2 Raw */}
                    <div className="space-y-2">
                      <span className="font-bold text-slate-800 text-xs flex items-center gap-1">
                        <FileCode className="w-3.5 h-3.5 text-indigo-600" /> Form 2 Raw Field Payload:
                      </span>
                      <pre className="bg-slate-950 text-sky-400 p-3 rounded-xl font-mono text-[10px] overflow-x-auto max-h-72 border border-slate-800">
                        {JSON.stringify(selectedAppForDetail.supplementarySubmissions || [], null, 2)}
                      </pre>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Quick Actions Footer */}
            <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSelectedAppForDetail(null);
                  onOpenReviewModal(selectedAppForDetail);
                }}
                className="px-4 py-2 font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg shadow-sm"
              >
                Open Prescreening Form (A–F)
              </button>

              <button
                type="button"
                onClick={() => {
                  if (onOpenEmailCenterWithRecipient) {
                    onOpenEmailCenterWithRecipient(selectedAppForDetail);
                  }
                  setSelectedAppForDetail(null);
                }}
                className="px-4 py-2 font-medium text-slate-700 border border-slate-300 bg-white rounded-lg hover:bg-slate-100 flex items-center gap-1.5 shadow-2xs"
              >
                <Mail className="w-3.5 h-3.5 text-sky-600" />
                Dispatch Custom Email to Applicant
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
