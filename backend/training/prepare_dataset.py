"""Turn raw images/videos into aligned face crops using the SAME detector and cropping as inference.

Input layout:           Output layout:
  raw/real/*.mp4|jpg      faces/real/<group>__<name>__<k>.jpg
  raw/fake/*.mp4|jpg      faces/fake/<group>__<name>__<k>.jpg

<group> identifies the source identity/video so the splitter can keep related crops together.
By default it is the file stem; use --group-regex to extract an identity id from the filename
(first capture group), e.g. FaceForensics++ manipulated files "123_456.mp4" -> --group-regex "^(\\d+)".

Example:  python -m training.prepare_dataset --raw data/raw --out data/faces --frames-per-video 12
"""
import argparse
import re
from pathlib import Path

import cv2

from app.ml.face_detector import FaceDetector
from app.ml.preprocess import crop_face

VIDEO = {".mp4", ".mov", ".avi", ".mkv", ".webm"}
IMAGE = {".jpg", ".jpeg", ".png", ".webp"}


def frames_of(path: Path, n: int):
    cap = cv2.VideoCapture(str(path))
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    for idx in (range(total) if total <= n else [int(i * (total - 1) / (n - 1)) for i in range(n)]):
        cap.set(cv2.CAP_PROP_POS_FRAMES, idx)
        ok, frame = cap.read()
        if ok:
            yield cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
    cap.release()


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--raw", default="data/raw")
    ap.add_argument("--out", default="data/faces")
    ap.add_argument("--frames-per-video", type=int, default=12)
    ap.add_argument("--group-regex", default=r"^(.*)$")
    args = ap.parse_args()

    detector, rx = FaceDetector(), re.compile(args.group_regex)
    for label in ("real", "fake"):
        out = Path(args.out) / label
        out.mkdir(parents=True, exist_ok=True)
        kept = skipped = 0
        for src in sorted((Path(args.raw) / label).rglob("*")):
            ext = src.suffix.lower()
            if ext in VIDEO:
                imgs = list(frames_of(src, args.frames_per_video))
            elif ext in IMAGE:
                im = cv2.imread(str(src))
                imgs = [] if im is None else [cv2.cvtColor(im, cv2.COLOR_BGR2RGB)]
            else:
                continue
            m = rx.search(src.stem)
            group = re.sub(r"[^A-Za-z0-9\-]", "-", m.group(1) if m else src.stem)
            name = re.sub(r"[^A-Za-z0-9\-]", "-", src.stem)
            for k, rgb in enumerate(imgs):
                boxes = detector.detect(rgb, max_faces=1)  # largest face only
                if not boxes:
                    skipped += 1
                    continue
                crop = crop_face(rgb, boxes[0])
                cv2.imwrite(str(out / f"{group}__{name}__{k}.jpg"), cv2.cvtColor(crop, cv2.COLOR_RGB2BGR),
                            [cv2.IMWRITE_JPEG_QUALITY, 95])
                kept += 1
        print(f"{label}: {kept} face crops saved, {skipped} frames without a detectable face")


if __name__ == "__main__":
    main()
