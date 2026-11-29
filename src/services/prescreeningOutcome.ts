import type {
  AnalystPrescreeningVote,
  GrantStatus,
  PrescreeningChecklist,
  PrescreeningOutcome,
  PrescreeningVoteOption,
} from '../types/grant';

export interface PrescreeningSectionMeta {
  key: keyof PrescreeningChecklist;
  code: 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
  label: string;
  options: readonly string[];
}

export const PRESCREENING_SECTIONS: PrescreeningSectionMeta[] = [
  {
    key: 'sectionA',
    code: 'A',
    label: 'Eligible applicant category and organisation or team identified',
    options: ['Meets', 'No'],
  },
  {
    key: 'sectionB',
    code: 'B',
    label: 'Declared Malaysian ownership meets programme requirements',
    options: ['Meets', 'No'],
  },
  {
    key: 'sectionC',
    code: 'C',
    label: 'Stated TRL and demonstration indicate TRL 7 or above',
    options: ['Meets', 'No'],
  },
  {
    key: 'sectionD',
    code: 'D',
    label: 'Stated CRL and customer validation indicate CRL 3 or above',
    options: ['Meets', 'No'],
  },
  {
    key: 'sectionE',
    code: 'E',
    label: 'Proposed activities and costs are clear and within RM1 million',
    options: ['Sufficient', 'Insufficient'],
  },
  {
    key: 'sectionF',
    code: 'F',
    label: 'Technology, funding need and commercialisation outcome are clear',
    options: ['Sufficient', 'Insufficient'],
  },
];

export const DEFAULT_PRESCREENING_CHECKLIST: PrescreeningChecklist = {
  sectionA: 'Meets',
  sectionB: 'Meets',
  sectionC: 'Meets',
  sectionD: 'Meets',
  sectionE: 'Sufficient',
  sectionF: 'Sufficient',
};

export function suggestOverallVote(checklist: PrescreeningChecklist): PrescreeningVoteOption {
  const allMet =
    checklist.sectionA === 'Meets' &&
    checklist.sectionB === 'Meets' &&
    checklist.sectionC === 'Meets' &&
    checklist.sectionD === 'Meets' &&
    checklist.sectionE === 'Sufficient' &&
    checklist.sectionF === 'Sufficient';
  return allMet ? 'shortlist' : 'do_not_shortlist';
}

export function evaluatePrescreeningOutcome(
  v1?: AnalystPrescreeningVote,
  v2?: AnalystPrescreeningVote
): {
  outcome: PrescreeningOutcome;
  bothSubmitted: boolean;
  shortlistCount: number;
  doNotShortlistCount: number;
  suggestedStatus: GrantStatus;
} {
  const votes = [v1, v2].filter((v): v is AnalystPrescreeningVote => Boolean(v));
  const shortlistCount = votes.filter((v) => v.overallVote === 'shortlist').length;
  const doNotShortlistCount = votes.filter((v) => v.overallVote === 'do_not_shortlist').length;

  if (votes.length < 2) {
    return {
      outcome: 'pending',
      bothSubmitted: false,
      shortlistCount,
      doNotShortlistCount,
      suggestedStatus: 'prescreening_review',
    };
  }

  if (shortlistCount === 2) {
    return {
      outcome: 'shortlisted',
      bothSubmitted: true,
      shortlistCount,
      doNotShortlistCount,
      suggestedStatus: 'shortlisted',
    };
  }

  if (shortlistCount === 1 && doNotShortlistCount === 1) {
    return {
      outcome: 'group_discussion',
      bothSubmitted: true,
      shortlistCount,
      doNotShortlistCount,
      suggestedStatus: 'group_deliberation',
    };
  }

  return {
    outcome: 'rejected',
    bothSubmitted: true,
    shortlistCount,
    doNotShortlistCount,
    suggestedStatus: 'rejected',
  };
}
