from app.ml.aggregate import aggregate_video, confidence_for, decide, sample_indices


def test_decide_bands():
    assert decide(0.9, 0.5) == "fake"
    assert decide(0.1, 0.5) == "real"
    assert decide(0.55, 0.5) == "inconclusive"
    assert decide(0.45, 0.5) == "inconclusive"


def test_confidence():
    assert confidence_for("fake", 0.8) == 0.8
    assert abs(confidence_for("real", 0.2) - 0.8) < 1e-9


def test_sample_indices():
    assert sample_indices(0, 10) == []
    assert sample_indices(5, 10) == [0, 1, 2, 3, 4]
    idx = sample_indices(1000, 32)
    assert idx[0] == 0 and idx[-1] == 999 and len(idx) == 32


def test_video_aggregation():
    assert aggregate_video([None, None], 0.5, 3)["verdict"] == "no_face_detected"
    assert aggregate_video([0.9, None, 0.8], 0.5, 3)["verdict"] == "inconclusive"  # too few face frames
    r = aggregate_video([0.9, 0.8, 0.95, None, 0.2], 0.5, 3)
    assert r["verdict"] == "fake" and r["suspicious"] == 3 and r["max"] == 0.95
    assert aggregate_video([0.05, 0.1, 0.02], 0.5, 3)["verdict"] == "real"
