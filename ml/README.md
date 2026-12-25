# Machine Learning Pipeline (`ml/`)

This directory contains the offline training pipeline for **Mental Health Care**.

> **Disclaimer:** Model outputs are educational and informational estimates based on historical survey patterns. They are **not** clinical diagnoses, screening tools, or medical advice.

---

## Dataset Source

- **Name:** OSMI 2014 Mental Health in Tech Survey (`survey.csv`)
- **Publisher:** Open Sourcing Mental Illness (OSMI)
- **License:** CC BY 4.0 / CC-BY-SA 4.0 (free to share and adapt with attribution)
- **Primary archives:**
  - Figshare DOI: `10.6084/m9.figshare.5579458`
  - OpenML Dataset ID: `46719`
  - Public CSV mirror used for download: `https://raw.githubusercontent.com/Datajacker/Mental_Health_in_Tech/master/survey.csv`
- **Local path (ignored by Git):** `ml/data/raw/survey.csv`
- **Target column:** `treatment` (`"Yes"` or `"No"` — whether the respondent reported seeking treatment for a mental health condition)

---

## Leakage Prevention & Preprocessing

1. **Dropped non-predictive / sparse / free-text columns:** `Timestamp`, `comments`, `state`, `Country`.
2. **Stateless row-wise cleaning only (before split):**
   - `Age`: values outside `[18, 100]` are converted to `NaN` (no dataset stats used).
   - `Gender`: 47 free-text variants are mapped deterministically to `"male"`, `"female"`, or `"other"`.
   - Whitespace trimmed; `"NA"` and blank strings treated as missing.
3. **Stratified train/test split:** `80% / 20%` with `random_state=42`.
4. **Fitted strictly on training data inside a scikit-learn `Pipeline`:**
   - `Age`: median imputation (`SimpleImputer(strategy="median")`).
   - `work_interfere`: constant `"Unknown"` imputation + `OneHotEncoder(handle_unknown="ignore")`.
   - Remaining 20 categorical features: most-frequent imputation + `OneHotEncoder(handle_unknown="ignore")`.
5. **Classifier:** `RandomForestClassifier(n_estimators=200, min_samples_leaf=2, class_weight="balanced", random_state=42)`.

---

## Reproducing Training (Fresh Clone)

### 1. Download the Dataset

Because raw datasets are excluded from Git (`.gitignore`), download `survey.csv` locally into `ml/data/raw/survey.csv`:

**Windows (PowerShell, from repository root):**
```powershell
New-Item -ItemType Directory -Path "ml\data\raw" -Force | Out-Null
Invoke-WebRequest `
  -Uri "https://raw.githubusercontent.com/Datajacker/Mental_Health_in_Tech/master/survey.csv" `
  -OutFile "ml\data\raw\survey.csv"
```

**macOS / Linux (from repository root):**
```bash
mkdir -p ml/data/raw
curl -L "https://raw.githubusercontent.com/Datajacker/Mental_Health_in_Tech/master/survey.csv" \
  -o ml/data/raw/survey.csv
```

*(Alternatively, download the official archive from Figshare DOI `10.6084/m9.figshare.5579458` or OpenML dataset ID `46719` and save the CSV to `ml/data/raw/survey.csv`.)*

### 2. Run the Training Script

From the repository root using the backend virtual environment:

**Windows (PowerShell):**
```powershell
.\backend\.venv\Scripts\python.exe ml\train.py
```

**macOS / Linux:**
```bash
./backend/.venv/bin/python ml/train.py
```

Outputs:
- `backend/ml_models/mental_health_rf.joblib` *(ignored by Git)*
- `backend/ml_models/model_metadata.json` *(exact feature order, allowed categories, dataset stats, model version, and evaluation metrics)*
