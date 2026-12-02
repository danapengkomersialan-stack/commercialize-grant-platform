import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { createClient } from '@supabase/supabase-js';
import { Pool } from 'pg';
import { DEFAULT_MRANTI_ANALYSTS } from '../src/constants/defaultAnalysts.ts';

export type EmailEventType =
  | 'new_assignment'
  | 'prescreening_outcome'
  | 'reminder'
  | 'manual_rejection';

export interface AnalystEmailRef {
  id?: string;
  name: string;
  email?: string;
  voted?: boolean;
  overallVote?: 'shortlist' | 'do_not_shortlist';
  justification?: string;
  reviewToken?: string;
}

export interface EmailEventPayload {
  event: EmailEventType;
  applicationId: string;
  companyName: string;
  productName?: string;
  fundingRequested?: number;
  trlLevel?: number;
  crlLevel?: number;
  reviewer1?: AnalystEmailRef;
  reviewer2?: AnalystEmailRef;
  reassigned?: boolean;
  outcome?: 'shortlisted' | 'group_discussion' | 'rejected' | 'pending';
  rejectionReason?: string;
  appUrl?: string;
  // Manual rejection fields (event === 'manual_rejection')
  recipientEmail?: string;
  recipientName?: string;
  subject?: string;
  body?: string;
}

export interface EmailSendResult {
  ok: boolean;
  skipped?: boolean;
  error?: string;
  deliveredTargets?: string[];
  mode?: 'private_analysts' | 'coordinator_summary' | 'manual_applicant';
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

export function getSmtpConfig() {
  const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const rawPort = Number(process.env.SMTP_PORT || 465);
  const port = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 465;
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  const fromAddress = (process.env.SMTP_FROM || '').trim() || (user ? `MRANTI Grant Secretariat <${user}>` : '');
  const coordinatorEmail =
    (process.env.COORDINATOR_EMAIL || '').trim() || user || 'danapengkomersialan@mranti.my';

  return {
    configured: Boolean(host && user && pass),
    host,
    port,
    secure: port === 465,
    user,
    pass,
    fromAddress,
    coordinatorEmail,
  };
}

function createSmtpTransporter(): Transporter | null {
  const cfg = getSmtpConfig();
  if (!cfg.configured) return null;

  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    requireTLS: !cfg.secure,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}

function sanitizeHeaderValue(value: string): string {
  return String(value || '').replace(/[\r\n]+/g, ' ').trim();
}

export function isValidEmailAddress(email: string): boolean {
  const cleaned = sanitizeHeaderValue(email);
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(cleaned);
}

function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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

async function resolveAnalystEmailMap(
  refs: Array<AnalystEmailRef | undefined>
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (const a of DEFAULT_MRANTI_ANALYSTS) {
    if (a.id && isValidEmailAddress(a.email)) {
      map.set(`id:${a.id}`, a.email.trim());
    }
    if (a.name && isValidEmailAddress(a.email)) {
      map.set(`name:${a.name.toLowerCase()}`, a.email.trim());
    }
  }

  const missingFromRefs = refs.some((r) => r && !isValidEmailAddress(r.email || ''));
  if (!missingFromRefs) return map;

  try {
    const supabase = getServerSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase.from('analysts').select('id, name, email');
      if (!error && Array.isArray(data)) {
        for (const row of data as any[]) {
          if (row.email && isValidEmailAddress(row.email)) {
            if (row.id) map.set(`id:${String(row.id)}`, String(row.email).trim());
            if (row.name) map.set(`name:${String(row.name).toLowerCase()}`, String(row.email).trim());
          }
        }
        return map;
      }
    }

    const pool = getPgPool();
    if (pool) {
      const { rows } = await pool.query(`SELECT id, name, email FROM analysts`);
      for (const row of rows as any[]) {
        if (row.email && isValidEmailAddress(row.email)) {
          if (row.id) map.set(`id:${String(row.id)}`, String(row.email).trim());
          if (row.name) map.set(`name:${String(row.name).toLowerCase()}`, String(row.email).trim());
        }
      }
    }
  } catch {
    // Default map still available
  }

  return map;
}

