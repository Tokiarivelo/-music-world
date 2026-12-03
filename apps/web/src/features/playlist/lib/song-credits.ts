export interface SongCredits {
  title: string;
  /** Null when the name has no `Artist - Title` shape. */
  artist: string | null;
}

const NOISE = /[([][^)\]]*[)\]]/g; // "(Official Video)", "[HD]"
const TRACK_NUMBER = /^\s*\d{1,3}\s*[-._)]*\s+/;
const MAX_LEN = 200;

const squash = (text: string): string => text.split(/\s+/).filter(Boolean).join(' ').slice(0, MAX_LEN);

/**
 * Title and artist out of a song's name (the uploaded file name): extension, track number and bracketed noise dropped,
 * then `Artist - Title`. Same rule as the API's `guess_artist_title` (analysis/domain/lyrics.py).
 */
export function songCredits(name: string): SongCredits {
  const base = name.replace(/\\/g, '/').split('/').pop() ?? name;
  const stem = base.replace(/\.(mp3|wav|flac|ogg|m4a)$/i, '').replace(/_/g, ' ');
  const cleaned = stem.replace(NOISE, ' ').replace(TRACK_NUMBER, '');
  const at = cleaned.indexOf(' - ');
  if (at > 0) {
    const artist = squash(cleaned.slice(0, at));
    const title = squash(cleaned.slice(at + 3));
    if (artist && title) return { title, artist };
  }
  return { title: squash(cleaned) || squash(name), artist: null };
}
