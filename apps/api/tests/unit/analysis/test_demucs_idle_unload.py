"""The Demucs model is dropped after an idle period, never while a separation runs."""

import time

import pytest

from music_world.analysis.infrastructure import demucs_separator as demucs


@pytest.fixture(autouse=True)
def _clean_state(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(demucs, "_models", {"htdemucs": object()})
    monkeypatch.setattr(demucs, "_active", 0)
    monkeypatch.setattr(demucs, "_release_memory", lambda: None)


def test_unloads_after_the_idle_period(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(demucs, "_last_used", time.monotonic() - 120)
    assert demucs.unload_idle_model(60) is True
    assert demucs._models == {}


def test_keeps_a_recently_used_model(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(demucs, "_last_used", time.monotonic())
    assert demucs.unload_idle_model(60) is False
    assert "htdemucs" in demucs._models


def test_never_unloads_while_a_separation_runs(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(demucs, "_last_used", time.monotonic() - 3600)
    monkeypatch.setattr(demucs, "_active", 1)
    assert demucs.unload_idle_model(60) is False
    assert "htdemucs" in demucs._models


def test_nothing_to_unload_is_a_no_op() -> None:
    monkeypatch_models: dict[str, object] = {}
    demucs._models = monkeypatch_models
    assert demucs.unload_idle_model(0) is False