function pickAnalystEmail(
  ref: AnalystEmailRef | undefined,
  emailMap: Map<string, string>
): string | null {
  if (!ref) return null;
  if (ref.email && isValidEmailAddress(ref.email)) {
    return sanitizeHeaderValue(ref.email);
  }
  if (ref.id && emailMap.has(`id:${ref.id}`)) {
    return emailMap.get(`id:${ref.id}`) || null;
  }
  if (ref.name && emailMap.has(`name:${ref.name.toLowerCase()}`)) {
    return emailMap.get(`name:${ref.name.toLowerCase()}`) || null;
  }
  return null;
}

function wrapEmailLayout(title: string, badge: string, contentHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:12px;overflow:hidden;">
    <div style="background:#0f172a;color:#ffffff;padding:20px 24px;">
      <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#38bdf8;">${escapeHtml(badge)}</div>
      <div style="font-size:18px;font-weight:700;margin-top:4px;">${escapeHtml(title)}</div>
    </div>
    <div style="padding:24px;font-size:14px;line-height:1.6;color:#334155;">
      ${contentHtml}
    </div>
    <div style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:14px 24px;font-size:11px;color:#64748b;">
      MRANTI Commercialize Grant Platform (Dana Pengkomersialan) · Confidential Secretariat Notice
    </div>
  </div>
</body>
</html>`;
}

function buildDossierFactsHtml(payload: EmailEventPayload): string {
  const rows: string[] = [
    `<tr><td style="padding:6px 10px;color:#64748b;font-weight:600;">Application ID</td><td style="padding:6px 10px;font-family:monospace;font-weight:700;color:#0f172a;">${escapeHtml(payload.applicationId)}</td></tr>`,
    `<tr><td style="padding:6px 10px;color:#64748b;font-weight:600;">Company</td><td style="padding:6px 10px;font-weight:700;color:#0f172a;">${escapeHtml(payload.companyName)}</td></tr>`,
  ];
  if (payload.productName) {
    rows.push(
      `<tr><td style="padding:6px 10px;color:#64748b;font-weight:600;">Product / Innovation</td><td style="padding:6px 10px;color:#0f172a;">${escapeHtml(payload.productName)}</td></tr>`
    );
  }
  if (typeof payload.fundingRequested === 'number') {
    rows.push(
      `<tr><td style="padding:6px 10px;color:#64748b;font-weight:600;">Funding Requested</td><td style="padding:6px 10px;font-weight:700;color:#0369a1;">${escapeHtml(formatRm(payload.fundingRequested))}</td></tr>`
    );
  }
  if (typeof payload.trlLevel === 'number' || typeof payload.crlLevel === 'number') {
    const trlStr = typeof payload.trlLevel === 'number' ? `TRL ${payload.trlLevel}` : '';
    const crlStr = typeof payload.crlLevel === 'number' ? `CRL ${payload.crlLevel}` : '';
    rows.push(
      `<tr><td style="padding:6px 10px;color:#64748b;font-weight:600;">Readiness</td><td style="padding:6px 10px;color:#0f172a;">${escapeHtml([trlStr, crlStr].filter(Boolean).join(' · '))}</td></tr>`
    );
  }

  return `<table style="width:100%;border-collapse:collapse;margin:16px 0;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">${rows.join('')}</table>`;
}

function buildPrivateAnalystEmailContent(
  payload: EmailEventPayload,
  analyst: AnalystEmailRef,
  slot: 1 | 2,
  kind: 'assignment' | 'reminder' | 'one_of_two_waiting'
): { subject: string; text: string; html: string } {
  const personalLink = buildReviewDeepLink(
    payload.applicationId,
    payload.appUrl,
    analyst.reviewToken
  );

  let subject = `[Form 1 Review] Analyst ${slot} Assigned: ${payload.companyName} (${payload.applicationId})`;
  let badge = `Private Assignment · Analyst ${slot}`;
  let lead = payload.reassigned
    ? `Hi ${analyst.name}, you have been assigned by the Coordinator as Analyst ${slot} for the blind Form 1 prescreening review below.`
    : `Hi ${analyst.name}, a new Form 1 grant application has been auto-assigned to you (Analyst ${slot}).`;

  if (kind === 'reminder') {
    subject = `[Reminder] Pending Form 1 Vote (Analyst ${slot}): ${payload.companyName} (${payload.applicationId})`;
    badge = `Prescreening Reminder · Analyst ${slot}`;
    lead = `Hi ${analyst.name}, your independent Section A–F prescreening vote is still pending for this application.`;
  } else if (kind === 'one_of_two_waiting') {
    subject = `[1/2 Complete — Action Required] Your Blind Review Needed: ${payload.companyName} (${payload.applicationId})`;
    badge = `1/2 Votes Submitted · Waiting on Analyst ${slot}`;
    lead = `Hi ${analyst.name}, your co-analyst has submitted their sealed vote (1/2 complete). Please submit your independent Section A–F vote using your personal sealed link below to unseal the outcome.`;
  }

  const linkHtml = personalLink
    ? `<div style="margin:20px 0;">
        <a href="${escapeHtml(personalLink)}" style="display:inline-block;background:#0369a1;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:8px;font-size:14px;">
          Open My Blind Review (Analyst ${slot}) &rarr;
        </a>
        <div style="margin-top:8px;font-size:11px;color:#64748b;word-break:break-all;">
          Personal link: <a href="${escapeHtml(personalLink)}" style="color:#0369a1;">${escapeHtml(personalLink)}</a>
        </div>
      </div>`
    : `<p style="font-size:12px;color:#64748b;">Log in to the MRANTI Grant CRM to complete your Sections A–F prescreening vote.</p>`;

  const html = wrapEmailLayout(
    `Dana Pengkomersialan · ${payload.applicationId}`,
    badge,
    `<p style="margin-top:0;">${escapeHtml(lead)}</p>
     ${buildDossierFactsHtml(payload)}
     <div style="background:#fef3c7;border:1px solid #fcd34d;border-radius:8px;padding:12px 14px;font-size:12px;color:#92400e;">
       <strong>Blind Prescreening Notice:</strong> Your co-analyst&apos;s Sections A–F evaluation and vote remain sealed until both assigned analysts (2/2) have submitted.
     </div>
     ${linkHtml}`
  );

  const text = [
    lead,
    '',
    `Application ID: ${payload.applicationId}`,
    `Company: ${payload.companyName}`,
    payload.productName ? `Innovation: ${payload.productName}` : '',
    typeof payload.fundingRequested === 'number'
      ? `Funding Requested: ${formatRm(payload.fundingRequested)}`
      : '',
    '',
    'Blind Prescreening Notice: Co-analyst votes remain sealed until both analysts (2/2) submit.',
    personalLink ? `\nOpen My Blind Review (Analyst ${slot}): ${personalLink}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    subject: sanitizeHeaderValue(subject),
    text,
    html,
  };
}

