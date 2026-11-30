export interface ReviewTokenPair {
  r1: string;
  r2: string;
}

export function generateReviewerToken(slot: 1 | 2): string {
  const prefix = slot === 1 ? 'r1_' : 'r2_';
  try {
    if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(12);
      globalThis.crypto.getRandomValues(bytes);
      const hex = Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return `${prefix}${hex}`;
    }
  } catch {
    // fallback below
  }
  const randA = Math.random().toString(36).slice(2, 10);
  const randB = Math.random().toString(36).slice(2, 10);
  return `${prefix}${randA}${randB}`;
}

export function createReviewTokenPair(): ReviewTokenPair {
  return {
    r1: generateReviewerToken(1),
    r2: generateReviewerToken(2),
  };
}

export function resolveReviewTokenSlot(
  tokens: ReviewTokenPair | undefined,
  candidateToken: string | null | undefined
): 'r1' | 'r2' | null {
  const clean = (candidateToken || '').trim();
  if (!clean || !tokens) return null;
  if (tokens.r1 && clean === tokens.r1) return 'r1';
  if (tokens.r2 && clean === tokens.r2) return 'r2';
  return null;
}

export function buildAnalystReviewLink(
  baseUrl: string,
  applicationId: string,
  token: string
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  return `${cleanBase}/?app=${encodeURIComponent(applicationId)}&token=${encodeURIComponent(token)}`;
}
