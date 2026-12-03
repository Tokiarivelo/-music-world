import type { IconName } from '@/components/ui';

export interface ShellItem {
  href: string;
  /** Key in the `shell` namespace. */
  key: 'library' | 'store' | 'create' | 'maps' | 'studio';
  icon: IconName;
  /** Only a moderator sees it. */
  staff?: boolean;
}

/** The workspaces of the left rail (desktop) and the bottom tab bar (phones). */
export const SHELL_ITEMS: readonly ShellItem[] = [
  { href: '/', key: 'library', icon: 'library' },
  { href: '/templates', key: 'store', icon: 'store' },
  { href: '/editor', key: 'create', icon: 'create' },
  { href: '/maps', key: 'maps', icon: 'world' },
  { href: '/moderation', key: 'studio', icon: 'studio', staff: true },
];
