import pytest

pytest.importorskip("torch")
from training.dataset import Sample, split_by_group  # noqa: E402


def test_no_group_leakage_and_determinism():
    samples = [Sample(f"{lab}/{g}__{k}.jpg", int(lab == "fake"), f"{lab}:{g}")
               for lab in ("real", "fake") for g in range(20) for k in range(5)]
    a, b = split_by_group(samples, seed=1), split_by_group(samples, seed=1)
    assert a == b
    groups = {k: {s.group for s in v} for k, v in a.items()}
    assert not (groups["train"] & groups["val"]) and not (groups["train"] & groups["test"]) and not (groups["val"] & groups["test"])
    assert sum(len(v) for v in a.values()) == len(samples)
    assert all(any(s.label == 1 for s in v) and any(s.label == 0 for s in v) for v in a.values())
