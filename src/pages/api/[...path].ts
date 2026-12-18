import type { NextApiRequest, NextApiResponse } from 'next';
import { createApiServer } from '../../../server/api-server.ts';
import { assertRuntimeSecrets } from '../../../server/config.ts';
import { initDatabase } from '../../../server/db.ts';

const apiServer = createApiServer();
let initialization: Promise<void> | undefined;

export const config = {
  api: {
    bodyParser: false,
    externalResolver: true,
  },
};

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  try {
    assertRuntimeSecrets();
    if (!initialization) {
      initialization = initDatabase().catch((error: unknown) => {
        initialization = undefined;
        throw error;
      });
    }
    await initialization;
  } catch (error) {
    console.error(
      'API runtime initialization failed:',
      error instanceof Error ? error.message : 'Unknown error',
    );
    if (!res.headersSent) {
      res.status(503).json({ error: 'Le service est temporairement indisponible. Réessayez plus tard.' });
    }
    return;
  }

  apiServer(req, res);
}
