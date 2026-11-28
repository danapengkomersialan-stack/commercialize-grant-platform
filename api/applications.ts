import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleApplicationsAdminRequest } from '../server/applicationsAdminHandler.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleApplicationsAdminRequest(req, res);
}
