# Evaluation

Per-class evaluation of the trained models: precision, recall, F1-score and support for each of the
seven classes, on the same validation and test windows for every model.

- `evaluate_models.py` runs YAMNet v1 (`models/yamnet`) and CNN v1 (`models/cnn`) on the validation
  and test windows in `models/cnn/cnn_inputs/windows_manifest.csv`.
- `results/` has the classification reports and a short `summary.json` (accuracy and macro F1).
- `SoundBeacon_Per_Class_Evaluation.pdf` explains the metrics, how we compared the models and why we
  chose YAMNet v1. It also includes the baseline CNN from `scratch_cnn.ipynb` (validation only).

Two levels are reported:

- **Window level:** every 3-second window is classified on its own.
- **Recording level:** the predicted probabilities of all windows of a recording are averaged and the
  top class is taken, so each recording gets one prediction.

## Results (macro F1-score)

| Model | Validation, window | Validation, recording | Test, window | Test, recording |
|---|---:|---:|---:|---:|
| YAMNet v1 | 0.77 | 0.85 | 0.74 | 0.79 |
| Baseline CNN | 0.68 | 0.76 | not run | not run |
| CNN v1 | 0.49 | 0.57 | 0.51 | 0.52 |

## Run it

It uses the backend's audio decoding and the YAMNet SavedModel, so first set up the backend as in
`backend/README.md` (including step 5, which prepares `backend/.model-cache/yamnet-v1`). Then, from the
repository root with the backend environment active:

```bash
python evaluation/evaluate_models.py
```

It needs the audio in `selected/` and takes a few minutes on a CPU. The CNN v1 inputs (64 x 301
log-Mel spectrograms) are recomputed from the audio with the settings in
`models/cnn/cnn_inputs/preprocessing_config.json`, normalized per Mel band with the training split.
