import { createClient } from '@supabase/supabase-js';
import { Pool } from 'pg';
import { validateGoogleChatWebhookUrl } from '../src/services/googleChatWebhook.ts';

export type GoogleChatEventType =
  | 'new_assignment'
  | 'prescreening_outcome'
  | 'reminder'
  | 'form2_received'
  | 'test_analyst';

export interface AnalystRef {
  id?: string;
  name: string;
  email?: string;
  voted?: boolean;
  overallVote?: 'shortlist' | 'do_not_shortlist';
  justification?: string;
  webhookUrl?: string;
  reviewToken?: string;
}

export interface GoogleChatEventPayload {
  event: GoogleChatEventType;
  applicationId: string;
  companyName: string;
  productName?: string;
  fundingRequested?: number;
  trlLevel?: number;
  crlLevel?: number;
  reviewer1?: AnalystRef;
  reviewer2?: AnalystRef;
  reassigned?: boolean;
  outcome?: 'shortlisted' | 'group_discussion' | 'rejected' | 'pending';
  rejectionReason?: string;
  actorName?: string;
  appUrl?: string;
}

export interface GoogleChatSendResult {
  ok: boolean;
  skipped?: boolean;
  statusCode?: number;
  error?: string;
  mode?: 'private_analysts' | 'shared_space' | 'mixed';
  deliveredTargets?: string[];
}

let pgPool: Pool | null = null;

function getPgPool(): Pool | null {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (!dbUrl) return null;
  if (!pgPool) {
    pgPool = new Pool({
      connectionString: dbUrl,
      ssl:
        dbUrl.includes('localhost') || dbUrl.includes('127.0.0.1')
          ? false
          : { rejectUnauthorized: false },
      max: 2,
    });
  }
  return pgPool;
}

function getServerSupabaseClient() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  if (
    !url ||
    !key ||
    url.includes('your-project-id') ||
    key.includes('your-anon-public-key')
  ) {
    return null;
  }

  return createClient(url, key, {
    auth: { persistSession: false },
  });
}

function appendThreadParams(validatedUrl: string, threadKey: string): string {
  try {
    const parsed = new URL(validatedUrl);
    parsed.searchParams.set('threadKey', threadKey);
    parsed.searchParams.set('messageReplyOption', 'REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD');
    return parsed.toString();
  } catch {
    return validatedUrl;
  }
}

function resolveSharedWebhookUrl(applicationId: string): string | null {
  const raw = process.env.GOOGLE_CHAT_WEBHOOK_URL?.trim();
  if (!raw) return null;
  const check = validateGoogleChatWebhookUrl(raw);
  if (!check.valid || !check.normalized) return null;
  return appendThreadParams(check.normalized, `grant-${applicationId}`);
}

export function resolvePublicAppBaseUrl(explicitUrl?: string): string | null {
  const candidates = [
    explicitUrl,
    process.env.APP_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
  ];

  for (const candidate of candidates) {
    const trimmed = (candidate || '').trim();
    if (!trimmed || trimmed === 'MY_APP_URL') continue;
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed.replace(/\/+$/, '');
    }
  }
  return null;
}

function buildReviewDeepLink(
  applicationId: string,
  explicitBaseUrl?: string,
  reviewToken?: string
): string | null {
  const baseUrl = resolvePublicAppBaseUrl(explicitBaseUrl);
  if (!baseUrl) return null;
  const base = `${baseUrl}/?app=${encodeURIComponent(applicationId)}`;
  return reviewToken ? `${base}&token=${encodeURIComponent(reviewToken)}` : base;
}

function formatRm(amount?: number): string {
  if (typeof amount !== 'number' || Number.isNaN(amount)) return '-';
  return `RM ${amount.toLocaleString('en-MY')}`;
}

