# SoundBeacon AI team dataset

SoundBeacon AI is a Samsung Innovation Campus capstone for developing a model that recognizes environmental sounds. This team package contains **779 recordings from 650 distinct original sources**. The separate local master contains **792 recordings from 658 sources**. The team package excludes 13 legacy excerpts whose redistribution permissions could not be verified.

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

Extract the ZIP and open this README. The seven class folders are under `selected/`. Use the `metadata.csv` beside this README. Its `relative_path` column points to the included audio. Use `label` for class labels and `group_id` for the original recording group. The `workspace_relative_path` column is a provenance reference from collection. The audio loads using `relative_path` alone.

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

Assign each `group_id` to exactly one train, validation, or test split so excerpts of the same original stay together. Check class coverage across those splits. Keep `original_fold` for benchmark comparisons. The `split` column is blank.

The archive preserves each recording's validated format, sample rate, and channels. Prepare a mono 16 kHz float32 waveform in the range [-1, 1] before passing it to YAMNet. Save derived data outside `selected/` and retain the original source group. [YAMNet input specification](https://www.tensorflow.org/hub/tutorials/yamnet)

## Review and limitations

**67 recordings** were individually accepted after listening. **712 recordings** were approved based on automated screening. The `verification_status` column distinguishes the two.

Class sizes and independent source counts vary. Some originals contribute multiple excerpts, and the background class covers varied sounds. These collected clips represent the conditions of the source recordings. Evaluate performance on representative real-world audio before using the detector for alerts.

## Licenses and attribution

Use this package for the noncommercial capstone and retain the supplied notices and attribution with the audio. Read [LICENSES.md](LICENSES.md), [per-recording credits](reports/attribution.csv), and [the license audit](reports/license_audit.md). The terms for an individual clip are recorded in the source manifest.
