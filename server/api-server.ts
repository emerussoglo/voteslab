import express, { type ErrorRequestHandler } from 'express';
import { createApiRouter } from './routes.ts';

export function createApiServer(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));
  app.use('/api', createApiRouter());

  const handleApiError: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    console.error('Unhandled API request error:', error);
    res.status(500).json({ error: 'Une erreur est survenue. Veuillez réessayer.' });
  };
  app.use(handleApiError);

  return app;
}
