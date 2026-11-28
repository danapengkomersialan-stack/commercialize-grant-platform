import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleJotformWebhookNodeRequest } from '../server/jotformWebhookHandler.ts';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleJotformWebhookNodeRequest(req, res);
}
