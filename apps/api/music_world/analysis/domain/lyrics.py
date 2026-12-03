"""Timed lyrics (requirement 6) and the `.lrc` parser (requirement 1.5). Lyrics are user content: never log text."""

import re
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from difflib import SequenceMatcher

# A line without a following timestamp stays on screen this long.
LAST_LINE_SEC = 5.0
MAX_TEXT_CHARS = 500
MAX_LINES = 2000

_TIME_TAG = re.compile(r"\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]")
_OFFSET_TAG = re.compile(r"^\s*\[offset:\s*([+-]?\d+)\s*\]\s*$", re.IGNORECASE)
_WORD_TAG = re.compile(r"<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>")
_CONTROL = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")


@dataclass(frozen=True)
class LyricLine:
    start: float
    end: float
    text: str


def _seconds(minutes: str, seconds: str, fraction: str | None) -> float | None:
    sec = int(seconds)
    if sec >= 60:
        return None
    frac = int(fraction) / (10 ** len(fraction)) if fraction else 0.0
    return int(minutes) * 60 + sec + frac


def parse_lrc(text: str) -> list[LyricLine]:
    """Parses LRC: `[mm:ss.xx]text` lines (several time tags per line allowed), `[offset:±ms]` (positive = earlier),
    enhanced `<mm:ss.xx>` word tags stripped, metadata tags (`[ar:…]`) ignored. A line ends where the next timed line
    (or an empty timed line) starts; the last one lasts `LAST_LINE_SEC`. Returns lines sorted by start."""
    offset = 0.0
    stamped: list[tuple[float, str]] = []
    for raw in text.splitlines():
        if m := _OFFSET_TAG.match(raw):
            offset = int(m.group(1)) / 1000
            continue
        pos, times = 0, []
        line = raw.strip()
        while m := _TIME_TAG.match(line, pos):
            t = _seconds(m.group(1), m.group(2), m.group(3))
            if t is not None:
                times.append(t)
            pos = m.end()
        if not times:
            continue
        words = _CONTROL.sub("", _WORD_TAG.sub("", line[pos:])).strip()[:MAX_TEXT_CHARS]
        stamped.extend((t, words) for t in times)
    stamped.sort(key=lambda item: item[0])
    lines: list[LyricLine] = []
    for i, (t, words) in enumerate(stamped):
        if not words:
            continue  # an empty timed line only ends the previous one
        start = max(0.0, t - offset)
        end = max(start, stamped[i + 1][0] - offset) if i + 1 < len(stamped) else start + LAST_LINE_SEC
        lines.append(LyricLine(start, end, words))
        if len(lines) >= MAX_LINES:
            break
    return lines


# Synced lyrics found online are trusted only when they look like a whole song: enough lines, spread over it.
MIN_FOUND_LINES = 4
MIN_FOUND_SPAN_RATIO = 0.4
# A found track whose length differs from the audio by more than this is another version (live, edit, remaster).
MAX_DURATION_DIFF_SEC = 4.0


def is_plausible_lyrics(lines: Sequence[LyricLine], duration_sec: float) -> bool:
    """True when `lines` could be the lyrics of a song of `duration_sec`: at least `MIN_FOUND_LINES` lines whose span
    covers a good part of it. Guards against a stub or the lyrics of another song."""
    if len(lines) < MIN_FOUND_LINES or duration_sec <= 0:
        return False
    span = lines[-1].start - lines[0].start
    return span >= MIN_FOUND_SPAN_RATIO * min(duration_sec, MAX_ANALYZED_FOR_SPAN)


MAX_ANALYZED_FOR_SPAN = 300.0


def clean_asr_lines(lines: Iterable[LyricLine]) -> list[LyricLine]:
    """Speech-recognition output → lyrics: drops empty lines and the immediate repeats a recogniser produces when it
    loops on a held vowel or on silence (the same text three times in a row keeps one)."""
    out: list[LyricLine] = []
    repeats = 0
    for line in lines:
        text = _CONTROL.sub("", line.text).strip()[:MAX_TEXT_CHARS]
        if not text or not any(ch.isalpha() for ch in text):
            continue
        if out and out[-1].text.casefold() == text.casefold():
            repeats += 1
            if repeats >= 2:
                continue
        else:
            repeats = 0
        out.append(LyricLine(line.start, max(line.end, line.start), text))
        if len(out) >= MAX_LINES:
            break
    return out


def fit_lyrics(lines: Iterable[LyricLine], duration_sec: float) -> list[LyricLine]:
    """Keeps lines that start inside the song and clamps their end to it."""
    return [
        LyricLine(line.start, min(line.end, duration_sec), line.text) for line in lines if line.start <= duration_sec
    ]


# A catalog track whose length is within this ratio of the audio's is the same song in another cut: its timings are
# stretched to the audio instead of the track being refused.
MAX_STRETCH_RATIO = 0.10

_NOISE = re.compile(r"[\(\[][^\)\]]*[\)\]]")  # "(Official Video)", "[HD]", "(Unplugged)"
_TRACK_NUMBER = re.compile(r"^\s*\d{1,3}\s*[-._)]*\s+")


