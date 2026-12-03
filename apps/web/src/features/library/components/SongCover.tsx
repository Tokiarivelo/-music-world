import { Icon } from '@/components/ui';
import { DEMO_COVER } from '../consts/library.consts';

/** World cover of a song: the default world's thumbnail, or a neutral tile while a store thumbnail is not wired (U7). */
export function SongCover({ templateRef, className = '' }: { templateRef: string | null; className?: string }) {
  if (templateRef === null) {
    // eslint-disable-next-line @next/next/no-img-element -- same-origin static thumbnail
    return <img src={DEMO_COVER} alt="" width={96} height={96} className={`aspect-square object-cover ${className}`} />;
  }
  return (
    <span aria-hidden="true" className={`flex aspect-square items-center justify-center bg-[var(--mw-surface-2)] text-[var(--mw-text-muted)] ${className}`}>
      <Icon name="library" size={20} />
    </span>
  );
}
