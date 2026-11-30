# SoundBeacon AI preprocessing changelog

*Samsung Innovation Campus | AI Capstone Project*

The reviewed notebook builds shared, source-aware features for the frozen YAMNet classifier head and scratch CNN. Samia's original notebook established the workflow of metadata inspection, grouped splitting, shared waveform windows and two feature branches. The [reviewed notebook](SoundBeacon_Preprocessing_Reviewed.ipynb) develops that workflow. The separate [EDA report](EDA_REPORT.md) documents the findings from the verified release.

## Earlier technical review

| Component | Original approach or issue | Reviewed change | Why it matters |
| --- | --- | --- | --- |
| Audio metadata merge | Both metadata and decoded diagnostics used RMS column name `rms_dbfs`. The merge added suffixes and the following lookup raised a `KeyError`. | Keep release metadata separate and use distinct decoded and window RMS fields. | Diagnostics can be matched with their recordings and windows. |
| Split assignment | Saved diagnostics showed 779 missing split values after an earlier cell had produced assignments. This was consistent with rerunning metadata loading out of order. The exact execution history is unknown. | Give `splits.csv` authority over assignments, reject missing or invalid split labels, and compare every window with its recording. | A group-count check cannot silently pass on missing values. |
| Group stratification | The original grouped related recordings and attempted class balance with a seeded seven-fold split. | Keep the strategy and stable label order. Seed the group ranks before stratification, reconcile source IDs and upstream folds, and verify class coverage. | Both models use a repeatable holdout with known originals kept together. [scikit-learn fix](https://github.com/scikit-learn/scikit-learn/pull/32540) |
| Audio preparation | The original flagged out-of-range peaks and cached waveforms across runs with a limited cache signature. | Verify file checksums, stage decoded audio per run, and clip only out-of-range resampled values. | Both branches get the same validated 16 kHz input. |
| Segmentation | The original used a three-second window and half-second overlap. | Preserve these settings, align a full tail window where feasible, and pad only short clips. Record valid sample counts and exact offsets. | Avoids unnecessary padding and makes remaining padding measurable. |
| CNN features | The original computed fixed-reference log-Mel features. | Preserve the log-Mel baseline. Fit per-band normalization on training features and save the statistics and normalized arrays. | Prevents held-out audio from affecting the fitted transformation. |
| Frozen YAMNet | The original extracted pretrained embeddings for later classification. | Keep YAMNet frozen, export frame and pooled window features, and verify frame-to-window alignment. | Both models use the same window manifest, and short event evidence can be investigated later. |
| Training weights | The original normalized the contribution of windows from the same recording. | Balance by class, original source, then recording and window. | A long clip or a source with many excerpts does not dominate by count alone. |

## Final presentation revision

- Added a workflow diagram, a branch comparison table and short explanations of audio representation, leakage, normalization, sample weighting and training-only augmentation.
- Organized the notebook into 27 focused code cells with the existing calculation order. Updated figure titles, class and collection labels, units, legends and colors. Added an observation and its implication after each major EDA section.
- Added the standalone EDA report. The README now points to the reviewed workflow and saved exports. The UTF-8 Git ignore file covers local credentials, notebook caches and generated arrays.
- Preserved the source assignments, label encoding, audio and feature parameters, training-only statistics, sample weights and export schemas. This revision changes plot presentation and cell boundaries.

## YAMNet compatibility fix

TensorFlow Hub 0.16.1 imported `pkg_resources`, which the base Anaconda installation's Setuptools 83.0.0 no longer ships. The later RuntimeError reported this same load failure after CNN export. The notebook now prefers the official local or cached SavedModel and opens it directly through TensorFlow. When Hub cannot import on a cold cache, the notebook retrieves the official version-1 archive and checks its SHA-256 before extraction. A requested YAMNet run still fails visibly if the model itself cannot be loaded. [Setuptools removal notice](https://setuptools.pypa.io/en/stable/deprecated/pkg_resources.html)

## Windows, Anaconda and Jupyter

Use a 64-bit Anaconda Prompt or Anaconda PowerShell Prompt. Create `soundbeacon-ml` only if it does not exist. Use Python 3.11 for the commands below. Install the core dependencies in the intended environment.

```powershell
conda create -n soundbeacon-ml python=3.11 pip
conda activate soundbeacon-ml
python -m pip install "numpy==1.26.4" "scipy==1.15.3" "pandas==2.2.3" "librosa==0.11.0" "soundfile==0.13.1" "soxr==0.5.0.post1" "matplotlib==3.10.3" "scikit-learn==1.6.1" "nbformat==5.10.4" "nbclient==0.10.2" "ipykernel==6.29.5" "jupyterlab>=4,<5"
python -m pip install "tensorflow==2.18.0"
python -m ipykernel install --user --name soundbeacon-ml --display-name "Python (soundbeacon-ml)"
```

The second install command enables YAMNet on native Windows CPU. Use the latest patch release of Python 3.11. The notebook can load the official YAMNet v1 SavedModel through TensorFlow itself. On the first run, it uses TensorFlow Hub if that optional package imports successfully. If Hub cannot import, it fetches the same official archive, verifies the files, and caches the model under `~/.cache/soundbeacon/yamnet-v1`. For offline use, set `SOUNDBEACON_YAMNET_MODEL` to an intact extracted copy of that official SavedModel. Set `SOUNDBEACON_RUN_YAMNET=0` for a deliberate CNN-only run. [TensorFlow installation](https://www.tensorflow.org/install/pip) · [YAMNet SavedModel tutorial](https://www.tensorflow.org/hub/tutorials/yamnet) · [TensorFlow SavedModel loader](https://www.tensorflow.org/api_docs/python/tf/saved_model/load)

TensorFlow Hub is optional. If you want to use its loader in the Python 3.11 environment, use the matching TensorFlow and legacy Keras versions below with a Setuptools version that still includes `pkg_resources`. This is a documented compatibility option in `soundbeacon-ml`. The verified base Python 3.14.6 run used the direct SavedModel loader.

    python -m pip install "tensorflow==2.18.0" "tensorflow-hub==0.16.1" "tf-keras==2.18.0" "setuptools==75.8.2"

From PowerShell after activation, start JupyterLab in the folder with the notebook. Set the dataset path when using an external copy. The output root defaults to `SoundBeacon_Preprocessed` in the current user’s home folder.

```powershell
$env:SOUNDBEACON_ROOT = "D:\SoundBeacon_Team"
$env:SOUNDBEACON_OUTPUT = "D:\SoundBeacon_Preprocessed"
# Optional for offline YAMNet:
# $env:SOUNDBEACON_YAMNET_MODEL = "D:\Models\yamnet-v1"
python -m jupyterlab
```

Open `SoundBeacon_Preprocessing_Reviewed.ipynb`, select **Python (soundbeacon-ml)**, and choose **Restart Kernel and Run All Cells**. The full release requires roughly 0.6 GB of output space plus temporary decoded audio and the Python environment. Each run creates an independent directory. A run without `preprocessing_report.json` is incomplete. Keep generated files outside Git.

## Outputs and training loader

All arrays use float32. Within a run, use `feature_row` from `windows_manifest.csv` as the row index for the waveform, CNN and pooled YAMNet arrays. `frame_row` indexes the frame tensor. The frame manifest joins to the window manifest by `feature_row` and `window_id`.

| File | Contents |
| --- | --- |
| `splits.csv` | One authoritative row per recording. Includes source ID, label, upstream fold, capstone fold, capstone split and audio checksum. |
| `windows_manifest.csv` | One row per shared window. Contains identifying keys, class ID, split, exact resampled timing, valid and padded samples, RMS and training weight. |
| `waveform_windows_16k.npy` | Shared windows, shape `(N, 48000)` at baseline. |
| `cnn_logmel.npy` | Normalized log-Mel features, shape `(N, 64, 301)` at baseline. Add a final channel axis for channels-last CNNs. |
| `cnn_norm_stats.npz` | Per-band training mean and standard deviation, training window count and time frames per window. Use the statistics on newly computed log-Mel features, including live audio. |
| `yamnet_window_embeddings.npy` | Mean-pooled window embeddings, shape `(N, 1024)`. |
| `yamnet_frame_embeddings.npy` and `yamnet_frames_manifest.csv` | Frame tensor and index, six frames per 3-second window. The manifest includes each frame’s sample offset and valid-audio support. |
| `preprocessing_config.json` | Parameters, class encoding, dependency versions and release/split hashes. |
| `preprocessing_report.json` | Verified output shapes, class/split/quality summaries and each branch’s status. Written after export validation. |
| `reports/` | Dataset, split, duration, waveform/log-Mel and segmentation figures. `audio_quality.csv` has per-recording diagnostics. Decode errors, if present, are reported separately before the run stops. |

Load one directory for both models. Read indices for each batch to keep disk-backed arrays useful. For validation and test batches, use only the feature and label arrays. Use `sample_weight` with the training loss, and avoid applying a second set of class weights with it.

```python
import json
from pathlib import Path

import numpy as np
import pandas as pd

run = Path(r"D:\SoundBeacon_Preprocessed\soundbeacon-REPLACE_ME")
report = json.loads((run / "preprocessing_report.json").read_text(encoding="utf-8"))
manifest = pd.read_csv(run / "windows_manifest.csv")
assert report["cnn"]["status"] == "completed"
cnn = np.load(run / "cnn_logmel.npy", mmap_mode="r", allow_pickle=False)

yamnet = None
if report["yamnet"]["status"] == "completed":
    yamnet = np.load(run / "yamnet_window_embeddings.npy", mmap_mode="r", allow_pickle=False)

train = manifest.loc[manifest["split"].eq("train")]
batch = train.iloc[:32]
rows = batch["feature_row"].to_numpy()
cnn_batch = cnn[rows][..., None]
yamnet_batch = yamnet[rows] if yamnet is not None else None
labels = batch["label_id"].to_numpy(dtype=np.int64)
weights = batch["sample_weight"].to_numpy(dtype=np.float32)
```

For new CNN inputs, compute raw log-Mel with the saved parameters, then apply `(logmel - mel_mean[:, None]) / mel_std[:, None]`. For new YAMNet inputs, use the official frozen model and the documented mean pooling. Verify device parity using the same PCM input and static test cases. Apply any augmentation only in the training workflow.

## Verification

Before the presentation revision, the reviewed notebook ran all 13 code cells in a fresh Jupyter kernel on the complete team release, including both feature branches. All seven class totals matched the brief. The source manifest matched, every declared SHA-256 checksum matched, and all 779 files decoded successfully. The recording and source counts per split were verified against the exported manifests.

| Split | Recordings | Original sources | Windows |
| --- | ---: | ---: | ---: |
| Train | 555 | 464 | 1,372 |
| Validation | 111 | 93 | 293 |
| Test | 113 | 93 | 279 |
| Total | 779 | 650 | 1,944 |

- **Static and synthetic checks passed.** Notebook schema, code-cell syntax and undefined-name lint passed. Fixtures exercised decoding, stereo downmix, 44.1 kHz resampling, nonfinite input rejection, one-sample and long windows, exact and off-grid tails, staged-wave validation, repeatable grouped splitting, bad window assignments and training weights. Changing synthetic holdout values left the training statistics identical. A simulated missing YAMNet dependency produced the expected failure status and exception.
- **Full release checks passed.** No missing split values or source crossings. All seven classes appear in every split. The CNN-only smoke run and the full run produced identical split-manifest SHA-256 hashes. Fresh-kernel validation and an independent disk read-back passed for the manifests, tensor shapes and alignment, YAMNet frame pooling and batches from each split. The training-only CNN statistics used 1,372 windows.
- **Generated tensors.** CNN log-Mel shape was (1,944, 64, 301). Official frozen YAMNet v1, loaded locally by TensorFlow Hub, produced (1,944, 1,024) pooled embeddings and (11,664, 1,024) frame embeddings. The run report records the model checksums and both branches as completed.
- **Verification limits.** The installed runtime passed on Windows with Python 3.14.6, TensorFlow 2.22.0rc0, TensorFlow Hub 0.16.1 and a temporary compatible tf-keras 2.21.0 installation. The Python 3.11 setup above resolved its package dependencies, but the temporary installation was stopped while downloading them. The documented Python 3.11 stack therefore still needs a fresh-kernel run. No existing Conda environment was changed. The MP3 decoder reported malformed tag fields during the successful run. No files failed decoding.

### Base Anaconda rerun after the YAMNet fix

All 13 code cells passed in a fresh base Anaconda Python 3.14.6 kernel with pkg_resources absent and no custom PYTHONPATH. The notebook loaded the cached official SavedModel directly through TensorFlow. It reproduced the split manifest byte for byte and both YAMNet arrays matched the earlier verified run exactly. A cold-cache test exercised the missing-Hub-dependency fallback using the previously downloaded official archive. A corrupt archive was rejected before extraction. No Conda packages were changed for this fix.

### Final presentation verification

The revised notebook passed Jupyter format checks, Python parsing and undefined-name lint. Recombining the split cells and removing the plot-only edits reproduces the previous executable statements in order.

A targeted fresh-kernel run in base Python 3.14.6 checked all 779 audio hashes, regenerated and compared the split byte for byte with both verified runs, and rendered the five updated figures. It read the saved feature arrays and exercised the export checks for window alignment, YAMNet frame pooling, training weights and CNN normalization. The EDA summaries matched the verified report. Notebook and Markdown rendering and repository-relative links passed.

This revision reused saved audio diagnostics, windows and feature tensors for its targeted checks. The earlier full-dataset execution remains the full pipeline verification. Python 3.11 and its optional TensorFlow Hub dependency combination still need an end-to-end run.

### Saved notebook outputs for review

A targeted fresh-kernel run in base Anaconda Python 3.14.6 executed 22 notebook cells and saved the EDA tables, five static charts and the verified feature summary in the notebook. It checked release hashes and reproduced the split manifest byte for byte. The export assertions read the existing verified arrays. The six cells that generate or rewrite audio and features have no saved execution results in this review copy. All prior preprocessing code is intact.

Both JupyterLab-style and classic static HTML renders showed the five charts and 23 tables. PNG compression preserves the original pixels. Open the notebook file on the review branch to see the saved results after the update is pushed.

### EDA findings

The [EDA report](EDA_REPORT.md) contains class and source counts, collection composition, duration and audio quality, split coverage, and padding by class. The verified files are the evidence for these findings.

## Modeling and dataset limits

Source IDs and byte hashes establish separation for the identities and exact copies represented in the release. Re-encoded duplicates, similar recording environments and collection cues can still affect generalization. The combined holdout uses original-source grouping and supports comparisons between SoundBeacon models. Published ESC-50 and UrbanSound8K benchmark protocols use their own folds. [ESC-50 folds](https://github.com/karolpiczak/ESC-50) · [UrbanSound8K folds](https://urbansounddataset.weebly.com/urbansound8k.html)

Recording-level labels can assign the target class to windows where the event is absent. Inspect padding and brief-event effects during validation, then compare the models once on the shared test set. Aggregate predictions at recording level and account for dependence between recordings from the same source. Evaluate recall for safety-relevant classes and validate on representative device recordings before relying on any alert. SoundBeacon is an educational accessibility prototype.

