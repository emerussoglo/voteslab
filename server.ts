import 'dotenv/config';
import express from 'express';
import next from 'next';
import { initDatabase } from './server/db.ts';
import { createApiRouter } from './server/routes.ts';

const port = Number(process.env.PORT || 3000);
const dev = process.env.NODE_ENV !== 'production';
const app = next({ dev, hostname: '0.0.0.0', port });
const handle = app.getRequestHandler();

async function bootstrap() {
  await initDatabase();
  await app.prepare();

  const server = express();
  server.set('trust proxy', 1);
  server.disable('x-powered-by');

  server.use((_req, res, nextMiddleware) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    nextMiddleware();
  });

  server.use(express.json({ limit: '10mb' }));
  server.use('/api', createApiRouter());
  server.all('*', (req, res) => handle(req, res));

  server.listen(port, '0.0.0.0', () => {
    console.log(`VotesLab Next.js server listening on http://0.0.0.0:${port}`);
  });
}

bootstrap().catch((error: unknown) => {
  console.error('Failed to start VotesLab Next.js server:', error);
  process.exit(1);
});
