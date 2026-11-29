import React, { useState } from 'react';
import {
  AnalystPrescreeningVote,
  AnalystProfile,
  GrantApplication,
  PrescreeningChecklist,
  PrescreeningVoteOption,
} from '../../types/grant';
import { MOCK_ANALYSTS } from '../../data/mockData';
import { GrantStore } from '../../services/grantStore';
import { resolveReviewerIdentity } from '../../services/reviewerAssignment';
import {
  DEFAULT_PRESCREENING_CHECKLIST,
  PRESCREENING_SECTIONS,
  evaluatePrescreeningOutcome,
  suggestOverallVote,
} from '../../services/prescreeningOutcome';
import {
  X,
  CheckCircle2,
  AlertTriangle,
  Send,
  UserCheck,
  ShieldCheck,
  RefreshCw,
  Users,
  XCircle,
} from 'lucide-react';

interface DualReviewerModalProps {
  application: GrantApplication;
  analysts?: AnalystProfile[];
  onClose: () => void;
  onSubmitReview: (
    appId: string,
    reviewerId: string,
    voteData: {
      reviewerName: string;
      reviewerRole: string;
      checklist: PrescreeningChecklist;
      overallVote: PrescreeningVoteOption;
      justification: string;
    }
  ) => void;
  onAssignReviewers: (appId: string, r1Id: string, r2Id: string) => void;
}