function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatReviewerLine(
  slotLabel: string,
  ref?: AnalystRef,
  revealVote = false
): string {
  if (!ref || !ref.name) return `${slotLabel}: Unassigned`;
  const emailPart = ref.email ? ` (${ref.email})` : '';
  const votePart =
    ref.voted === true
      ? revealVote
        ? ref.overallVote === 'shortlist'
          ? ' — ✅ Voted: Shortlist'
          : ref.overallVote === 'do_not_shortlist'
          ? ' — ❌ Voted: Do not shortlist'
          : ' — ✅ Voted'
        : ' — 🔒 Submitted (Vote sealed until 2/2)'
      : ref.voted === false
      ? ' — ⏳ Pending vote'
      : '';
  return `${slotLabel}: <b>${escapeHtml(ref.name)}</b>${escapeHtml(emailPart)}${votePart}`;
}

async function resolvePrivateWebhookUrlsFromDb(
  refs: Array<AnalystRef | undefined>
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const needed = refs.filter(
    (r): r is AnalystRef => Boolean(r && !r.webhookUrl && (r.id || r.email))
  );
  if (needed.length === 0) return result;

  try {
    const supabase = getServerSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('analysts')
        .select('id, email, google_chat_webhook_url');
      if (!error && Array.isArray(data)) {
        for (const row of data as any[]) {
          const check = validateGoogleChatWebhookUrl(row.google_chat_webhook_url);
          if (check.valid && check.normalized) {
            if (row.id) result.set(`id:${String(row.id)}`, check.normalized);
            if (row.email) result.set(`email:${String(row.email).toLowerCase()}`, check.normalized);
          }
        }
        return result;
      }
    }

    const pool = getPgPool();
    if (pool) {
      const { rows } = await pool.query(
        `SELECT id, email, google_chat_webhook_url FROM analysts WHERE google_chat_webhook_url IS NOT NULL`
      );
      for (const row of rows as any[]) {
        const check = validateGoogleChatWebhookUrl(row.google_chat_webhook_url);
        if (check.valid && check.normalized) {
          if (row.id) result.set(`id:${String(row.id)}`, check.normalized);
          if (row.email) result.set(`email:${String(row.email).toLowerCase()}`, check.normalized);
        }
      }
    }
  } catch {
    // Gracefully ignore if google_chat_webhook_url column is not migrated yet
  }

  return result;
}

function pickValidatedAnalystWebhook(
  ref: AnalystRef | undefined,
  dbMap: Map<string, string>
): string | null {
  if (!ref) return null;
  if (ref.webhookUrl) {
    const direct = validateGoogleChatWebhookUrl(ref.webhookUrl);
    if (direct.valid && direct.normalized) return direct.normalized;
  }
  if (ref.id && dbMap.has(`id:${ref.id}`)) {
    return dbMap.get(`id:${ref.id}`) || null;
  }
  if (ref.email && dbMap.has(`email:${ref.email.toLowerCase()}`)) {
    return dbMap.get(`email:${ref.email.toLowerCase()}`) || null;
  }
  return null;
}

function buildMetricsWidgets(payload: GoogleChatEventPayload): any[] {
  const widgets: any[] = [
    {
      decoratedText: {
        topLabel: 'Application ID & Company',
        text: `<b>${escapeHtml(payload.applicationId)}</b> · ${escapeHtml(payload.companyName)}`,
        wrapText: true,
      },
    },
  ];

  if (payload.productName) {
    widgets.push({
      decoratedText: {
        topLabel: 'Innovation / Product',
        text: escapeHtml(payload.productName),
        wrapText: true,
      },
    });
  }

  const metricsParts: string[] = [];
  if (typeof payload.fundingRequested === 'number') {
    metricsParts.push(`Requested: <b>${formatRm(payload.fundingRequested)}</b>`);
  }
  if (typeof payload.trlLevel === 'number') {
    metricsParts.push(`TRL ${payload.trlLevel}`);
  }
  if (typeof payload.crlLevel === 'number') {
    metricsParts.push(`CRL ${payload.crlLevel}`);
  }
  if (metricsParts.length > 0) {
    widgets.push({
      decoratedText: {
        topLabel: 'Funding & Readiness',
        text: metricsParts.join(' · '),
        wrapText: true,
      },
    });
  }

  return widgets;
}

