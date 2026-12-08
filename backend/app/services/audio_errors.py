"""Client-facing failures from decoding an audio file."""


class AudioInputError(ValueError):
    code = "invalid_audio"


class UnsupportedAudioError(AudioInputError):
    code = "unsupported_audio_format"


class AudioTooLongError(AudioInputError):
    code = "audio_too_long"


class AudioDecoderUnavailable(RuntimeError):
    code = "audio_decoder_unavailable"
