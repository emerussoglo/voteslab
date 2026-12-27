import express, { type ErrorRequestHandler } from 'express';
import { createApiRouter } from './routes.ts';

export function createApiServer(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(
    '/api/webhooks/saspay',
    express.raw({ type: 'application/json', limit: '1mb' }),
  );
  app.use(express.json({ limit: '10mb' }));
  app.use('/api', createApiRouter());

  const handleApiError: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    if (
      typeof error === 'object' &&
      error !== null &&
      'type' in error &&
      error.type === 'entity.too.large'
    ) {
      const request = _req as express.Request;
      const maxSize = request.path.endsWith('/upload/kyc') ? '5 Mo' : '4 Mo';
      res.status(413).json({ error: `Le fichier dépasse la taille maximale de ${maxSize}.` });
      return;
    }

    console.error('Unhandled API request error:', error);
    res.status(500).json({ error: 'Une erreur est survenue. Veuillez réessayer.' });
  };
  app.use(handleApiError);

  return app;
}
