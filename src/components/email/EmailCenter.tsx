import React, { useState, useEffect } from 'react';
import { EmailNotification, GrantApplication } from '../../types/grant';
import {
  Mail,
  Send,
  CheckCircle2,
  Inbox,
  AlertTriangle,
  Server,
  ShieldAlert,
} from 'lucide-react';

interface EmailCenterProps {
  notifications: EmailNotification[];
  applications: GrantApplication[];
  onDispatchEmail: (emailData: any) => Promise<{ ok: boolean; error?: string }>;
  preselectedApp?: GrantApplication | null;
}

const REJECTION_TEMPLATE = {
  id: 'APPLICATION_REJECTED',
  label: 'Applicant: Prescreening Rejection Notice (Manual Send Only)',
  role: 'applicant' as const,
  subject: 'Commercialize Grant Prescreening Outcome: {{company_name}} [{{application_id}}]',
  body: `Dear {{applicant_name}},

Thank you for submitting your application for "{{product_name}}" ({{application_id}}) to the Dana Pengkomersialan programme.

Following independent prescreening across Sections A–F by two assigned analysts, we regret to inform you that your application will not advance to the shortlist stage at this time.

Reason for prescreening decision:
{{rejection_reason}}

We appreciate your interest in the Commercialize Grant programme and encourage you to address the feedback above for future cycles.

Sincerely,
Commercialization Grant Secretariat`,
};

function interpolateRejectionTemplate(text: string, targetApp: GrantApplication): string {
  const rejectionLine =
    targetApp.rejectionReason ||
    targetApp.reviewer1Vote?.justification ||
    targetApp.reviewer2Vote?.justification ||
    'Application did not meet minimum prescreening requirements across Sections A–F.';

  return text
    .replace(/{{company_name}}/g, targetApp.company.name)
    .replace(/{{application_id}}/g, targetApp.id)
    .replace(/{{applicant_name}}/g, targetApp.applicant.fullName)
    .replace(/{{product_name}}/g, targetApp.technology.productName)
    .replace(/{{funding_requested}}/g, targetApp.market.fundingRequested.toLocaleString())
    .replace(/{{email}}/g, targetApp.applicant.email)
    .replace(/{{rejection_reason}}/g, rejectionLine);
}

