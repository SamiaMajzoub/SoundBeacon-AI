"""SoundBeacon AI — GPU Fine-Tuning of Audio Spectrogram Transformer (AST).

Fine-tunes `MIT/ast-finetuned-audioset-10-10-0.4593` (pretrained on AudioSet)
end-to-end on your verified 16 kHz windows (`waveform_windows_16k.npy`) using
your NVIDIA GPU (mixed-precision fp16, SpecAugment, Mixup, and sample weights).

Includes training-only silence/near-silence `background` examples so the model
does not learn zero-padding as a shortcut for `glass_breaking` or `door_knock`.

Usage (inside .venv-gpu):
  python soundbeacon_gpu_ast.py
  python soundbeacon_gpu_ast.py --eval-only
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
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, Dataset
from transformers import ASTFeatureExtractor, ASTForAudioClassification


MODEL_ID = "MIT/ast-finetuned-audioset-10-10-0.4593"
CLASSES = [
    "siren",
    "fire_alarm",
    "glass_breaking",
    "baby_crying",
    "door_knock",
    "doorbell",
    "background",
]
BACKGROUND_ID = CLASSES.index("background")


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
        "per_class_recall": {c: round(float(rep[c]["recall"]), 4) for c in CLASSES},
    }


def compute_alert_rates(
    y_true_clip: np.ndarray,
    window_probs: np.ndarray,
    thresholds: tuple[float, ...] = (0.55, 0.60, 0.80),
) -> dict[str, dict[str, float]]:
    top_cls = window_probs.argmax(axis=1)
    top_conf = window_probs.max(axis=1)
    is_bg = y_true_clip == BACKGROUND_ID
    is_urgent = np.isin(
        y_true_clip,
        [CLASSES.index("siren"), CLASSES.index("fire_alarm"), CLASSES.index("glass_breaking")],
    )
    rates: dict[str, dict[str, float]] = {}
    for thr in thresholds:
        alerts = (top_cls != BACKGROUND_ID) & (top_conf >= thr)
        bg_false = float(alerts[is_bg].mean()) if is_bg.any() else 0.0
        urgent_caught = (
            float((alerts & (top_cls == y_true_clip))[is_urgent].mean()) if is_urgent.any() else 0.0
        )
        rates[f"{thr:.2f}"] = {
            "urgent_clips_caught": round(urgent_caught, 4),
            "background_false_alert_rate": round(bg_false, 4),
        }
    return rates


class ASTWindowDataset(Dataset):
    """Dataset of pre-extracted AST spectrograms (N, 1024, 128)."""

    def __init__(
        self,
        specs: np.ndarray,
        labels: np.ndarray,
        weights: np.ndarray,
        augment: bool = False,
        extra_specs: np.ndarray | None = None,
        extra_labels: np.ndarray | None = None,
        extra_weights: np.ndarray | None = None,
    ) -> None:
        self.specs = specs
        self.labels = labels
        self.weights = weights
        self.augment = augment
        self.extra_specs = extra_specs
        self.extra_labels = extra_labels
        self.extra_weights = extra_weights
        self.n_base = len(labels)
        self.n_extra = len(extra_labels) if extra_labels is not None else 0

    def __len__(self) -> int:
        return self.n_base + self.n_extra

    def __getitem__(self, idx: int) -> tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
        if idx < self.n_base:
            x = torch.from_numpy(np.array(self.specs[idx], dtype=np.float32))
            y = self.labels[idx]
            w = self.weights[idx]
        else:
            e_idx = idx - self.n_base
            x = torch.from_numpy(np.array(self.extra_specs[e_idx], dtype=np.float32))
            y = self.extra_labels[e_idx]
            w = self.extra_weights[e_idx]

        if self.augment and idx < self.n_base:
            if torch.rand(1).item() < 0.7:
                t_w = int(torch.randint(0, 64, (1,)).item())
                if t_w > 0:
                    t0 = int(torch.randint(0, 1024 - t_w, (1,)).item())
                    x[t0 : t0 + t_w, :] = 0.0
                f_w = int(torch.randint(0, 16, (1,)).item())
                if f_w > 0:
                    f0 = int(torch.randint(0, 128 - f_w, (1,)).item())
                    x[:, f0 : f0 + f_w] = 0.0
        return (
            x,
            torch.tensor(y, dtype=torch.long),
            torch.tensor(w, dtype=torch.float32),
        )


def build_silence_negatives(
    extractor: ASTFeatureExtractor, count: int = 48, seed: int = 42
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Create training-only digital silence and <-65 dBFS noise clips labeled background."""
    rng = np.random.default_rng(seed)
    clips = []
    for i in range(count):
        if i < count // 3:
            clips.append(np.zeros(48000, dtype=np.float32))
        else:
            amp = float(rng.uniform(1e-5, 5e-4))
            clips.append(rng.normal(0.0, amp, size=48000).astype(np.float32))
    specs = extractor(clips, sampling_rate=16000, return_tensors="np")["input_values"].astype(
        np.float16
    )
    labels = np.full(count, BACKGROUND_ID, dtype=np.int64)
    weights = np.ones(count, dtype=np.float32)
    return specs, labels, weights