function buildCoordinatorOutcomeEmailContent(
  payload: EmailEventPayload
): { subject: string; text: string; html: string } {
  const reviewLink = buildReviewDeepLink(payload.applicationId, payload.appUrl);
  const r1 = payload.reviewer1;
  const r2 = payload.reviewer2;

  let subject = `[Prescreening Update] ${payload.companyName} (${payload.applicationId})`;
  let badge = 'Coordinator Summary · 2/2 Votes Complete';
  let summaryBlockHtml = '';
  let summaryText = '';

  if (payload.outcome === 'shortlisted') {
    subject = `[SHORTLISTED 2/2] ${payload.companyName} (${payload.applicationId})`;
    badge = 'Prescreening Outcome · Shortlisted';
    summaryBlockHtml = `<div style="background:#ecfdf5;border:1px solid #6ee7b7;border-radius:8px;padding:14px;color:#065f46;">
      <strong>Unanimous Shortlist (2/2 Votes)</strong><br>
      Both assigned analysts voted <strong>Shortlist</strong>. Advance this dossier to team deliberation &amp; due diligence assignment.
    </div>`;
    summaryText = 'Outcome: SHORTLISTED (2/2 Shortlist votes). Ready for deliberation & due diligence.';
  } else if (payload.outcome === 'group_discussion') {
    subject = `[GROUP DISCUSSION 1-1 Split] ${payload.companyName} (${payload.applicationId})`;
    badge = 'Prescreening Outcome · Split Vote (1–1)';
    const r1VoteLabel = r1?.overallVote === 'shortlist' ? 'Shortlist' : 'Do not shortlist';
    const r2VoteLabel = r2?.overallVote === 'shortlist' ? 'Shortlist' : 'Do not shortlist';
    summaryBlockHtml = `<div style="background:#fffbeb;border:1px solid #fcd34d;border-radius:8px;padding:14px;color:#92400e;">
      <strong>Split Vote Flagged (1 Shortlist + 1 Do not shortlist) — Escalated to Group Discussion</strong>
      <div style="margin-top:10px;background:#ffffff;border:1px solid #fde68a;border-radius:6px;padding:10px;color:#0f172a;font-size:13px;">
        <strong>${escapeHtml(r1?.name || 'Analyst 1')}</strong> (${escapeHtml(r1VoteLabel)}):<br>
        <em>&ldquo;${escapeHtml(r1?.justification || 'No reason provided.')}&rdquo;</em>
      </div>
      <div style="margin-top:8px;background:#ffffff;border:1px solid #fde68a;border-radius:6px;padding:10px;color:#0f172a;font-size:13px;">
        <strong>${escapeHtml(r2?.name || 'Analyst 2')}</strong> (${escapeHtml(r2VoteLabel)}):<br>
        <em>&ldquo;${escapeHtml(r2?.justification || 'No reason provided.')}&rdquo;</em>
      </div>
    </div>`;
    summaryText = [
      'Outcome: GROUP DISCUSSION (1-1 Split Vote)',
      `- ${r1?.name || 'Analyst 1'} (${r1VoteLabel}): ${r1?.justification || 'No reason provided.'}`,
      `- ${r2?.name || 'Analyst 2'} (${r2VoteLabel}): ${r2?.justification || 'No reason provided.'}`,
    ].join('\n');
  } else {
    subject = `[REJECTED at Prescreening 2/2] ${payload.companyName} (${payload.applicationId})`;
    badge = 'Prescreening Outcome · Rejected';
    const reason =
      payload.rejectionReason ||
      r1?.justification ||
      r2?.justification ||
      'Both analysts voted Do not shortlist.';
    summaryBlockHtml = `<div style="background:#fff1f2;border:1px solid #fda4af;border-radius:8px;padding:14px;color:#9f1239;">
      <strong>Rejected at Prescreening (2/2 Do Not Shortlist Votes)</strong>
      <p style="margin:8px 0 0 0;"><strong>One-line Reason:</strong> ${escapeHtml(reason)}</p>
      <p style="margin:8px 0 0 0;font-size:12px;color:#881337;">
        <strong>Manual Send Reminder:</strong> No applicant email was sent automatically. When ready, open the dossier or Email Alerts tab in CRM to manually send the rejection notice.
      </p>
    </div>`;
    summaryText = [
      'Outcome: REJECTED at Prescreening (2/2 Do not shortlist)',
      `One-line Reason: ${reason}`,
      'Note: Applicant email is manual send only (not sent automatically).',
    ].join('\n');
  }

  const linkHtml = reviewLink
    ? `<div style="margin-top:20px;">
        <a href="${escapeHtml(reviewLink)}" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;font-weight:700;padding:10px 18px;border-radius:8px;font-size:13px;">
          Open Dossier in CRM &rarr;
        </a>
      </div>`
    : '';

  const html = wrapEmailLayout(
    `Prescreening Completed · ${payload.applicationId}`,
    badge,
    `${buildDossierFactsHtml(payload)}
     ${summaryBlockHtml}
     ${linkHtml}`
  );

  const text = [
    `Application ID: ${payload.applicationId}`,
    `Company: ${payload.companyName}`,
    payload.productName ? `Innovation: ${payload.productName}` : '',
    '',
    summaryText,
    reviewLink ? `\nOpen Dossier: ${reviewLink}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    subject: sanitizeHeaderValue(subject),
    text,
    html,
  };
}

export async function sendNotificationEmailEvent(
  payload: EmailEventPayload
): Promise<EmailSendResult> {
  const cfg = getSmtpConfig();
  const transporter = createSmtpTransporter();
  if (!transporter || !cfg.fromAddress) {
    return {
      ok: true,
      skipped: true,
      error: 'SMTP environment variables (SMTP_USER / SMTP_PASS) are not configured on server.',
    };
  }

  // 1. Manual Rejection Email to Applicant (ONLY applicant email permitted, manual send only)
  if (payload.event === 'manual_rejection') {
    const to = sanitizeHeaderValue(payload.recipientEmail || '');
    if (!isValidEmailAddress(to)) {
      return {
        ok: false,
        error: 'Please enter a valid applicant recipient email address.',
      };
    }

    const subject = sanitizeHeaderValue(
      payload.subject ||
        `Commercialize Grant Prescreening Outcome: ${payload.companyName} [${payload.applicationId}]`
    );
    const bodyText = String(payload.body || '').trim();
    if (!subject || !bodyText) {
      return {
        ok: false,
        error: 'Subject and email body are required to send the rejection notice.',
      };
    }

    const paragraphsHtml = escapeHtml(bodyText)
      .split(/\r?\n\r?\n/)
      .map((block) => `<p style="margin:0 0 12px 0;">${block.replace(/\r?\n/g, '<br>')}</p>`)
      .join('');

    const html = wrapEmailLayout(
      `Dana Pengkomersialan · ${payload.applicationId}`,
      'Official Prescreening Outcome Notice',
      paragraphsHtml
    );

    try {
      await transporter.sendMail({
        from: sanitizeHeaderValue(cfg.fromAddress),
        to,
        subject,
        text: bodyText,
        html,
      });
      return {
        ok: true,
        mode: 'manual_applicant',
        deliveredTargets: [to],
      };
    } catch (err: unknown) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'SMTP delivery failed.',
      };
    }
  }

  // 2. Final 2/2 Prescreening Outcomes -> Coordinator Summary Email ONLY (never auto-email applicant)
  if (
    payload.event === 'prescreening_outcome' &&
    payload.outcome &&
    payload.outcome !== 'pending'
  ) {
    if (!isValidEmailAddress(cfg.coordinatorEmail)) {
      return { ok: true, skipped: true };
    }
    const content = buildCoordinatorOutcomeEmailContent(payload);
    try {
      await transporter.sendMail({
        from: sanitizeHeaderValue(cfg.fromAddress),
        to: sanitizeHeaderValue(cfg.coordinatorEmail),
        subject: content.subject,
        text: content.text,
        html: content.html,
      });
      return {
        ok: true,
        mode: 'coordinator_summary',
        deliveredTargets: [cfg.coordinatorEmail],
      };
    } catch (err: unknown) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to send Coordinator summary email.',
      };
    }
  }

  // 3. Private Per-Analyst Emails (new_assignment, reminder, or 1/2 pending co-analyst alert)
  const emailMap = await resolveAnalystEmailMap([payload.reviewer1, payload.reviewer2]);
  const deliveries: Array<{ targetLabel: string; to: string; subject: string; text: string; html: string }> = [];

  const considerSlot = (ref: AnalystEmailRef | undefined, slot: 1 | 2) => {
    if (!ref || !ref.name) return;
    if (payload.event === 'reminder' && ref.voted === true) return;
    if (
      payload.event === 'prescreening_outcome' &&
      payload.outcome === 'pending' &&
      ref.voted !== false
    ) {
      return;
    }

    const to = pickAnalystEmail(ref, emailMap);
    if (!to) return;

    const kind =
      payload.event === 'new_assignment'
        ? 'assignment'
        : payload.event === 'reminder'
        ? 'reminder'
        : 'one_of_two_waiting';
    const content = buildPrivateAnalystEmailContent(payload, ref, slot, kind);
    deliveries.push({
      targetLabel: `${ref.name} <${to}>`,
      to,
      ...content,
    });
  };

  considerSlot(payload.reviewer1, 1);
  considerSlot(payload.reviewer2, 2);

  if (deliveries.length === 0) {
    return {
      ok: true,
      skipped: true,
    };
  }

  const results = await Promise.all(
    deliveries.map(async (item) => {
      try {
        await transporter.sendMail({
          from: sanitizeHeaderValue(cfg.fromAddress),
          to: item.to,
          subject: item.subject,
          text: item.text,
          html: item.html,
        });
        return { ok: true, label: item.targetLabel };
      } catch (err: unknown) {
        return {
          ok: false,
          label: item.targetLabel,
          error: err instanceof Error ? err.message : 'SMTP error',
        };
      }
    })
  );

  const succeeded = results.filter((r) => r.ok);
  const failed = results.filter((r) => !r.ok);

  return {
    ok: succeeded.length > 0 && failed.length === 0,
    error: failed.length > 0 ? failed.map((f) => `${f.label}: ${f.error}`).join('; ') : undefined,
    mode: 'private_analysts',
    deliveredTargets: succeeded.map((s) => s.label),
  };
}
