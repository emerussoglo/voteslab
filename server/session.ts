import { db } from './db.ts';
import { verifySessionToken, type SessionPayload } from './crypto.ts';

export async function getActiveSession(tokenValue: string | undefined): Promise<SessionPayload | null> {
  const session = verifySessionToken(tokenValue);
  if (!session?.sessionId) return null;
  const result = await db.execute({
    sql: `SELECT s.id FROM auth_sessions s JOIN users u ON u.id = s.user_id
          WHERE s.id = ? AND s.user_id = ? AND s.revoked_at IS NULL
            AND s.expires_at > ? AND u.status = 'active' AND u.platform_role = ?`,
    args: [session.sessionId, session.userId, new Date().toISOString(), session.role],
  });
  return result.rows[0] ? session : null;
}

export async function revokeSession(sessionId: string): Promise<void> {
  await db.execute({
    sql: 'UPDATE auth_sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL',
    args: [new Date().toISOString(), sessionId],
  });
}
