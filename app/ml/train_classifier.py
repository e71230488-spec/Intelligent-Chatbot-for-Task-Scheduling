"""Training and evaluation script for the TF-IDF + LogisticRegression intent classifier."""

import json
from pathlib import Path
import joblib
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, confusion_matrix
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline


ML_DIR = Path(__file__).resolve().parent
INTENTS_PATH = ML_DIR / "intents.json"
MODEL_PATH = ML_DIR / "intent_model.joblib"


def load_dataset(intents_path: Path = INTENTS_PATH) -> tuple[list[str], list[str]]:
    """Load utterances and intent labels from intents.json."""
    with intents_path.open("r", encoding="utf-8") as f:
        data = json.load(f)

    texts: list[str] = []
    labels: list[str] = []
    for intent_entry in data.get("intents", []):
        tag = intent_entry["tag"]
        for pattern in intent_entry["patterns"]:
            texts.append(pattern)
            labels.append(tag)

    return texts, labels


def build_pipeline() -> Pipeline:
    """Create the scikit-learn TF-IDF + LogisticRegression pipeline."""
    return Pipeline(
        [
            (
                "tfidf",
                TfidfVectorizer(
                    ngram_range=(1, 2),
                    lowercase=True,
                    sublinear_tf=True,
                ),
            ),
            (
                "clf",
                LogisticRegression(
                    C=5.0,
                    max_iter=1000,
                    random_state=42,
                ),
            ),
        ]
    )


def train_and_save_model(
    intents_path: Path = INTENTS_PATH,
    model_path: Path = MODEL_PATH,
    verbose: bool = True,
) -> Pipeline:
    """Evaluate on a stratified split, then train on all utterances and persist via joblib."""
    texts, labels = load_dataset(intents_path)

    X_train, X_test, y_train, y_test = train_test_split(
        texts,
        labels,
        test_size=0.20,
        stratify=labels,
        random_state=42,
    )

    eval_pipeline = build_pipeline()
    eval_pipeline.fit(X_train, y_train)
    y_pred = eval_pipeline.predict(X_test)

    if verbose:
        unique_labels = sorted(set(labels))
        print("=== IntelliMate AI Intent Classifier Evaluation (20% Hold-out) ===")
        print(classification_report(y_test, y_pred, labels=unique_labels, zero_division=0))
        cm = confusion_matrix(y_test, y_pred, labels=unique_labels)
        print("Confusion Matrix (rows=true, cols=pred):")
        print("Labels:", unique_labels)
        print(np.array2string(cm))

    # Fit final production pipeline on full dataset
    final_pipeline = build_pipeline()
    final_pipeline.fit(texts, labels)
    model_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(final_pipeline, model_path)

    if verbose:
        print(f"Saved trained intent pipeline to {model_path}")

    return final_pipeline


if __name__ == "__main__":
    train_and_save_model(verbose=True)
