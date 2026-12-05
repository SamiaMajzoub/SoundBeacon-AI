"""SoundBeacon AI — Model Training, Hyperparameter Optimization & Test Evaluation.

Runs on the verified feature export produced by `SoundBeacon_Preprocessing_Reviewed.ipynb`.
Trains and tunes:
  1. Frozen YAMNet embeddings + MLP classifier head
  2. Scratch 2D CNN on normalized log-Mel spectrograms (with training-only SpecAugment)

Both branches use `sample_weight` only during training, tune hyperparameters on the
validation split (`split == "val"`), and evaluate once on the held-out test split
(`split == "test"`) aggregated to the recording level (`relative_path`).

Usage:
  python soundbeacon_optimize.py --run-dir ~/SoundBeacon_Preprocessed/soundbeacon-REPLACE_ME
  python soundbeacon_optimize.py --branch yamnet
  python soundbeacon_optimize.py --branch cnn --epochs 40 --export-tflite
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import sys
from typing import Any

import numpy as np
import pandas as pd
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score


CLASSES = [
    "siren",
    "fire_alarm",
    "glass_breaking",
    "baby_crying",
    "door_knock",
    "doorbell",
    "background",
]


def find_latest_run_dir(output_root: Path) -> Path:
    """Find the newest completed preprocessing run directory under output_root."""
    if not output_root.is_dir():
        raise FileNotFoundError(f"Output root not found: {output_root}")
    candidates = [
        p
        for p in output_root.iterdir()
        if p.is_dir() and p.name.startswith("soundbeacon-") and (p / "preprocessing_report.json").is_file()
    ]
    if not candidates:
        raise FileNotFoundError(
            f"No completed soundbeacon-* run with preprocessing_report.json found in {output_root}"
        )
    return max(candidates, key=lambda p: p.stat().st_mtime)


def load_dataset(run_dir: Path) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Load preprocessing report and window manifest."""
    report_path = run_dir / "preprocessing_report.json"
    manifest_path = run_dir / "windows_manifest.csv"
    if not report_path.is_file() or not manifest_path.is_file():
        raise FileNotFoundError(f"Missing report or manifest in {run_dir}")

    report = json.loads(report_path.read_text(encoding="utf-8"))
    manifest = pd.read_csv(manifest_path)

    required = {"split", "feature_row", "label_id", "label", "sample_weight", "relative_path"}
    missing = required - set(manifest.columns)
    if missing:
        raise ValueError(f"windows_manifest.csv is missing required columns: {sorted(missing)}")

    return manifest, report


def aggregate_recording_predictions(
    df_split: pd.DataFrame, window_probs: np.ndarray
) -> tuple[np.ndarray, np.ndarray, list[str]]:
    """Average window-level class probabilities to the recording level (relative_path)."""
    prob_df = pd.DataFrame(window_probs, index=df_split.index)
    prob_df["relative_path"] = df_split["relative_path"].values
    prob_df["label_id"] = df_split["label_id"].values

    grouped_probs = prob_df.groupby("relative_path", sort=True)[list(range(len(CLASSES)))].mean()
    grouped_labels = prob_df.groupby("relative_path", sort=True)["label_id"].first()

    y_true = grouped_labels.to_numpy(dtype=np.int64)
    y_pred = grouped_probs.to_numpy().argmax(axis=1)
    return y_true, y_pred, list(grouped_probs.index)


def compute_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, Any]:
    """Compute macro F1, accuracy, and per-class recall with focus on safety classes."""
    macro_f1 = float(f1_score(y_true, y_pred, average="macro", zero_division=0))
    acc = float(accuracy_score(y_true, y_pred))
    report_dict = classification_report(
        y_true,
        y_pred,
        labels=list(range(len(CLASSES))),
        target_names=CLASSES,
        output_dict=True,
        zero_division=0,
    )
    return {
        "macro_f1": round(macro_f1, 4),
        "accuracy": round(acc, 4),
        "fire_alarm_recall": round(float(report_dict["fire_alarm"]["recall"]), 4),
        "siren_recall": round(float(report_dict["siren"]["recall"]), 4),
        "per_class": report_dict,
        "confusion_matrix": confusion_matrix(y_true, y_pred, labels=list(range(len(CLASSES)))).tolist(),
    }


