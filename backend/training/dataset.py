"""Face-crop dataset + leakage-safe splitting.

Layout produced by prepare_dataset.py:
    data/faces/real/<group>__<name>__<k>.jpg
    data/faces/fake/<group>__<name>__<k>.jpg
Splitting is done by *group* (the text before the first "__"), so frames from the same
video / identity never land in both train and test - splitting by frame would leak and
inflate every metric.
"""
import json
import random
from collections import defaultdict
from dataclasses import dataclass
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image
from torch.utils.data import Dataset

from app.ml.preprocess import IMG_SIZE, normalize

LABELS = {"real": 0, "fake": 1}
EXTS = {".jpg", ".jpeg", ".png", ".webp"}


@dataclass(frozen=True)
class Sample:
    path: str
    label: int
    group: str


def scan_faces(root: str | Path) -> list[Sample]:
    root = Path(root)
    samples = []
    for name, label in LABELS.items():
        folder = root / name
        if not folder.is_dir():
            raise FileNotFoundError(f"Missing folder: {folder}")
        for p in sorted(folder.iterdir()):
            if p.suffix.lower() in EXTS:
                samples.append(Sample(str(p), label, f"{name}:{p.stem.split('__')[0]}"))
    if not samples:
        raise RuntimeError(f"No images found under {root}")
    return samples


def split_by_group(samples: list[Sample], val_frac=0.15, test_frac=0.15, seed=42) -> dict[str, list[Sample]]:
    """Group-wise, per-class split. Deterministic for a given seed."""
    rng = random.Random(seed)
    out = {"train": [], "val": [], "test": []}
    for label in LABELS.values():
        groups = defaultdict(list)
        for s in samples:
            if s.label == label:
                groups[s.group].append(s)
        keys = sorted(groups)
        rng.shuffle(keys)
        n = len(keys)
        n_test, n_val = max(1, round(n * test_frac)) if n >= 3 else 0, max(1, round(n * val_frac)) if n >= 3 else 0
        for i, k in enumerate(keys):
            split = "test" if i < n_test else "val" if i < n_test + n_val else "train"
            out[split].extend(groups[k])
    return out


def save_splits(splits: dict[str, list[Sample]], path: str | Path) -> None:
    Path(path).write_text(json.dumps({k: [[s.path, s.label, s.group] for s in v] for k, v in splits.items()}, indent=1))


def load_splits(path: str | Path) -> dict[str, list[Sample]]:
    raw = json.loads(Path(path).read_text())
    return {k: [Sample(*r) for r in v] for k, v in raw.items()}


def describe(splits: dict[str, list[Sample]]) -> dict:
    return {k: {"images": len(v), "real": sum(1 for s in v if s.label == 0), "fake": sum(1 for s in v if s.label == 1),
                "groups": len({s.group for s in v})} for k, v in splits.items()}


class RandomJPEG:
    """Re-compress at a random quality - social-media style compression is the main real-world domain shift."""
    def __init__(self, p=0.4, quality=(40, 95)):
        self.p, self.quality = p, quality

    def __call__(self, img: Image.Image) -> Image.Image:
        if random.random() > self.p:
            return img
        buf = BytesIO()
        img.save(buf, format="JPEG", quality=random.randint(*self.quality))
        buf.seek(0)
        return Image.open(buf).convert("RGB")


def train_augmentation():
    from torchvision import transforms as T
    return T.Compose([
        T.RandomHorizontalFlip(),
        T.RandomResizedCrop(IMG_SIZE, scale=(0.80, 1.0), ratio=(0.95, 1.05)),
        T.ColorJitter(brightness=0.2, contrast=0.2, saturation=0.15),
        T.RandomApply([T.GaussianBlur(3, sigma=(0.1, 1.2))], p=0.2),
        RandomJPEG(),
    ])


class FaceDataset(Dataset):
    def __init__(self, samples: list[Sample], augment=None):
        self.samples, self.augment = samples, augment

    def __len__(self):
        return len(self.samples)

    def __getitem__(self, i):
        import torch
        s = self.samples[i]
        img = Image.open(s.path).convert("RGB")
        if self.augment:
            img = self.augment(img)
        arr = np.asarray(img.resize((IMG_SIZE, IMG_SIZE)))
        return torch.from_numpy(normalize(arr)), torch.tensor(float(s.label))  # same normalisation as inference
