import os
from pathlib import Path
from typing import Literal

import joblib
import pandas as pd
import shap
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

# 1. Load the saved pipeline & SHAP explainer ONCE at startup (not per request)
MODEL_PATH = Path(__file__).resolve().parent / "model_pipeline.joblib"
model_pipeline = joblib.load(MODEL_PATH)

preprocessor = model_pipeline.named_steps["preprocess"]
rf_model = model_pipeline.named_steps["model"]
feature_names = preprocessor.get_feature_names_out()
explainer = shap.TreeExplainer(rf_model)

# 2. Initialize FastAPI + allow Vite's local React dev server (CORS)
app = FastAPI(title="Titanic Survival Predictor API", version="1.0.0")

import os

# ... keep your existing model loading & app = FastAPI(...) lines ...

DEFAULT_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

extra_origins = [
    origin.strip().rstrip("/")
    for origin in os.getenv("ALLOWED_ORIGINS", "").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(dict.fromkeys(DEFAULT_ORIGINS + extra_origins)),
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# 3. Strict input schema (Pydantic rejects missing/out-of-range fields with HTTP 422)
class PassengerInput(BaseModel):
    pclass: Literal[1, 2, 3] = Field(..., description="Ticket class (1, 2, or 3)")
    sex: Literal["male", "female"]
    age: float = Field(..., ge=0, le=120, description="Age in years")
    sibsp: int = Field(..., ge=0, le=20, description="Siblings/spouses aboard")
    parch: int = Field(..., ge=0, le=20, description="Parents/children aboard")
    fare: float = Field(..., ge=0, description="Ticket fare")
    embarked: Literal["S", "C", "Q"] = Field(..., description="Port of embarkation")

@app.get("/")
def root():
    return {"message": "Titanic Predictor API is running. Visit /docs to test it."}

@app.get("/health")
def health_check():
    return {"status": "ok", "model_loaded": True}


@app.post("/predict")
def predict(passenger: PassengerInput):
    # Recompute the exact 3 engineered features from Day 8
    family_size = passenger.sibsp + passenger.parch + 1
    is_alone = 1 if family_size == 1 else 0
    fare_per_person = passenger.fare / family_size

    row = pd.DataFrame([
        {
            "pclass": passenger.pclass,
            "sex": passenger.sex,
            "age": passenger.age,
            "sibsp": passenger.sibsp,
            "parch": passenger.parch,
            "fare": passenger.fare,
            "embarked": passenger.embarked,
            "family_size": family_size,
            "is_alone": is_alone,
            "fare_per_person": fare_per_person,
        }
    ])

    # Run full pipeline prediction
    survival_prob = float(model_pipeline.predict_proba(row)[0, 1])
    survived = int(survival_prob >= 0.5)

    # Compute per-prediction SHAP drivers
    X_trans = preprocessor.transform(row)
    X_df = pd.DataFrame(X_trans, columns=feature_names)
    shap_exp = explainer(X_df)
    values = shap_exp.values[0, :, 1] if shap_exp.values.ndim == 3 else shap_exp.values[0]

    impacts = pd.Series(values, index=feature_names)
    top_3 = impacts.reindex(impacts.abs().sort_values(ascending=False).index).head(3)

    drivers = [
        {
            "feature": str(feat),
            "impact": round(float(val), 4),
            "direction": "increases_survival" if val > 0 else "decreases_survival",
        }
        for feat, val in top_3.items()
    ]

    return {
        "survived_prediction": survived,
        "survival_probability": round(survival_prob, 4),
        "top_drivers": drivers,
    }

    