def prepare_ast_spectrograms(run_dir: Path, extractor: ASTFeatureExtractor) -> np.ndarray:
    """Cache AST log-Mel spectrograms as float16 memmap so GPU training is fast."""
    cache_path = run_dir / "ast_inputs_fp16.npy"
    waves = np.load(run_dir / "waveform_windows_16k.npy", mmap_mode="r", allow_pickle=False)
    n_windows = len(waves)

    if cache_path.is_file():
        arr = np.load(cache_path, mmap_mode="r", allow_pickle=False)
        if arr.shape == (n_windows, 1024, 128):
            return arr

    print("Extracting AST spectrograms once (cached to ast_inputs_fp16.npy)...")
    arr = np.lib.format.open_memmap(
        cache_path, mode="w+", dtype=np.float16, shape=(n_windows, 1024, 128)
    )
    batch = 64
    for start in range(0, n_windows, batch):
        chunk = [np.asarray(w, dtype=np.float32) for w in waves[start : start + batch]]
        feats = extractor(chunk, sampling_rate=16000, return_tensors="np")["input_values"]
        arr[start : start + len(chunk)] = feats.astype(np.float16)
    arr.flush()
    return np.load(cache_path, mmap_mode="r", allow_pickle=False)


def load_ast_model(source: str | Path, **kwargs: Any) -> ASTForAudioClassification:
    """Load AST while disabling remote Hub kernel lookups that can fail mid-run."""
    try:
        return ASTForAudioClassification.from_pretrained(source, use_kernels=False, **kwargs)
    except TypeError:
        return ASTForAudioClassification.from_pretrained(source, **kwargs)


@torch.no_grad()
def predict_probs(
    model: nn.Module, loader: DataLoader, device: torch.device
) -> np.ndarray:
    model.eval()
    probs_list = []
    for xb, _, _ in loader:
        xb = xb.to(device, non_blocking=True)
        with torch.amp.autocast("cuda", enabled=device.type == "cuda"):
            logits = model(input_values=xb).logits
        probs_list.append(torch.softmax(logits.float(), dim=-1).cpu().numpy())
    return np.concatenate(probs_list, axis=0)


