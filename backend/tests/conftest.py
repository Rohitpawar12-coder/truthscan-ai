import os
import tempfile

_db = os.path.join(tempfile.mkdtemp(), "test.db")
os.environ["DATABASE_URL"] = f"sqlite:///{_db}"
os.environ["MODEL_PATH"] = os.path.join(tempfile.mkdtemp(), "missing.pt")
os.environ["JWT_SECRET"] = "test-secret"
