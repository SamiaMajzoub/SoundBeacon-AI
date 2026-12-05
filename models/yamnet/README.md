# SoundBeacon AI — YAMNet Classifier

## Overview

This directory contains the trained YAMNet-based environmental sound classifier developed for SoundBeacon AI, a sound-awareness system for deaf and hard-of-hearing users.

The classifier recognizes seven classes: Siren, Fire Alarm, Glass Breaking, Baby Crying, Door Knock, Doorbell, and Background.

## Model Architecture

The system uses pretrained, frozen YAMNet as a feature extractor and a custom multilayer perceptron (MLP) for classification.

- Input: 1,024-dimensional YAMNet embedding
- Hidden layer: Dense(128), ReLU activation
- Regularization: Dropout(0.30)
- Output layer: Dense(7), Softmax activation
- Trainable parameters: 132,103

## Training Configuration

- Framework: TensorFlow/Keras
- Optimizer: AdamW
- Initial learning rate: 0.001
- Loss: Sparse categorical cross-entropy
- Batch size: 32
- Maximum epochs: 40
- Callbacks: EarlyStopping, ModelCheckpoint, ReduceLROnPlateau
- Cost-sensitive learning: Fire Alarm training sample weights multiplied by 2, followed by mean-weight normalization

The frozen YAMNet backbone was not fine-tuned.

## Validation Performance

| Metric | Result |
|---|---:|
| Recording accuracy | 85.59% |
| Recording macro F1 | 85.01% |
| Window accuracy | 75.77% |
| Window macro F1 | 76.94% |
| Fire Alarm recall (recording) | 75.00% |
| Fire Alarm precision (recording) | 60.00% |

The model was selected based on validation experiments. These metrics are not held-out test results.

Cost-sensitive training improved Fire Alarm recall but increased false Fire Alarm predictions.

## Inference

The `.keras` model accepts YAMNet embeddings of shape `(batch_size, 1024)`, not raw audio.

For microphone inference, use:

Microphone → 16 kHz mono audio → 3-second windows → pretrained YAMNet feature extraction → matching embedding pooling → trained classifier → seven-class prediction.

Class IDs and preprocessing details are provided in the configuration files.

## Files

- `SoundBeacon_YAMNet_Training.ipynb`: Training experiments and evaluation code.
- `SoundBeacon_YAMNet_CostSensitive_v1.keras`: Selected classifier.
- `model_config.json`: Model configuration and class mapping.
- `preprocessing_config.json`: Original preprocessing settings.
- `validation_summary.csv`: Validation performance.

## Status

Training and validation-based model selection are complete. Independent held-out test evaluation and real-time integration remain pending.

SoundBeacon AI is an experimental sound-awareness aid and is not a replacement for certified emergency detection equipment.