export const EmailCenter: React.FC<EmailCenterProps> = ({
  notifications,
  applications,
  onDispatchEmail,
  preselectedApp,
}) => {
  const rejectedApps = applications.filter(
    (a) => a.status === 'rejected' || a.prescreeningOutcome === 'rejected'
  );
  const initialApp = preselectedApp || rejectedApps[0] || applications[0] || null;

  const [selectedAppId, setSelectedAppId] = useState<string>(initialApp?.id || '');
  const [customSubject, setCustomSubject] = useState<string>(
    initialApp ? interpolateRejectionTemplate(REJECTION_TEMPLATE.subject, initialApp) : ''
  );
  const [customBody, setCustomBody] = useState<string>(
    initialApp ? interpolateRejectionTemplate(REJECTION_TEMPLATE.body, initialApp) : ''
  );
  const [customRecipient, setCustomRecipient] = useState<string>(
    initialApp?.applicant.email || ''
  );
  const [filterRole, setFilterRole] = useState<string>('all');
  const [previewEmail, setPreviewEmail] = useState<EmailNotification | null>(null);
  const [sending, setSending] = useState(false);
  const [dispatchNotice, setDispatchNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [smtpStatus, setSmtpStatus] = useState<{
    checked: boolean;
    configured: boolean;
    host?: string;
    port?: number;
  }>({ checked: false, configured: false });

  useEffect(() => {
    let cancelled = false;
    fetch('/api/send-email', { method: 'GET' })
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) {
          setSmtpStatus({
            checked: true,
            configured: Boolean(data?.configured),
            host: data?.host,
            port: data?.port,
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSmtpStatus({ checked: true, configured: false });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const populateForApp = (app: GrantApplication | undefined) => {
    if (!app) {
      setCustomRecipient('');
      setCustomSubject('');
      setCustomBody('');
      return;
    }
    setSelectedAppId(app.id);
    setCustomRecipient(app.applicant.email);
    setCustomSubject(interpolateRejectionTemplate(REJECTION_TEMPLATE.subject, app));
    setCustomBody(interpolateRejectionTemplate(REJECTION_TEMPLATE.body, app));
  };

  useEffect(() => {
    if (preselectedApp) {
      populateForApp(preselectedApp);
      setDispatchNotice(null);
    }
  }, [preselectedApp]);

  const targetApp = applications.find((a) => a.id === selectedAppId) || applications[0];
  const isTargetRejected =
    Boolean(targetApp) &&
    (targetApp.status === 'rejected' || targetApp.prescreeningOutcome === 'rejected');

  const handleSelectTargetApp = (nextId: string) => {
    setSelectedAppId(nextId);
    setDispatchNotice(null);
    const chosen = applications.find((a) => a.id === nextId);
    populateForApp(chosen);
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetApp) return;

    if (!isTargetRejected) {
      setDispatchNotice({
        type: 'error',
        message:
          'Applicant emails are restricted to rejected applications only (manual send). Mark the application Rejected first.',
      });
      return;
    }

    const subjectToSend =
      customSubject.trim() || interpolateRejectionTemplate(REJECTION_TEMPLATE.subject, targetApp);
    const bodyToSend =
      customBody.trim() || interpolateRejectionTemplate(REJECTION_TEMPLATE.body, targetApp);
    const recipientToSend = customRecipient.trim() || targetApp.applicant.email;

    setSending(true);
    setDispatchNotice(null);
    try {
      const res = await onDispatchEmail({
        applicationId: targetApp.id,
        companyName: targetApp.company.name,
        recipientEmail: recipientToSend,
        recipientName: targetApp.applicant.fullName,
        recipientRole: 'applicant',
        subject: subjectToSend,
        body: bodyToSend,
        templateType: 'APPLICATION_REJECTED',
      });

      if (res.ok) {
        setDispatchNotice({
          type: 'success',
          message: `Rejection email delivered via SMTP to ${recipientToSend}.`,
        });
      } else {
        setDispatchNotice({
          type: 'error',
          message: res.error || 'Failed to send rejection email via SMTP.',
        });
      }
    } finally {
      setSending(false);
    }
  };

  const filteredNotifications = notifications.filter((n) => {
    return filterRole === 'all' || n.recipientRole === filterRole;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-wider font-bold text-sky-700">
            Commercialize Grant Operations
          </span>
          <h2 className="text-lg font-bold text-slate-900 mt-0.5">
            Email Notification &amp; Manual Rejection Dispatch
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Analysts receive automated private blind-review emails on Form 1 assignment &amp; 1/2 vote progress.
            Applicants only receive rejection emails, sent manually below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`font-mono text-xs px-3 py-1.5 rounded-lg border flex items-center gap-1.5 ${
              smtpStatus.configured
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <Server className="w-3.5 h-3.5" />
            <span>
              {!smtpStatus.checked
                ? 'Checking SMTP...'
                : smtpStatus.configured
                ? `SMTP Ready (${smtpStatus.host}:${smtpStatus.port})`
                : 'SMTP Env Vars Missing (Set SMTP_USER & SMTP_PASS)'}
            </span>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs text-slate-600 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg">
            <Mail className="w-4 h-4 text-sky-600" />
            <span>
              Total Logged: <strong>{notifications.length} Emails</strong>
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* COMPOSE PANEL: MANUAL REJECTION EMAIL ONLY */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Send className="w-4 h-4 text-rose-600" />
              Manual Rejection Email (Applicants)
            </h3>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200">
              Rejected Applicants Only
            </span>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600">
            <strong>Policy:</strong> Submission confirmations, Form 2 updates, and shortlist statuses do not send
            emails to applicants. Only rejected applications can be emailed manually by the Coordinator here.
          </div>

          <form onSubmit={handleSendEmail} className="space-y-3.5 text-xs">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Target Rejected Application ({rejectedApps.length} Rejected):
              </label>
              <select
                value={selectedAppId}
                onChange={(e) => handleSelectTargetApp(e.target.value)}
                className="w-full border border-slate-200 rounded-md p-2 bg-slate-50 font-medium text-slate-800"
              >
                {applications.map((app) => {
                  const rejected =
                    app.status === 'rejected' || app.prescreeningOutcome === 'rejected';
                  return (
                    <option key={app.id} value={app.id}>
                      {rejected ? '[REJECTED] ' : `[${app.status.replace(/_/g, ' ').toUpperCase()}] `}
                      {app.id} — {app.company.name}
                    </option>
                  );
                })}
              </select>
            </div>

            {targetApp && !isTargetRejected && (
              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-md text-amber-900 text-[11px] flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  <strong>{targetApp.id}</strong> is currently <strong>{targetApp.status.replace(/_/g, ' ')}</strong>.
                  Only applications with status <strong>Rejected</strong> can be emailed here.
                </span>
              </div>
            )}

            <div>
              <label className="font-semibold text-slate-700 block mb-1">Applicant Recipient Email:</label>
              <input
                type="email"
                required
                value={customRecipient}
                onChange={(e) => setCustomRecipient(e.target.value)}
                placeholder="applicant@company.com"
                className="w-full border border-slate-200 rounded-md p-2 font-mono"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">Email Subject:</label>
              <input
                type="text"
                required
                value={customSubject}
                onChange={(e) => setCustomSubject(e.target.value)}
                className="w-full border border-slate-200 rounded-md p-2 font-medium"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">Rejection Email Body:</label>
              <textarea
                rows={9}
                required
                value={customBody}
                onChange={(e) => setCustomBody(e.target.value)}
                className="w-full border border-slate-200 rounded-md p-2.5 font-mono text-[11px] leading-relaxed"
              />
            </div>

            {dispatchNotice && (
              <div
                className={`p-2.5 rounded-md border text-[11px] font-semibold flex items-center gap-1.5 ${
                  dispatchNotice.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {dispatchNotice.type === 'success' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                )}
                <span>{dispatchNotice.message}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={sending || !targetApp || !isTargetRejected}
              className="w-full py-2.5 font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-sm flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sending ? 'Sending via SMTP...' : 'Send Rejection Email Manually'}</span>
            </button>
          </form>
        </div>

        {/* LOGS & SENT HISTORY */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Inbox className="w-4 h-4 text-emerald-600" />
              Dispatched Email History ({filteredNotifications.length})
            </h3>

            <select
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value)}
              className="text-xs border border-slate-200 rounded px-2 py-1 bg-slate-50"
            >
              <option value="all">All Roles</option>
              <option value="reviewer">Assigned Analysts</option>
              <option value="committee">Coordinator</option>
              <option value="applicant">Rejected Applicants</option>
            </select>
          </div>

          <div className="space-y-3 overflow-y-auto max-h-[640px] pr-1 text-xs">
            {filteredNotifications.length === 0 ? (
              <div className="p-8 text-center text-slate-400 border border-dashed border-slate-200 rounded-lg">
                No email alerts logged yet.
              </div>
            ) : (
              filteredNotifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => setPreviewEmail(n)}
                  className="p-3.5 border border-slate-200 rounded-lg bg-slate-50/50 hover:bg-slate-100/70 cursor-pointer transition-colors space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-sky-700 font-bold bg-sky-50 px-1.5 py-0.5 rounded border border-sky-100">
                      {n.applicationId}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {new Date(n.sentAt).toLocaleDateString()}{' '}
                      {new Date(n.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  <div className="font-bold text-slate-900 truncate">{n.subject}</div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      To: <strong>{n.recipientEmail}</strong> ({n.recipientRole})
                    </span>
                    <span className="text-emerald-700 font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Delivered
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* EMAIL PREVIEW MODAL */}
      {previewEmail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <span className="text-xs font-mono text-sky-700 font-bold bg-sky-50 px-2 py-0.5 rounded border border-sky-200">
                  {previewEmail.applicationId}
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-1">{previewEmail.subject}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewEmail(null)}
                className="text-xs text-slate-500 hover:text-slate-800 border border-slate-200 rounded px-2.5 py-1"
              >
                Close
              </button>
            </div>

            <div className="text-xs text-slate-600 space-y-1 bg-slate-50 p-3 rounded-lg border border-slate-200">
              <div>
                <strong>Recipient:</strong> {previewEmail.recipientName} &lt;{previewEmail.recipientEmail}&gt;
              </div>
              <div>
                <strong>Role:</strong> <span className="capitalize">{previewEmail.recipientRole}</span>
              </div>
              <div>
                <strong>Dispatched At:</strong> {new Date(previewEmail.sentAt).toLocaleString()}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4 font-mono text-xs whitespace-pre-line text-slate-800 leading-relaxed max-h-80 overflow-y-auto">
              {previewEmail.body}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
