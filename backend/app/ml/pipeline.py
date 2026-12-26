"""Image / video analysis pipelines. All scores come from the loaded model; nothing is simulated."""
import io

import cv2
import numpy as np
from PIL import Image, ImageOps

from ..config import Settings
from .aggregate import INCONCLUSIVE_BAND, aggregate_video, confidence_for, decide, sample_indices
from .face_detector import FaceDetector
from .inference import DeepfakeDetector
from .preprocess import crop_face, thumbnail_b64

IMAGE_FORMATS = {"JPEG", "PNG", "WEBP"}
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}
VIDEO_EXTS = {".mp4", ".mov", ".avi", ".mkv", ".webm"}
MAX_PIXELS = 50_000_000

LIMITATION_NOTE = ("The score is the model's estimate for the face regions it found. It is not proof of "
                   "manipulation or authenticity, and accuracy drops on techniques or compression levels "
                   "unlike its training data.")


class InvalidMedia(Exception):
    pass


def decode_image(data: bytes) -> np.ndarray:
    try:
        probe = Image.open(io.BytesIO(data))
        fmt = probe.format
        probe.verify()
        img = Image.open(io.BytesIO(data))
        if img.width * img.height > MAX_PIXELS:
            raise InvalidMedia("Image resolution is too large.")
        img = ImageOps.exif_transpose(img).convert("RGB")
    except InvalidMedia:
        raise
    except Exception:
        raise InvalidMedia("The file is not a readable image.")
    if fmt not in IMAGE_FORMATS:
        raise InvalidMedia("Unsupported image format. Use JPEG, PNG or WebP.")
    return np.asarray(img)