function buildPrivateAnalystCardBody(
  payload: GoogleChatEventPayload,
  analyst: AnalystRef,
  slot: 1 | 2,
  kind: 'assignment' | 'reminder' | 'one_of_two_waiting'
): Record<string, any> {
  const personalLink = buildReviewDeepLink(
    payload.applicationId,
    payload.appUrl,
    analyst.reviewToken
  );

  let subtitle = `Private Assignment · Analyst ${slot} (Blind Review)`;
  let actionText = payload.reassigned
    ? `Hi <b>${escapeHtml(analyst.name)}</b>, you have been assigned as <b>Analyst ${slot}</b> for this Form 1 prescreening review.`
    : `Hi <b>${escapeHtml(analyst.name)}</b>, a new Form 1 application has been auto-assigned to you (<b>Analyst ${slot}</b>).`;
  let fallbackPrefix = `📋 Private Assignment (Analyst ${slot})`;

  if (kind === 'reminder') {
    subtitle = `Private Prescreening Reminder · Analyst ${slot}`;
    actionText = `Hi <b>${escapeHtml(analyst.name)}</b>, your independent Section A–F vote is still pending for this application.`;
    fallbackPrefix = `⏰ Reminder (Analyst ${slot})`;
  } else if (kind === 'one_of_two_waiting') {
    subtitle = `1/2 Votes Submitted · Waiting on Analyst ${slot}`;
    actionText = `Hi <b>${escapeHtml(analyst.name)}</b>, your co-analyst has submitted their sealed vote (<b>1/2 complete</b>). Submit your independent Section A–F vote via your personal link below to unseal the prescreening outcome.`;
    fallbackPrefix = `📝 1/2 Submitted — Your Blind Review Needed (Analyst ${slot})`;
  }

  const widgets: any[] = [
    ...buildMetricsWidgets(payload),
    {
      decoratedText: {
        topLabel: 'Confidential Blind Prescreening Notice',
        text: `${actionText}<br><br>🔒 Votes remain sealed from co-analysts until both analysts submit (2/2).`,
        wrapText: true,
      },
    },
  ];

  if (personalLink) {
    widgets.push({
      buttonList: {
        buttons: [
          {
            text: `Open My Blind Review (Analyst ${slot})`,
            onClick: {
              openLink: {
                url: personalLink,
              },
            },
          },
        ],
      },
    });
  }

  return {
    text: `${fallbackPrefix}: ${payload.applicationId} — ${payload.companyName}${personalLink ? ` (${personalLink})` : ''}`,
    cardsV2: [
      {
        cardId: `dp-private-${payload.applicationId}-r${slot}-${payload.event}`,
        card: {
          header: {
            title: `Dana Pengkomersialan · ${payload.applicationId}`,
            subtitle,
          },
          sections: [{ widgets }],
        },
      },
    ],
  };
}

function buildTestAnalystCardBody(analyst: AnalystRef): Record<string, any> {
  return {
    text: `✅ Private Google Chat Space connected for ${analyst.name} (${analyst.email || analyst.id || 'MRANTI Analyst'}).`,
    cardsV2: [
      {
        cardId: `dp-test-${analyst.id || Date.now()}`,
        card: {
          header: {
            title: 'MRANTI Grant CRM · Private Alert Test',
            subtitle: 'Private Google Chat Space Verified',
          },
          sections: [
            {
              widgets: [
                {
                  decoratedText: {
                    topLabel: 'Connected Analyst',
                    text: `<b>${escapeHtml(analyst.name)}</b>${analyst.email ? ` (${escapeHtml(analyst.email)})` : ''}`,
                    wrapText: true,
                  },
                },
                {
                  decoratedText: {
                    topLabel: 'Status',
                    text: '✅ Your private Google Chat webhook is active. New blind prescreening assignments and personal review links will arrive privately in this Space.',
                    wrapText: true,
                  },
                },
              ],
            },
          ],
        },
      },
    ],
  };
}

