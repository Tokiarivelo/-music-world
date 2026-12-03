'use server';

import { signIn } from '@/auth';

/** Starts the Google flow; `/oauth/complete` finishes it. */
export async function signInWithGoogle(): Promise<void> {
  await signIn('google', { redirectTo: '/oauth/complete' });
}
