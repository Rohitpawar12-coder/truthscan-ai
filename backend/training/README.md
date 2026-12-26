# Training module

Everything the API needs is a single checkpoint file. No checkpoint, no analysis: the API reports
`MODEL_NOT_READY` (HTTP 503) and the UI shows a model-not-ready state. Nothing is simulated.

## 1. Get data (not included)
You must obtain datasets yourself; most require a signed request form and have usage terms:

| Dataset | Content |
|---|---|
| FaceForensics++ | 1,000 real videos, 5 manipulation methods, 3 compression levels |
| Celeb-DF v2 | Higher-quality face swaps |
| DFDC (Meta/Kaggle) | ~100k clips, many methods and conditions |
| DeeperForensics-1.0 | Large-scale, varied perturbations |

Arrange raw files as `data/raw/real/` and `data/raw/fake/` (images or videos). Mixing at least two datasets
and several manipulation methods matters more than raw volume: a model trained on one generator usually
fails on others. As a rough floor, expect to need tens of thousands of face crops from hundreds of distinct source videos.

## 2. Prepare, train, evaluate (run from `backend/`)
```bash
pip install -r requirements-train.txt            # plus torch/torchvision for your hardware
python -m training.prepare_dataset --raw data/raw --out data/faces --frames-per-video 12
python -m training.train --data data/faces --epochs 15 --out weights/deepfake_effnet_b0.pt
python -m training.evaluate --ckpt weights/deepfake_effnet_b0.pt \
       --splits weights/deepfake_effnet_b0_run/splits.json --split test
```
Outputs in `weights/deepfake_effnet_b0_run/`: `splits.json` (exact reproducible split), `history.csv`,
`test_metrics.json`, `confusion_matrix.png`, `roc_curve.png`. Restart the API after the checkpoint appears.

## Design decisions that protect the numbers
- **Group-wise split**: crops from one video/identity never straddle train/val/test (frame-wise splits leak).
- **Threshold chosen on validation only**; test metrics are computed once, after.
- **Shared preprocessing** (`app/ml/preprocess.py`, same face detector and crop) between training and serving.
- **Augmentation** includes JPEG re-compression, blur and colour jitter to reduce brittleness to compression.
- **Class imbalance** handled with `pos_weight`.

## Limitations (also surfaced in the UI)
- Test metrics describe the *held-out part of your training data*. Always run `evaluate --data <other dataset>`
  to measure cross-dataset generalisation before trusting the model; expect a large drop.
- Newer methods (diffusion, fully synthetic faces, voice/lip-sync only manipulations) are not detected unless trained on.
- The Haar face detector finds frontal faces only; profile or heavily occluded faces are missed.
- Scores are not calibrated probabilities. Treat the output as a triage signal, never as forensic proof.
