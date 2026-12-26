import logging
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, text
from sqlalchemy.exc import OperationalError

from .config import get_settings
from .database import Base, SessionLocal, engine
from .models import User
from .routers import admin, analysis, auth, users
from .security import hash_password
from .state import detector

settings = get_settings()
log = logging.getLogger("truthscan")
logging.basicConfig(level=logging.INFO)


def _init_db(retries: int = 20) -> None:
    for attempt in range(retries):
        try:
            Base.metadata.create_all(bind=engine)  # use Alembic migrations once the schema starts changing
            return
        except OperationalError:
            log.warning("Database not ready (attempt %d/%d)", attempt + 1, retries)
            time.sleep(2)
    raise RuntimeError("Database is unreachable")


def _seed_admin() -> None:
    if not (settings.admin_email and settings.admin_password):
        return
    with SessionLocal() as db:
        email = settings.admin_email.lower()
        user = db.scalar(select(User).where(User.email == email))
        if user is None:
            db.add(User(email=email, full_name="Administrator", role="admin",
                        hashed_password=hash_password(settings.admin_password)))
        elif user.role != "admin":
            user.role = "admin"
        db.commit()


@asynccontextmanager
async def lifespan(_: FastAPI):
    if settings.environment == "production" and settings.jwt_secret in ("", "change-me"):
        raise RuntimeError("Set a strong JWT_SECRET before running in production")
    _init_db()
    _seed_admin()
    detector.load()
    yield


app = FastAPI(title=settings.app_name, version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_list, allow_credentials=False,
                   allow_methods=["*"], allow_headers=["*"])
for r in (auth.router, users.router, analysis.router, admin.router):
    app.include_router(r)


@app.get("/health")
def health():
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    return {"status": "ok", "model_ready": detector.ready}


@app.get("/api/model/status", tags=["model"])
def model_status():
    """Public: tells clients whether real inference is available."""
    return detector.status()
