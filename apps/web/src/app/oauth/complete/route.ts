import { NextResponse, type NextRequest } from 'next/server';
import { auth } from '@/auth';
import { AUTH_ROUTES } from '@/features/auth';

const API_URL = process.env.API_INTERNAL_URL ?? process.env.DEV_API_URL ?? 'http://localhost:8000';
const AUTH_COOKIES = ['authjs.session-token', '__Secure-authjs.session-token', 'authjs.csrf-token', '__Host-authjs.csrf-token'];

/** After Google: trade the verified Auth.js identity for the API session cookies, drop the Auth.js ones, go on. */
export async function GET(request: NextRequest) {
  const base = request.nextUrl.origin;
  const failed = NextResponse.redirect(new URL(`${AUTH_ROUTES.signIn}?error=1`, base));
  const session = await auth();
  const secret = process.env.AUTH_INTERNAL_SECRET;
  if (!session?.user?.email || !secret) return failed;
  const response = await fetch(`${API_URL}/api/auth/google`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-auth-secret': secret },
    body: JSON.stringify({ email: session.user.email, name: session.user.name ?? undefined }),
    cache: 'no-store',
  }).catch(() => null);
  if (!response?.ok) return failed;
  const done = NextResponse.redirect(new URL(AUTH_ROUTES.afterSignIn, base));
  // Order matters: `cookies.delete` rewrites the whole Set-Cookie header, so it must run before the API cookies are appended.
  for (const name of AUTH_COOKIES) done.cookies.delete(name);
  for (const cookie of response.headers.getSetCookie()) done.headers.append('set-cookie', cookie);
  return done;
}
