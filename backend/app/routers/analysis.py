import os
import tempfile
import time
from collections import defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..database import get_db
from ..deps import get_current_user
from ..ml.inference import ModelNotReady
from ..ml.pipeline import IMAGE_EXTS, VIDEO_EXTS, InvalidMedia
from ..models import Analysis, User
from ..schemas import AnalysisDetail, AnalysisPage, AnalysisSummary
from ..state import detector, pipeline

router = APIRouter(prefix="/api/analysis", tags=["analysis"])
settings = get_settings()
VERDICTS = ("real", "fake", "inconclusive", "no_face_detected")


def _require_model() -> None:
    """Fail fast (before reading the upload) when there is no trained model."""
    if not detector.ready:
        raise HTTPException(503, detail={"code": "MODEL_NOT_READY", "message": detector.message})


def _ext(filename: str | None, allowed: set[str]) -> str:
    ext = os.path.splitext(filename or "")[1].lower()
    if ext not in allowed:
        raise HTTPException(415, f"Unsupported file type. Allowed: {', '.join(sorted(allowed))}")
    return ext


def _read_limited(file: UploadFile, limit_mb: int) -> bytes:
    limit, chunks, size = limit_mb * 1024 * 1024, [], 0
    while chunk := file.file.read(1024 * 1024):
        size += len(chunk)
        if size > limit:
            raise HTTPException(413, f"File exceeds the {limit_mb} MB limit")
        chunks.append(chunk)
    if size == 0:
        raise HTTPException(422, "The uploaded file is empty")
    return b"".join(chunks)


def _persist(db: Session, user: User, media_type: str, filename: str | None, out: dict, started: float) -> Analysis:
    s = out["summary"]
    row = Analysis(
        user_id=user.id, media_type=media_type, filename=os.path.basename(filename or "upload")[:255],
        verdict=s["verdict"], fake_probability=s["fake_probability"], confidence=s["confidence"],
        threshold=s["threshold"], faces_analyzed=s["faces_analyzed"], frames_analyzed=s["frames_analyzed"],
        suspicious_frames=s["suspicious_frames"], model_version=s["model_version"],
        duration_ms=int((time.perf_counter() - started) * 1000), result=out["result"],
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.post("/image", response_model=AnalysisDetail)
def analyze_image(file: UploadFile = File(...), db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    _require_model()
    _ext(file.filename, IMAGE_EXTS)
    started = time.perf_counter()
    data = _read_limited(file, settings.max_image_mb)
    try:
        out = pipeline.analyze_image(data)
    except InvalidMedia as e:
        raise HTTPException(422, str(e))
    except ModelNotReady as e:
        raise HTTPException(503, detail={"code": "MODEL_NOT_READY", "message": e.message})
    return _persist(db, user, "image", file.filename, out, started)


@router.post("/video", response_model=AnalysisDetail)
def analyze_video(file: UploadFile = File(...), db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    _require_model()
    ext = _ext(file.filename, VIDEO_EXTS)
    started = time.perf_counter()
    limit = settings.max_video_mb * 1024 * 1024
    fd, path = tempfile.mkstemp(suffix=ext, prefix="ts_")
    try:
        size = 0
        with os.fdopen(fd, "wb") as tmp:
            while chunk := file.file.read(1024 * 1024):
                size += len(chunk)
                if size > limit:
                    raise HTTPException(413, f"File exceeds the {settings.max_video_mb} MB limit")
                tmp.write(chunk)
        if size == 0:
            raise HTTPException(422, "The uploaded file is empty")
        try:
            out = pipeline.analyze_video(path)
        except InvalidMedia as e:
            raise HTTPException(422, str(e))
        except ModelNotReady as e:
            raise HTTPException(503, detail={"code": "MODEL_NOT_READY", "message": e.message})
    finally:
        if os.path.exists(path):
            os.remove(path)  # uploads are never retained
    return _persist(db, user, "video", file.filename, out, started)


@router.post("/live-frame")
def analyze_live_frame(file: UploadFile = File(...), user: User = Depends(get_current_user)):
    """Webcam frames: analysed and returned, never stored."""
    _require_model()
    data = _read_limited(file, 2)
    try:
        out = pipeline.analyze_image(data, thumbnails=False)
    except InvalidMedia as e:
        raise HTTPException(422, str(e))
    r = out["result"]
    return {"verdict": r["verdict"], "fake_probability": r["fake_probability"], "threshold": r["threshold"],
            "inconclusive_band": r["inconclusive_band"], "faces": r["faces"],
            "width": r["media"]["width"], "height": r["media"]["height"]}


@router.get("", response_model=AnalysisPage)
def list_analyses(page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100),
                  media_type: str | None = Query(None, pattern="^(image|video)$"),
                  verdict: str | None = Query(None), q: str | None = Query(None, max_length=100),
                  db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    stmt = select(Analysis).where(Analysis.user_id == user.id)
    if media_type:
        stmt = stmt.where(Analysis.media_type == media_type)
    if verdict in VERDICTS:
        stmt = stmt.where(Analysis.verdict == verdict)
    if q:
        stmt = stmt.where(Analysis.filename.ilike(f"%{q}%"))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(stmt.order_by(Analysis.created_at.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return AnalysisPage(items=[AnalysisSummary.model_validate(r) for r in rows], total=total, page=page, page_size=page_size)


@router.get("/stats/overview")
def stats(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    by_verdict = dict.fromkeys(VERDICTS, 0)
    for v, c in db.execute(select(Analysis.verdict, func.count()).where(Analysis.user_id == user.id).group_by(Analysis.verdict)):
        by_verdict[v] = c
    by_type = {"image": 0, "video": 0}
    for t, c in db.execute(select(Analysis.media_type, func.count()).where(Analysis.user_id == user.id).group_by(Analysis.media_type)):
        by_type[t] = c
    since = datetime.now(timezone.utc) - timedelta(days=13)
    days = defaultdict(lambda: dict.fromkeys(VERDICTS, 0))
    for created, v in db.execute(select(Analysis.created_at, Analysis.verdict).where(Analysis.user_id == user.id, Analysis.created_at >= since)):
        days[created.date().isoformat()][v] += 1
    today = datetime.now(timezone.utc).date()
    series = [{"date": (today - timedelta(days=i)).isoformat(), **days[(today - timedelta(days=i)).isoformat()]} for i in range(13, -1, -1)]
    return {"total": sum(by_verdict.values()), "by_verdict": by_verdict, "by_type": by_type, "series": series}


def _owned(db: Session, user: User, analysis_id: str) -> Analysis:
    row = db.get(Analysis, analysis_id)
    if row is None or row.user_id != user.id:
        raise HTTPException(404, "Analysis not found")
    return row


@router.get("/{analysis_id}", response_model=AnalysisDetail)
def get_analysis(analysis_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return _owned(db, user, analysis_id)


@router.delete("/{analysis_id}", status_code=204)
def delete_analysis(analysis_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    db.delete(_owned(db, user, analysis_id))
    db.commit()
