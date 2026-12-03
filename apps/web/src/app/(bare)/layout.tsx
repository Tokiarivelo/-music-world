import type { ReactNode } from 'react';
import { FloatingPrefs } from '@/features/shell';

/** Full-screen pages (the 3D world, editors): no shell, only the language and theme controls. */
export default function BareLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <FloatingPrefs />
    </>
  );
}
