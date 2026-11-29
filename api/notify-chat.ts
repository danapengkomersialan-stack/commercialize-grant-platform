import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleNotifyChatRequest } from '../server/notifyChatHandler.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleNotifyChatRequest(req, res);
}