function buildSharedChatMessageBody(payload: GoogleChatEventPayload): Record<string, any> {
  const reviewLink = buildReviewDeepLink(payload.applicationId, payload.appUrl);
  const r1 = payload.reviewer1;
  const r2 = payload.reviewer2;

  let subtitle = 'Commercialize Grant Platform';
  let summaryHeadline = '';
  let fallbackText = '';
  const widgets: any[] = buildMetricsWidgets(payload);

  if (payload.event === 'new_assignment') {
    subtitle = payload.reassigned
      ? 'Reviewer Assignment Updated (Form 1 Prescreening)'
      : 'New Form 1 Submission — Auto-Assigned Analysts';
    summaryHeadline = payload.reassigned
      ? `Analysts updated for ${payload.applicationId} (${payload.companyName})`
      : `New application ${payload.applicationId} assigned to ${r1?.name || 'Analyst 1'} & ${r2?.name || 'Analyst 2'}`;
    fallbackText = `📋 ${summaryHeadline}${reviewLink ? ` — Review: ${reviewLink}` : ''}`;

    widgets.push({
      decoratedText: {
        topLabel: 'Assigned Analysts (Sections A–F)',
        text: `${formatReviewerLine('Analyst 1', r1)}<br>${formatReviewerLine('Analyst 2', r2)}`,
        wrapText: true,
      },
    });
  } else if (payload.event === 'prescreening_outcome') {
    if (payload.outcome === 'shortlisted') {
      subtitle = 'Prescreening Outcome: SHORTLISTED (2/2 Votes)';
      summaryHeadline = `✅ ${payload.applicationId} (${payload.companyName}) is SHORTLISTED (2 Shortlist votes)`;
      fallbackText = summaryHeadline;
      widgets.push({
        decoratedText: {
          topLabel: 'Two-Analyst Decision',
          text: '<b>2 Shortlist votes</b> — Advance to team deliberation & due diligence.',
          wrapText: true,
        },
      });
    } else if (payload.outcome === 'group_discussion') {
      subtitle = 'Prescreening Outcome: GROUP DISCUSSION (1–1 Split Vote)';
      summaryHeadline = `⚠️ ${payload.applicationId} (${payload.companyName}) requires Group Discussion (1 Shortlist + 1 Do not shortlist)`;
      fallbackText = summaryHeadline;
      widgets.push({
        decoratedText: {
          topLabel: 'Split Vote Flagged — Both Reasons Included',
          text:
            `<b>${escapeHtml(r1?.name || 'Analyst 1')}</b> (${r1?.overallVote === 'shortlist' ? 'Shortlist' : 'Do not shortlist'}): ${escapeHtml(r1?.justification || 'No reason provided')}<br><br>` +
            `<b>${escapeHtml(r2?.name || 'Analyst 2')}</b> (${r2?.overallVote === 'shortlist' ? 'Shortlist' : 'Do not shortlist'}): ${escapeHtml(r2?.justification || 'No reason provided')}`,
          wrapText: true,
        },
      });
    } else if (payload.outcome === 'rejected') {
      subtitle = 'Prescreening Outcome: REJECTED (2/2 Do Not Shortlist)';
      summaryHeadline = `❌ ${payload.applicationId} (${payload.companyName}) marked REJECTED (2 Do not shortlist votes)`;
      fallbackText = summaryHeadline;
      widgets.push({
        decoratedText: {
          topLabel: 'Two-Analyst Decision & One-Line Reason',
          text: escapeHtml(
            payload.rejectionReason ||
              r1?.justification ||
              r2?.justification ||
              'Both analysts voted Do not shortlist.'
          ),
          wrapText: true,
        },
      });
    } else {
      subtitle = 'Prescreening Vote Progress (1/2 Submitted)';
      const pendingName =
        r1?.voted === false ? r1.name : r2?.voted === false ? r2.name : 'Second Analyst';
      summaryHeadline = `📝 1/2 prescreening votes submitted for ${payload.applicationId}. Waiting on ${pendingName}.`;
      fallbackText = summaryHeadline;
      widgets.push({
        decoratedText: {
          topLabel: 'Prescreening Vote Status',
          text: `${formatReviewerLine('Analyst 1', r1)}<br>${formatReviewerLine('Analyst 2', r2)}`,
          wrapText: true,
        },
      });
    }
  } else if (payload.event === 'reminder') {
    subtitle = 'Prescreening Action Reminder';
    const pendingNames = [r1, r2]
      .filter((r): r is AnalystRef => Boolean(r && r.name && r.voted === false))
      .map((r) => r.name);
    summaryHeadline =
      pendingNames.length > 0
        ? `⏰ Reminder for ${pendingNames.join(' & ')}: ${payload.applicationId} (${payload.companyName}) is awaiting Section A–F vote`
        : `⏰ Prescreening reminder for ${payload.applicationId} (${payload.companyName})`;
    fallbackText = `${summaryHeadline}${reviewLink ? ` — Review: ${reviewLink}` : ''}`;

    widgets.push({
      decoratedText: {
        topLabel: 'Analyst Checklist',
        text: `${formatReviewerLine('Analyst 1', r1)}<br>${formatReviewerLine('Analyst 2', r2)}`,
        wrapText: true,
      },
    });
  } else if (payload.event === 'form2_received') {
    subtitle = 'Stage 2 Due Diligence Form (Form 2) Linked';
    summaryHeadline = `📊 Form 2 submitted & linked for ${payload.applicationId} (${payload.companyName})`;
    fallbackText = summaryHeadline;
    widgets.push({
      decoratedText: {
        topLabel: 'Stage Update',
        text: 'Applicant submitted Stage 2 Market Traction & Future Plans via Jotform.',
        wrapText: true,
      },
    });
  }

  if (reviewLink) {
    widgets.push({
      buttonList: {
        buttons: [
          {
            text: 'Open Prescreening Review',
            onClick: {
              openLink: {
                url: reviewLink,
              },
            },
          },
        ],
      },
    });
  }

  return {
    text: fallbackText || `${payload.applicationId} — ${payload.companyName}`,
    cardsV2: [
      {
        cardId: `dp-${payload.applicationId}-${payload.event}`,
        card: {
          header: {
            title: `Dana Pengkomersialan · ${payload.applicationId}`,
            subtitle,
          },
          sections: [
            {
              widgets,
            },
          ],
        },
      },
    ],
  };
}

