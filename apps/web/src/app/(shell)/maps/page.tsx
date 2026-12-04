import { redirect } from 'next/navigation';

type Param = string | string[] | undefined;
const one = (value: Param): string | null => (typeof value === 'string' && value !== '' ? value : null);

/** `/maps` moved into the editor workspace (`/editor`): `?from=` and `?open=` keep their meaning. */
export default async function MapsPage({ searchParams }: { searchParams: Promise<{ from?: Param; open?: Param }> }) {
  const { from, open } = await searchParams;
  const query = new URLSearchParams();
  const fromId = one(from);
  const openId = one(open);
  if (fromId) query.set('from', fromId);
  if (openId) query.set('open', openId);
  const text = query.toString();
  redirect(text ? `/editor?${text}` : '/editor');
}
