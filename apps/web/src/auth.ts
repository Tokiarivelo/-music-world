import NextAuth from 'next-auth';
import Google from 'next-auth/providers/google';

/**
 * Google sign-in (Auth.js). Auth.js only proves who the visitor is: `/oauth/complete` then trades that identity for the
 * FastAPI session cookie, which stays the single source of truth for accounts (`/api/auth/session`).
 * The base path is `/oauth`, not `/api/auth`: Caddy sends every `/api/*` request to FastAPI.
 * Env: AUTH_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET (server side only).
 */
export const { handlers, auth, signIn } = NextAuth({
  basePath: '/oauth',
  providers: [Google],
  session: { strategy: 'jwt', maxAge: 5 * 60 }, // short-lived: only bridges to the API session
  pages: { signIn: '/sign-in', error: '/sign-in' },
  callbacks: {
    // Only a Google-verified address may open an account.
    signIn: ({ account, profile }) => account?.provider === 'google' && profile?.email_verified === true,
  },
});
