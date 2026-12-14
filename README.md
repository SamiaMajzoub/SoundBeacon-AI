# SoundBeacon AI team dataset

SoundBeacon AI is a Samsung Innovation Campus capstone for helping deaf and hard-of-hearing users notice environmental sounds through a mobile app. This team package contains **779 recordings from 650 distinct original sources**. The separate local master contains **792 recordings from 658 sources**. The team package excludes 13 legacy excerpts whose redistribution permissions could not be verified.

| Class | Folder | Recordings |
| --- | --- | ---: |
| Siren | `selected/siren/` | 191 |
| Fire alarm | `selected/fire_alarm/` | 82 |
| Glass breaking | `selected/glass_breaking/` | 71 |
| Baby crying | `selected/baby_crying/` | 106 |
| Door knock | `selected/door_knock/` | 74 |
| Doorbell | `selected/doorbell/` | 98 |
| Background | `selected/background/` | 157 |
| **Total** | | **779** |

## Open the extracted dataset

Use this clone or extract the approved team ZIP. The seven class folders are under `selected/`. Use the `metadata.csv` beside this README. Its `relative_path` column points to the included audio. Use `label` for class labels and `group_id` for the original recording group. The `workspace_relative_path` column is a provenance reference from collection. The audio loads using `relative_path` alone.

`source_manifest.csv` records source IDs, checksums, original folds, and credits. `reports/` contains class totals, validation results, per-file attribution, the license audit, and the 13 exclusions.

Run this example from the extracted folder with SoundFile installed in your Python environment. All dataset audio is included and can be read offline. The team package needs no reconstruction script or account login.

```python
import csv
from pathlib import Path
import soundfile as sf

root = Path.cwd()
with (root / "metadata.csv").open(encoding="utf-8-sig", newline="") as index:
    for row in csv.DictReader(index):
        signal, sample_rate = sf.read(
            root / row["relative_path"], dtype="float32", always_2d=True
        )
        label, group_id = row["label"], row["group_id"]
```

## Preprocessing and evaluation

1. Start with the [EDA report](EDA_REPORT.md) for verified findings and the [preprocessing changelog](PREPROCESSING_CHANGELOG.md) for environment setup and the training loader.
2. For a new run, open [SoundBeacon_Preprocessing_Reviewed.ipynb](SoundBeacon_Preprocessing_Reviewed.ipynb) from the repository root. Use the documented Python 3.11 Conda setup or the previously verified Windows base Python 3.14.6 kernel. Set `SOUNDBEACON_ROOT` to the dataset folder if it is elsewhere, then restart the kernel and run all cells.
3. The notebook writes to a new run folder under `SoundBeacon_Preprocessed` in your home directory. Use `SOUNDBEACON_OUTPUT` to choose another writable location outside the dataset. Check `preprocessing_report.json` for completed branch statuses. Keep generated features and private audio copies outside the repository.

For initial training, reuse the verified exports. The frozen YAMNet branch supplies 1,024-dimensional embeddings for a seven-class classifier head. The scratch CNN branch supplies normalized log-Mel spectrograms and uses validation for hyperparameter tuning. Both models use the same exported `splits.csv` and `windows_manifest.csv`. The release metadata's blank split column is provenance. Preserve the grouped assignment and reserve the shared test set for final recording-level evaluation.

## Review and limitations

**67 recordings** were individually accepted after listening. **712 recordings** were approved based on automated screening. The `verification_status` column distinguishes the two.

Class sizes and independent source counts vary. Some originals contribute multiple excerpts, and the background class covers varied sounds. These collected clips represent the conditions of the source recordings. Evaluate performance on representative real-world audio before using the detector for alerts.

## Mobile app and evaluation

- [`mobile-app/`](mobile-app/): the SoundBeacon app (Expo, React Native). Its README explains how to run it with the backend.
- [`evaluation/`](evaluation/): per-class evaluation (precision, recall, F1-score, support) of YAMNet v1 and the CNN models.

## Licenses and attribution

Use this package for the noncommercial capstone and retain the supplied notices and attribution with the audio. Read [LICENSES.md](LICENSES.md), [per-recording credits](reports/attribution.csv), and [the license audit](reports/license_audit.md). The terms for an individual clip are recorded in the source manifest.
