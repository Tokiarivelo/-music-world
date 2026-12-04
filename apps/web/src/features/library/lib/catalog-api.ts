import { z } from 'zod';
import { apiJson } from '@/lib/api-client';

const CatalogSongSchema = z.object({
  slug: z.string(),
  title: z.string(),
  artist: z.string(),
  license: z.string(),
  sourceUrl: z.string().nullable(),
  projectId: z.string(),
  durationSec: z.number(),
  key: z.string().nullable(),
  tempoBpm: z.number().nullable(),
});

export type CatalogSong = z.infer<typeof CatalogSongSchema>;

/** `GET /api/songs`: the public catalog (seeded songs with their analysis), each playable at `/play/<projectId>`. */
export async function listCatalogSongs(): Promise<CatalogSong[]> {
  return z.array(CatalogSongSchema).parse(await apiJson('/api/songs', { cache: 'no-store' }));
}
