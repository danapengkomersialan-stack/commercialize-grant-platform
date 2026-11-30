import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { handleJotformWebhookNodeRequest } from './server/jotformWebhookHandler.ts';
import { handleApplicationsAdminRequest } from './server/applicationsAdminHandler.ts';
import { handleNotifyChatRequest } from './server/notifyChatHandler.ts';
import { handleCoordinatorAuthRequest } from './server/coordinatorAuthHandler.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'commercialize-grant-platform',
      timestamp: new Date().toISOString(),
    });
  });

  app.all('/api/jotform-webhook', async (req, res) => {
    await handleJotformWebhookNodeRequest(req, res);
  });

  app.all('/api/applications', async (req, res) => {
    await handleApplicationsAdminRequest(req, res);
  });

  app.post('/api/applications/clear', async (req, res) => {
    await handleApplicationsAdminRequest(req, res);
  });

  app.all('/api/notify-chat', async (req, res) => {
    await handleNotifyChatRequest(req, res);
  });

  app.all('/api/coordinator-auth', async (req, res) => {
    await handleCoordinatorAuthRequest(req, res);
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