def build_yamnet_mlp(
    tf: Any,
    input_dim: int,
    num_classes: int,
    hidden_units: int,
    dropout: float,
    l2_reg: float,
    learning_rate: float,
) -> Any:
    """Build a lightweight MLP classifier head for frozen YAMNet embeddings."""
    reg = tf.keras.regularizers.l2(l2_reg) if l2_reg > 0 else None
    inputs = tf.keras.Input(shape=(input_dim,), name="yamnet_embedding")
    x = tf.keras.layers.LayerNormalization()(inputs)
    x = tf.keras.layers.Dense(hidden_units, activation="relu", kernel_regularizer=reg)(x)
    x = tf.keras.layers.Dropout(dropout)(x)
    x = tf.keras.layers.Dense(max(32, hidden_units // 2), activation="relu", kernel_regularizer=reg)(x)
    x = tf.keras.layers.Dropout(dropout * 0.5)(x)
    outputs = tf.keras.layers.Dense(num_classes, activation="softmax", name="class_probs")(x)

    model = tf.keras.Model(inputs=inputs, outputs=outputs, name="yamnet_mlp_head")
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=learning_rate),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
        weighted_metrics=["accuracy"],
    )
    return model


def spec_augment_batch(
    x_batch: np.ndarray,
    freq_mask_max: int = 8,
    time_mask_max: int = 24,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """Apply lightweight SpecAugment (frequency & time masking) to a training batch."""
    if rng is None:
        rng = np.random.default_rng()
    aug = x_batch.copy()
    batch_size, n_mels, n_frames, _ = aug.shape
    for i in range(batch_size):
        f_width = int(rng.integers(0, freq_mask_max + 1))
        if f_width > 0:
            f0 = int(rng.integers(0, max(1, n_mels - f_width)))
            aug[i, f0 : f0 + f_width, :, :] = 0.0
        t_width = int(rng.integers(0, time_mask_max + 1))
        if t_width > 0:
            t0 = int(rng.integers(0, max(1, n_frames - t_width)))
            aug[i, :, t0 : t0 + t_width, :] = 0.0
    return aug


def make_cnn_train_dataset(
    tf: Any,
    x_train: np.ndarray,
    y_train: np.ndarray,
    w_train: np.ndarray,
    batch_size: int,
    use_spec_augment: bool,
    seed: int = 42,
) -> Any:
    """Create a shuffled tf.data.Dataset with optional training-only SpecAugment."""
    rng = np.random.default_rng(seed)

    def generator():
        indices = np.arange(len(x_train))
        while True:
            rng.shuffle(indices)
            for start in range(0, len(indices), batch_size):
                idx = indices[start : start + batch_size]
                xb = np.array(x_train[idx], dtype=np.float32)
                if use_spec_augment:
                    xb = spec_augment_batch(xb, rng=rng)
                yield xb, y_train[idx], w_train[idx]

    output_signature = (
        tf.TensorSpec(shape=(None, *x_train.shape[1:]), dtype=tf.float32),
        tf.TensorSpec(shape=(None,), dtype=tf.int64),
        tf.TensorSpec(shape=(None,), dtype=tf.float32),
    )
    return tf.data.Dataset.from_generator(generator, output_signature=output_signature)


def build_scratch_cnn(
    tf: Any,
    input_shape: tuple[int, int, int],
    num_classes: int,
    base_filters: int,
    dropout: float,
    learning_rate: float,
) -> Any:
    """Build a compact 2D CNN for normalized log-Mel spectrograms."""
    inputs = tf.keras.Input(shape=input_shape, name="logmel_spectrogram")
    x = inputs
    for mult in (1, 2, 4):
        filters = base_filters * mult
        x = tf.keras.layers.Conv2D(filters, (3, 3), padding="same", use_bias=False)(x)
        x = tf.keras.layers.BatchNormalization()(x)
        x = tf.keras.layers.Activation("relu")(x)
        x = tf.keras.layers.MaxPooling2D((2, 2))(x)
        x = tf.keras.layers.Dropout(dropout * 0.5)(x)

    x = tf.keras.layers.GlobalAveragePooling2D()(x)
    x = tf.keras.layers.Dense(base_filters * 2, activation="relu")(x)
    x = tf.keras.layers.Dropout(dropout)(x)
    outputs = tf.keras.layers.Dense(num_classes, activation="softmax", name="class_probs")(x)

    model = tf.keras.Model(inputs=inputs, outputs=outputs, name="soundbeacon_scratch_cnn")
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=learning_rate),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
        weighted_metrics=["accuracy"],
    )
    return model


