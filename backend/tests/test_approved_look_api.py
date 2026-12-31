import json

import pytest
from fastapi.testclient import TestClient

import app
from api import routes_projects
from core.logic import approved_look

CREATED = "2026-12-31T10:20:00"
LOOK = "Soft backlight and muted blue shadows."


@pytest.fixture
def studio(tmp_path, monkeypatch):
    monkeypatch.setattr(routes_projects, "VAULT_DIR", tmp_path)
    for name, meta in {"film": {"created_at": CREATED}, "undated": {}}.items():
        (tmp_path / name).mkdir()
        (tmp_path / name / "project.json").write_text(json.dumps(meta))
    client = TestClient(app.app, headers={"x-aimovie-client": "studio-cli"})
    client.vault = tmp_path
    return client


def sync(studio, project="film", **fields):
    body = {"project_created_at": CREATED, "legacy_instance_id": None,
            "approval_revision": 4, "look_text": LOOK} | fields
    return studio.put(f"/api/projects/{project}/approved-look", json=body)


def effective(studio, project="film"):
    return approved_look.snapshot(studio.vault, project).effective_look


def assert_refused(response, status, code):
    assert response.status_code == status
    body = response.json()
    assert body["code"] == code
    assert body["detail"] == body["message"]
    assert LOOK not in response.text


def test_newer_revision_and_exact_repeat_are_acknowledged_without_text(studio):
    for revision in (4, 4, 5):
        response = sync(studio, approval_revision=revision)
        assert (response.status_code, response.json()) == (200, {"approval_revision": revision})
    assert effective(studio) == approved_look.EffectiveLook(5, LOOK)


@pytest.mark.parametrize("fields", [
    {"approval_revision": 3},
    {"look_text": LOOK + " New"},
    {"approval_revision": 9, "project_created_at": "2020-01-01T00:00:00"},
    {"approval_revision": 9, "project_created_at": None, "legacy_instance_id": "other"},
])
def test_conflict_keeps_the_effective_look(studio, fields):
    assert sync(studio).status_code == 200
    assert_refused(sync(studio, **fields), 409, "look.approval_conflict")
    assert effective(studio) == approved_look.EffectiveLook(4, LOOK)


@pytest.mark.parametrize("fields", [
    {"approval_revision": -1}, {"approval_revision": 2**53}, {"approval_revision": "4"}, {"approval_revision": True},
    {"look_text": "  "}, {"look_text": None}, {"extra": LOOK},
    {"project_created_at": None}, {"legacy_instance_id": "both"}, {"project_created_at": ""},
])
def test_invalid_approval_does_not_echo_the_input(studio, fields):
    assert_refused(sync(studio, **fields), 422, "look.approval_invalid")
    assert effective(studio) is None


def test_missing_film(studio):
    assert_refused(sync(studio, "absent"), 404, "project.not_found")
    assert_refused(studio.post("/api/projects/absent/approved-look/bind", json={"confirmed": True}),
                   404, "project.not_found")


def test_unavailable_write_keeps_the_effective_look(studio, monkeypatch):
    assert sync(studio).status_code == 200

    def fail(*args):
        raise OSError(LOOK)
    with monkeypatch.context() as patch:
        patch.setattr(approved_look.os, "replace", fail)
        assert_refused(sync(studio, approval_revision=5), 503, "look.sync_unavailable")
    assert effective(studio) == approved_look.EffectiveLook(4, LOOK)


def test_undated_film_is_bound_before_sync(studio):
    path = "/api/projects/undated/approved-look/bind"
    assert_refused(studio.post(path, json={"confirmed": False}), 422, "look.approval_invalid")
    first = studio.post(path, json={"confirmed": True})
    assert first.status_code == 200
    assert studio.post(path, json={"confirmed": True}).json() == first.json()
    instance = first.json()["legacy_instance_id"]
    assert sync(studio, "undated", project_created_at=None, legacy_instance_id=instance).status_code == 200
    assert effective(studio, "undated").look_text == LOOK
    # A dated film has its own identity.
    assert_refused(studio.post("/api/projects/film/approved-look/bind", json={"confirmed": True}),
                   409, "look.approval_conflict")