export const DualReviewerModal: React.FC<DualReviewerModalProps> = ({
  application,
  analysts = MOCK_ANALYSTS,
  onClose,
  onSubmitReview,
  onAssignReviewers,
}) => {
  const [activeTab, setActiveTab] = useState<'evaluate' | 'overview' | 'assign'>('evaluate');
  const [selectedReviewerRole, setSelectedReviewerRole] = useState<'r1' | 'r2'>('r1');

  const activeAnalysts = analysts.filter((a) => a.isActive !== false);
  const selectablePool = activeAnalysts.length >= 2 ? activeAnalysts : analysts;

  // Analyst assignment state
  const [assignR1, setAssignR1] = useState(
    application.assignedReviewers[0] || selectablePool[0]?.id || ''
  );
  const [assignR2, setAssignR2] = useState(
    application.assignedReviewers[1] ||
      selectablePool.find((a) => a.id !== (application.assignedReviewers[0] || selectablePool[0]?.id))?.id ||
      ''
  );
  const [assignError, setAssignError] = useState<string | null>(null);

  const initialVote = application.reviewer1Vote;

  const [checklist, setChecklist] = useState<PrescreeningChecklist>(
    initialVote?.checklist
      ? { ...initialVote.checklist }
      : { ...DEFAULT_PRESCREENING_CHECKLIST }
  );
  const [overallVote, setOverallVote] = useState<PrescreeningVoteOption>(
    initialVote?.overallVote || 'shortlist'
  );
  const [justification, setJustification] = useState<string>(
    initialVote?.justification || ''
  );
  const [formError, setFormError] = useState<string | null>(null);

  const r1Identity = resolveReviewerIdentity(application.assignedReviewers[0], analysts);
  const r2Identity = resolveReviewerIdentity(application.assignedReviewers[1], analysts);

  const currentReviewerId =
    selectedReviewerRole === 'r1'
      ? application.assignedReviewers[0]
      : application.assignedReviewers[1];

  const currentReviewerObj =
    resolveReviewerIdentity(currentReviewerId, analysts) || {
      id: currentReviewerId || 'ana-01',
      name: activeAnalysts[0]?.name || 'Assigned Analyst',
      email: activeAnalysts[0]?.email || '',
      subtitle: 'MRANTI Grant Analyst',
    };

  const todayDisplay = new Date().toISOString().split('T')[0];

  const handleSwitchRole = (role: 'r1' | 'r2') => {
    setSelectedReviewerRole(role);
    setFormError(null);
    const existing = role === 'r1' ? application.reviewer1Vote : application.reviewer2Vote;
    if (existing) {
      setChecklist({ ...existing.checklist });
      setOverallVote(existing.overallVote);
      setJustification(existing.justification || '');
    } else {
      const fresh = { ...DEFAULT_PRESCREENING_CHECKLIST };
      setChecklist(fresh);
      setOverallVote(suggestOverallVote(fresh));
      setJustification('');
    }
  };

  const handleChecklistChange = (key: keyof PrescreeningChecklist, value: string) => {
    const next = { ...checklist, [key]: value } as PrescreeningChecklist;
    setChecklist(next);
    setOverallVote(suggestOverallVote(next));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!justification.trim()) {
      setFormError('Please enter a brief justification for your prescreening vote.');
      return;
    }
    setFormError(null);
    onSubmitReview(application.id, currentReviewerId, {
      reviewerName: currentReviewerObj.name,
      reviewerRole:
        selectedReviewerRole === 'r1' ? 'Prescreening Analyst 1' : 'Prescreening Analyst 2',
      checklist,
      overallVote,
      justification: justification.trim(),
    });
  };

  const handleSaveAssignments = () => {
    if (!assignR1 || !assignR2) {
      setAssignError('Please select both Analyst 1 and Analyst 2.');
      return;
    }
    if (assignR1 === assignR2) {
      setAssignError('Analyst 1 and Analyst 2 cannot be the same analyst.');
      return;
    }
    setAssignError(null);
    onAssignReviewers(application.id, assignR1, assignR2);
  };

  const handleAutoBalancePair = () => {
    const [nextR1, nextR2] = GrantStore.getNextBalancedReviewers(application.id);
    if (nextR1) setAssignR1(nextR1);
    if (nextR2 && nextR2 !== nextR1) setAssignR2(nextR2);
    setAssignError(null);
  };

  // Live preview of the two-analyst outcome including the currently edited vote
  const previewVote: AnalystPrescreeningVote = {
    reviewerId: currentReviewerId,
    reviewerName: currentReviewerObj.name,
    reviewerRole: selectedReviewerRole === 'r1' ? 'Prescreening Analyst 1' : 'Prescreening Analyst 2',
    checklist,
    overallVote,
    justification,
    evaluatedAt: todayDisplay,
  };
  const liveV1 = selectedReviewerRole === 'r1' ? previewVote : application.reviewer1Vote;
  const liveV2 = selectedReviewerRole === 'r2' ? previewVote : application.reviewer2Vote;
  const savedOutcome = evaluatePrescreeningOutcome(
    application.reviewer1Vote,
    application.reviewer2Vote
  );
  const previewOutcome = evaluatePrescreeningOutcome(liveV1, liveV2);

  // Quick Form 1 context hints mapped to A-F
  const sectionHints: Record<keyof PrescreeningChecklist, string> = {
    sectionA: `${application.company.organizationCategory || 'Organization'} · ${application.company.name} (${application.applicant.fullName})`,
    sectionB: application.company.ownership
      ? `Malaysian Owned (>51%): ${application.company.ownership.majorityMalaysianOwned} (${application.company.ownership.malaysianIndividualPct}% Ind.)`
      : `SSM: ${application.company.ssmNumber}`,
    sectionC: `Stated TRL ${application.technology.trlLevel} · Demo in operational env: ${application.technology.trlValidation?.demonstratedInOperationalEnv || 'Ya'}`,
    sectionD: `Stated CRL ${application.technology.crlValidation?.crlLevel ?? '-'} · Tested with customers: ${application.technology.crlValidation?.testedWithCustomers || 'Ya'} (${application.technology.crlValidation?.customersEngagedCount ?? 0} engaged)`,
    sectionE: `Requested: RM ${application.market.fundingRequested.toLocaleString()} (Max RM 1,000,000) · ${application.market.utilizationBreakdown?.length || 0} budget lines`,
    sectionF: `${application.technology.productName} · ${application.company.industry || application.company.sector}`,
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-6xl my-6 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold text-sky-700 bg-sky-50 px-2 py-0.5 rounded border border-sky-200">
                {application.id}
              </span>
              <span className="text-xs text-slate-500">·</span>
              <span className="text-xs text-slate-600 font-medium">{application.company.sector}</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 mt-1">
              Prescreening Vote &amp; Decision Outcomes: {application.company.name}
            </h2>
            <p className="text-xs text-slate-500">
              Two assigned analysts review Sections A–F and submit their votes independently.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-200/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Selector */}
        <div className="flex items-center gap-1 px-6 pt-3 border-b border-slate-200 bg-white text-xs font-medium">
          <button
            type="button"
            onClick={() => setActiveTab('evaluate')}
            className={`pb-2.5 px-3 border-b-2 transition-colors ${
              activeTab === 'evaluate'
                ? 'border-sky-600 text-sky-700 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Prescreening Form (Sections A–F)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`pb-2.5 px-3 border-b-2 transition-colors ${
              activeTab === 'overview'
                ? 'border-sky-600 text-sky-700 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Application Dossier
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('assign')}
            className={`pb-2.5 px-3 border-b-2 transition-colors ${
              activeTab === 'assign'
                ? 'border-sky-600 text-sky-700 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Assign 2 Analysts
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {activeTab === 'evaluate' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* LEFT PANEL: Analyst Voting Template (Sections A-F + Overall Vote + Justification) */}
              <form onSubmit={handleSubmit} className="lg:col-span-7 space-y-4">
                {/* Evaluator Slot Selector */}
                <div className="bg-slate-50 p-3.5 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] uppercase tracking-wider font-bold text-slate-500 block mb-1.5">
                      Select Analyst Vote Slot:
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSwitchRole('r1')}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                          selectedReviewerRole === 'r1'
                            ? 'bg-sky-700 text-white shadow-xs'
                            : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        Analyst 1: {r1Identity?.name || 'Unassigned'}
                        {application.reviewer1Vote && ' ✓'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSwitchRole('r2')}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                          selectedReviewerRole === 'r2'
                            ? 'bg-sky-700 text-white shadow-xs'
                            : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        Analyst 2: {r2Identity?.name || 'Unassigned'}
                        {application.reviewer2Vote && ' ✓'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Analyst Voting Template Card */}
                <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs bg-white">
                  <div className="bg-slate-900 text-white px-4 py-2.5 font-bold text-sm">
                    Analyst voting template
                  </div>

                  {/* Metadata bar */}
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-slate-500">Application ID: </span>
                      <strong className="font-mono text-slate-900">{application.id}</strong>
                    </div>
                    <div className="truncate">
                      <span className="text-slate-500">Analyst: </span>
                      <strong className="text-slate-900">{currentReviewerObj.name}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Date: </span>
                      <strong className="font-mono text-slate-900">
                        {(selectedReviewerRole === 'r1'
                          ? application.reviewer1Vote?.evaluatedAt
                          : application.reviewer2Vote?.evaluatedAt) || todayDisplay}
                      </strong>
                    </div>
                  </div>

                  {/* Sections A-F Checklist Table */}
                  <div className="divide-y divide-slate-200">
                    {PRESCREENING_SECTIONS.map((sec, idx) => {
                      const currentVal = checklist[sec.key];
                      return (
                        <div
                          key={sec.key}
                          className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                            idx % 2 === 0 ? 'bg-slate-50/60' : 'bg-white'
                          }`}
                        >
                          <div className="flex items-start gap-3 flex-1 min-w-0">
                            <span className="font-bold text-emerald-700 text-xs mt-0.5 shrink-0 w-4">
                              {sec.code}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-slate-900">
                                {sec.label}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                {sectionHints[sec.key]}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {sec.options.map((opt) => {
                              const isSelected = currentVal === opt;
                              const isPositive = opt === 'Meets' || opt === 'Sufficient';
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => handleChecklistChange(sec.key, opt)}
                                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-all ${
                                    isSelected
                                      ? isPositive
                                        ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs'
                                        : 'bg-rose-600 text-white border-rose-700 shadow-2xs'
                                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                                  }`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Overall Vote & Justification Card */}
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/70 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-sm font-bold text-emerald-900 block">
                        Overall vote
                      </span>
                      <span className="text-[11px] text-slate-600">
                        Vote Shortlist if A–D meet requirements and E–F are sufficient.
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setOverallVote('shortlist')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5 ${
                          overallVote === 'shortlist'
                            ? 'bg-emerald-700 text-white border-emerald-800 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-emerald-50'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Shortlist
                      </button>
                      <button
                        type="button"
                        onClick={() => setOverallVote('do_not_shortlist')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5 ${
                          overallVote === 'do_not_shortlist'
                            ? 'bg-rose-600 text-white border-rose-700 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-rose-50'
                        }`}
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Do not shortlist
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-900 block mb-1">
                      Justification <span className="text-rose-600">*</span>
                    </label>
                    <textarea
                      rows={3}
                      value={justification}
                      onChange={(e) => {
                        setJustification(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="Enter reason for shortlist or do not shortlist decision (used for group deliberation or applicant feedback)..."
                      className="w-full text-xs border border-slate-300 rounded-lg p-2.5 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                    {formError && (
                      <p className="text-xs text-rose-700 font-semibold mt-1">{formError}</p>
                    )}
                  </div>
                </div>

                {/* Submit Buttons */}
                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-lg hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg shadow-sm flex items-center gap-1.5 transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Submit {selectedReviewerRole === 'r1' ? 'Analyst 1' : 'Analyst 2'} Vote
                  </button>
                </div>
              </form>

              {/* RIGHT PANEL: Two-analyst decision outcomes */}
              <div className="lg:col-span-5 space-y-4">
                <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs bg-white">
                  <div className="bg-slate-900 text-white px-4 py-2.5 font-bold text-sm">
                    Two-analyst decision outcomes
                  </div>

                  <div className="p-4 space-y-3 text-xs">
                    {/* Outcome 1: 2 Shortlist votes */}
                    <div
                      className={`p-3.5 rounded-lg border transition-all ${
                        previewOutcome.outcome === 'shortlisted'
                          ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-200'
                          : 'bg-emerald-50/50 border-emerald-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-slate-900">2 Shortlist votes</span>
                        {savedOutcome.outcome === 'shortlisted' && (
                          <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
                            Active Outcome
                          </span>
                        )}
                      </div>
                      <p className="text-slate-600 mt-1">
                        Shortlisted automatically — both analysts agree to shortlist and advance to analyst due diligence.
                      </p>
                    </div>

                    {/* Outcome 2: 1 Shortlist + 1 Do not shortlist */}
                    <div
                      className={`p-3.5 rounded-lg border transition-all ${
                        previewOutcome.outcome === 'group_discussion'
                          ? 'bg-sky-50 border-sky-400 ring-2 ring-sky-200'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-slate-900">
                          1 Shortlist + 1 Do not shortlist
                        </span>
                        {savedOutcome.outcome === 'group_discussion' && (
                          <span className="px-2 py-0.5 rounded bg-amber-600 text-white text-[10px] font-bold">
                            Group Discussion
                          </span>
                        )}
                      </div>
                      <p className="text-slate-600 mt-1">
                        Discuss in group (team deliberation). Flag the split vote and include both reasons.
                      </p>
                    </div>

                    {/* Outcome 3: 2 Do not shortlist votes */}
                    <div
                      className={`p-3.5 rounded-lg border transition-all ${
                        previewOutcome.outcome === 'rejected'
                          ? 'bg-rose-50 border-rose-400 ring-2 ring-rose-200'
                          : 'bg-rose-50/50 border-rose-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-slate-900">
                          2 Do not shortlist votes
                        </span>
                        {savedOutcome.outcome === 'rejected' && (
                          <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                            Rejected
                          </span>
                        )}
                      </div>
                      <p className="text-slate-600 mt-1">
                        Rejected — email the applicant with a one-line reason for the prescreening decision.
                      </p>
                    </div>

                    <p className="text-[11px] text-slate-500 pt-1">
                      Team deliberation determines who is invited to interview and complete the full application.
                    </p>
                  </div>
                </div>

                {/* Recorded Independent Votes Summary */}
                <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 space-y-3 text-xs">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-sky-600" />
                    <span>Recorded Analyst Votes ({[application.reviewer1Vote, application.reviewer2Vote].filter(Boolean).length}/2)</span>
                  </div>

                  {[
                    { label: 'Analyst 1', identity: r1Identity, vote: application.reviewer1Vote },
                    { label: 'Analyst 2', identity: r2Identity, vote: application.reviewer2Vote },
                  ].map((slot) => (
                    <div key={slot.label} className="bg-white border border-slate-200 rounded-lg p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800">
                          {slot.label}: {slot.identity?.name || 'Unassigned'}
                        </span>
                        {slot.vote ? (
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              slot.vote.overallVote === 'shortlist'
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                : 'bg-rose-100 text-rose-800 border border-rose-200'
                            }`}
                          >
                            {slot.vote.overallVote === 'shortlist' ? 'Shortlist' : 'Do not shortlist'}
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400 italic">Pending vote</span>
                        )}
                      </div>
                      {slot.vote && (
                        <>
                          <div className="flex flex-wrap gap-1">
                            {PRESCREENING_SECTIONS.map((s) => {
                              const val = slot.vote!.checklist[s.key];
                              const good = val === 'Meets' || val === 'Sufficient';
                              return (
                                <span
                                  key={s.key}
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold ${
                                    good
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                                  }`}
                                >
                                  {s.code}: {val}
                                </span>
                              );
                            })}
                          </div>
                          <p className="text-[11px] text-slate-600 italic">
                            &ldquo;{slot.vote.justification}&rdquo;
                          </p>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'overview' && (
            <div className="space-y-5 text-xs text-slate-700">
              <div>
                <h4 className="font-bold text-slate-900 mb-1">
                  Section A &amp; B: Applicant, Organisation &amp; Shareholding Profile
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-4 border border-slate-200 rounded-lg">
                  <div>
                    <span className="text-slate-500 block">Organization &amp; Category:</span>
                    <span className="font-semibold text-slate-900">{application.company.name}</span>
                    <span className="block text-[11px] text-sky-800">
                      {application.company.organizationCategory || 'PKS'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">SSM / Reg &amp; Bumiputera:</span>
                    <span className="font-mono text-slate-900">{application.company.ssmNumber}</span>
                    <span className="block text-[11px] text-slate-600">
                      Bumiputera: <strong>{application.company.bumiputeraStatus || 'Tidak'}</strong>
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Industry &amp; State:</span>
                    <span className="font-semibold text-slate-900">
                      {application.company.industry || application.company.sector}
                    </span>
                    <span className="block text-[11px] text-slate-600">
                      {application.company.registeredStateRaw || application.company.state}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Local Equity (&gt;51% Malaysian):</span>
                    <span className="font-semibold text-emerald-800">
                      {application.company.ownership
                        ? `${application.company.ownership.majorityMalaysianOwned} (${application.company.ownership.malaysianIndividualPct}% Ind. / ${application.company.ownership.corporateShareholderPct}% Corp.)`
                        : 'Verified Local'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">IP Ownership:</span>
                    <span className="font-semibold text-slate-900">
                      {application.technology.hasIp || 'Ya'} (
                      {application.technology.ipOwner || application.company.name})
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Requested Grant Amount:</span>
                    <span className="font-mono font-bold text-slate-900">
                      RM {application.market.fundingRequested.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h4 className="font-bold text-slate-900 mb-1">
                    Section C: Technology Readiness (TRL {application.technology.trlLevel})
                  </h4>
                  <div className="p-3 border border-slate-200 rounded bg-white space-y-2 h-full">
                    <div className="font-semibold text-slate-900">
                      {application.technology.productName}
                    </div>
                    {application.technology.trlValidation?.trlStatement && (
                      <div className="text-[11px] font-semibold text-sky-800">
                        {application.technology.trlValidation.trlStatement}
                      </div>
                    )}
                    <p className="text-slate-600 leading-relaxed">
                      {application.technology.productDescription}
                    </p>
                    {application.technology.trlValidation && (
                      <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-600 space-y-1">
                        <div>
                          <strong>Operational Demo:</strong>{' '}
                          {application.technology.trlValidation.demonstratedInOperationalEnv} (
                          {application.technology.trlValidation.demoLocation})
                        </div>
                        <div>
                          <strong>Outcome:</strong>{' '}
                          {application.technology.trlValidation.demoOutcome}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <h4 className="font-bold text-slate-900 mb-1">
                    Section D: Commercial Readiness (CRL{' '}
                    {application.technology.crlValidation?.crlLevel ?? '-'})
                  </h4>
                  <div className="p-3 border border-slate-200 rounded bg-white space-y-2 h-full">
                    {application.technology.crlValidation ? (
                      <>
                        <div className="text-[11px] font-semibold text-indigo-800">
                          {application.technology.crlValidation.crlStatement}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          <strong>Customers Engaged:</strong>{' '}
                          {application.technology.crlValidation.customersEngagedCount} ·{' '}
                          <strong>Tested:</strong>{' '}
                          {application.technology.crlValidation.testedWithCustomers}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          <strong>Outcome:</strong>{' '}
                          {application.technology.crlValidation.marketValidationOutcome}
                        </div>
                      </>
                    ) : (
                      <p className="text-slate-600">{application.market.targetMarket}</p>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 mb-1">
                  Section E &amp; F: Proposed Activities, Costs &amp; Commercialisation Outcome
                </h4>
                <div className="border border-slate-200 rounded overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 uppercase">
                      <tr>
                        <th className="p-2">Category</th>
                        <th className="p-2">Planned Activities</th>
                        <th className="p-2 text-right">Amount (RM)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {application.market.utilizationBreakdown.map((item, idx) => (
                        <tr key={idx}>
                          <td className="p-2 font-medium text-slate-800">{item.category}</td>
                          <td className="p-2 text-slate-600 text-[11px]">
                            {item.plannedActivities || '-'}
                          </td>
                          <td className="p-2 text-right font-mono font-semibold text-slate-900">
                            RM {item.amount.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {application.market.justification?.commercializationGap && (
                  <p className="mt-2 p-3 rounded bg-slate-50 border border-slate-200 text-slate-700 leading-relaxed">
                    <strong>Commercialisation Gap &amp; Outcome:</strong>{' '}
                    {application.market.justification.commercializationGap}
                  </p>
                )}
              </div>
            </div>
          )}

          {activeTab === 'assign' && (
            <div className="space-y-4">
              <div className="p-4 bg-sky-50 border border-sky-200 rounded-lg text-xs text-sky-900 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-sky-700 mt-0.5 shrink-0" />
                <div>
                  <strong>Independent Dual-Analyst Assignment (Active Analysts Only):</strong>{' '}
                  New submissions are automatically distributed evenly across active analysts with
                  two distinct analysts assigned. You may manually override or re-balance below.
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 border border-slate-200 rounded-lg space-y-2">
                  <label className="text-xs font-bold text-slate-700 block">
                    Analyst 1 (Prescreening Evaluator 1)
                  </label>
                  <select
                    value={assignR1}
                    onChange={(e) => {
                      setAssignR1(e.target.value);
                      setAssignError(null);
                    }}
                    className="w-full text-xs border border-slate-200 rounded-md p-2 bg-slate-50 text-slate-800"
                  >
                    {selectablePool.map((a) => (
                      <option key={a.id} value={a.id} disabled={a.id === assignR2}>
                        {a.name} — {a.specialization}
                        {a.id === assignR2 ? ' (Already Analyst 2)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="p-4 border border-slate-200 rounded-lg space-y-2">
                  <label className="text-xs font-bold text-slate-700 block">
                    Analyst 2 (Prescreening Evaluator 2)
                  </label>
                  <select
                    value={assignR2}
                    onChange={(e) => {
                      setAssignR2(e.target.value);
                      setAssignError(null);
                    }}
                    className="w-full text-xs border border-slate-200 rounded-md p-2 bg-slate-50 text-slate-800"
                  >
                    {selectablePool.map((a) => (
                      <option key={a.id} value={a.id} disabled={a.id === assignR1}>
                        {a.name} — {a.specialization}
                        {a.id === assignR1 ? ' (Already Analyst 1)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {(assignError || (assignR1 && assignR1 === assignR2)) && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 font-medium flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{assignError || 'Analyst 1 and Analyst 2 cannot be the same analyst.'}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleAutoBalancePair}
                  className="px-3.5 py-2 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Auto-Balance Active Analysts
                </button>
                <button
                  type="button"
                  disabled={!assignR1 || !assignR2 || assignR1 === assignR2}
                  onClick={handleSaveAssignments}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  Update Assigned Analysts &amp; Send Invites
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
