import type { ReactNode } from 'react';

/** Full-screen pages (the 3D world): no shell; their own transport bar holds the library link and the settings. */
export default function BareLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
