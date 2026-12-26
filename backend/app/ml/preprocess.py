"""Preprocessing shared by the API and the training module.

Training and inference MUST use the same face detector, crop margin, resize and
normalisation, otherwise accuracy measured in training does not carry over.
"""
import base64

import cv2
import numpy as np

IMG_SIZE = 224
MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)  # ImageNet statistics (EfficientNet-B0 pretraining)
STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)
CROP_MARGIN = 0.30


def crop_face(rgb: np.ndarray, box: tuple[int, int, int, int], margin: float = CROP_MARGIN) -> np.ndarray:
    """Square-ish crop around `box` (x, y, w, h) with context margin, resized to IMG_SIZE. Returns uint8 RGB."""
    h, w = rgb.shape[:2]
    x, y, bw, bh = box
    side = max(bw, bh) * (1 + margin)
    cx, cy = x + bw / 2, y + bh / 2
    x0, y0 = int(max(0, cx - side / 2)), int(max(0, cy - side / 2))
    x1, y1 = int(min(w, cx + side / 2)), int(min(h, cy + side / 2))
    crop = rgb[y0:y1, x0:x1]
    return cv2.resize(crop, (IMG_SIZE, IMG_SIZE), interpolation=cv2.INTER_AREA)


def normalize(rgb_uint8: np.ndarray) -> np.ndarray:
    """HWC uint8 RGB (IMG_SIZE x IMG_SIZE) -> CHW float32 normalised."""
    if rgb_uint8.shape[:2] != (IMG_SIZE, IMG_SIZE):
        rgb_uint8 = cv2.resize(rgb_uint8, (IMG_SIZE, IMG_SIZE), interpolation=cv2.INTER_AREA)
    arr = rgb_uint8.astype(np.float32) / 255.0
    arr = (arr - MEAN) / STD
    return np.ascontiguousarray(arr.transpose(2, 0, 1))


def to_batch(crops: list[np.ndarray]) -> np.ndarray:
    return np.stack([normalize(c) for c in crops]).astype(np.float32)


def thumbnail_b64(rgb: np.ndarray, size: int = 160, quality: int = 80) -> str:
    small = cv2.resize(rgb, (size, size), interpolation=cv2.INTER_AREA)
    ok, buf = cv2.imencode(".jpg", cv2.cvtColor(small, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, quality])
    if not ok:
        return ""
    return "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode()
