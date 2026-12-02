import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  getSmtpConfig,
  isValidEmailAddress,
  sendNotificationEmailEvent,
  type EmailEventPayload,
} from './emailNotifier.ts';

function sendJson(res: ServerResponse, statusCode: number, body: Record<string, any>) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, any>> {
  return new Promise((resolve, reject) => {
    const existingBody = (req as any).body;
    if (existingBody && typeof existingBody === 'object' && !Buffer.isBuffer(existingBody)) {
      resolve(existingBody);
      return;
    }
    if (typeof existingBody === 'string') {
      try {
        resolve(existingBody ? JSON.parse(existingBody) : {});
      } catch {
        reject(new Error('Invalid JSON request body.'));
      }
      return;
    }

    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > 256 * 1024) {
        reject(new Error('Email payload too large.'));
        req.destroy();
        return;
      }
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim();
      if (!text) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(text));
      } catch {
        reject(new Error('Invalid JSON request body.'));
      }
    });
    req.on('error', reject);
  });
}

export function inferOriginFromRequest(req: IncomingMessage): string | undefined {
  const originHeader = String(req.headers.origin || '').trim();
  if (/^https?:\/\//i.test(originHeader)) {
    return originHeader.replace(/\/+$/, '');
  }

  const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').trim();
  if (!forwardedHost) return undefined;

  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').trim();
  const proto =
    forwardedProto ||
    (forwardedHost.includes('localhost') || forwardedHost.startsWith('127.') ? 'http' : 'https');

  return `${proto}://${forwardedHost}`.replace(/\/+$/, '');
}

const ALLOWED_EVENTS = new Set([
  'new_assignment',
  'prescreening_outcome',
  'reminder',
  'manual_rejection',
]);

export async function handleSendEmailRequest(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();

  if (method === 'GET') {
    const cfg = getSmtpConfig();
    sendJson(res, 200, {
      ok: true,
      configured: cfg.configured,
      host: cfg.host,
      port: cfg.port,
      coordinatorEmail: cfg.coordinatorEmail,
    });
    return;
  }

  if (method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed. Use POST.' });
    return;
  }

  try {
    const body = (await readJsonBody(req)) as Partial<EmailEventPayload>;
    if (!body.event || !ALLOWED_EVENTS.has(body.event)) {
      sendJson(res, 400, {
        ok: false,
        error:
          'Unsupported email event. Only analyst/coordinator workflow notifications and manual applicant rejection emails are permitted.',
      });
      return;
    }

    if (!body.applicationId || !body.companyName) {
      sendJson(res, 400, {
        ok: false,
        error: 'Missing required fields: event, applicationId, and companyName.',
      });
      return;
    }

    if (body.event === 'manual_rejection') {
      if (!body.recipientEmail || !isValidEmailAddress(body.recipientEmail)) {
        sendJson(res, 400, {
          ok: false,
          error: 'Valid applicant recipientEmail is required for manual rejection email.',
        });
        return;
      }
      if (!body.subject?.trim() || !body.body?.trim()) {
        sendJson(res, 400, {
          ok: false,
          error: 'Subject and email body are required.',
        });
        return;
      }
    }

    const result = await sendNotificationEmailEvent({
      ...(body as EmailEventPayload),
      appUrl: body.appUrl || inferOriginFromRequest(req),
    });

    if (body.event === 'manual_rejection' && result.skipped) {
      sendJson(res, 503, {
        ok: false,
        skipped: true,
        error: result.error || 'SMTP is not configured on the server.',
      });
      return;
    }

    sendJson(res, result.ok ? 200 : 502, {
      ok: result.ok,
      skipped: Boolean(result.skipped),
      error: result.error,
      mode: result.mode,
      deliveredTargets: result.deliveredTargets,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected email delivery error';
    sendJson(res, 400, { ok: false, error: message });
  }
}
