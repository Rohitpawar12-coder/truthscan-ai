from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import require_admin
from ..models import Analysis, User
from ..schemas import AdminUserUpdate, UserOut
from ..state import detector

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/overview")
def overview(db: Session = Depends(get_db), _: User = Depends(require_admin)):
    verdicts = {v: c for v, c in db.execute(select(Analysis.verdict, func.count()).group_by(Analysis.verdict))}
    types = {t: c for t, c in db.execute(select(Analysis.media_type, func.count()).group_by(Analysis.media_type))}
    avg_ms = db.scalar(select(func.avg(Analysis.duration_ms))) or 0
    return {
        "users": db.scalar(select(func.count()).select_from(User)) or 0,
        "active_users": db.scalar(select(func.count()).select_from(User).where(User.is_active.is_(True))) or 0,
        "analyses": sum(verdicts.values()), "by_verdict": verdicts, "by_type": types,
        "avg_duration_ms": int(avg_ms), "model": detector.status(),
    }


@router.get("/users")
def users(db: Session = Depends(get_db), _: User = Depends(require_admin)):
    counts = dict(db.execute(select(Analysis.user_id, func.count()).group_by(Analysis.user_id)).all())
    rows = db.scalars(select(User).order_by(User.created_at.desc()).limit(500)).all()
    return [{**UserOut.model_validate(u).model_dump(mode="json"), "analyses": counts.get(u.id, 0)} for u in rows]


@router.patch("/users/{user_id}", response_model=UserOut)
def update_user(user_id: int, body: AdminUserUpdate, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(404, "User not found")
    if target.id == admin.id and (body.role == "user" or body.is_active is False):
        raise HTTPException(400, "You cannot demote or deactivate your own account")
    if body.role is not None:
        target.role = body.role
    if body.is_active is not None:
        target.is_active = body.is_active
    db.commit()
    db.refresh(target)
    return target


@router.get("/analyses")
def recent_analyses(db: Session = Depends(get_db), _: User = Depends(require_admin)):
    rows = db.execute(select(Analysis, User.email).join(User, User.id == Analysis.user_id)
                      .order_by(Analysis.created_at.desc()).limit(50)).all()
    return [{"id": a.id, "user": email, "media_type": a.media_type, "filename": a.filename, "verdict": a.verdict,
             "fake_probability": a.fake_probability, "duration_ms": a.duration_ms, "created_at": a.created_at.isoformat()}
            for a, email in rows]
