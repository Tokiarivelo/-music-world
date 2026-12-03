import { useT } from '@/i18n';
import type { QueueItem } from '../api/moderation.api';

interface QueueListProps {
  items: readonly QueueItem[];
  selectedId: string | null;
  onSelect(storeId: string): void;
}

/** Left side of the review: one row per hidden template (name, report count); `J` / `K` move, a click selects. */
export function QueueList({ items, selectedId, onSelect }: QueueListProps) {
  const t = useT('moderation');
  return (
    <ul aria-label={t('queue')} className="flex flex-col gap-1">
      {items.map((item) => {
        const selected = item.template.id === selectedId;
        return (
          <li key={item.template.id}>
            <button
              type="button"
              aria-current={selected ? 'true' : undefined}
              onClick={() => onSelect(item.template.id)}
              className={`flex w-full flex-col items-start rounded-[var(--mw-r-sm)] px-3 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--mw-focus)] ${
                selected ? 'bg-[var(--mw-surface-2)] ring-1 ring-[var(--mw-primary)]' : 'hover:bg-[var(--mw-surface)]'
              }`}
            >
              <span className="w-full truncate text-sm font-medium" title={item.template.template.name}>
                {item.template.template.name}
              </span>
              <span className="text-xs text-[var(--mw-text-muted)]">{t('reports', { count: item.reportCount })}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