def main() -> int:
    parser = argparse.ArgumentParser(description="Fine-tune AST on SoundBeacon GPU.")
    parser.add_argument("--run-dir", type=Path, default=None)
    parser.add_argument("--epochs", type=int, default=14)
    parser.add_argument("--batch-size", type=int, default=8)
    parser.add_argument("--grad-accum", type=int, default=2)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument(
        "--eval-only",
        action="store_true",
        help="Skip training and evaluate the already-saved ast_finetuned_best checkpoint.",
    )
    args = parser.parse_args()

    torch.manual_seed(args.seed)
    np.random.seed(args.seed)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Using device: {device}" + (f" ({torch.cuda.get_device_name(0)})" if device.type == "cuda" else ""))

    output_root = Path(
        os.getenv("SOUNDBEACON_OUTPUT", str(Path.home() / "SoundBeacon_Preprocessed"))
    ).expanduser().resolve()
    run_dir = args.run_dir.expanduser().resolve() if args.run_dir else find_latest_run_dir(output_root)
    print(f"Using run directory: {run_dir}")

    out_dir = run_dir / "optimization_results"
    out_dir.mkdir(parents=True, exist_ok=True)
    best_ckpt = out_dir / "ast_finetuned_best"

    windows = pd.read_csv(run_dir / "windows_manifest.csv")
    extractor_source = best_ckpt if (args.eval_only and best_ckpt.is_dir()) else MODEL_ID
    extractor = ASTFeatureExtractor.from_pretrained(extractor_source)
    specs = prepare_ast_spectrograms(run_dir, extractor)

    train_df = windows.loc[windows["split"].eq("train")]
    val_df = windows.loc[windows["split"].eq("val")]
    test_df = windows.loc[windows["split"].eq("test")]

    tr_idx = train_df["feature_row"].to_numpy()
    va_idx = val_df["feature_row"].to_numpy()
    te_idx = test_df["feature_row"].to_numpy()

    y_train = train_df["label_id"].to_numpy(dtype=np.int64)
    w_train = train_df["sample_weight"].to_numpy(dtype=np.float32)
    y_val = val_df["label_id"].to_numpy(dtype=np.int64)
    y_test = test_df["label_id"].to_numpy(dtype=np.int64)

    val_ds = ASTWindowDataset(specs[va_idx], y_val, np.ones_like(y_val), augment=False)
    test_ds = ASTWindowDataset(specs[te_idx], y_test, np.ones_like(y_test), augment=False)
    val_loader = DataLoader(val_ds, batch_size=args.batch_size * 2, shuffle=False, pin_memory=True)
    test_loader = DataLoader(test_ds, batch_size=args.batch_size * 2, shuffle=False, pin_memory=True)

    best_val_clip_f1 = -1.0

    if not args.eval_only:
        sil_specs, sil_labels, sil_weights = build_silence_negatives(
            extractor, count=48, seed=args.seed
        )
        train_ds = ASTWindowDataset(
            specs[tr_idx],
            y_train,
            w_train,
            augment=True,
            extra_specs=sil_specs,
            extra_labels=sil_labels,
            extra_weights=sil_weights,
        )
        train_loader = DataLoader(train_ds, batch_size=args.batch_size, shuffle=True, pin_memory=True)

        model = load_ast_model(
            MODEL_ID,
            num_labels=len(CLASSES),
            ignore_mismatched_sizes=True,
        ).to(device)
        os.environ["HF_HUB_OFFLINE"] = "1"

        backbone_params = [p for n, p in model.named_parameters() if not n.startswith("classifier")]
        head_params = [p for n, p in model.named_parameters() if n.startswith("classifier")]
        optimizer = torch.optim.AdamW(
            [
                {"params": backbone_params, "lr": 2.5e-5, "weight_decay": 1e-2},
                {"params": head_params, "lr": 3e-4, "weight_decay": 1e-2},
            ]
        )
        total_steps = max(1, (len(train_loader) // args.grad_accum) * args.epochs)
        scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=total_steps, eta_min=1e-6)
        scaler = torch.amp.GradScaler("cuda", enabled=device.type == "cuda")

        print("\n=== Fine-Tuning Audio Spectrogram Transformer (AST + Silence Negatives) ===")
        for epoch in range(1, args.epochs + 1):
            model.train()
            optimizer.zero_grad(set_to_none=True)
            running_loss = 0.0

            for step, (xb, yb, wb) in enumerate(train_loader, start=1):
                xb = xb.to(device, non_blocking=True)
                yb = yb.to(device, non_blocking=True)
                wb = wb.to(device, non_blocking=True)

                y_oh = torch.full((len(yb), len(CLASSES)), 0.05 / len(CLASSES), device=device)
                y_oh.scatter_(1, yb.unsqueeze(1), 1.0 - 0.05 + 0.05 / len(CLASSES))

                if len(xb) > 1 and np.random.random() < 0.5:
                    perm = torch.randperm(len(xb), device=device)
                    lam = float(np.random.beta(0.4, 0.4))
                    xb = lam * xb + (1.0 - lam) * xb[perm]
                    y_oh = lam * y_oh + (1.0 - lam) * y_oh[perm]
                    wb = lam * wb + (1.0 - lam) * wb[perm]

                with torch.amp.autocast("cuda", enabled=device.type == "cuda"):
                    logits = model(input_values=xb).logits
                    log_probs = torch.log_softmax(logits, dim=-1)
                    per_sample_loss = -(y_oh * log_probs).sum(dim=-1)
                    loss = (per_sample_loss * wb).mean() / args.grad_accum

                scaler.scale(loss).backward()
                running_loss += float(loss.item()) * args.grad_accum

                if step % args.grad_accum == 0 or step == len(train_loader):
                    scaler.step(optimizer)
                    scaler.update()
                    optimizer.zero_grad(set_to_none=True)
                    scheduler.step()

            val_probs = predict_probs(model, val_loader, device)
            val_clip_f1 = float(f1_score(y_val, val_probs.argmax(axis=1), average="macro", zero_division=0))
            y_vr, p_vr = aggregate_recording_predictions(val_df, val_probs)
            val_rec_f1 = float(f1_score(y_vr, p_vr, average="macro", zero_division=0))

            print(
                f"Epoch {epoch:02d}/{args.epochs} | loss={running_loss / len(train_loader):.4f} | "
                f"val_clip_f1={val_clip_f1:.4f}, val_rec_f1={val_rec_f1:.4f}"
            )

            if val_clip_f1 > best_val_clip_f1:
                best_val_clip_f1 = val_clip_f1
                model.save_pretrained(best_ckpt)
                extractor.save_pretrained(best_ckpt)
    else:
        if not best_ckpt.is_dir():
            raise FileNotFoundError(f"Saved checkpoint not found: {best_ckpt}")
        os.environ["HF_HUB_OFFLINE"] = "1"

    best_model = load_ast_model(best_ckpt).to(device)
    val_probs = predict_probs(best_model, val_loader, device)
    best_val_clip_f1 = float(f1_score(y_val, val_probs.argmax(axis=1), average="macro", zero_division=0))

    test_probs = predict_probs(best_model, test_loader, device)
    np.save(out_dir / "ast_test_probs.npy", test_probs)

    # Sanity-check digital silence
    sil_x = torch.from_numpy(
        extractor(np.zeros(48000, dtype=np.float32), sampling_rate=16000, return_tensors="np")[
            "input_values"
        ]
    ).to(device)
    with torch.no_grad():
        sil_probs = torch.softmax(best_model(input_values=sil_x).logits.float(), dim=-1)[0].cpu().numpy()
    sil_top = CLASSES[int(sil_probs.argmax())]

    y_tr_rec, p_tr_rec = aggregate_recording_predictions(test_df, test_probs)
    rec_metrics = compute_metrics(y_tr_rec, p_tr_rec)
    clip_metrics = compute_metrics(y_test, test_probs.argmax(axis=1))
    alert_rates = compute_alert_rates(y_test, test_probs)

    summary = {
        "model_id": MODEL_ID,
        "best_val_clip_f1": round(best_val_clip_f1, 4),
        "silence_top_class": sil_top,
        "silence_background_prob": round(float(sil_probs[BACKGROUND_ID]), 4),
        "test_recording": rec_metrics,
        "test_clip": clip_metrics,
        "alert_rates": alert_rates,
        "saved_checkpoint": str(best_ckpt),
    }
    (out_dir / "ast_gpu_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")

    print(
        f"\n[AST Val] clip_f1={best_val_clip_f1:.4f}\n"
        f"[AST Test] rec_f1={rec_metrics['macro_f1']:.4f}, clip_f1={clip_metrics['macro_f1']:.4f} | "
        f"clip_acc={clip_metrics['accuracy']:.4f}\n"
        f"[Silence Check] top_class={sil_top} (background_prob={sil_probs[BACKGROUND_ID]:.4f})"
    )
    print(f"[Per-Class Clip Recall] {clip_metrics['per_class_recall']}")
    print(f"[Alert Rates] {alert_rates}")
    return 0


if __name__ == "__main__":
    sys.exit(main())