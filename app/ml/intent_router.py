"""Singleton IntentRouter for classical NLP intent prediction with confidence fallback."""

from pathlib import Path
from threading import Lock
import joblib
from sklearn.pipeline import Pipeline

from app.core.config import settings
from app.ml.train_classifier import MODEL_PATH, train_and_save_model


class IntentRouter:
    """Thread-safe singleton router for user message intent classification."""

    _instance: "IntentRouter | None" = None
    _lock: Lock = Lock()

    def __new__(cls) -> "IntentRouter":
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = super().__new__(cls)
                    cls._instance._initialized = False
        return cls._instance

    def __init__(self, model_path: Path = MODEL_PATH, threshold: float | None = None) -> None:
        if getattr(self, "_initialized", False):
            return
        self.model_path = model_path
        self.threshold = threshold if threshold is not None else settings.INTENT_CONFIDENCE_THRESHOLD
        self.pipeline: Pipeline = self._load_or_train()
        self._initialized = True

    def _load_or_train(self) -> Pipeline:
        """Load trained joblib model or train automatically if missing."""
        if self.model_path.exists():
            return joblib.load(self.model_path)
        return train_and_save_model(model_path=self.model_path, verbose=False)

    def reload(self) -> None:
        """Force reload of the serialized model pipeline."""
        self.pipeline = self._load_or_train()

    def predict(self, text: str, threshold: float | None = None) -> tuple[str, float]:
        """Predict intent tag and confidence; fall back to general_qa below threshold."""
        cleaned = (text or "").strip()
        if not cleaned:
            return "general_qa", 0.0

        active_threshold = threshold if threshold is not None else self.threshold
        probabilities = self.pipeline.predict_proba([cleaned])[0]
        best_idx = int(probabilities.argmax())
        confidence = float(probabilities[best_idx])
        predicted_intent = str(self.pipeline.classes_[best_idx])

        if confidence < active_threshold:
            return "general_qa", round(confidence, 4)
        return predicted_intent, round(confidence, 4)


intent_router = IntentRouter()
