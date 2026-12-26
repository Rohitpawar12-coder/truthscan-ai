"""Evaluate a checkpoint on a split of a prepared dataset (or on a different dataset for a generalisation check).

    python -m training.evaluate --ckpt weights/deepfake_effnet_b0.pt --splits weights/deepfake_effnet_b0_run/splits.json --split test
    python -m training.evaluate --ckpt weights/deepfake_effnet_b0.pt --data data/other_dataset_faces   # cross-dataset
"""
import argparse
import json
from pathlib import Path

import torch
from torch.utils.data import DataLoader

from app.ml.model import build_model

from .dataset import FaceDataset, load_splits, scan_faces
from .metrics import compute_metrics, save_plots
from .train import predict


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ckpt", required=True)
    ap.add_argument("--splits")
    ap.add_argument("--split", default="test")
    ap.add_argument("--data", help="evaluate on every image in this faces/ folder instead")
    ap.add_argument("--out", default="eval_report")
    ap.add_argument("--threshold", type=float, help="defaults to the checkpoint's threshold")
    args = ap.parse_args()

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    ckpt = torch.load(args.ckpt, map_location="cpu", weights_only=True)
    model = build_model(False)
    model.load_state_dict(ckpt["model_state"])
    model.to(device)
    samples = scan_faces(args.data) if args.data else load_splits(args.splits)[args.split]
    y, p, _ = predict(model, DataLoader(FaceDataset(samples), batch_size=64, num_workers=2), device)
    thr = args.threshold if args.threshold is not None else ckpt["threshold"]
    m = compute_metrics(y, p, thr)
    Path(args.out).mkdir(exist_ok=True)
    save_plots(y, p, m, args.out)
    (Path(args.out) / "metrics.json").write_text(json.dumps(m, indent=1))
    print(json.dumps(m, indent=1))


if __name__ == "__main__":
    main()
