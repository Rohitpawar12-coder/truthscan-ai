from .config import get_settings
from .ml.face_detector import FaceDetector
from .ml.inference import DeepfakeDetector
from .ml.pipeline import Pipeline

settings = get_settings()
detector = DeepfakeDetector()
face_detector = FaceDetector()
pipeline = Pipeline(detector, face_detector, settings)
