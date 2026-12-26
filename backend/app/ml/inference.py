"""Model loading + inference. Never returns a prediction unless real weights are loaded."""
import logging
import os

import numpy as np

from ..config import get_settings
from .model import ARCH, build_model
from .preprocess import IMG_SIZE, to_batch

log = logging.getLogger("truthscan.model")


class ModelNotReady(Exception):
    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class DeepfakeDetector:
    def __init__(self):
        self.settings = get_settings()
        self.model = None
        self.torch = None
        self.device = None
        self.state = "not_loaded"  # ready | missing_weights | load_error | not_loaded
        self.message = "Model not loaded yet."
        self.meta: dict = {}
        self.threshold = 0.5

    @property
    def ready(self) -> bool:
        return self.state == "ready" and self.model is not None

    def load(self) -> None:
        path = self.settings.model_path
        if not os.path.isfile(path):
            self.state = "missing_weights"
            self.message = (f"No trained weights found at '{path}'. Train a model with the training module "
                            "(see backend/training/README.md) and place the checkpoint there. "
                            "Analysis is disabled until then - no placeholder predictions are produced.")
            log.warning(self.message)
            return
        try:
            import torch
            self.torch = torch
            self.device = torch.device("cuda" if (self.settings.device == "auto" and torch.cuda.is_available())
                                       or self.settings.device == "cuda" else "cpu")
            ckpt = torch.load(path, map_location="cpu", weights_only=True)
            if ckpt.get("arch") != ARCH:
                raise ValueError(f"Checkpoint arch {ckpt.get('arch')!r} does not match {ARCH!r}")
            if ckpt.get("img_size", IMG_SIZE) != IMG_SIZE:
                raise ValueError("Checkpoint image size does not match the preprocessing pipeline")
            model = build_model(pretrained=False)
            model.load_state_dict(ckpt["model_state"])
            model.to(self.device).eval()
            self.model = model
            self.threshold = float(ckpt.get("threshold", 0.5))
            self.meta = {k: ckpt.get(k) for k in ("version", "trained_at", "metrics", "dataset", "epochs", "notes")}
            self.state, self.message = "ready", "Model loaded."
            log.info("Model ready on %s (version %s)", self.device, self.meta.get("version"))
        except ImportError:
            self.state, self.message = "load_error", "PyTorch is not installed in this environment."
        except Exception as exc:  # corrupted file, wrong arch, etc.
            self.state, self.message = "load_error", f"Failed to load checkpoint: {exc}"
            log.exception("Model load failed")

    def status(self) -> dict:
        return {
            "ready": self.ready,
            "state": self.state,
            "message": self.message,
            "architecture": ARCH,
            "version": self.meta.get("version"),
            "trained_at": self.meta.get("trained_at"),
            "threshold": self.threshold if self.ready else None,
            "device": str(self.device) if self.ready else None,
            "training_metrics": self.meta.get("metrics") if self.ready else None,
            "dataset": self.meta.get("dataset") if self.ready else None,
        }

    def predict(self, crops: list[np.ndarray], batch_size: int = 32) -> list[float]:
        """crops: uint8 RGB IMG_SIZE x IMG_SIZE face crops. Returns P(fake) per crop."""
        if not self.ready:
            raise ModelNotReady(self.message)
        torch = self.torch
        out: list[float] = []
        with torch.inference_mode():
            for i in range(0, len(crops), batch_size):
                batch = torch.from_numpy(to_batch(crops[i:i + batch_size])).to(self.device)
                out.extend(torch.sigmoid(self.model(batch).squeeze(1)).float().cpu().tolist())
        return out
