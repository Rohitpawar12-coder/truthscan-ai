"""Pure decision logic (no torch / cv2) so it is easy to unit test."""
import numpy as np

INCONCLUSIVE_BAND = 0.10


def decide(score: float, threshold: float, band: float = INCONCLUSIVE_BAND) -> str:
    if score >= threshold + band:
        return "fake"
    if score <= threshold - band:
        return "real"
    return "inconclusive"


def confidence_for(verdict: str, score: float) -> float:
    if verdict == "fake":
        return score
    if verdict == "real":
        return 1.0 - score
    return max(score, 1.0 - score)


def sample_indices(total_frames: int, n: int) -> list[int]:
    if total_frames <= 0 or n <= 0:
        return []
    if total_frames <= n:
        return list(range(total_frames))
    return sorted(set(int(i) for i in np.linspace(0, total_frames - 1, n)))


def aggregate_video(frame_scores: list[float | None], threshold: float, min_face_frames: int) -> dict:
    """frame_scores: per sampled frame, P(fake) of the most suspicious face, or None if no face was found."""
    scored = [s for s in frame_scores if s is not None]
    if not scored:
        return {"verdict": "no_face_detected", "score": None, "confidence": None, "max": None, "suspicious": 0}
    suspicious = sum(1 for s in scored if s >= threshold)
    mean = float(np.mean(scored))
    if len(scored) < min_face_frames:
        return {"verdict": "inconclusive", "score": mean, "confidence": None, "max": float(max(scored)),
                "suspicious": suspicious, "too_few_frames": True}
    verdict = decide(mean, threshold)
    return {"verdict": verdict, "score": mean, "confidence": confidence_for(verdict, mean),
            "max": float(max(scored)), "suspicious": suspicious}
