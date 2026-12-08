"""Prepare local audio with the preprocessing used to train the YAMNet head."""

from collections.abc import Iterator
from pathlib import Path
from typing import BinaryIO

import librosa
import numpy as np
import soundfile as sf
from numpy.typing import NDArray

from app.services.audio_errors import AudioInputError, AudioTooLongError, UnsupportedAudioError
from app.services.ffmpeg_audio import decode_to_wav

AudioSource = str | Path | BinaryIO
SAMPLE_RATE = 16_000
WINDOW_SAMPLES = 48_000
HOP_SAMPLES = 40_000
DEFAULT_MAX_SECONDS = 30
MAX_NATIVE_RATE = 192_000
MAX_DECODED_SAMPLES = 6_000_000


def decode_audio(audio: AudioSource, *, max_seconds: int = DEFAULT_MAX_SECONDS) -> NDArray[np.float32]:
    """Read a bounded clip and return mono float32 audio at 16 kHz."""
    if max_seconds <= 0:
        raise ValueError("The maximum duration must be positive.")

    try:
        return _decode_with_soundfile(audio, max_seconds)
    except UnsupportedAudioError:
        # Float PCM uses four bytes per sample; leave room for the WAV header.
        with decode_to_wav(
            audio, max_seconds=max_seconds, max_output_bytes=MAX_DECODED_SAMPLES * 4 + 4096
        ) as wav:
            return _decode_with_soundfile(wav, max_seconds)


def _decode_with_soundfile(audio: AudioSource, max_seconds: int) -> NDArray[np.float32]:
    try:
        with sf.SoundFile(audio) as source:
            native_rate = source.samplerate
            channels = source.channels
            if not 0 < native_rate <= MAX_NATIVE_RATE or channels <= 0:
                raise AudioInputError("Audio has invalid or unsupported recording parameters.")
            frame_limit = max_seconds * native_rate
            if source.frames > frame_limit:
                raise AudioTooLongError(f"Audio exceeds the {max_seconds}-second limit.")
            if source.frames * channels > MAX_DECODED_SAMPLES:
                raise AudioInputError("Audio exceeds the decoded sample limit.")
            read_limit = min(frame_limit, MAX_DECODED_SAMPLES // channels)
            native = source.read(frames=read_limit + 1, dtype="float32", always_2d=True)
    except sf.LibsndfileError as exc:
        # libsndfile's stable public codes for unrecognized format and unsupported encoding.
        if exc.code in (1, 4):
            raise UnsupportedAudioError("This audio format or encoding is unsupported.") from exc
        raise AudioInputError("The audio file could not be decoded.") from exc

    if len(native) > frame_limit:
        raise AudioTooLongError(f"Audio exceeds the {max_seconds}-second limit.")
    if native.size > MAX_DECODED_SAMPLES:
        raise AudioInputError("Audio exceeds the decoded sample limit.")
    if not native.size or not np.isfinite(native).all():
        raise AudioInputError("Audio must contain finite samples.")

    mono = native.mean(axis=1, dtype=np.float64).astype(np.float32)
    if native_rate != SAMPLE_RATE:
        mono = librosa.resample(
            mono,
            orig_sr=native_rate,
            target_sr=SAMPLE_RATE,
            res_type="soxr_hq",
            fix=True,
            scale=False,
        )
    if not mono.size or not np.isfinite(mono).all():
        raise AudioInputError("Resampling produced empty or non-finite audio.")
    return np.clip(mono, -1.0, 1.0, out=mono)


def iter_windows(waveform: NDArray[np.float32]) -> Iterator[NDArray[np.float32]]:
    """Yield training-sized windows, ending the last one at the end of the clip."""
    if waveform.ndim != 1 or waveform.size == 0:
        raise ValueError("Expected a nonempty mono waveform.")
    if waveform.size < WINDOW_SAMPLES:
        yield np.pad(waveform, (0, WINDOW_SAMPLES - waveform.size))
        return

    tail = waveform.size - WINDOW_SAMPLES
    for start in range(0, tail + 1, HOP_SAMPLES):
        yield waveform[start : start + WINDOW_SAMPLES]
    if tail % HOP_SAMPLES:
        yield waveform[tail:]
