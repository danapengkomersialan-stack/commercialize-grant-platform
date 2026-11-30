import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  sendGoogleChatNotification,
  type GoogleChatEventPayload,
} from './googleChatNotifier.ts';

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
        reject(new Error('Notification payload too large.'));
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

export async function handleNotifyChatRequest(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();

  if (method === 'GET') {
    sendJson(res, 200, {
      ok: true,
      configured: Boolean(process.env.GOOGLE_CHAT_WEBHOOK_URL?.trim()),
    });
    return;
  }

  if (method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed. Use POST.' });
    return;
  }

  try {
    const body = (await readJsonBody(req)) as Partial<GoogleChatEventPayload>;
    if (!body.event) {
      sendJson(res, 400, {
        ok: false,
        error: 'Missing required field: event.',
      });
      return;
    }

    if (body.event === 'test_analyst') {
      if (!body.reviewer1?.name) {
        sendJson(res, 400, {
          ok: false,
          error: 'Missing analyst details for private Space test.',
        });
        return;
      }
    } else if (!body.applicationId || !body.companyName) {
      sendJson(res, 400, {
        ok: false,
        error: 'Missing required fields: event, applicationId, and companyName.',
      });
      return;
    }

    const result = await sendGoogleChatNotification({
      ...(body as GoogleChatEventPayload),
      applicationId: body.applicationId || 'TEST-PING',
      companyName: body.companyName || 'MRANTI Private Space Check',
      appUrl: body.appUrl || inferOriginFromRequest(req),
    });

    sendJson(res, result.ok ? 200 : 502, {
      ok: result.ok,
      skipped: Boolean(result.skipped),
      statusCode: result.statusCode,
      error: result.error,
      mode: result.mode,
      deliveredTargets: result.deliveredTargets,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected chat notification error';
    sendJson(res, 400, { ok: false, error: message });
  }
}