def export_tflite(tf: Any, model: Any, out_path: Path) -> None:
    """Export a Keras model to dynamically quantized TFLite format for mobile/edge."""
    converter = tf.lite.TFLiteConverter.from_keras_model(model)
    converter.optimizations = [tf.lite.Optimize.DEFAULT]
    tflite_bytes = converter.convert()
    out_path.write_bytes(tflite_bytes)


def optimize_yamnet(
    tf: Any,
    run_dir: Path,
    manifest: pd.DataFrame,
    epochs: int,
    batch_size: int,
    out_dir: Path,
    do_tflite: bool,
) -> dict[str, Any]:
    """Tune hyperparameters for the frozen YAMNet MLP head on validation."""
    emb_path = run_dir / "yamnet_window_embeddings.npy"
    if not emb_path.is_file():
        raise FileNotFoundError(f"YAMNet embeddings not found: {emb_path}")

    X = np.load(emb_path, mmap_mode="r", allow_pickle=False)
    train_df = manifest.loc[manifest["split"].eq("train")]
    val_df = manifest.loc[manifest["split"].eq("val")]
    test_df = manifest.loc[manifest["split"].eq("test")]

    X_train = np.array(X[train_df["feature_row"].to_numpy()], dtype=np.float32)
    y_train = train_df["label_id"].to_numpy(dtype=np.int64)
    w_train = train_df["sample_weight"].to_numpy(dtype=np.float32)

    X_val = np.array(X[val_df["feature_row"].to_numpy()], dtype=np.float32)
    y_val = val_df["label_id"].to_numpy(dtype=np.int64)

    X_test = np.array(X[test_df["feature_row"].to_numpy()], dtype=np.float32)

    search_space = [
        {"hidden_units": 128, "dropout": 0.3, "l2_reg": 1e-4, "learning_rate": 1e-3},
        {"hidden_units": 256, "dropout": 0.4, "l2_reg": 1e-4, "learning_rate": 1e-3},
        {"hidden_units": 256, "dropout": 0.5, "l2_reg": 5e-4, "learning_rate": 5e-4},
        {"hidden_units": 512, "dropout": 0.5, "l2_reg": 1e-3, "learning_rate": 5e-4},
    ]

    best_score = -1.0
    best_cfg: dict[str, Any] | None = None
    best_model: Any = None
    trials: list[dict[str, Any]] = []

    print("\n=== Tuning Frozen YAMNet MLP Head ===")
    for idx, cfg in enumerate(search_space, start=1):
        tf.keras.utils.set_random_seed(42 + idx)
        model = build_yamnet_mlp(tf, X_train.shape[1], len(CLASSES), **cfg)
        callbacks = [
            tf.keras.callbacks.EarlyStopping(
                monitor="val_loss", patience=8, restore_best_weights=True
            ),
            tf.keras.callbacks.ReduceLROnPlateau(
                monitor="val_loss", factor=0.5, patience=4, min_lr=1e-5
            ),
        ]
        model.fit(
            X_train,
            y_train,
            sample_weight=w_train,
            validation_data=(X_val, y_val),
            epochs=epochs,
            batch_size=batch_size,
            callbacks=callbacks,
            verbose=0,
        )
        val_probs = model.predict(X_val, batch_size=batch_size, verbose=0)
        y_val_rec, pred_val_rec, _ = aggregate_recording_predictions(val_df, val_probs)
        val_metrics = compute_metrics(y_val_rec, pred_val_rec)
        print(
            f"Trial {idx}/{len(search_space)} {cfg} -> "
            f"val_macro_f1={val_metrics['macro_f1']:.4f}, "
            f"fire_alarm_recall={val_metrics['fire_alarm_recall']:.4f}, "
            f"siren_recall={val_metrics['siren_recall']:.4f}"
        )
        trials.append({"config": cfg, "val_metrics": val_metrics})
        if val_metrics["macro_f1"] > best_score:
            best_score = val_metrics["macro_f1"]
            best_cfg = cfg
            best_model = model

    # Final single evaluation on untouched test split
    test_probs = best_model.predict(X_test, batch_size=batch_size, verbose=0)
    y_test_rec, pred_test_rec, _ = aggregate_recording_predictions(test_df, test_probs)
    test_metrics = compute_metrics(y_test_rec, pred_test_rec)
    print(f"\n[YAMNet Best Config] {best_cfg}")
    print(
        f"[YAMNet Test (Recording-Level)] macro_f1={test_metrics['macro_f1']:.4f}, "
        f"accuracy={test_metrics['accuracy']:.4f}, "
        f"fire_alarm_recall={test_metrics['fire_alarm_recall']:.4f}, "
        f"siren_recall={test_metrics['siren_recall']:.4f}"
    )

    model_path = out_dir / "yamnet_head_best.keras"
    best_model.save(model_path)
    result: dict[str, Any] = {
        "best_config": best_cfg,
        "val_macro_f1": best_score,
        "test_metrics": test_metrics,
        "trials": trials,
        "saved_model": str(model_path),
    }
    if do_tflite:
        tflite_path = out_dir / "yamnet_head_best_quant.tflite"
        export_tflite(tf, best_model, tflite_path)
        result["saved_tflite"] = str(tflite_path)
    return result


