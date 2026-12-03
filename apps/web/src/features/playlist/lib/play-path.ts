import type { PlaylistEntry } from './playlist-store';

/** Route that plays a song, carrying its chosen template and ground plan. */
export const playPath = (e: Pick<PlaylistEntry, 'id' | 'templateRef'> & { planRef?: PlaylistEntry['planRef'] }): string => {
  const base = e.id === 'demo' ? '/play/demo' : `/play/${encodeURIComponent(e.id)}`;
  const query = new URLSearchParams();
  if (e.templateRef) query.set('template', e.templateRef);
  if (e.planRef) query.set('plan', e.planRef);
  return query.size > 0 ? `${base}?${query.toString()}` : base;
};
