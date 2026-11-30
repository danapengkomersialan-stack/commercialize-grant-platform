import type { AnalystProfile } from '../types/grant.ts';

export interface ReviewerPair {
  reviewer1Id: string;
  reviewer2Id: string;
}

export interface ReviewerLoadSource {
  assignedReviewers?: string[] | null;
  assigned_reviewer_1_id?: string | null;
  assigned_reviewer_2_id?: string | null;
}

/**
 * Picks two distinct active analysts with the lowest current Form 1 review load.
 * Newly added active analysts start at load 0, so incoming submissions automatically
 * balance workload evenly across all active analysts including future hires.
 */
export function pickBalancedAnalystReviewers(
  analysts: AnalystProfile[],
  existingApplications: ReviewerLoadSource[]
): ReviewerPair {
  const activePool = analysts.filter((a) => a.isActive !== false);
  const pool = activePool.length >= 2 ? activePool : analysts;

  if (pool.length === 0) {
    return { reviewer1Id: 'ana-01', reviewer2Id: 'ana-02' };
  }

  if (pool.length === 1) {
    return { reviewer1Id: pool[0].id, reviewer2Id: '' };
  }

  const loadByAnalyst = new Map<string, number>();
  for (const analyst of pool) {
    loadByAnalyst.set(analyst.id, 0);
  }

  for (const item of existingApplications) {
    const r1 = item.assignedReviewers?.[0] ?? item.assigned_reviewer_1_id ?? undefined;
    const r2 = item.assignedReviewers?.[1] ?? item.assigned_reviewer_2_id ?? undefined;

    if (r1 && loadByAnalyst.has(r1)) {
      loadByAnalyst.set(r1, (loadByAnalyst.get(r1) || 0) + 1);
    }
    if (r2 && r2 !== r1 && loadByAnalyst.has(r2)) {
      loadByAnalyst.set(r2, (loadByAnalyst.get(r2) || 0) + 1);
    }
  }

  const sorted = [...pool].sort((a, b) => {
    const diff = (loadByAnalyst.get(a.id) || 0) - (loadByAnalyst.get(b.id) || 0);
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });

  const reviewer1 = sorted[0];
  const reviewer2 = sorted.find((candidate) => candidate.id !== reviewer1.id);

  return {
    reviewer1Id: reviewer1.id,
    reviewer2Id: reviewer2 ? reviewer2.id : '',
  };
}

export function resolveReviewerIdentity(
  id: string | undefined,
  analysts: AnalystProfile[]
): { id: string; name: string; email: string; subtitle: string; googleChatWebhookUrl?: string } | undefined {
  if (!id) return undefined;

  const analystMatch = analysts.find((a) => a.id === id);
  if (analystMatch) {
    return {
      id: analystMatch.id,
      name: analystMatch.name,
      email: analystMatch.email,
      subtitle: analystMatch.specialization || 'MRANTI Grant Analyst',
      googleChatWebhookUrl: analystMatch.googleChatWebhookUrl,
    };
  }

  return undefined;
}