async function postJsonToWebhook(
  rawUrl: string,
  body: Record<string, any>
): Promise<{ ok: boolean; statusCode?: number; error?: string }> {
  const check = validateGoogleChatWebhookUrl(rawUrl);
  if (!check.valid || !check.normalized) {
    return {
      ok: false,
      error: check.error || 'Rejected invalid Google Chat webhook URL.',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(check.normalized, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      return {
        ok: false,
        statusCode: response.status,
        error: errText || `Google Chat webhook returned HTTP ${response.status}`,
      };
    }

    return {
      ok: true,
      statusCode: response.status,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to post to Google Chat',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function sendGoogleChatNotification(
  payload: GoogleChatEventPayload
): Promise<GoogleChatSendResult> {
  const dbWebhookMap = await resolvePrivateWebhookUrlsFromDb([payload.reviewer1, payload.reviewer2]);
  const r1Webhook = pickValidatedAnalystWebhook(payload.reviewer1, dbWebhookMap);
  const r2Webhook = pickValidatedAnalystWebhook(payload.reviewer2, dbWebhookMap);
  const sharedWebhook = resolveSharedWebhookUrl(payload.applicationId);

  // 1. Coordinator testing a single analyst's private Space
  if (payload.event === 'test_analyst') {
    const analyst = payload.reviewer1;
    if (!analyst || !r1Webhook) {
      return {
        ok: false,
        error: 'No valid private Google Chat webhook URL configured for this analyst.',
      };
    }
    const res = await postJsonToWebhook(r1Webhook, buildTestAnalystCardBody(analyst));
    return {
      ...res,
      mode: 'private_analysts',
      deliveredTargets: res.ok ? [`${analyst.name} (Private)`] : undefined,
    };
  }

  // 2. Private Per-Analyst Routing for Assignments, Reminders, and 1/2 Pending Progress
  const isPrivateTargetEvent =
    payload.event === 'new_assignment' ||
    payload.event === 'reminder' ||
    (payload.event === 'prescreening_outcome' && payload.outcome === 'pending');

  if (isPrivateTargetEvent) {
    const deliveries: Array<{ label: string; url: string; body: Record<string, any> }> = [];
    let needsSharedFallback = false;

    const considerSlot = (
      ref: AnalystRef | undefined,
      webhook: string | null,
      slot: 1 | 2
    ) => {
      if (!ref || !ref.name) return;

      // For reminders and 1/2 progress alerts, only notify analysts who still owe a vote
      if (payload.event === 'reminder' && ref.voted === true) return;
      if (payload.event === 'prescreening_outcome' && payload.outcome === 'pending' && ref.voted !== false) {
        return;
      }

      if (webhook) {
        const kind =
          payload.event === 'new_assignment'
            ? 'assignment'
            : payload.event === 'reminder'
            ? 'reminder'
            : 'one_of_two_waiting';
        deliveries.push({
          label: `${ref.name} (Private)`,
          url: appendThreadParams(webhook, `grant-${payload.applicationId}-r${slot}`),
          body: buildPrivateAnalystCardBody(payload, ref, slot, kind),
        });
      } else {
        needsSharedFallback = true;
      }
    };

    considerSlot(payload.reviewer1, r1Webhook, 1);
    considerSlot(payload.reviewer2, r2Webhook, 2);

    // If neither analyst had a pending/targeted slot (e.g. both already voted on reminder), fallback safely
    if (deliveries.length === 0 && !needsSharedFallback) {
      needsSharedFallback = true;
    }

    if (needsSharedFallback && sharedWebhook) {
      deliveries.push({
        label: 'Shared Space',
        url: sharedWebhook,
        body: buildSharedChatMessageBody(payload),
      });
    }

    if (deliveries.length === 0) {
      return {
        ok: true,
        skipped: true,
      };
    }

    const results = await Promise.all(
      deliveries.map(async (item) => ({
        label: item.label,
        ...(await postJsonToWebhook(item.url, item.body)),
      }))
    );

    const succeeded = results.filter((r) => r.ok);
    const failed = results.filter((r) => !r.ok);
    const hasPrivate = deliveries.some((d) => d.label !== 'Shared Space');
    const hasShared = deliveries.some((d) => d.label === 'Shared Space');

    return {
      ok: succeeded.length > 0 && failed.length === 0,
      statusCode: failed[0]?.statusCode || succeeded[0]?.statusCode,
      error: failed.length > 0 ? failed.map((f) => `${f.label}: ${f.error}`).join('; ') : undefined,
      mode: hasPrivate && hasShared ? 'mixed' : hasPrivate ? 'private_analysts' : 'shared_space',
      deliveredTargets: succeeded.map((s) => s.label),
    };
  }

  // 3. Final 2/2 Outcomes (Shortlisted, Group Discussion, Rejected) & Form 2 -> Shared Coordinator Space
  if (!sharedWebhook) {
    return {
      ok: true,
      skipped: true,
    };
  }

  const res = await postJsonToWebhook(sharedWebhook, buildSharedChatMessageBody(payload));
  return {
    ...res,
    mode: 'shared_space',
    deliveredTargets: res.ok ? ['Shared Space'] : undefined,
  };
}
