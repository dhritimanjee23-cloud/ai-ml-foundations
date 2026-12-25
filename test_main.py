import time

import pytest
from fastapi.testclient import TestClient

from main import app

client = TestClient(app)

FIRST_CLASS_FEMALE = {
    "pclass": 1,
    "sex": "female",
    "age": 28,
    "sibsp": 0,
    "parch": 0,
    "fare": 100.0,
    "embarked": "C",
}

THIRD_CLASS_MALE = {
    "pclass": 3,
    "sex": "male",
    "age": 30,
    "sibsp": 0,
    "parch": 0,
    "fare": 7.75,
    "embarked": "S",
}


def test_root_and_health():
    root_res = client.get("/")
    assert root_res.status_code == 200

    health_res = client.get("/health")
    assert health_res.status_code == 200
    assert health_res.json() == {"status": "ok", "model_loaded": True}


def test_predict_valid_response_shape():
    res = client.post("/predict", json=FIRST_CLASS_FEMALE)
    assert res.status_code == 200

    data = res.json()
    assert data["survived_prediction"] in (0, 1)
    assert 0.0 <= data["survival_probability"] <= 1.0
    assert len(data["top_drivers"]) == 3

    for driver in data["top_drivers"]:
        assert {"feature", "impact", "direction"} <= driver.keys()
        assert driver["direction"] in ("increases_survival", "decreases_survival")


def test_model_direction_sanity():
    # Plain-English sanity check: a 1st-class woman should beat a 3rd-class man
    p_high = client.post("/predict", json=FIRST_CLASS_FEMALE).json()["survival_probability"]
    p_low = client.post("/predict", json=THIRD_CLASS_MALE).json()["survival_probability"]
    assert p_high > p_low, f"Expected {p_high} > {p_low}"


def test_predict_boundary_values():
    # Low edge (checks age=0, fare=0, family_size=1 -> zero divide-by-zero bugs)
    low_edge = {**THIRD_CLASS_MALE, "age": 0, "fare": 0.0}
    assert client.post("/predict", json=low_edge).status_code == 200

    # High edge allowed by Pydantic
    high_edge = {**FIRST_CLASS_FEMALE, "age": 120, "sibsp": 20, "parch": 20}
    assert client.post("/predict", json=high_edge).status_code == 200


@pytest.mark.parametrize(
    "bad_field, bad_value",
    [
        ("age", -5),
        ("age", 150),
        ("age", "twenty"),  # wrong data type
        ("pclass", 4),
        ("sex", "other"),
        ("sibsp", -1),
        ("parch", 25),
        ("fare", -10.0),
        ("embarked", "Z"),
    ],
)
def test_predict_rejects_invalid_values(bad_field, bad_value):
    payload = {**FIRST_CLASS_FEMALE, bad_field: bad_value}
    res = client.post("/predict", json=payload)
    assert res.status_code == 422


def test_predict_rejects_missing_field():
    payload = {k: v for k, v in FIRST_CLASS_FEMALE.items() if k != "age"}
    res = client.post("/predict", json=payload)
    assert res.status_code == 422


def test_cors_allows_local_react():
    # Simulates the browser preflight check React (Vite port 5173) sends tomorrow
    res = client.options(
        "/predict",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert res.status_code == 200
    assert res.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_predict_latency():
    # Warm-up call so first-request overhead doesn't skew the average
    client.post("/predict", json=FIRST_CLASS_FEMALE)

    runs = 5
    start = time.perf_counter()
    for _ in range(runs):
        res = client.post("/predict", json=FIRST_CLASS_FEMALE)
        assert res.status_code == 200
    avg_ms = ((time.perf_counter() - start) / runs) * 1000

    print(f"\nAverage inference latency: {avg_ms:.1f} ms")
    assert avg_ms < 250, f"Latency {avg_ms:.1f} ms exceeded 250 ms target"