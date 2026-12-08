"""Decode common recording containers through the bundled FFmpeg binary."""

import subprocess
from collections.abc import Iterator
from contextlib import contextmanager, ExitStack
from functools import lru_cache
from os import SEEK_END
from pathlib import Path
from shutil import copyfileobj
from tempfile import TemporaryFile
from typing import BinaryIO

from app.services.audio_errors import (
    AudioDecoderUnavailable,
    AudioInputError,
    UnsupportedAudioError,
)

# Restrict probing to standalone media containers. The fd protocol keeps the
# decoder on the supplied file handles and provides the seeks needed by M4A.
DEMUXERS = "aac,ac3,aiff,amr,ape,asf,caf,flac,loas,matroska,mov,mp3,mpegts,ogg,wav,wv"


@lru_cache(maxsize=1)
def _ffmpeg_executable() -> str:
    try:
        from imageio_ffmpeg import get_ffmpeg_exe

        return get_ffmpeg_exe()
    except (ImportError, OSError, RuntimeError) as exc:
        raise AudioDecoderUnavailable("FFmpeg is unavailable on this backend.") from exc


@contextmanager
def decode_to_wav(
    audio: str | Path | BinaryIO, *, max_seconds: int, max_output_bytes: int
) -> Iterator[BinaryIO]:
    """Yield temporary PCM with the input's native sample rate and channels."""
    executable = _ffmpeg_executable()
    with ExitStack() as stack:
        if isinstance(audio, (str, Path)):
            media = stack.enter_context(open(audio, "rb"))
        else:
            audio.seek(0)
            media = stack.enter_context(TemporaryFile())
            copyfileobj(audio, media, length=64 * 1024)
            media.seek(0)
        wav = stack.enter_context(TemporaryFile())

        command = [
            executable,
            "-hide_banner", "-loglevel", "error", "-nostdin", "-xerror",
            "-protocol_whitelist", "fd",
            "-format_whitelist", DEMUXERS,
            "-max_streams", "16",
            "-threads", "1",
            "-i", "fd:",
            "-map", "0:a:0", "-map_metadata", "-1",
            "-af", "asetpts=N/SR/TB",
            # Retain enough samples to reject a long clip instead of silently cropping it.
            "-t", str(max_seconds + 1),
            "-fs", str(max_output_bytes),
            "-c:a", "pcm_f32le", "-f", "wav", "fd:",
        ]
        try:
            result = subprocess.run(
                command,
                stdin=media,
                stdout=wav,
                stderr=subprocess.DEVNULL,
                timeout=15,
            )
        except subprocess.TimeoutExpired as exc:
            raise AudioInputError("The audio decoder exceeded its time limit.") from exc
        except OSError as exc:
            raise AudioDecoderUnavailable("FFmpeg could not start on this backend.") from exc

        if result.returncode:
            raise UnsupportedAudioError("This audio format or encoding could not be decoded.")
        if wav.seek(0, SEEK_END) >= max_output_bytes:
            raise AudioInputError("Audio exceeds the decoded sample limit.")
        wav.seek(0)
        yield wav
