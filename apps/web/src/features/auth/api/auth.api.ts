import { SessionSchema, type Session } from '@/templates/generated';
import { apiFetch, apiJson } from '@/lib/api-client';

/** `GET /api/auth/session`, validated with `music-world.session.v1`. */
export async function getSession(): Promise<Session> {
  return SessionSchema.parse(await apiJson('/api/auth/session', { cache: 'no-store' }));
}

/** `POST /api/auth/logout` (sends the CSRF header). */
export async function signOut(): Promise<void> {
  await apiFetch('/api/auth/logout', { method: 'POST' });
}
