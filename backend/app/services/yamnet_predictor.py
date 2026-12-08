"""Run the SoundBeacon YAMNet pipeline locally on one audio clip."""

import argparse
import json
from dataclasses import asdict, dataclass
from pathlib import Path

import numpy as np
import tensorflow as tf

from app.services.audio_preprocessing import (
    DEFAULT_MAX_SECONDS,
    SAMPLE_RATE,
    WINDOW_SAMPLES,
    AudioSource,
    decode_audio,
    iter_windows,
)

BACKEND_DIR = Path(__file__).resolve().parents[2]
MODEL_DIR = BACKEND_DIR.parent / "models" / "yamnet"
DEFAULT_EXTRACTOR_DIR = BACKEND_DIR / ".model-cache" / "yamnet-v1"
MODEL_VERSION = "yamnet-cost-sensitive-v1"
EMBEDDING_SIZE = 1024
CLASS_COUNT = 7


@dataclass(frozen=True)
class Prediction:
    label: str
    confidence: float
    model_version: str
    scores: dict[str, float]
    audio_duration_seconds: float


class YamnetPredictor:
    """Load both models once and reuse them across local predictions."""

    def __init__(self, extractor_dir: Path = DEFAULT_EXTRACTOR_DIR) -> None:
        if not (extractor_dir / "saved_model.pb").is_file():
            raise FileNotFoundError(f"YAMNet v1 SavedModel not found in {extractor_dir}.")

        config = json.loads((MODEL_DIR / "model_config.json").read_text(encoding="utf-8"))
        labels = config["class_mapping"]
        if set(labels) != {str(index) for index in range(CLASS_COUNT)}:
            raise ValueError("The SoundBeacon classifier requires seven ordered class labels.")
        self._labels = tuple(labels[str(index)] for index in range(CLASS_COUNT))
        self._extractor = tf.saved_model.load(str(extractor_dir))
        self._classifier = tf.keras.models.load_model(
            MODEL_DIR / config["model_file"], compile=False, safe_mode=True
        )
        if self._classifier.input_shape != (None, EMBEDDING_SIZE):
            raise ValueError("The SoundBeacon classifier requires 1024 input features.")
        if self._classifier.output_shape != (None, CLASS_COUNT):
            raise ValueError("The SoundBeacon classifier must return seven class scores.")

    def predict_file(
        self, audio: AudioSource, *, max_seconds: int = DEFAULT_MAX_SECONDS
    ) -> Prediction:
        return self._predict_waveform(decode_audio(audio, max_seconds=max_seconds))

    def warm_up(self) -> None:
        """Check the inference pipeline before accepting requests."""
        self._predict_waveform(np.zeros(WINDOW_SAMPLES, dtype=np.float32))

    def _predict_waveform(self, waveform: np.ndarray) -> Prediction:
        pooled = []
        for window in iter_windows(waveform):
            _, frames, _ = self._extractor(tf.convert_to_tensor(window, dtype=tf.float32))
            values = np.asarray(frames)
            if (
                values.ndim != 2
                or values.shape[0] == 0
                or values.shape[1] != EMBEDDING_SIZE
                or not np.isfinite(values).all()
            ):
                raise RuntimeError("YAMNet returned invalid frame embeddings.")
            pooled.append(values.mean(axis=0))

        batch = np.stack(pooled)
        window_scores = np.asarray(self._classifier(batch, training=False))
        if window_scores.shape != (len(pooled), CLASS_COUNT) or not np.isfinite(window_scores).all():
            raise RuntimeError("The SoundBeacon classifier returned invalid scores.")

        clip_scores = window_scores.mean(axis=0)
        winner = int(clip_scores.argmax())
        return Prediction(
            label=self._labels[winner],
            confidence=float(clip_scores[winner]),
            model_version=MODEL_VERSION,
            scores={label: float(score) for label, score in zip(self._labels, clip_scores, strict=True)},
            audio_duration_seconds=waveform.size / SAMPLE_RATE,
        )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("audio", type=Path, help="Local audio file to classify.")
    parser.add_argument("--extractor-dir", type=Path, default=DEFAULT_EXTRACTOR_DIR)
    args = parser.parse_args()

    try:
        prediction = YamnetPredictor(args.extractor_dir).predict_file(args.audio)
    except (OSError, ValueError, RuntimeError, tf.errors.OpError) as exc:
        parser.exit(1, f"Prediction failed: {exc}\n")
    print(json.dumps(asdict(prediction), indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
