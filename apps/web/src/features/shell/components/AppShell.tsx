import type { ReactNode } from 'react';
import { MiniPlayer } from '@/features/player';
import { AddSongDrawer } from '@/features/upload';
import { WorldPreloader } from '@/features/world-view';
import { ShellContent } from './ShellContent';
import { ShellNav } from './ShellNav';
import { TopBar } from './TopBar';

/** Top bar, left rail (tablet and desktop), bottom tab bar (phone) and the page in the content slot. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <>
      <TopBar />
      <ShellNav placement="rail" />
      <ShellNav placement="tabs" />
      <MiniPlayer />
      <AddSongDrawer />
      <WorldPreloader />
      <ShellContent>{children}</ShellContent>
    </>
  );
}
