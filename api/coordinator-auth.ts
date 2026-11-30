import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleCoordinatorAuthRequest } from '../server/coordinatorAuthHandler.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleCoordinatorAuthRequest(req, res);
}
