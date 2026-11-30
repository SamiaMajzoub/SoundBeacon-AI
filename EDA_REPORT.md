# SoundBeacon AI — Exploratory Data Analysis Report

*Samsung Innovation Campus | AI Capstone Project*

## 1. Project context and objectives

SoundBeacon AI is a mobile accessibility prototype for deaf and hard-of-hearing users. It aims to recognize environmental sounds in real time and communicate them through visual alerts, critical-sound notifications, detection statistics and event history.

EDA checks whether the curated audio and its metadata support a fair comparison of a frozen YAMNet classifier head and a CNN trained from scratch. It measures clip and source diversity, identifies collection and signal differences, verifies the split and examines what fixed-length segmentation does to the data.

## 2. Dataset and evidence

The team release combines selected clips from ESC-50, a labeled environmental-sound dataset, UrbanSound8K, a collection of urban sound excerpts, and clips collected directly from Freesound, an audio-sharing platform. Source IDs link excerpts to their original recordings. The team release is the analysis population. [ESC-50](https://github.com/karolpiczak/ESC-50) · [UrbanSound8K](https://urbansounddataset.weebly.com/urbansound8k.html) · [Freesound](https://freesound.org/help/faq/)

The verified report confirms 779 recordings from 650 original sources, 7 classes and 779 matching declared audio checksums. The original-source manifest matched the [release metadata](metadata.csv). Source credits and redistribution terms are documented with the release. [Source manifest](source_manifest.csv) · [Licenses and attribution](LICENSES.md)

The quantitative results come from the completed run named `soundbeacon-bzg1imal`. Its export directory is under `SoundBeacon_Preprocessed` in the operator's home folder. Within that run, `preprocessing_report.json` records the summaries, `preprocessing_config.json` records the settings and checksums, and `splits.csv` and `windows_manifest.csv` identify the recording and window assignments.

## 3. Class balance and independent sources

| Class | Recordings | Share | Original sources |
| --- | ---: | ---: | ---: |
| Siren | 191 | 24.5% | 91 |
| Fire alarm | 82 | 10.5% | 82 |
| Glass breaking | 71 | 9.1% | 68 |
| Baby crying | 106 | 13.6% | 84 |
| Door knock | 74 | 9.5% | 70 |
| Doorbell | 98 | 12.6% | 98 |
| Background | 157 | 20.2% | 157 |
| **Total** | 779 | 100.0% | 650 |

Siren has the most recordings, but 191 clips represent only 91 independent originals. Background contributes 157 independent originals, the largest source count of any class. These differences matter because repeated excerpts can increase the number of examples while adding less variety than an unseen source.

## 4. Class distribution by collection

Each entry is **recordings / original sources**.

| Class | ESC-50 | UrbanSound8K | Freesound |
| --- | ---: | ---: | ---: |
| Siren | 34 / 27 | 157 / 64 | 0 / 0 |
| Fire alarm | 0 / 0 | 0 / 0 | 82 / 82 |
| Glass breaking | 39 / 36 | 0 / 0 | 32 / 32 |
| Baby crying | 39 / 17 | 0 / 0 | 67 / 67 |
| Door knock | 40 / 36 | 0 / 0 | 34 / 34 |
| Doorbell | 0 / 0 | 0 / 0 | 98 / 98 |
| Background | 157 / 157 | 0 / 0 | 0 / 0 |
| **Total** | 309 / 273 | 157 / 64 | 313 / 313 |

Every fire alarm and doorbell comes from Freesound. Every background clip comes from ESC-50. The UrbanSound8K contribution is entirely siren, providing 157 of 191 siren recordings. Collection-specific devices, codecs, editing or background sounds could influence predictions. The counts establish a confounding risk, while identifying whether a model uses collection cues requires validation with suitable recordings from new conditions.

## 5. Audio characteristics

Mean clip duration is 5.683 seconds. The median is 5.000 seconds, the middle 50% spans 4.000–5.000 seconds, and the 90th percentile is 10.012 seconds.

| Class | Minimum (s) | Mean (s) | Median (s) | Maximum (s) |
| --- | ---: | ---: | ---: | ---: |
| Siren | 0.260 | 3.845 | 4.000 | 5.000 |
| Fire alarm | 0.424 | 12.091 | 10.297 | 29.563 |
| Glass breaking | 0.243 | 3.376 | 5.000 | 5.000 |
| Baby crying | 0.284 | 9.461 | 5.135 | 30.000 |
| Door knock | 0.300 | 3.654 | 5.000 | 12.264 |
| Doorbell | 0.428 | 4.115 | 3.526 | 12.000 |
| Background | 5.000 | 5.000 | 5.000 | 5.000 |

Fire-alarm clips have the longest class median, while background clips are all exactly five seconds long. Clip duration includes everything in the recording, so it cannot be used as the event duration.

| Property | Recorded distribution |
| --- | --- |
| Native sample rate | 44.1 kHz (609), 48 kHz (146), 96 kHz (10), 16 kHz (7), 11.025 kHz (2), 22.05 kHz (2), 8 kHz (1), 24 kHz (1), 192 kHz (1) |
| Number of channels | 1 (426), 2 (351), 6 (2) |
| Native container or codec label | WAV (642), MP3 (65), WAVEX (41), FLAC (15), AIFF (9), OGG (7) |
| Missing or unreadable files | 0 missing and 0 unreadable |
| Native amplitude diagnostics | 151 recordings near full scale and 16 above it |
| After downmix and resampling | 29,948 out-of-range samples across 126 recordings, clipped to the input bounds. Maximum absolute peak before clipping was 1.7264. |
| Quiet-audio diagnostic | 4 recordings and 67 windows below −60 dBFS RMS |

The waveform was converted to mono, resampled to 16 kHz and clipped to the expected input range where required. Quiet audio was retained. A near-full-scale sample alone cannot identify clipping in the original recording, because decoding and resampling can also change peaks.

## 6. Source-aware train, validation and test split

A seeded seven-fold stratified group split assigns five folds to training and one each to validation and test. Every identified original source is assigned to one split, and all of its clips and windows inherit the same assignment. The saved manifest has zero source-group crossings and every class is present in each split.

| Split | Recordings | Share of recordings | Original sources | Windows |
| --- | ---: | ---: | ---: | ---: |
| Training | 555 | 71.2% | 464 | 1,372 |
| Validation | 111 | 14.2% | 93 | 293 |
| Test | 113 | 14.5% | 93 | 279 |
| **Total** | 779 | 100.0% | 650 | 1,944 |

Per-class counts below are **recordings / original sources**.

| Class | Training | Validation | Test |
| --- | ---: | ---: | ---: |
| Siren | 137 / 66 | 27 / 12 | 27 / 13 |
| Fire alarm | 58 / 58 | 12 / 12 | 12 / 12 |
| Glass breaking | 51 / 48 | 10 / 10 | 10 / 10 |
| Baby crying | 75 / 61 | 15 / 13 | 16 / 10 |
| Door knock | 52 / 49 | 11 / 10 | 11 / 11 |
| Doorbell | 70 / 70 | 14 / 14 | 14 / 14 |
| Background | 112 / 112 | 22 / 22 | 23 / 23 |

Overlapping windows from one recording could otherwise appear in both training and test. Grouping protects against this known leakage path. The combined capstone holdout is distinct from the ESC-50 and UrbanSound8K benchmark protocols.

## 7. Segmentation and padding

The baseline uses three-second windows with a half-second overlap and a regular 2.5-second hop. Where needed, a final full window is aligned to the end of the recording. A recording shorter than three seconds yields one zero-padded window. The manifest records the valid sample count and time offset.

| Class | Windows | Padded windows | Mean valid-audio fraction |
| --- | ---: | ---: | ---: |
| Siren | 361 | 5.8% | 96.4% |
| Fire alarm | 419 | 2.6% | 98.6% |
| Glass breaking | 113 | 25.7% | 83.8% |
| Baby crying | 422 | 2.4% | 99.1% |
| Door knock | 124 | 24.2% | 85.3% |
| Doorbell | 191 | 18.8% | 92.1% |
| Background | 314 | 0.0% | 100.0% |

Of 1,944 windows, 137 (7.0%) were padded, all from short clips. Glass breaking and door knocks had the highest padding shares. One recording contributed up to 12 windows. Padding may dilute brief sounds in pooled features or become a class cue. A recording-level label may also be absent from a particular window. These are validation questions, supported by the saved valid-audio fractions and frame offsets.

The paired waveform and log-Mel examples in the notebook cover all seven classes. They use training clips near their class median length and a common spectrogram color scale. The plots illustrate time-frequency structure and short impulses without adding event timestamps or inferring their durations.

## 8. Feature preparation

| Branch | Verified export | Use in training |
| --- | --- | --- |
| Scratch CNN | Normalized log-Mel tensor `(1,944, 64, 301)` | Add the channel axis if the model expects it. The mean and standard deviation were fitted on 1,372 training windows and saved for new audio. |
| Frozen YAMNet | Mean-pooled window embeddings `(1,944, 1,024)` and frame embeddings `(11,664, 1,024)` | Train a seven-class classifier head with YAMNet frozen. Use the frame manifest when examining short events and pooling on validation data. |

Both branches use the same ordered windows and label IDs. Training weights balance classes, original sources and recordings, reducing the influence of clips that produce many windows. The feature files are documented in the [preprocessing changelog](PREPROCESSING_CHANGELOG.md#outputs-and-training-loader).

## 9. Findings and limitations

- The release and feature exports passed integrity and alignment checks. These checks establish preprocessing readiness.
- Differences in source diversity, collection membership, clip length and padding can affect generalization. They can also make performance on particular classes difficult to interpret.
- Test contains 93 original sources overall and as few as 10 original sources for an individual class. Windows from a clip and clips from an original source are correlated.
- Group IDs and exact file hashes cannot identify every unknown near-duplicate. Collection bias can remain across every split, even when known sources are separated.
- Training and evaluation are still required to quantify model performance. SoundBeacon AI is an educational accessibility prototype. Its alert behavior requires testing on realistic mobile microphone input.

## 10. Implications for training and evaluation

Use the existing verified exports for both models. Fit each classifier on the training split, apply any augmentation only to training inputs, and use validation for CNN hyperparameter tuning, model selection and analysis of padding or brief-event effects. Freeze those decisions before evaluating the two models on the same untouched test set. Aggregate predictions to recording level and account for shared sources when reporting uncertainty.

Test separately on representative mobile microphone recordings across devices, distances, rooms and background sounds. This can reveal collection and deployment conditions that the capstone holdout cannot resolve. Prioritize safety-relevant events, such as fire alarms, in the later per-class evaluation.

## 11. Conclusion and figures

The verified release supplies matched, source-aware inputs for the planned comparison. Source concentration and class-specific padding are the main findings to carry into validation. The [reviewed notebook](SoundBeacon_Preprocessing_Reviewed.ipynb) documents the method and generates the plots.

The verified run's `reports/` folder contains `dataset_composition.png`, `split_distribution.png`, `durations.png`, `segmentation.png`, `waveforms_and_logmel.png` and `audio_quality.csv`. These are paths relative to the run directory outside the repository.
