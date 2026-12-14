"""Generates the alert tones in assets/sounds (run from the project root)."""
import math
import struct
import wave
from pathlib import Path

RATE = 44100
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'sounds'


def tone(freq, seconds, partials=((1, 1.0),), decay=None, fade=0.006):
    """A tone made of harmonic partials (multiple, amplitude), with optional exponential decay."""
    n = int(seconds * RATE)
    out = []
    for i in range(n):
        t = i / RATE
        v = sum(a * math.sin(2 * math.pi * freq * m * t) for m, a in partials)
        if decay:
            v *= math.exp(-t / decay)
        # short fades avoid clicks
        edge = min(1.0, t / fade, (seconds - t) / fade)
        out.append(v * max(0.0, edge))
    return out


def silence(seconds):
    return [0.0] * int(seconds * RATE)


def write(name, samples, peak_db=-1.0):
    peak = max(abs(s) for s in samples) or 1.0
    gain = (10 ** (peak_db / 20)) / peak  # normalize loud (-1 dBFS)
    OUT.mkdir(parents=True, exist_ok=True)
    with wave.open(str(OUT / f'{name}.wav'), 'wb') as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(RATE)
        f.writeframes(b''.join(struct.pack('<h', int(s * gain * 32767)) for s in samples))
    print(f'{name}.wav  {len(samples) / RATE * 1000:.0f} ms')


# Square-ish wave (odd harmonics): buzzy and easy to notice.
BUZZY = ((1, 1.0), (3, 0.33), (5, 0.2), (7, 0.1))
# Bell-like: fundamental plus softer overtones.
BELL = ((1, 1.0), (2, 0.5), (3, 0.25), (4.2, 0.12))

# Urgent: high-low alarm, 4 cycles (1.6 s).
urgent = []
for _ in range(4):
    urgent += tone(960, 0.2, BUZZY) + tone(640, 0.2, BUZZY)
write('urgent', urgent)

# Important: "ding-dong" chime (1.1 s).
write('important', tone(784, 0.5, BELL, decay=0.35) + tone(587, 0.6, BELL, decay=0.45))

# Info: one short ping (0.5 s).
write('info', tone(880, 0.5, BELL, decay=0.18))
