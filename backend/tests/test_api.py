import io

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import state
from app.main import app
from app.routers import analysis as analysis_router


class StubDetector:
    """Test double standing in for a loaded model, ONLY inside tests, to exercise API plumbing."""
    ready, threshold, message = True, 0.5, ""

    def predict(self, crops):
        return [0.9] * len(crops)

    def status(self):
        return {"ready": True, "state": "ready", "version": "stub", "architecture": "efficientnet_b0", "threshold": 0.5}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def auth(client):
    r = client.post("/api/auth/register", json={"email": f"u{np.random.randint(1e9)}@example.com", "password": "correct-horse"})
    assert r.status_code == 201
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def png_bytes():
    ok, buf = cv2.imencode(".png", np.full((200, 200, 3), 127, np.uint8))
    return buf.tobytes()


def test_requires_auth(client):
    assert client.get("/api/analysis").status_code == 401


def test_register_login_duplicate(client):
    body = {"email": "dup@example.com", "password": "correct-horse"}
    assert client.post("/api/auth/register", json=body).status_code == 201
    assert client.post("/api/auth/register", json=body).status_code == 409
    assert client.post("/api/auth/login", json=body).status_code == 200
    assert client.post("/api/auth/login", json={**body, "password": "wrong-password"}).status_code == 401


def test_model_not_ready_is_explicit_and_stores_nothing(client, auth):
    assert client.get("/api/model/status").json()["state"] == "missing_weights"
    r = client.post("/api/analysis/image", files={"file": ("a.png", png_bytes(), "image/png")}, headers=auth)
    assert r.status_code == 503 and r.json()["detail"]["code"] == "MODEL_NOT_READY"
    assert client.get("/api/analysis", headers=auth).json()["total"] == 0


def test_pipeline_with_stub_model(client, auth, monkeypatch, tmp_path):
    stub = StubDetector()
    monkeypatch.setattr(analysis_router, "detector", stub)
    monkeypatch.setattr(state.pipeline, "detector", stub)

    r = client.post("/api/analysis/image", files={"file": ("grey.png", png_bytes(), "image/png")}, headers=auth)
    assert r.status_code == 200 and r.json()["verdict"] == "no_face_detected"  # blank image has no face

    assert client.post("/api/analysis/image", files={"file": ("x.png", b"not an image", "image/png")}, headers=auth).status_code == 422
    assert client.post("/api/analysis/image", files={"file": ("x.gif", b"GIF89a", "image/gif")}, headers=auth).status_code == 415

    path = str(tmp_path / "t.avi")
    w = cv2.VideoWriter(path, cv2.VideoWriter_fourcc(*"MJPG"), 10, (160, 120))
    for _ in range(30):
        w.write(np.full((120, 160, 3), 90, np.uint8))
    w.release()
    r = client.post("/api/analysis/video", files={"file": ("t.avi", open(path, "rb"), "video/x-msvideo")}, headers=auth)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["verdict"] == "no_face_detected" and body["result"]["media"]["frames_sampled"] > 0

    listing = client.get("/api/analysis", headers=auth).json()
    assert listing["total"] == 2
    assert client.get(f"/api/analysis/{body['id']}", headers=auth).status_code == 200
    stats = client.get("/api/analysis/stats/overview", headers=auth).json()
    assert stats["total"] == 2 and len(stats["series"]) == 14
    assert client.delete(f"/api/analysis/{body['id']}", headers=auth).status_code == 204


def test_analyses_are_private(client, auth, monkeypatch):
    stub = StubDetector()
    monkeypatch.setattr(analysis_router, "detector", stub)
    monkeypatch.setattr(state.pipeline, "detector", stub)
    mine = client.post("/api/analysis/image", files={"file": ("a.png", png_bytes(), "image/png")}, headers=auth).json()["id"]
    other = client.post("/api/auth/register", json={"email": "other@example.com", "password": "correct-horse"}).json()
    h2 = {"Authorization": f"Bearer {other['access_token']}"}
    assert client.get(f"/api/analysis/{mine}", headers=h2).status_code == 404


def test_admin_forbidden_for_users(client, auth):
    assert client.get("/api/admin/overview", headers=auth).status_code == 403
