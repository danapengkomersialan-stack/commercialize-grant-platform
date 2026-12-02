import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleSendEmailRequest } from '../server/sendEmailHandler.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleSendEmailRequest(req, res);
}
