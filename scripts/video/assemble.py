#!/usr/bin/env python3
"""Assemble the demo video (docs/video-scenario.md): clips from video/raw, voice from video/voice, captions burned in.

Each segment = a trimmed clip (or a text card) with its own sound bed; segments are joined with short dips, the voice
is laid on its scene start + lead, the bed is ducked under it (sidechain), loudness normalised to -14 LUFS, faded out.
Output: video/out/music-world-demo.mp4 (+ .srt). Run: python3 scripts/video/assemble.py
"""

import json
import os
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
V = ROOT / "video"
RAW, VOICE, OUT, TMP = V / "raw", V / "voice", V / "out", V / "tmp"
SONG = ROOT / "apps/web/public/demo/neon-nocturne.mp3"
FONT = Path.home() / "Documents/Projects/mitsinjo-grid/video/canvas/fonts/Inter-Medium.ttf"
BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FPS = 30

# (name, source clip or None for a card, start in clip, length, voice cue, voice lead s, lower third)
SEGMENTS = [
    ("intro", None, 0, 4.0, None, 0, None),
    ("s1", "s1", 10.0, 16.0, 1, 2.0, None),
    ("s2", "s2", 0.5, 14.0, 2, 1.0, "Add a song"),
    ("s3", "s3", 11.0, 15.0, 3, 0.5, "Layers"),
    ("s4", "s4", 0.3, 12.5, 4, 0.5, "Climate"),
    ("s5", "s5", 0.3, 10.0, 5, 0.5, "Play with the notes"),
    ("s6a", "s6a", 13.0, 4.5, 6, 0.6, "Take Me Out to the Ball Game · New York Skyline"),
    ("s6b", "s6b", 11.0, 4.5, None, 0, "Neon Nocturne · Living City"),
    ("s6c", "s6c", 13.0, 4.5, None, 0, "When Alexander Takes His Ragtime Band to France · Star Bastion"),
    ("s7", "s7", 0.3, 17.0, 7, 0.5, "Explore · Car · Metro · Cable car · Walk"),
    ("s9", "s9", 0.3, 13.0, 9, 0.5, "Community store"),
    ("s10", "s10", 0.3, 18.5, 10, 0.5, "Specs · Steering · Skills · Agents · Hooks"),
    ("outro", None, 0, 16.0, 11, 1.0, None),
]
DIP = 0.27  # 8 frames


def run(args: list[str]) -> None:
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *args], check=True)


def esc(t: str) -> str:
    return t.replace("\\", "\\\\").replace(":", "\\:").replace("'", "’").replace(",", "\\,")


def text(t: str, size: int, y: str, font: Path | str = FONT, color: str = "white", en: str = "1") -> str:
    return (f"drawtext=fontfile='{font}':text='{esc(t)}':fontsize={size}:fontcolor={color}:x=(w-text_w)/2:y={y}"
            f":enable='{en}':alpha='if(lt(t,0.5),t/0.5,1)'")


def card(name: str, dur: float, bed_at: float) -> Path:
    out = TMP / f"{name}.mkv"
    if name == "intro":
        lines = [text("MUSIC WORLD", 120, "(h/2)-110", BOLD), text("Hear a song. Walk inside it.", 54, "(h/2)+40", FONT, "0xC9B8FF")]
    else:
        credits = [
            ("MUSIC WORLD", 84, BOLD, "white"), ("Hear a song. Walk inside it.", 46, FONT, "0xC9B8FF"), ("", 30, FONT, "white"),
            ("melodiscape.cloud", 44, FONT, "0x7FE7FF"), ("github.com/Tokiarivelo/-music-world", 36, FONT, "white"),
            ("Author  Tokiarivelo", 36, FONT, "white"), ("", 24, FONT, "white"),
            ("Music: Neon Nocturne (self-made) · Library of Congress National Jukebox (public domain)", 28, FONT, "0xB8BCD8"),
            ("Voice: Kokoro TTS · Built with Kiro · Three.js · Immersive Web SDK · Demucs · Basic Pitch", 28, FONT, "0xB8BCD8"),
        ]
        lines, y = [], 230
        for t, s, f, c in credits:
            if t:
                lines.append(text(t, s, str(y), f, c))
            y += int(s * 1.55)
    vf = ",".join(lines) + f",fade=t=in:d=0.6"
    run(["-f", "lavfi", "-i", f"color=c=0x07051A:s=1920x1080:r={FPS}:d={dur}", "-ss", str(bed_at), "-t", str(dur), "-i", str(SONG),
         "-vf", vf, "-af", f"afade=t=in:d=1.5,aresample=48000,pan=stereo|c0=c0|c1=c1",
         "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-c:a", "pcm_s16le", "-shortest", str(out)])
    return out


