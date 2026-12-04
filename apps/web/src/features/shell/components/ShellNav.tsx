'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, FOCUS_RING, Tooltip } from '@/components/ui';
import { useSession } from '@/features/auth';
import { useT } from '@/i18n';
import { RAIL_ID, useRailOpen } from '@/lib/shell-rail';
import { SHELL_ITEMS } from '../consts/shell.consts';

/** `/` matches only itself; the other workspaces match their sub-routes too (`/templates/…`). */
const isActive = (pathname: string, href: string): boolean =>
  href === '/' ? pathname === '/' || pathname === '/playlist' : pathname === href || pathname.startsWith(`${href}/`);

/** Left rail on tablets and desktops (icons only below 1280 px), bottom tab bar on phones. */
export function ShellNav({ placement }: { placement: 'rail' | 'tabs' }) {
  const t = useT('shell');
  const pathname = usePathname();
  const { moderator } = useSession();
  const items = SHELL_ITEMS.filter((item) => !item.staff || moderator);
  const rail = placement === 'rail';
  const [railOpen] = useRailOpen();
  if (rail && !railOpen) return null;
  return (
    <nav
      id={rail ? RAIL_ID : undefined}
      aria-label={t('navLabel')}
      className={
        rail
          ? 'fixed bottom-0 left-0 top-14 z-[var(--mw-z-dock)] hidden w-16 flex-col gap-1 border-r border-[var(--mw-border)] bg-[var(--mw-bg)] p-2 md:flex xl:w-56'
          : 'fixed inset-x-0 bottom-0 z-[var(--mw-z-dock)] flex h-14 border-t border-[var(--mw-border)] bg-[var(--mw-bg)] pb-[env(safe-area-inset-bottom)] md:hidden'
      }
    >
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Tooltip key={item.href} text={t(item.key)} enabled={rail} bubbleClassName="xl:hidden" className="w-full [&>a]:w-full">
            <Link
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`${FOCUS_RING} flex items-center rounded-[var(--mw-r-md)] transition-colors duration-[var(--mw-dur-fast)] ${
                rail ? 'h-10 justify-center gap-3 px-3 xl:justify-start' : 'flex-1 flex-col justify-center gap-0.5 text-xs'
              } ${active ? 'bg-[var(--mw-surface-2)] text-[var(--mw-text)] shadow-[inset_3px_0_0_var(--mw-primary)]' : 'text-[var(--mw-text-muted)] hover:bg-[var(--mw-surface)] hover:text-[var(--mw-text)]'}`}
            >
              <Icon name={item.icon} size={20} />
              <span className={rail ? 'sr-only xl:not-sr-only xl:text-sm' : ''}>{t(item.key)}</span>
            </Link>
          </Tooltip>
        );
      })}
    </nav>
  );
}
