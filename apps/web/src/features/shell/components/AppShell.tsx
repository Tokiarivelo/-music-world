import type { ReactNode } from 'react';
import { ShellNav } from './ShellNav';
import { TopBar } from './TopBar';

/** Top bar, left rail (tablet and desktop), bottom tab bar (phone) and the page in the content slot. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <>
      <TopBar />
      <ShellNav placement="rail" />
      <ShellNav placement="tabs" />
      <div className="pb-14 pt-14 md:pb-0 md:pl-16 xl:pl-56 [&>main]:!min-h-[calc(100dvh-3.5rem)]">{children}</div>
    </>
  );
}
