'use client';

import { useSession } from '@/features/auth';
import { StoreBrowser } from './StoreBrowser';

/** `/templates`: the store browser (signed-in viewers also see their templates and can report). */
export function StorePage() {
  const session = useSession();
  return <StoreBrowser signedIn={session.user !== null} />;
}