def clip(name: str, src: str, start: float, dur: float, lower: str | None) -> Path:
    out = TMP / f"{name}.mkv"
    vf = f"fps={FPS},scale=1920:1080,tpad=stop_mode=clone:stop_duration=20,trim=duration={dur},setpts=PTS-STARTPTS,fade=t=in:d={DIP},fade=t=out:st={dur - DIP}:d={DIP}"
    if lower:
        vf += (f",drawbox=x=0:y=ih-230:w=iw:h=110:color=black@0.0:t=fill,"
               f"drawtext=fontfile='{FONT}':text='{esc(lower)}':fontsize=40:fontcolor=white:x=96:y=h-210:"
               f"box=1:boxcolor=0x07051A@0.62:boxborderw=18:alpha='if(lt(t,0.4),t/0.4,if(gt(t,{dur - 0.4}),({dur}-t)/0.4,1))'")
    run(["-ss", str(start), "-t", str(dur), "-i", str(RAW / f"{src}.mkv"), "-vf", vf,
         "-af", f"aresample=48000,apad=whole_dur={dur},atrim=duration={dur},afade=t=in:d={DIP},afade=t=out:st={dur - DIP}:d={DIP}",
         "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-c:a", "pcm_s16le", str(out)])
    return out


def srt_time(s: float) -> str:
    h, m, sec = int(s // 3600), int(s % 3600 // 60), s % 60
    return f"{h:02d}:{m:02d}:{sec:06.3f}".replace(".", ",")


def caption_lines(t: str) -> list[str]:
    words, lines, cur = t.split(), [], ""
    for w in words:
        if len(cur) + len(w) + 1 > 42:
            lines.append(cur)
            cur = w
        else:
            cur = f"{cur} {w}".strip()
    return lines + [cur]


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    TMP.mkdir(parents=True, exist_ok=True)
    cues = {c["n"]: c for c in json.loads((VOICE / "cues.json").read_text())}
    parts, voices, subs, t = [], [], [], 0.0
    for name, src, start, dur, cue, lead, lower in SEGMENTS:
        if os.environ.get("ONLY_FINAL") and (TMP / f"{name}.mkv").exists():
            parts.append(TMP / f"{name}.mkv")
        else:
            parts.append(card(name, dur, 0 if name == "intro" else 30) if src is None else clip(name, src, start, dur, lower))
        if cue:
            at = t + lead
            voices.append((VOICE / f"cue-{cue:02d}.wav", at))
            # Captions: split on sentences, time by character share.
            text_ = cues[cue]["text"]
            chunks, cur = [], []
            for ln in caption_lines(text_):
                cur.append(ln)
                if len(cur) == 2:
                    chunks.append("\n".join(cur)); cur = []
            if cur:
                chunks.append("\n".join(cur))
            total, c0 = sum(len(c) for c in chunks), at
            for c in chunks:
                d = cues[cue]["dur"] * len(c) / total
                subs.append((c0, c0 + d, c))
                c0 += d
        t += dur
    total = t
    (TMP / "list.txt").write_text("".join(f"file '{p}'\n" for p in parts))
    run(["-f", "concat", "-safe", "0", "-i", str(TMP / "list.txt"), "-c", "copy", str(TMP / "joined.mkv")])
    srt = OUT / "music-world-demo.srt"
    srt.write_text("".join(f"{i + 1}\n{srt_time(a)} --> {srt_time(b)}\n{c}\n\n" for i, (a, b, c) in enumerate(subs)))

    # Voice track, then duck the bed under it, mix, normalise, fade the end.
    ins, filt = [], []
    for i, (wav, at) in enumerate(voices):
        ins += ["-i", str(wav)]
        filt.append(f"[{i + 1}:a]aresample=48000,pan=stereo|c0=c0|c1=c0,adelay={int(at * 1000)}:all=1,volume=1.6[v{i}]")
    filt.append("".join(f"[v{i}]" for i in range(len(voices))) + f"amix=inputs={len(voices)}:normalize=0,apad=whole_dur={total}[vo]")
    filt.append("[vo]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,asplit[vo1][vo2]")
    filt.append("[0:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=0.8[bed];[bed][vo1]sidechaincompress=threshold=0.02:ratio=8:attack=100:release=400[duck]")
    filt.append(f"[duck][vo2]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,afade=t=out:st={total - 3}:d=3[a]")
    sub_style = "FontName=Inter,FontSize=20,PrimaryColour=&H00FFFFFF,OutlineColour=&H80000000,BorderStyle=3,Outline=1,Shadow=0,MarginV=70"
    vf = f"subtitles='{srt}':force_style='{sub_style}',fade=t=out:st={total - 1}:d=1"
    run(["-i", str(TMP / "joined.mkv"), *ins, "-filter_complex", ";".join(filt) + f";[0:v]{vf}[v]",
         "-map", "[v]", "-map", "[a]", "-t", str(total),
         "-c:v", "libx264", "-profile:v", "high", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
         "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", str(OUT / "music-world-demo.mp4")])
    print(f"done {total:.1f}s -> {OUT / 'music-world-demo.mp4'}")


if __name__ == "__main__":
    main()