def optimize_cnn(
    tf: Any,
    run_dir: Path,
    manifest: pd.DataFrame,
    epochs: int,
    batch_size: int,
    out_dir: Path,
    do_tflite: bool,
) -> dict[str, Any]:
    """Tune hyperparameters for the scratch 2D CNN on validation."""
    cnn_path = run_dir / "cnn_logmel.npy"
    if not cnn_path.is_file():
        raise FileNotFoundError(f"CNN log-Mel array not found: {cnn_path}")

    X = np.load(cnn_path, mmap_mode="r", allow_pickle=False)
    train_df = manifest.loc[manifest["split"].eq("train")]
    val_df = manifest.loc[manifest["split"].eq("val")]
    test_df = manifest.loc[manifest["split"].eq("test")]

    X_train = np.array(X[train_df["feature_row"].to_numpy()], dtype=np.float32)[..., None]
    y_train = train_df["label_id"].to_numpy(dtype=np.int64)
    w_train = train_df["sample_weight"].to_numpy(dtype=np.float32)

    X_val = np.array(X[val_df["feature_row"].to_numpy()], dtype=np.float32)[..., None]
    y_val = val_df["label_id"].to_numpy(dtype=np.int64)

    X_test = np.array(X[test_df["feature_row"].to_numpy()], dtype=np.float32)[..., None]

    search_space = [
        {"base_filters": 16, "dropout": 0.3, "learning_rate": 1e-3, "spec_augment": False},
        {"base_filters": 24, "dropout": 0.35, "learning_rate": 1e-3, "spec_augment": True},
        {"base_filters": 32, "dropout": 0.4, "learning_rate": 7e-4, "spec_augment": True},
    ]

    steps_per_epoch = max(1, int(np.ceil(len(X_train) / batch_size)))
    best_score = -1.0
    best_cfg: dict[str, Any] | None = None
    best_model: Any = None
    trials: list[dict[str, Any]] = []

    print("\n=== Tuning Scratch 2D CNN ===")
    for idx, cfg in enumerate(search_space, start=1):
        tf.keras.utils.set_random_seed(100 + idx)
        model = build_scratch_cnn(
            tf,
            input_shape=X_train.shape[1:],
            num_classes=len(CLASSES),
            base_filters=cfg["base_filters"],
            dropout=cfg["dropout"],
            learning_rate=cfg["learning_rate"],
        )
        train_ds = make_cnn_train_dataset(
            tf,
            X_train,
            y_train,
            w_train,
            batch_size=batch_size,
            use_spec_augment=cfg["spec_augment"],
            seed=100 + idx,
        )
        callbacks = [
            tf.keras.callbacks.EarlyStopping(
                monitor="val_loss", patience=8, restore_best_weights=True
            ),
            tf.keras.callbacks.ReduceLROnPlateau(
                monitor="val_loss", factor=0.5, patience=4, min_lr=1e-5
            ),
        ]
        model.fit(
            train_ds,
            steps_per_epoch=steps_per_epoch,
            validation_data=(X_val, y_val),
            epochs=epochs,
            callbacks=callbacks,
            verbose=0,
        )
        val_probs = model.predict(X_val, batch_size=batch_size, verbose=0)
        y_val_rec, pred_val_rec, _ = aggregate_recording_predictions(val_df, val_probs)
        val_metrics = compute_metrics(y_val_rec, pred_val_rec)
        print(
            f"Trial {idx}/{len(search_space)} {cfg} -> "
            f"val_macro_f1={val_metrics['macro_f1']:.4f}, "
            f"fire_alarm_recall={val_metrics['fire_alarm_recall']:.4f}, "
            f"siren_recall={val_metrics['siren_recall']:.4f}"
        )
        trials.append({"config": cfg, "val_metrics": val_metrics})
        if val_metrics["macro_f1"] > best_score:
            best_score = val_metrics["macro_f1"]
            best_cfg = cfg
            best_model = model

    # Final single evaluation on untouched test split
    test_probs = best_model.predict(X_test, batch_size=batch_size, verbose=0)
    y_test_rec, pred_test_rec, _ = aggregate_recording_predictions(test_df, test_probs)
    test_metrics = compute_metrics(y_test_rec, pred_test_rec)
    print(f"\n[CNN Best Config] {best_cfg}")
    print(
        f"[CNN Test (Recording-Level)] macro_f1={test_metrics['macro_f1']:.4f}, "
        f"accuracy={test_metrics['accuracy']:.4f}, "
        f"fire_alarm_recall={test_metrics['fire_alarm_recall']:.4f}, "
        f"siren_recall={test_metrics['siren_recall']:.4f}"
    )

    model_path = out_dir / "scratch_cnn_best.keras"
    best_model.save(model_path)
    result: dict[str, Any] = {
        "best_config": best_cfg,
        "val_macro_f1": best_score,
        "test_metrics": test_metrics,
        "trials": trials,
        "saved_model": str(model_path),
    }
    if do_tflite:
        tflite_path = out_dir / "scratch_cnn_best_quant.tflite"
        export_tflite(tf, best_model, tflite_path)
        result["saved_tflite"] = str(tflite_path)
    return result


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Train, tune, and evaluate SoundBeacon AI models."
    )
    parser.add_argument(
        "--run-dir",
        type=Path,
        default=None,
        help="Path to a completed soundbeacon-* directory (defaults to newest in ~/SoundBeacon_Preprocessed).",
    )
    parser.add_argument(
        "--branch",
        choices=["both", "yamnet", "cnn"],
        default="both",
        help="Which model branch to optimize.",
    )
    parser.add_argument("--epochs", type=int, default=50, help="Max epochs per trial.")
    parser.add_argument("--batch-size", type=int, default=32, help="Training batch size.")
    parser.add_argument(
        "--export-tflite",
        action="store_true",
        help="Also export a quantized .tflite model for mobile/edge deployment.",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    output_root = Path(
        os.getenv("SOUNDBEACON_OUTPUT", str(Path.home() / "SoundBeacon_Preprocessed"))
    ).expanduser().resolve()
    run_dir = args.run_dir.expanduser().resolve() if args.run_dir else find_latest_run_dir(output_root)
    print(f"Using preprocessed run directory: {run_dir}")

    manifest, report = load_dataset(run_dir)
    out_dir = run_dir / "optimization_results"
    out_dir.mkdir(parents=True, exist_ok=True)

    import tensorflow as tf  # Imported here so --help works without TF loaded

    summary: dict[str, Any] = {"run_dir": str(run_dir), "branches": {}}

    if args.branch in ("both", "yamnet"):
        if report.get("yamnet", {}).get("status") != "completed":
            print("Skipping YAMNet branch (status is not 'completed' in preprocessing_report.json).")
        else:
            summary["branches"]["yamnet"] = optimize_yamnet(
                tf, run_dir, manifest, args.epochs, args.batch_size, out_dir, args.export_tflite
            )

    if args.branch in ("both", "cnn"):
        if report.get("cnn", {}).get("status") != "completed":
            print("Skipping CNN branch (status is not 'completed' in preprocessing_report.json).")
        else:
            summary["branches"]["cnn"] = optimize_cnn(
                tf, run_dir, manifest, args.epochs, args.batch_size, out_dir, args.export_tflite
            )

    summary_path = out_dir / "optimization_summary.json"
    summary_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"\nSaved optimization summary and best model(s) to: {out_dir}")
    return 0


if __name__ == "__main__":
    sys.exit(main())