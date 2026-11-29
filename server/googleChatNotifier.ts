export type GoogleChatEventType =
  | 'new_assignment'
  | 'prescreening_outcome'
  | 'reminder'
  | 'form2_received';

export interface AnalystRef {
  id?: string;
  name: string;
  email?: string;
  voted?: boolean;
  overallVote?: 'shortlist' | 'do_not_shortlist';
  justification?: string;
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
}

function resolveWebhookUrl(applicationId: string): string | null {
  const raw = process.env.GOOGLE_CHAT_WEBHOOK_URL?.trim();
  if (!raw) return null;

  try {
    const parsed = new URL(raw);
    parsed.searchParams.set('threadKey', `grant-${applicationId}`);
    parsed.searchParams.set('messageReplyOption', 'REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD');
    return parsed.toString();
  } catch {
    return raw;
  }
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

function buildReviewDeepLink(applicationId: string, explicitBaseUrl?: string): string | null {
  const baseUrl = resolvePublicAppBaseUrl(explicitBaseUrl);
  if (!baseUrl) return null;
  return `${baseUrl}/?app=${encodeURIComponent(applicationId)}`;
}

function formatRm(amount?: number): string {
  if (typeof amount !== 'number' || Number.isNaN(amount)) return '-';
  return `RM ${amount.toLocaleString('en-MY')}`;
}

function formatReviewerLine(slotLabel: string, ref?: AnalystRef): string {
  if (!ref || !ref.name) return `${slotLabel}: Unassigned`;
  const emailPart = ref.email ? ` (${ref.email})` : '';
  const votePart =
    ref.voted === true
      ? ref.overallVote === 'shortlist'
        ? ' — ✅ Voted: Shortlist'
        : ref.overallVote === 'do_not_shortlist'
        ? ' — ❌ Voted: Do not shortlist'
        : ' — ✅ Voted'
      : ref.voted === false
      ? ' — ⏳ Pending vote'
      : '';
  return `${slotLabel}: <b>${escapeHtml(ref.name)}</b>${escapeHtml(emailPart)}${votePart}`;
}

function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildChatMessageBody(payload: GoogleChatEventPayload): Record<string, any> {
  const reviewLink = buildReviewDeepLink(payload.applicationId, payload.appUrl);
  const r1 = payload.reviewer1;
  const r2 = payload.reviewer2;

  let subtitle = 'Commercialize Grant Platform';
  let summaryHeadline = '';
  let fallbackText = '';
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

export async function sendGoogleChatNotification(
  payload: GoogleChatEventPayload
): Promise<GoogleChatSendResult> {
  const webhookUrl = resolveWebhookUrl(payload.applicationId);
  if (!webhookUrl) {
    return {
      ok: true,
      skipped: true,
    };
  }

  const body = buildChatMessageBody(payload);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(webhookUrl, {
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
    const message = err instanceof Error ? err.message : 'Failed to post to Google Chat';
    return {
      ok: false,
      error: message,
    };
  } finally {
    clearTimeout(timeout);
  }
}
