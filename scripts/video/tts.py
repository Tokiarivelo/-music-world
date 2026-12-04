#!/usr/bin/env python3
"""Voice-over of the demo video (docs/video-scenario.md § 2): Kokoro TTS, voice am_puck.

Writes video/voice/cue-NN.wav (48 kHz mono) and video/voice/cues.json ({n, text, dur}).
Run with the Kokoro venv: ~/Documents/Projects/mitsinjo-grid/video/.venv-tts/bin/python scripts/video/tts.py
"""

import json
import re
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "video" / "voice"
TTS = Path.home() / "Documents/Projects/mitsinjo-grid/video/tts"
SR = 48000

# Scene number -> line (scenario § 2).
LINES = {
    1: "What if every song were a place? Visualisers react to volume. Music World reads the notes.",
    2: "Drop in any song. Algorithms find every note, chord and beat. An AI only reads the mood, "
    "it never invents a note. The same song always builds the same world.",
    3: "Every instrument is a layer. Take the voice out, keep the drums, bring it back.",
    4: "The weather follows the mood. Rain, snow, sunset: same notes, new sky.",
    5: "Pause, and the notes are yours. Touch one and it sings.",
    6: "Every song opens in its own world.",
    7: "Fly over it, ride a car, the metro or the cable car, or walk its streets.",
    8: "And step inside it, in virtual reality.",
    9: "Anyone can build a template, publish it, and let others play their songs in your world.",
    10: "We built it with Kiro. Every task began as a spec, and steering rules, skills and agents "
    "kept each session on track.",
    11: "Music World. Hear a song. Walk inside it. Try it at melodiscape dot cloud.",
}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    k = Kokoro(str(TTS / "kokoro-v1.0.onnx"), str(TTS / "voices-v1.0.bin"))
    cues = []
    for n, text in LINES.items():
        chunks = []
        for p in re.split(r"(?<=[.!?:])\s+", text):
            samples, sr = k.create(p, voice="am_puck", speed=1.0, lang="en-us")
            idx = np.linspace(0, len(samples) - 1, int(len(samples) * SR / sr))
            chunks.append(np.interp(idx, np.arange(len(samples)), samples))
            chunks.append(np.zeros(int(SR * 0.28)))
        audio = np.concatenate(chunks[:-1]).astype(np.float32)
        sf.write(OUT / f"cue-{n:02d}.wav", audio, SR)
        cues.append({"n": n, "text": text, "dur": round(len(audio) / SR, 2)})
        print(n, cues[-1]["dur"])
    (OUT / "cues.json").write_text(json.dumps(cues, indent=2))


if __name__ == "__main__":
    main()
