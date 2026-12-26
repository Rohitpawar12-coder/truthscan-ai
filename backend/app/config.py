from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", protected_namespaces=())

    app_name: str = "TRUTHSCAN AI"
    environment: str = "development"
    database_url: str = "postgresql+psycopg2://truthscan:truthscan@localhost:5432/truthscan"

    jwt_secret: str = "change-me"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 12
    allow_registration: bool = True
    admin_email: str = ""
    admin_password: str = ""

    cors_origins: str = "http://localhost:5173"

    model_path: str = "weights/deepfake_effnet_b0.pt"
    device: str = "auto"  # auto | cpu | cuda

    max_image_mb: int = 10
    max_video_mb: int = 200
    video_max_frames: int = 32
    max_faces_per_image: int = 5
    max_faces_per_frame: int = 3
    min_face_frames: int = 3  # video needs at least this many sampled frames containing a face

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
