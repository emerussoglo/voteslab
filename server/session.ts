import { db } from './db.ts';
import {
  SESSION_ACTIVITY_REFRESH_MS,
  SESSION_IDLE_TIMEOUT_MS,
} from './config.ts';
import { signSessionToken, verifySessionToken, type SessionPayload } from './crypto.ts';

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

export async function refreshActiveSession(tokenValue: string | undefined): Promise<{
  session: SessionPayload | null;
  refreshedToken: string | null;
}> {
  const session = verifySessionToken(tokenValue);
  if (!session?.sessionId) return { session: null, refreshedToken: null };

  const now = new Date();
  const nowIso = now.toISOString();
  const result = await db.execute({
    sql: `SELECT s.expires_at, s.last_activity_at
          FROM auth_sessions s JOIN users u ON u.id = s.user_id
          WHERE s.id = ? AND s.user_id = ? AND s.revoked_at IS NULL
            AND s.expires_at > ? AND u.status = 'active' AND u.platform_role = ?`,
    args: [session.sessionId, session.userId, nowIso, session.role],
  });
  const row = result.rows[0];
  if (!row) return { session: null, refreshedToken: null };

  const lastActivityAt = new Date(String(row.last_activity_at)).getTime();
  if (now.getTime() - lastActivityAt < SESSION_ACTIVITY_REFRESH_MS) {
    return {
      session,
      refreshedToken: signSessionToken(
        {
          userId: session.userId,
          role: session.role,
          orgId: session.orgId,
          sessionId: session.sessionId,
        },
        Math.ceil(SESSION_IDLE_TIMEOUT_MS / 1000),
      ),
    };
  }

  const nextExpiry = new Date(now.getTime() + SESSION_IDLE_TIMEOUT_MS).toISOString();
  const updated = await db.execute({
    sql: `UPDATE auth_sessions
          SET last_activity_at = ?, expires_at = ?
          WHERE id = ? AND revoked_at IS NULL AND expires_at > ? AND last_activity_at = ?`,
    args: [nowIso, nextExpiry, session.sessionId, nowIso, String(row.last_activity_at)],
  });
  if (updated.rowsAffected !== 1) return { session: await getActiveSession(tokenValue), refreshedToken: null };

  return {
    session,
    refreshedToken: signSessionToken(
      {
        userId: session.userId,
        role: session.role,
        orgId: session.orgId,
        sessionId: session.sessionId,
      },
      Math.ceil(SESSION_IDLE_TIMEOUT_MS / 1000),
    ),
  };
}

export async function revokeSession(sessionId: string): Promise<void> {
  await db.execute({
    sql: 'UPDATE auth_sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL',
    args: [new Date().toISOString(), sessionId],
  });
}
