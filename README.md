# TRUTHSCAN AI: Deepfake Detection Platform

Image, video and live-webcam face-manipulation detection with accounts, history, reports and an admin console.

**Honest status.** The platform, API, UI and training pipeline are complete. **No trained model ships with this
repository** (weights depend on datasets you must license separately). Until you train one and place the checkpoint at
`backend/weights/deepfake_effnet_b0.pt`, the API answers `503 MODEL_NOT_READY`, the UI shows a model-not-ready banner,
and nothing is analysed or stored. There are no random, hard-coded or placeholder predictions anywhere in the serving path.

## Architecture
```
React (Vite, Tailwind, Recharts)  --/api-->  FastAPI  -->  PostgreSQL (users, analyses)
                                                |
                                   OpenCV face detect -> crop -> EfficientNet-B0 (PyTorch) -> score
```
| Path | Purpose |
|---|---|
| `backend/app/ml/` | face detector, preprocessing (shared with training), model, inference, image/video pipelines, aggregation |
| `backend/app/routers/` | auth, users, analysis, admin |
| `backend/training/` | dataset prep, group-wise splitting, training, evaluation, metrics (see its README) |
| `frontend/src/pages/` | Landing, Login, Register, Dashboard, Image, Video, Live, History, Report, Profile, Admin, Settings |

## Quick start (Docker)
```bash
cp .env.example .env            # set POSTGRES_PASSWORD and JWT_SECRET (and optionally ADMIN_EMAIL/PASSWORD)
# train a model first (below) or copy a checkpoint to backend/weights/deepfake_effnet_b0.pt
docker compose up --build
```
App: http://localhost:8080 . API docs: http://localhost:8000/docs . Without a checkpoint everything runs except analysis.

## Local development
```bash
# backend
cd backend && python -m venv .venv && source .venv/bin/activate
pip install torch torchvision          # pick the build for your hardware: https://pytorch.org
pip install -r requirements-dev.txt
cp .env.example .env                   # point DATABASE_URL at a Postgres (or sqlite:///./dev.db for a quick try)
uvicorn app.main:app --reload
# frontend (second terminal)
cd frontend && npm install && npm run dev      # http://localhost:5173, proxies /api to :8000
```
Make an admin: set `ADMIN_EMAIL`/`ADMIN_PASSWORD`, or `python -m app.scripts.make_admin you@example.com`.

## Training a model
See `backend/training/README.md`. In short: obtain datasets (FaceForensics++, Celeb-DF, DFDC...), run
`prepare_dataset`, `train`, `evaluate`, restart the API. The checkpoint stores weights, decision threshold,
test metrics and dataset statistics; the Settings and Admin pages display them.

## How results are computed
- **Image:** every detected face (up to 5) is scored; the highest score is the image score.
- **Video:** up to 32 frames sampled evenly; per frame the highest face score is used; the video score is the mean
  over frames with faces (at least 3 required). Frames at or above the threshold are "suspicious"; the top 6 are shown.
- **Verdict:** `fake` if score >= threshold + 0.10, `real` if <= threshold - 0.10, otherwise `inconclusive`.
  No face found gives `no_face_detected`. The threshold comes from the checkpoint (tuned on validation data).
- Scores are model outputs, **not calibrated probabilities**.

## API summary
`POST /api/auth/register|login`, `GET /api/auth/me` . `POST /api/analysis/image|video|live-frame` .
`GET /api/analysis` (filters, pagination), `GET|DELETE /api/analysis/{id}`, `GET /api/analysis/stats/overview` .
`GET /api/model/status` (public) . `GET /api/admin/overview|users|analyses`, `PATCH /api/admin/users/{id}` .
`PATCH /api/users/me`, `POST /api/users/me/password` . `GET /health`.

## Security and privacy notes
- Passwords: bcrypt. Auth: JWT bearer tokens (12 h). Production start-up refuses the default `JWT_SECRET`.
- Uploads: extension allow-list, real decoding/validation, size limits, 50 MP image cap; videos use a temp file deleted in `finally`.
  Originals are never retained; history keeps scores and small face thumbnails. Per-user data isolation is enforced and tested.
- The token is stored in `localStorage` (simple, but readable by any XSS). Move to httpOnly cookies + CSRF protection for high-risk deployments.
- **Before exposing publicly, add:** HTTPS (reverse proxy), rate limiting on login and analysis routes, an upload
  queue/worker for heavy video load (inference currently runs in the request thread pool), Alembic migrations
  (tables are created with `create_all`), and email verification if you keep open registration.
- Face analysis is biometric-adjacent. Check consent and privacy law (GDPR, BIPA, etc.) for your use case.

## Known limitations
- The Haar face detector only finds frontal faces; swap in a stronger detector via `app/ml/face_detector.py` (and re-prepare data).
- Cross-dataset generalisation of deepfake detectors is weak; always run `training.evaluate --data <other dataset>`.
- Diffusion-generated or fully synthetic faces, audio deepfakes and lip-sync-only edits are out of scope unless you train for them.
- Video analysis samples frames; short manipulated segments between samples can be missed.

## Tests
`cd backend && pytest` covers decision logic, frame sampling, split leakage, auth, privacy isolation, upload validation,
the explicit model-not-ready path, and API plumbing (using a stub model **inside tests only**). Frontend: `npm run build`.

## Results and limitations

The trained model is not included in this repository. Train your own with `backend/training/README.md`.
The numbers below come from one training run (EfficientNet-B0, 5 epochs, CPU) and will differ on your data.

**Training data:** a public Kaggle dataset of real and fake face images. About 3,000 images per class were sampled;
a face was found in roughly 80% of them (2,399 real and 2,353 fake face crops).

**Held-out test split of that same dataset** (713 face crops, decision threshold 0.35 chosen on the validation split):

| Metric | Value |
|---|---|
| Accuracy | 93.5% |
| Precision | 96.7% |
| Recall | 90.1% |
| F1 | 93.3% |
| ROC-AUC | 0.980 |

Confusion matrix: 349 real images correct, 11 real flagged as fake, 35 fake missed, 318 fake caught.

**What these numbers do not show**

- They measure the same dataset the model was trained on. Photos from other cameras, WhatsApp-compressed images,
  face swaps, video deepfakes and images from newer AI generators were not evaluated and will likely score lower.
  Run `python -m training.evaluate --data <other dataset>` to measure this before relying on the model.
- Images were treated as independent samples. If the dataset contains near-duplicates or the same person many times,
  test results can be optimistic.
- The face detector (OpenCV Haar cascade) finds frontal faces only. Other faces are reported as "No face found".
- Scores are model estimates, not calibrated probabilities and not forensic proof.

**Automated tests:** `tests-bdd/` holds Cucumber-style (Gherkin, `behave`) tests for accounts, validation, privacy and
analysis behaviour, run against the live API with `python -m behave`. They check behaviour, not detection accuracy.