def guess_artist_title(file_name: str) -> tuple[str, str] | None:
    """`Artist - Title` out of an upload's file name (extension, track number and bracketed noise dropped); None when
    the name does not have that shape. Only a guess: it feeds the catalog lookup, which then checks the duration."""
    stem = file_name.replace("\\", "/").rsplit("/", 1)[-1].rsplit(".", 1)[0].replace("_", " ")
    stem = re.sub(r"(?<=[a-zA-Z0-9])(ft\.?|feat\.?|featuring)\b", r" \1", stem, flags=re.IGNORECASE)
    stem = _TRACK_NUMBER.sub("", _NOISE.sub(" ", stem))
    artist, sep, title = stem.partition(" - ")
    artist, title = " ".join(artist.split()), " ".join(title.split())
    if not sep or not artist or not title:
        return None
    return artist[:200], title[:200]


def stretch_lyrics(lines: Sequence[LyricLine], factor: float) -> list[LyricLine]:
    """Scales every timing by `factor` (found track length → audio length)."""
    return [LyricLine(line.start * factor, line.end * factor, line.text) for line in lines]


# --- Covers: the catalog has the original text, speech recognition has what is really sung ---------------

# Below this share of the original words heard in the recording, the reference is another song: ignore it.
MIN_COVER_MATCH = 0.2
# A reference line keeps the original text when at least this share of its words is heard at its place.
MIN_LINE_MATCH = 0.4
_WORD = re.compile(r"[^\W_]+", re.UNICODE)


def _words(text: str) -> list[str]:
    return [w.casefold() for w in _WORD.findall(text)]


@dataclass(frozen=True)
class CoverAlignment:
    lines: list[LyricLine]
    match: float  # share of the original words heard in the recording, 0..1
    aligned: int  # reference lines placed from the recording
    extra: int  # sung lines absent from the original (ad-libs, changed words) that were kept


def align_to_reference(reference: Sequence[LyricLine], heard: Sequence[LyricLine]) -> CoverAlignment | None:
    """Re-times the original lyrics (`reference`, possibly cut for another version of the song) on what speech
    recognition `heard` in this recording (a cover). Words are matched in order (`difflib`); a reference line keeps its
    original text and takes the time span of its matched words; unmatched lines are spread between their neighbours;
    sung lines that match nothing in the original are kept as they were heard. None when the two texts are too
    different to be the same song (the caller then keeps the recognised text alone)."""
    ref_words: list[str] = []
    ref_line: list[int] = []
    for i, line in enumerate(reference):
        for w in _words(line.text):
            ref_words.append(w)
            ref_line.append(i)
    heard_words: list[str] = []
    heard_span: list[tuple[float, float]] = []
    heard_line: list[int] = []
    for j, line in enumerate(heard):
        ws = _words(line.text)
        step = max(line.end - line.start, 0.0) / max(len(ws), 1)
        for k, w in enumerate(ws):
            heard_words.append(w)
            heard_span.append((line.start + k * step, line.start + (k + 1) * step))
            heard_line.append(j)
    if not ref_words or not heard_words:
        return None
    blocks = SequenceMatcher(None, ref_words, heard_words, autojunk=False).get_matching_blocks()
    pairs = [(a + n, b + n) for a, b, size in blocks for n in range(size)]
    match = len(pairs) / len(ref_words)
    if match < MIN_COVER_MATCH:
        return None
    spans: dict[int, list[tuple[float, float]]] = {}
    counts: dict[int, int] = {}
    used_heard: set[int] = set()
    for a, b in pairs:
        spans.setdefault(ref_line[a], []).append(heard_span[b])
        counts[ref_line[a]] = counts.get(ref_line[a], 0) + 1
        used_heard.add(heard_line[b])
    totals = [max(len(_words(line.text)), 1) for line in reference]
    placed: dict[int, tuple[float, float]] = {
        i: (min(s for s, _ in sp), max(e for _, e in sp))
        for i, sp in spans.items()
        if counts[i] / totals[i] >= MIN_LINE_MATCH
    }
    out: list[LyricLine | None] = [None] * len(reference)
    for i, (start, end) in placed.items():
        out[i] = LyricLine(start, max(end, start), reference[i].text)
    song_end = max((line.end for line in heard), default=0.0)
    i = 0
    while i < len(out):  # spread the unmatched lines inside the gap between two placed ones, by word count
        if out[i] is not None:
            i += 1
            continue
        j = i
        while j < len(out) and out[j] is None:
            j += 1
        before, after = (out[i - 1] if i > 0 else None), (out[j] if j < len(out) else None)
        gap_start = before.end if before is not None else 0.0
        gap_end = after.start if after is not None else max(song_end, gap_start)
        weight = sum(totals[i:j])
        cursor = gap_start
        for k in range(i, j):
            share = (gap_end - gap_start) * totals[k] / weight
            out[k] = LyricLine(cursor, cursor + share, reference[k].text)
            cursor += share
        i = j
    kept = [line for line in out if line is not None]
    extra = []
    for j, line in enumerate(heard):  # sung but not in the original, and not on top of a placed line
        if j in used_heard or len(_words(line.text)) < 3:
            continue
        if any(line.start < k.end and k.start < line.end for k in kept):
            continue
        extra.append(line)
    merged = sorted([*kept, *extra], key=lambda line: line.start)
    return CoverAlignment(merged, match, len(placed), len(extra))
