"""SoundBeacon AI — Frame-Level YAMNet Pooling Experiment.

Tests four ways of pooling `yamnet_frame_embeddings.npy` (6 frames per 3s window)
to see if preserving brief impulses improves short-sound classes like
`glass_breaking` and `door_knock`:
  1. mean_all       : Uniform mean over all 6 frames (baseline)
  2. valid_mean     : Mean only over frames with valid_audio_samples > 0
  3. mean_plus_max  : Concatenation of valid mean + valid max (2048-D)
  4. attention_pool : Learned masked attention over the 6 frames

Usage:
  python soundbeacon_yamnet_pooling.py --export-tflite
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
from sklearn.metrics import accuracy_score, classification_report, f1_score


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
    candidates = [
        p
        for p in output_root.iterdir()
        if p.is_dir() and p.name.startswith("soundbeacon-") and (p / "preprocessing_report.json").is_file()
    ]
    if not candidates:
        raise FileNotFoundError(f"No completed soundbeacon-* run found in {output_root}")
    return max(candidates, key=lambda p: p.stat().st_mtime)


def aggregate_recording_predictions(
    df_split: pd.DataFrame, window_probs: np.ndarray
) -> tuple[np.ndarray, np.ndarray]:
    prob_df = pd.DataFrame(window_probs, index=df_split.index)
    prob_df["relative_path"] = df_split["relative_path"].values
    prob_df["label_id"] = df_split["label_id"].values
    grouped_probs = prob_df.groupby("relative_path", sort=True)[list(range(len(CLASSES)))].mean()
    grouped_labels = prob_df.groupby("relative_path", sort=True)["label_id"].first()
    return grouped_labels.to_numpy(dtype=np.int64), grouped_probs.to_numpy().argmax(axis=1)


def compute_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, Any]:
    rep = classification_report(
        y_true,
        y_pred,
        labels=list(range(len(CLASSES))),
        target_names=CLASSES,
        output_dict=True,
        zero_division=0,
    )
    return {
        "macro_f1": round(float(f1_score(y_true, y_pred, average="macro", zero_division=0)), 4),
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "glass_breaking_recall": round(float(rep["glass_breaking"]["recall"]), 4),
        "door_knock_recall": round(float(rep["door_knock"]["recall"]), 4),
        "fire_alarm_recall": round(float(rep["fire_alarm"]["recall"]), 4),
        "siren_recall": round(float(rep["siren"]["recall"]), 4),
        "per_class": rep,
    }


def compute_masked_pools(
    frames_3d: np.ndarray, valid_mask: np.ndarray, mode: str
) -> np.ndarray:
    """Pool (N, T, D) frame embeddings using a boolean valid-frame mask (N, T)."""
    if mode == "mean_all":
        return frames_3d.mean(axis=1).astype(np.float32)

    mask_f = valid_mask[..., None].astype(np.float32)
    # Fallback to frame 0 if a window somehow had 0 valid frames
    counts = np.maximum(mask_f.sum(axis=1), 1.0)
    valid_mean = (frames_3d * mask_f).sum(axis=1) / counts
    if mode == "valid_mean":
        return valid_mean.astype(np.float32)

    if mode == "mean_plus_max":
        masked_for_max = np.where(valid_mask[..., None], frames_3d, -1e9)
        valid_max = masked_for_max.max(axis=1)
        return np.concatenate([valid_mean, valid_max], axis=-1).astype(np.float32)

    raise ValueError(f"Unknown static pool mode: {mode}")


def build_mlp_head(
    tf: Any,
    input_dim: int,
    hidden_units: int = 512,
    dropout: float = 0.5,
    l2_reg: float = 1e-3,
    learning_rate: float = 5e-4,
) -> Any:
    reg = tf.keras.regularizers.l2(l2_reg)
    inputs = tf.keras.Input(shape=(input_dim,), name="pooled_yamnet")
    x = tf.keras.layers.LayerNormalization()(inputs)
    x = tf.keras.layers.Dense(hidden_units, activation="relu", kernel_regularizer=reg)(x)
    x = tf.keras.layers.Dropout(dropout)(x)
    x = tf.keras.layers.Dense(hidden_units // 2, activation="relu", kernel_regularizer=reg)(x)
    x = tf.keras.layers.Dropout(dropout * 0.5)(x)
    outputs = tf.keras.layers.Dense(len(CLASSES), activation="softmax", name="class_probs")(x)
    model = tf.keras.Model(inputs=inputs, outputs=outputs)
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=learning_rate),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
        weighted_metrics=["accuracy"],
    )
    return model


def build_attention_model(
    tf: Any,
    n_frames: int,
    emb_dim: int,
    hidden_units: int = 512,
    dropout: float = 0.5,
    l2_reg: float = 1e-3,
    learning_rate: float = 5e-4,
) -> Any:
    """Masked attention pooling over (n_frames, emb_dim) followed by MLP head."""
    reg = tf.keras.regularizers.l2(l2_reg)
    frame_in = tf.keras.Input(shape=(n_frames, emb_dim), name="yamnet_frames")
    mask_in = tf.keras.Input(shape=(n_frames,), dtype="float32", name="valid_mask")

    x = tf.keras.layers.LayerNormalization()(frame_in)
    # Score each frame -> (batch, n_frames, 1)
    scores = tf.keras.layers.Dense(64, activation="tanh")(x)
    scores = tf.keras.layers.Dense(1)(scores)
    scores = tf.keras.layers.Reshape((n_frames,))(scores)

    # Mask padded frames with large negative score before softmax
    neg_inf = tf.keras.layers.Lambda(lambda m: (1.0 - m) * -1e9)(mask_in)
    masked_scores = tf.keras.layers.Add()([scores, neg_inf])
    weights = tf.keras.layers.Softmax(axis=-1)(masked_scores)
    weights_exp = tf.keras.layers.Reshape((n_frames, 1))(weights)

    pooled = tf.keras.layers.Multiply()([x, weights_exp])
    pooled = tf.keras.layers.Lambda(lambda t: tf.reduce_sum(t, axis=1))(pooled)

    h = tf.keras.layers.Dense(hidden_units, activation="relu", kernel_regularizer=reg)(pooled)
    h = tf.keras.layers.Dropout(dropout)(h)
    h = tf.keras.layers.Dense(hidden_units // 2, activation="relu", kernel_regularizer=reg)(h)
    h = tf.keras.layers.Dropout(dropout * 0.5)(h)
    outputs = tf.keras.layers.Dense(len(CLASSES), activation="softmax", name="class_probs")(h)

    model = tf.keras.Model(inputs=[frame_in, mask_in], outputs=outputs, name="yamnet_attention_pool")
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=learning_rate),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
        weighted_metrics=["accuracy"],
    )
    return model


def export_tflite(tf: Any, model: Any, out_path: Path) -> None:
    converter = tf.lite.TFLiteConverter.from_keras_model(model)
    converter.optimizations = [tf.lite.Optimize.DEFAULT]
    out_path.write_bytes(converter.convert())


def main() -> int:
    parser = argparse.ArgumentParser(description="Compare frame-level YAMNet pooling methods.")
    parser.add_argument("--run-dir", type=Path, default=None)
    parser.add_argument("--epochs", type=int, default=60)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--export-tflite", action="store_true")
    args = parser.parse_args()

    output_root = Path(
        os.getenv("SOUNDBEACON_OUTPUT", str(Path.home() / "SoundBeacon_Preprocessed"))
    ).expanduser().resolve()
    run_dir = args.run_dir.expanduser().resolve() if args.run_dir else find_latest_run_dir(output_root)
    print(f"Using run directory: {run_dir}")

    windows = pd.read_csv(run_dir / "windows_manifest.csv")
    frame_manifest = pd.read_csv(run_dir / "yamnet_frames_manifest.csv")
    frames_flat = np.load(run_dir / "yamnet_frame_embeddings.npy", mmap_mode="r", allow_pickle=False)

    n_windows = len(windows)
    n_frames = len(frames_flat) // n_windows
    emb_dim = frames_flat.shape[1]

    frames_3d = np.array(frames_flat, dtype=np.float32).reshape(n_windows, n_frames, emb_dim)
    valid_mask = (
        frame_manifest["valid_audio_samples"].to_numpy().reshape(n_windows, n_frames) > 0
    )

    train_df = windows.loc[windows["split"].eq("train")]
    val_df = windows.loc[windows["split"].eq("val")]
    test_df = windows.loc[windows["split"].eq("test")]

    tr_idx = train_df["feature_row"].to_numpy()
    va_idx = val_df["feature_row"].to_numpy()
    te_idx = test_df["feature_row"].to_numpy()

    y_train = train_df["label_id"].to_numpy(dtype=np.int64)
    w_train = train_df["sample_weight"].to_numpy(dtype=np.float32)
    y_val = val_df["label_id"].to_numpy(dtype=np.int64)

    import tensorflow as tf

    strategies = ["mean_all", "valid_mean", "mean_plus_max", "attention_pool"]
    best_name = None
    best_val_f1 = -1.0
    best_model = None
    best_test_inputs = None
    results: dict[str, Any] = {}

    print("\n=== Comparing Frame-Level YAMNet Pooling Strategies ===")
    for idx, name in enumerate(strategies, start=1):
        tf.keras.utils.set_random_seed(42 + idx)
        callbacks = [
            tf.keras.callbacks.EarlyStopping(
                monitor="val_loss", patience=8, restore_best_weights=True
            ),
            tf.keras.callbacks.ReduceLROnPlateau(
                monitor="val_loss", factor=0.5, patience=4, min_lr=1e-5
            ),
        ]

        if name == "attention_pool":
            m_train = valid_mask[tr_idx].astype(np.float32)
            m_val = valid_mask[va_idx].astype(np.float32)
            m_test = valid_mask[te_idx].astype(np.float32)
            x_tr = [frames_3d[tr_idx], m_train]
            x_va = [frames_3d[va_idx], m_val]
            x_te = [frames_3d[te_idx], m_test]
            model = build_attention_model(tf, n_frames, emb_dim)
        else:
            pooled = compute_masked_pools(frames_3d, valid_mask, name)
            x_tr = pooled[tr_idx]
            x_va = pooled[va_idx]
            x_te = pooled[te_idx]
            model = build_mlp_head(tf, pooled.shape[1])

        model.fit(
            x_tr,
            y_train,
            sample_weight=w_train,
            validation_data=(x_va, y_val),
            epochs=args.epochs,
            batch_size=args.batch_size,
            callbacks=callbacks,
            verbose=0,
        )

        val_probs = model.predict(x_va, batch_size=args.batch_size, verbose=0)
        y_val_rec, pred_val_rec = aggregate_recording_predictions(val_df, val_probs)
        val_metrics = compute_metrics(y_val_rec, pred_val_rec)
        results[name] = {"val_metrics": val_metrics}

        print(
            f"{name:14s} -> val_macro_f1={val_metrics['macro_f1']:.4f} | "
            f"glass={val_metrics['glass_breaking_recall']:.4f} | "
            f"knock={val_metrics['door_knock_recall']:.4f} | "
            f"fire={val_metrics['fire_alarm_recall']:.4f} | "
            f"siren={val_metrics['siren_recall']:.4f}"
        )

        if val_metrics["macro_f1"] > best_val_f1:
            best_val_f1 = val_metrics["macro_f1"]
            best_name = name
            best_model = model
            best_test_inputs = x_te

    # Evaluate the single best pooling strategy on untouched test set
    test_probs = best_model.predict(best_test_inputs, batch_size=args.batch_size, verbose=0)
    y_test_rec, pred_test_rec = aggregate_recording_predictions(test_df, test_probs)
    test_metrics = compute_metrics(y_test_rec, pred_test_rec)

    print(f"\n[Winner on Validation] {best_name} (val_macro_f1={best_val_f1:.4f})")
    print(
        f"[Test (Recording-Level)] macro_f1={test_metrics['macro_f1']:.4f}, "
        f"accuracy={test_metrics['accuracy']:.4f} | "
        f"glass={test_metrics['glass_breaking_recall']:.4f}, "
        f"knock={test_metrics['door_knock_recall']:.4f}, "
        f"fire={test_metrics['fire_alarm_recall']:.4f}, "
        f"siren={test_metrics['siren_recall']:.4f}"
    )

    out_dir = run_dir / "optimization_results"
    out_dir.mkdir(parents=True, exist_ok=True)
    model_path = out_dir / f"yamnet_frame_{best_name}_best.keras"
    best_model.save(model_path)

    summary = {
        "winner": best_name,
        "val_macro_f1": best_val_f1,
        "test_metrics": test_metrics,
        "all_val_results": results,
        "saved_model": str(model_path),
    }
    if args.export_tflite:
        tflite_path = out_dir / f"yamnet_frame_{best_name}_best_quant.tflite"
        export_tflite(tf, best_model, tflite_path)
        summary["saved_tflite"] = str(tflite_path)

    (out_dir / "frame_pooling_summary.json").write_text(
        json.dumps(summary, indent=2), encoding="utf-8"
    )
    print(f"Saved frame-pooling results to: {out_dir}")
    return 0


if __name__ == "__main__":
    sys.exit(main())