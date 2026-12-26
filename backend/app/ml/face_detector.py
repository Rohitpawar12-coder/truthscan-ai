"""Face detection.

Uses OpenCV's bundled Haar cascade so the project runs offline with no extra model
download. It finds frontal faces only and is weaker than modern detectors
(RetinaFace, MTCNN, YuNet). To swap it, implement `detect(rgb, max_faces) -> list[(x, y, w, h)]`
and use it in `app/main.py` and `training/prepare_dataset.py` - both must use the same detector.
"""
import cv2
import numpy as np


class FaceDetector:
    MAX_SIDE = 1280  # detection runs on a downscaled copy for speed

    def __init__(self, min_face_px: int = 64):
        path = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
        self._cascade = cv2.CascadeClassifier(path)
        if self._cascade.empty():
            raise RuntimeError(f"Could not load Haar cascade at {path}")
        self.min_face_px = min_face_px

    def detect(self, rgb: np.ndarray, max_faces: int = 5) -> list[tuple[int, int, int, int]]:
        gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
        h, w = gray.shape
        scale = 1.0
        if max(h, w) > self.MAX_SIDE:
            scale = self.MAX_SIDE / max(h, w)
            gray = cv2.resize(gray, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
        gray = cv2.equalizeHist(gray)
        min_size = max(24, int(self.min_face_px * scale))
        rects = self._cascade.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=6, minSize=(min_size, min_size))
        boxes = [(int(x / scale), int(y / scale), int(bw / scale), int(bh / scale)) for x, y, bw, bh in rects]
        boxes.sort(key=lambda b: b[2] * b[3], reverse=True)
        return boxes[:max_faces]
