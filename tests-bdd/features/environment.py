import os

import requests


def before_all(context):
    context.base = os.environ.get("BASE_URL", "http://localhost:8000").rstrip("/")
    context.face_image = os.environ.get("TEST_FACE_IMAGE", "")
    context.admin_email = os.environ.get("ADMIN_EMAIL", "")
    context.admin_password = os.environ.get("ADMIN_PASSWORD", "")
    try:
        status = requests.get(f"{context.base}/api/model/status", timeout=10).json()
    except Exception as exc:
        raise SystemExit(f"Cannot reach the API at {context.base}: {exc}\nStart the app first (docker compose up -d).")
    context.model_ready = bool(status.get("ready"))
    print(f"\nAPI: {context.base} | model ready: {context.model_ready} | "
          f"face image: {'yes' if context.face_image else 'no'} | admin: {'yes' if context.admin_email else 'no'}\n")


def before_scenario(context, scenario):
    context.users, context.analyses, context.current, context.response, context.responses = {}, {}, None, None, []
    tags = set(scenario.tags)
    if "needs_model" in tags and not context.model_ready:
        scenario.skip("Skipped: no trained model is loaded")
    elif "no_model" in tags and context.model_ready:
        scenario.skip("Skipped: a trained model is loaded")
    elif "needs_face_image" in tags and not (context.model_ready and os.path.isfile(context.face_image)):
        scenario.skip("Skipped: set TEST_FACE_IMAGE to a photo with a clear frontal face")
    elif "admin" in tags and not (context.admin_email and context.admin_password):
        scenario.skip("Skipped: set ADMIN_EMAIL and ADMIN_PASSWORD")
