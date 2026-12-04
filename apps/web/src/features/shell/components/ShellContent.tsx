'use client';

import type { ReactNode } from 'react';
import { useMiniPlayerVisible } from '@/features/player';
import { useRailOpen } from '@/lib/shell-rail';

/** The page slot of the shell: room for the top bar, the rail (when shown) or tab bar, and the mini player only while it shows. */
export function ShellContent({ children }: { children: ReactNode }) {
  const mini = useMiniPlayerVisible();
  const [railOpen] = useRailOpen();
  return (
    <div className={`pt-14 ${railOpen ? 'md:pl-16 xl:pl-56' : ''} [&>main]:!min-h-[calc(100dvh-3.5rem)] ${mini ? 'pb-28 md:pb-14' : 'pb-14 md:pb-0'}`}>{children}</div>
  );
}
