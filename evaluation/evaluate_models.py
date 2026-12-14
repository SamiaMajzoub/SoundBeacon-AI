"""Per-class evaluation of the SoundBeacon models (YAMNet v1 and CNN v1).

Runs both saved models on the validation and test windows listed in
models/cnn/cnn_inputs/windows_manifest.csv and reports precision, recall,
F1-score and support for each class, at two levels:

- window level: every 3-second window on its own
- recording level: the window probabilities of each recording are averaged

Run from the repository root with the backend environment (it uses the
backend's audio decoding and the YAMNet model prepared in its README):

    python evaluation/evaluate_models.py
"""

import argparse
import csv
import json
import sys
from collections import defaultdict
from pathlib import Path

import librosa
import numpy as np
import tensorflow as tf
from sklearn.metrics import accuracy_score, classification_report, f1_score

REPO = Path(__file__).resolve().parents[1]
CLASS_NAMES = ["Siren", "Fire Alarm", "Glass Breaking", "Baby Crying", "Door Knock", "Doorbell", "Background"]
WINDOW_SAMPLES = 48_000
DISPLAY_NAMES = {"yamnet_v1": "YAMNet v1", "cnn_v1": "CNN v1"}


def load_windows(root):
    with open(root / "models/cnn/cnn_inputs/windows_manifest.csv", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def window_audio(rows, root, decode_audio):
    """Cut each window from its recording exactly as in the preprocessing."""
    cache, windows = {}, []
    for row in rows:
        path = row["relative_path"]
        if path not in cache:
            cache[path] = decode_audio(root / path, max_seconds=600)
        audio = cache[path][int(row["start_sample"]):int(row["end_sample"])]
        if audio.size < WINDOW_SAMPLES:
            audio = np.pad(audio, (0, WINDOW_SAMPLES - audio.size))
        windows.append(audio)
    return windows


def yamnet_probabilities(windows, root, yamnet_dir):
    extractor = tf.saved_model.load(str(yamnet_dir))
    config = json.loads((root / "models/yamnet/model_config.json").read_text())
    classifier = tf.keras.models.load_model(root / "models/yamnet" / config["model_file"], compile=False)
    embeddings = []
    for audio in windows:
        _, frames, _ = extractor(tf.convert_to_tensor(audio, dtype=tf.float32))
        embeddings.append(np.asarray(frames).mean(axis=0))
    return np.asarray(classifier(np.stack(embeddings), training=False))


def log_mel(audio, mel, db):
    spec = librosa.feature.melspectrogram(
        y=audio, sr=mel["sr"], n_fft=mel["n_fft"], win_length=mel["win_length"],
        hop_length=mel["hop_length"], n_mels=mel["n_mels"], fmin=mel["fmin"], fmax=mel["fmax"],
        power=mel["power"], window=mel["window"], center=mel["center"], pad_mode=mel["pad_mode"],
        htk=mel["htk"], norm=mel["norm"],
    )
    return librosa.power_to_db(spec, ref=db["ref"], amin=db["amin"], top_db=db["top_db"]).astype(np.float32)


def cnn_probabilities(split_windows, train_windows, root):
    config = json.loads((root / "models/cnn/cnn_inputs/preprocessing_config.json").read_text())
    mel, db = config["mel"], config["log_power_db"]
    train = np.stack([log_mel(w, mel, db) for w in train_windows])
    # Same normalization as the CNN inputs: per Mel band, fitted on the training split.
    mean = train.mean(axis=(0, 2), keepdims=True)
    std = np.maximum(train.std(axis=(0, 2), keepdims=True), config["cnn_normalization"]["std_floor"])
    model = tf.keras.models.load_model(root / "models/cnn/soundbeacon_cnn_v1.keras", compile=False)
    return {
        split: model.predict(((np.stack([log_mel(w, mel, db) for w in windows]) - mean) / std)[..., None], verbose=0)
        for split, windows in split_windows.items()
    }


def report(rows, probabilities):
    """Window level and recording level reports for one model on one split."""
    labels = np.array([int(r["label_id"]) for r in rows])
    window_pred = probabilities.argmax(axis=1)

    by_recording = defaultdict(list)
    for i, row in enumerate(rows):
        by_recording[row["relative_path"]].append(i)
    rec_labels = np.array([labels[idx[0]] for idx in by_recording.values()])
    rec_pred = np.array([probabilities[idx].mean(axis=0).argmax() for idx in by_recording.values()])

    text, summary = [], {}
    for level, y, p in (("Window level", labels, window_pred),
                        ("Recording level (mean window probabilities)", rec_labels, rec_pred)):
        text.append(level)
        text.append(classification_report(y, p, labels=range(7), target_names=CLASS_NAMES, digits=2, zero_division=0))
        summary[level.split()[0].lower()] = {
            "examples": int(len(y)),
            "accuracy": round(float(accuracy_score(y, p)), 4),
            "macro_f1": round(float(f1_score(y, p, average="macro", zero_division=0)), 4),
        }
    return "\n".join(text), summary


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--root", type=Path, default=REPO, help="repository root with selected/ and models/")
    parser.add_argument("--yamnet-dir", type=Path, default=None, help="YAMNet v1 SavedModel folder")
    parser.add_argument("--out", type=Path, default=REPO / "evaluation/results")
    args = parser.parse_args()
    root = args.root.resolve()
    yamnet_dir = args.yamnet_dir or root / "backend/.model-cache/yamnet-v1"

    sys.path.insert(0, str(root / "backend"))
    from app.services.audio_preprocessing import decode_audio

    rows = load_windows(root)
    split_rows = {s: [r for r in rows if r["split"] == s] for s in ("val", "test")}
    split_windows = {s: window_audio(r, root, decode_audio) for s, r in split_rows.items()}
    train_windows = window_audio([r for r in rows if r["split"] == "train"], root, decode_audio)

    models = {
        "yamnet_v1": {s: yamnet_probabilities(w, root, yamnet_dir) for s, w in split_windows.items()},
        "cnn_v1": cnn_probabilities(split_windows, train_windows, root),
    }

    args.out.mkdir(parents=True, exist_ok=True)
    summary = {}
    for name, probabilities in models.items():
        text = []
        for split, title in (("val", "Validation set"), ("test", "Test set")):
            split_text, summary[f"{name}_{split}"] = report(split_rows[split], probabilities[split])
            text.append(f"{DISPLAY_NAMES[name]} - {title}\n\n{split_text}")
        (args.out / f"{name}_classification_report.txt").write_text("\n".join(text), encoding="utf-8")
        print("\n".join(text))
    (args.out / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
