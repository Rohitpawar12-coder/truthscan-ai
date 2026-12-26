"""Train the EfficientNet-B0 deepfake classifier.

    python -m training.train --data data/faces --epochs 15 --out weights/deepfake_effnet_b0.pt

Steps: group-wise split -> (optional) frozen-backbone warm-up -> fine-tune -> keep the epoch with the best
validation ROC-AUC -> choose the decision threshold on validation -> report final metrics ONCE on the test split
-> write checkpoint (weights + threshold + metrics + dataset stats) that the API loads.
"""
import argparse
import csv
import json
import random
import time
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.utils.data import DataLoader

from app.ml.model import ARCH, build_model
from app.ml.preprocess import IMG_SIZE

from .dataset import FaceDataset, describe, save_splits, scan_faces, split_by_group, train_augmentation
from .metrics import best_f1_threshold, compute_metrics, save_plots


def seed_everything(seed: int) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    torch.cuda.manual_seed_all(seed)


@torch.no_grad()
def predict(model, loader, device):
    model.eval()
    probs, labels, loss_sum, crit = [], [], 0.0, nn.BCEWithLogitsLoss()
    for x, y in loader:
        x, y = x.to(device), y.to(device)
        logits = model(x).squeeze(1)
        loss_sum += crit(logits, y).item() * len(y)
        probs.extend(torch.sigmoid(logits).cpu().tolist())
        labels.extend(y.cpu().tolist())
    return np.array(labels), np.array(probs), loss_sum / max(1, len(labels))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="data/faces")
    ap.add_argument("--out", default="weights/deepfake_effnet_b0.pt")
    ap.add_argument("--epochs", type=int, default=15)
    ap.add_argument("--freeze-epochs", type=int, default=2, help="epochs training only the classifier head")
    ap.add_argument("--batch-size", type=int, default=32)
    ap.add_argument("--lr", type=float, default=3e-4)
    ap.add_argument("--weight-decay", type=float, default=1e-2)
    ap.add_argument("--patience", type=int, default=4)
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--no-pretrained", action="store_true", help="random init (not recommended)")
    ap.add_argument("--version", default=None)
    args = ap.parse_args()

    seed_everything(args.seed)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    out_path = Path(args.out)
    run_dir = out_path.parent / f"{out_path.stem}_run"
    run_dir.mkdir(parents=True, exist_ok=True)

    splits = split_by_group(scan_faces(args.data), seed=args.seed)
    save_splits(splits, run_dir / "splits.json")
    stats = describe(splits)
    print("Dataset:", json.dumps(stats, indent=1))
    if stats["train"]["real"] == 0 or stats["train"]["fake"] == 0:
        raise SystemExit("Training split needs both real and fake samples.")
    if not stats["val"]["images"] or not stats["test"]["images"]:
        raise SystemExit("Dataset too small to create validation and test splits (need >= 3 groups per class).")

    mk = lambda key, aug: DataLoader(FaceDataset(splits[key], train_augmentation() if aug else None),
                                     batch_size=args.batch_size, shuffle=aug, num_workers=args.workers,
                                     pin_memory=device.type == "cuda", drop_last=aug)
    train_dl, val_dl, test_dl = mk("train", True), mk("val", False), mk("test", False)

    model = build_model(pretrained=not args.no_pretrained).to(device)
    n_real, n_fake = stats["train"]["real"], stats["train"]["fake"]
    criterion = nn.BCEWithLogitsLoss(pos_weight=torch.tensor(n_real / n_fake, device=device))  # class imbalance
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=args.weight_decay)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=args.epochs)
    use_amp = device.type == "cuda"
    scaler = torch.amp.GradScaler("cuda", enabled=use_amp)

    best_key, best_state, stale, history = -1.0, None, 0, []
    for epoch in range(1, args.epochs + 1):
        for p in model.features.parameters():
            p.requires_grad = epoch > args.freeze_epochs
        model.train()
        t0, run_loss, seen = time.time(), 0.0, 0
        for x, y in train_dl:
            x, y = x.to(device), y.to(device)
            optimizer.zero_grad(set_to_none=True)
            with torch.autocast(device_type=device.type, enabled=use_amp):
                loss = criterion(model(x).squeeze(1), y)
            scaler.scale(loss).backward()
            scaler.step(optimizer)
            scaler.update()
            run_loss += loss.item() * len(y)
            seen += len(y)
        scheduler.step()
        yv, pv, val_loss = predict(model, val_dl, device)
        m = compute_metrics(yv, pv, 0.5)
        key = m["roc_auc"] if m["roc_auc"] is not None else -val_loss
        history.append({"epoch": epoch, "train_loss": run_loss / seen, "val_loss": val_loss, "val_auc": m["roc_auc"],
                        "val_acc": m["accuracy"], "val_f1": m["f1"]})
        print(f"epoch {epoch:02d}  train_loss {run_loss/seen:.4f}  val_loss {val_loss:.4f}  val_auc {m['roc_auc']}  "
              f"val_f1 {m['f1']:.3f}  ({time.time()-t0:.0f}s)")
        if key > best_key:
            best_key, stale = key, 0
            best_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}
        else:
            stale += 1
            if stale >= args.patience:
                print("Early stopping")
                break

    with open(run_dir / "history.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=history[0].keys())
        w.writeheader()
        w.writerows(history)

    model.load_state_dict(best_state)
    yv, pv, _ = predict(model, val_dl, device)
    threshold = best_f1_threshold(yv, pv)
    yt, pt, _ = predict(model, test_dl, device)
    test_metrics = compute_metrics(yt, pt, threshold)
    save_plots(yt, pt, test_metrics, run_dir)
    (run_dir / "test_metrics.json").write_text(json.dumps(test_metrics, indent=1))
    print("TEST METRICS:", json.dumps(test_metrics, indent=1))

    version = args.version or datetime.now(timezone.utc).strftime("effb0-%Y%m%d-%H%M")
    torch.save({
        "arch": ARCH, "img_size": IMG_SIZE, "model_state": best_state, "threshold": threshold, "version": version,
        "trained_at": datetime.now(timezone.utc).isoformat(), "epochs": len(history),
        "metrics": {"split": "test", **test_metrics},
        "dataset": {"path_name": Path(args.data).name, "splits": stats, "seed": args.seed},
        "notes": "Metrics are from a held-out, group-wise test split of the training dataset. "
                 "They do not measure performance on other datasets or newer generation methods.",
    }, out_path)
    print(f"Saved checkpoint -> {out_path}  (reports in {run_dir})")


if __name__ == "__main__":
    main()
