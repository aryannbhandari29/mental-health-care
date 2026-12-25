"""Reproducible training script for the Mental Health Care Random Forest model.

Dataset:
    OSMI 2014 Mental Health in Tech Survey (survey.csv)
    Publisher: Open Sourcing Mental Illness (OSMI)
    License: CC BY 4.0 / CC-BY-SA 4.0
    Reference: Figshare DOI 10.6084/m9.figshare.5579458 / OpenML ID 46719
    Download mirror used:
        https://raw.githubusercontent.com/Datajacker/Mental_Health_in_Tech/master/survey.csv

Notes:
    - Stateless row-wise cleaning is applied before train/test splitting so no
      dataset-level or target statistics leak into the test set.
    - All imputation and encoding are fitted strictly inside a scikit-learn
      Pipeline on the training split only.
    - Predictions represent informational survey-pattern estimates, NOT clinical
      diagnoses.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_PATH = ROOT_DIR / "ml" / "data" / "raw" / "survey.csv"
MODEL_DIR = ROOT_DIR / "backend" / "ml_models"
MODEL_PATH = MODEL_DIR / "mental_health_rf.joblib"
METADATA_PATH = MODEL_DIR / "model_metadata.json"

MODEL_VERSION = "osmi-rf-1.0.0"
RANDOM_STATE = 42
TEST_SIZE = 0.2
TARGET_COLUMN = "treatment"

NUMERIC_FEATURES = ["Age"]
UNKNOWN_IMPUTED_CATEGORICAL_FEATURES = ["work_interfere"]
MODE_IMPUTED_CATEGORICAL_FEATURES = [
    "Gender",
    "self_employed",
    "family_history",
    "no_employees",
    "remote_work",
    "tech_company",
    "benefits",
    "care_options",
    "wellness_program",
    "seek_help",
    "anonymity",
    "leave",
    "mental_health_consequence",
    "phys_health_consequence",
    "coworkers",
    "supervisor",
    "mental_health_interview",
    "phys_health_interview",
    "mental_vs_physical",
    "obs_consequence",
]
FEATURE_COLUMNS = (
    NUMERIC_FEATURES
    + UNKNOWN_IMPUTED_CATEGORICAL_FEATURES
    + MODE_IMPUTED_CATEGORICAL_FEATURES
)
OPTIONAL_FEATURES = ["self_employed", "work_interfere"]

MIN_AGE = 18
MAX_AGE = 100

MALE_TOKENS = {
    "male",
    "m",
    "man",
    "cis male",
    "cis man",
    "male (cis)",
    "make",
    "mal",
    "maile",
    "mail",
    "malr",
    "msle",
    "male-ish",
    "something kinda male?",
    "ostensibly male, unsure what that really means",
    "guy (-ish) ^_^",
}
FEMALE_TOKENS = {
    "female",
    "f",
    "woman",
    "cis female",
    "cis-female/femme",
    "female (cis)",
    "femake",
    "femail",
    "female (trans)",
    "trans-female",
    "trans woman",
}


def normalize_gender(value: Any) -> str | None:
    """Map free-text gender entries to standardized categories."""
    if value is None or (isinstance(value, float) and np.isnan(value)):
        return None
    cleaned = str(value).strip().lower()
    if not cleaned or cleaned == "na":
        return None
    if cleaned in MALE_TOKENS:
        return "male"
    if cleaned in FEMALE_TOKENS:
        return "female"
    return "other"


def clean_age(value: Any) -> float:
    """Convert Age to float; coerce out-of-range values outside [18, 100] to NaN."""
    try:
        numeric = float(value)
    except (TypeError, ValueError):
        return np.nan
    if not np.isfinite(numeric) or numeric < MIN_AGE or numeric > MAX_AGE:
        return np.nan
    return numeric


def load_and_clean_dataset(csv_path: Path) -> tuple[pd.DataFrame, pd.Series, dict[str, Any]]:
    """Load the raw survey CSV and apply stateless row-wise cleaning only."""
    if not csv_path.exists():
        raise FileNotFoundError(
            f"Dataset not found at {csv_path}. See ml/README.md for source details."
        )

    raw_df = pd.read_csv(csv_path, keep_default_na=True, na_values=["NA", ""])
    raw_rows = len(raw_df)

    # Drop exact duplicate rows (excluding nothing; pure row identity check).
    df = raw_df.drop_duplicates().copy()
    deduped_rows = len(df)

    # Drop rows with missing target label (cannot be supervised).
    df = df.dropna(subset=[TARGET_COLUMN]).copy()
    df[TARGET_COLUMN] = df[TARGET_COLUMN].astype(str).str.strip()
    df = df[df[TARGET_COLUMN].isin(["Yes", "No"])].copy()

    # Apply stateless row-wise cleaning on selected features only.
    features = pd.DataFrame(index=df.index)
    features["Age"] = df["Age"].map(clean_age)
    features["Gender"] = df["Gender"].map(normalize_gender)

    for col in FEATURE_COLUMNS:
        if col in {"Age", "Gender"}:
            continue
        features[col] = df[col].map(
            lambda v: None if pd.isna(v) or not str(v).strip() else str(v).strip()
        )

    target = df[TARGET_COLUMN].copy()

    stats = {
        "raw_rows": raw_rows,
        "after_dedup_rows": deduped_rows,
        "usable_rows": len(features),
        "target_distribution": target.value_counts().to_dict(),
        "missing_values_before_split": {
            col: int(features[col].isna().sum()) for col in FEATURE_COLUMNS
        },
        "dropped_columns": [
            col for col in raw_df.columns if col not in FEATURE_COLUMNS and col != TARGET_COLUMN
        ],
    }
    return features, target, stats


def build_pipeline(random_state: int = RANDOM_STATE) -> Pipeline:
    """Create the preprocessing + Random Forest pipeline."""
    numeric_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
        ]
    )

    unknown_categorical_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="constant", fill_value="Unknown")),
            ("encoder", OneHotEncoder(handle_unknown="ignore")),
        ]
    )

    mode_categorical_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("encoder", OneHotEncoder(handle_unknown="ignore")),
        ]
    )

    preprocessor = ColumnTransformer(
        transformers=[
            ("num", numeric_pipeline, NUMERIC_FEATURES),
            ("cat_unknown", unknown_categorical_pipeline, UNKNOWN_IMPUTED_CATEGORICAL_FEATURES),
            ("cat_mode", mode_categorical_pipeline, MODE_IMPUTED_CATEGORICAL_FEATURES),
        ],
        remainder="drop",
    )

    classifier = RandomForestClassifier(
        n_estimators=200,
        min_samples_leaf=2,
        class_weight="balanced",
        random_state=random_state,
        n_jobs=-1,
    )

    return Pipeline(
        steps=[
            ("preprocessor", preprocessor),
            ("classifier", classifier),
        ]
    )


def main() -> None:
    """Train, evaluate, and save the Random Forest pipeline and metadata."""
    print(f"Loading dataset from: {DATA_PATH}")
    X, y, data_stats = load_and_clean_dataset(DATA_PATH)

    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=TEST_SIZE,
        random_state=RANDOM_STATE,
        stratify=y,
    )

    pipeline = build_pipeline(random_state=RANDOM_STATE)

    # 5-fold stratified cross-validation strictly on the training set.
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)
    cv_scores = cross_val_score(pipeline, X_train, y_train, cv=cv, scoring="accuracy")

    # Fit on training split only, then evaluate on untouched hold-out test split.
    pipeline.fit(X_train, y_train)
    y_pred = pipeline.predict(X_test)
    labels = list(pipeline.named_steps["classifier"].classes_)

    accuracy = float(accuracy_score(y_test, y_pred))
    precision_yes = float(precision_score(y_test, y_pred, pos_label="Yes"))
    recall_yes = float(recall_score(y_test, y_pred, pos_label="Yes"))
    f1_yes = float(f1_score(y_test, y_pred, pos_label="Yes"))
    precision_macro = float(precision_score(y_test, y_pred, average="macro"))
    recall_macro = float(recall_score(y_test, y_pred, average="macro"))
    f1_macro = float(f1_score(y_test, y_pred, average="macro"))
    cm = confusion_matrix(y_test, y_pred, labels=labels).tolist()
    report_dict = classification_report(y_test, y_pred, labels=labels, output_dict=True)

    # Allowed categorical values derived strictly from the training split.
    allowed_categories: dict[str, list[str]] = {}
    for col in UNKNOWN_IMPUTED_CATEGORICAL_FEATURES + MODE_IMPUTED_CATEGORICAL_FEATURES:
        if col == "Gender":
            allowed_categories[col] = ["female", "male", "other"]
        else:
            values = sorted({str(v) for v in X_train[col].dropna().unique()})
            allowed_categories[col] = values

    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(pipeline, MODEL_PATH)

    metadata = {
        "model_version": MODEL_VERSION,
        "algorithm": "RandomForestClassifier",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "random_state": RANDOM_STATE,
        "test_size": TEST_SIZE,
        "scikit_learn_version": sklearn.__version__,
        "pandas_version": pd.__version__,
        "numpy_version": np.__version__,
        "dataset": {
            "name": "OSMI 2014 Mental Health in Tech Survey",
            "filename": "survey.csv",
            "publisher": "Open Sourcing Mental Illness (OSMI)",
            "license": "CC BY 4.0 / CC-BY-SA 4.0",
            "reference_figshare_doi": "10.6084/m9.figshare.5579458",
            "reference_openml_id": 46719,
            "download_url": (
                "https://raw.githubusercontent.com/Datajacker/"
                "Mental_Health_in_Tech/master/survey.csv"
            ),
            **data_stats,
        },
        "target_column": TARGET_COLUMN,
        "target_classes": labels,
        "feature_columns": FEATURE_COLUMNS,
        "numeric_features": {
            "Age": {"min": MIN_AGE, "max": MAX_AGE},
        },
        "optional_features": OPTIONAL_FEATURES,
        "allowed_categories": allowed_categories,
        "split_sizes": {
            "train_rows": int(len(X_train)),
            "test_rows": int(len(X_test)),
        },
        "metrics": {
            "train_cv_5fold_accuracy_mean": round(float(cv_scores.mean()), 4),
            "train_cv_5fold_accuracy_std": round(float(cv_scores.std()), 4),
            "test_accuracy": round(accuracy, 4),
            "test_precision_positive_yes": round(precision_yes, 4),
            "test_recall_positive_yes": round(recall_yes, 4),
            "test_f1_positive_yes": round(f1_yes, 4),
            "test_precision_macro": round(precision_macro, 4),
            "test_recall_macro": round(recall_macro, 4),
            "test_f1_macro": round(f1_macro, 4),
            "confusion_matrix_labels": labels,
            "confusion_matrix": cm,
            "classification_report": report_dict,
        },
        "disclaimer": (
            "Educational and informational estimate based on historical survey patterns "
            "(OSMI 2014). Not a clinical diagnosis or medical advice."
        ),
    }

    METADATA_PATH.write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")

    print("\n=== Evaluation on Held-Out Test Set ===")
    print(f"Train rows: {len(X_train)} | Test rows: {len(X_test)}")
    print(f"5-fold CV accuracy (train): {cv_scores.mean():.4f} (+/- {cv_scores.std():.4f})")
    print(f"Test accuracy:              {accuracy:.4f}")
    print(f"Test precision (Yes):       {precision_yes:.4f} | macro: {precision_macro:.4f}")
    print(f"Test recall (Yes):          {recall_yes:.4f} | macro: {recall_macro:.4f}")
    print(f"Test F1-score (Yes):        {f1_yes:.4f} | macro: {f1_macro:.4f}")
    print(f"Confusion matrix ({labels}): {cm}")
    print(f"\nSaved model artifact: {MODEL_PATH}")
    print(f"Saved metadata file:  {METADATA_PATH}")


if __name__ == "__main__":
    main()