class Pipeline:
    def __init__(self, detector: DeepfakeDetector, faces: FaceDetector, settings: Settings):
        self.detector, self.faces, self.s = detector, faces, settings

    def _model_info(self) -> dict:
        st = self.detector.status()
        return {"version": st["version"], "architecture": st["architecture"], "threshold": st["threshold"]}

    # ---- images -----------------------------------------------------------------
    def analyze_image(self, data: bytes, thumbnails: bool = True) -> dict:
        rgb = decode_image(data)
        h, w = rgb.shape[:2]
        thr = self.detector.threshold
        boxes = self.faces.detect(rgb, self.s.max_faces_per_image)
        media = {"type": "image", "width": w, "height": h}
        base = {"media": media, "threshold": thr, "inconclusive_band": INCONCLUSIVE_BAND,
                "model": self._model_info(), "notes": [LIMITATION_NOTE]}
        if not boxes:
            base.update(verdict="no_face_detected", fake_probability=None, confidence=None, faces=[])
            base["notes"].insert(0, "No frontal face was found. Try a sharper image where the face is larger and facing the camera.")
            return self._wrap(base, faces=0, frames=1, suspicious=0)
        crops = [crop_face(rgb, b) for b in boxes]
        probs = self.detector.predict(crops)
        score = float(max(probs))  # one manipulated face is enough to flag the image
        verdict = decide(score, thr)
        faces = [{"box": list(b), "fake_probability": float(p),
                  **({"thumbnail": thumbnail_b64(c)} if thumbnails else {})}
                 for b, p, c in zip(boxes, probs, crops)]
        base.update(verdict=verdict, fake_probability=score, confidence=confidence_for(verdict, score), faces=faces)
        return self._wrap(base, faces=len(faces), frames=1, suspicious=int(score >= thr))

    # ---- video ------------------------------------------------------------------
    def analyze_video(self, path: str) -> dict:
        cap = cv2.VideoCapture(path)
        if not cap.isOpened():
            raise InvalidMedia("The file is not a readable video.")
        try:
            total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
            fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)
            width, height = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
            sampled = self._sample_frames(cap, total, fps)
        finally:
            cap.release()
        if not sampled:
            raise InvalidMedia("No frames could be read from the video.")

        thr = self.detector.threshold
        entries, all_crops, owner = [], [], []  # owner[i] = index into entries for all_crops[i]
        for idx, rgb in sampled:
            boxes = self.faces.detect(rgb, self.s.max_faces_per_frame)
            entries.append({"index": idx, "timestamp_s": round(idx / fps, 2) if fps else None, "faces": len(boxes)})
            for b in boxes:
                all_crops.append(crop_face(rgb, b))
                owner.append(len(entries) - 1)
        probs = self.detector.predict(all_crops) if all_crops else []

        best: dict[int, tuple[float, np.ndarray]] = {}
        for crop, p, e in zip(all_crops, probs, owner):
            if e not in best or p > best[e][0]:
                best[e] = (p, crop)
        frame_scores: list[float | None] = []
        for i, e in enumerate(entries):
            score = best[i][0] if i in best else None
            e["fake_probability"] = None if score is None else float(score)
            e["suspicious"] = bool(score is not None and score >= thr)
            frame_scores.append(score)

        agg = aggregate_video(frame_scores, thr, self.s.min_face_frames)
        flagged = sorted((i for i in best if best[i][0] >= thr), key=lambda i: best[i][0], reverse=True)[:6]
        samples = [{"timestamp_s": entries[i]["timestamp_s"], "frame_index": entries[i]["index"],
                    "fake_probability": float(best[i][0]), "thumbnail": thumbnail_b64(best[i][1])} for i in flagged]
        with_faces = sum(1 for e in entries if e["faces"] > 0)
        notes = [LIMITATION_NOTE]
        if agg["verdict"] == "no_face_detected":
            notes.insert(0, "No frontal face was found in the sampled frames.")
        elif agg.get("too_few_frames"):
            notes.insert(0, f"Only {with_faces} sampled frame(s) contained a face; at least {self.s.min_face_frames} are needed for a verdict.")
        result = {
            "media": {"type": "video", "width": width, "height": height, "fps": round(fps, 2), "total_frames": total,
                      "duration_s": round(total / fps, 2) if fps and total > 0 else None, "frames_sampled": len(entries)},
            "threshold": thr, "inconclusive_band": INCONCLUSIVE_BAND, "model": self._model_info(),
            "verdict": agg["verdict"], "fake_probability": agg["score"], "confidence": agg["confidence"],
            "max_frame_probability": agg["max"], "frames_with_faces": with_faces,
            "suspicious_frames": agg["suspicious"],
            "suspicious_ratio": (agg["suspicious"] / with_faces) if with_faces else None,
            "frames": entries, "suspicious_samples": samples, "notes": notes,
        }
        return self._wrap(result, faces=len(all_crops), frames=len(entries), suspicious=agg["suspicious"])

    def _sample_frames(self, cap, total: int, fps: float) -> list[tuple[int, np.ndarray]]:
        out: list[tuple[int, np.ndarray]] = []
        if total > 0:
            for idx in sample_indices(total, self.s.video_max_frames):
                cap.set(cv2.CAP_PROP_POS_FRAMES, idx)
                ok, frame = cap.read()
                if ok:
                    out.append((idx, cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)))
            if out:
                return out
            cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
        # Fallback for containers that do not report a frame count / refuse seeking: every 10th frame.
        i = 0
        while len(out) < self.s.video_max_frames:
            ok, frame = cap.read()
            if not ok:
                break
            if i % 10 == 0:
                out.append((i, cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)))
            i += 1
        return out

    @staticmethod
    def _wrap(result: dict, faces: int, frames: int, suspicious: int) -> dict:
        return {
            "summary": {
                "verdict": result["verdict"], "fake_probability": result["fake_probability"],
                "confidence": result["confidence"], "threshold": result["threshold"],
                "faces_analyzed": faces, "frames_analyzed": frames, "suspicious_frames": suspicious,
                "model_version": result["model"]["version"] or "unversioned",
            },
            "result": result,
        }
