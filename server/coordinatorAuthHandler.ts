import type { IncomingMessage, ServerResponse } from 'node:http';
import crypto from 'node:crypto';

function sendJson(res: ServerResponse, statusCode: number, body: Record<string, unknown>) {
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
        reject(new Error('Invalid JSON body.'));
      }
      return;
    }

    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > 64 * 1024) {
        reject(new Error('Payload too large.'));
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
        reject(new Error('Invalid JSON body.'));
      }
    });
    req.on('error', reject);
  });
}

export async function handleCoordinatorAuthRequest(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();

  if (method === 'GET') {
    sendJson(res, 200, {
      ok: true,
      endpoint: '/api/coordinator-auth',
      configured: true,
    });
    return;
  }

  if (method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed. Use POST.' });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const submitted = String(body.passcode || '').trim();
    const expected = (process.env.COORDINATOR_PASSCODE || '123456').trim();

    if (!submitted) {
      sendJson(res, 401, { ok: false, error: 'Coordinator passcode is required.' });
      return;
    }

    const expectedBuf = Buffer.from(expected, 'utf8');
    const submittedBuf = Buffer.from(submitted, 'utf8');
    const valid =
      expectedBuf.length === submittedBuf.length &&
      crypto.timingSafeEqual(expectedBuf, submittedBuf);

    if (!valid) {
      sendJson(res, 401, { ok: false, error: 'Incorrect coordinator passcode.' });
      return;
    }

    sendJson(res, 200, { ok: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unexpected auth error';
    sendJson(res, 400, { ok: false, error: msg });
  }
}
