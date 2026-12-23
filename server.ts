import { config as loadEnv } from 'dotenv';
import express from 'express';
import next from 'next';

loadEnv({ path: '.env.local' });
loadEnv();

const port = Number(process.env.PORT || 3000);
const dev = process.env.NODE_ENV !== 'production';
const app = next({ dev, hostname: '0.0.0.0', port });
const handle = app.getRequestHandler();

async function bootstrap() {
  const { assertRuntimeSecrets } = await import('./server/config.ts');
  const { createApiServer } = await import('./server/api-server.ts');
  const { initDatabase } = await import('./server/db.ts');
  const { startNotificationDigestWorker } = await import('./server/notifications.ts');
  assertRuntimeSecrets();
  await initDatabase();
  startNotificationDigestWorker();
  await app.prepare();

  const server = express();
  server.set('trust proxy', 1);
  server.disable('x-powered-by');

  server.use((_req, res, nextMiddleware) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    nextMiddleware();
  });

  server.use(createApiServer());
  server.all('*', (req, res) => handle(req, res));

  server.listen(port, '0.0.0.0', () => {
    console.log(`VotesLab Next.js server listening on http://0.0.0.0:${port}`);
  });
}

bootstrap().catch((error: unknown) => {
  console.error('Failed to start VotesLab Next.js server:', error);
  process.exit(1);
});
