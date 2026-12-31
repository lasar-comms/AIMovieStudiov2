import asyncio
import json
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from api import routes_assets, routes_projects
import app
from core.logic import approved_look


@pytest.fixture
def vault(tmp_path, monkeypatch):
    monkeypatch.setattr(routes_projects, "VAULT_DIR", tmp_path)
    monkeypatch.setattr(routes_assets, "VAULT_DIR", tmp_path)
    return tmp_path


def project(vault, name="film", created_at="2026-12-31T10:20:00"):
    folder = vault / name
    folder.mkdir()
    if created_at is not None:
        (folder / "project.json").write_text(json.dumps({"created_at": created_at}))
    return folder


def sync(vault, identity, revision, text="  Туман і зерно.  "):
    return approved_look.sync_approval(vault, identity, revision, text)


def test_revision_is_exact_atomic_and_isolated(vault, monkeypatch):
    project(vault)
    project(vault, "other")
    film = approved_look.snapshot(vault, "film")
    other = approved_look.snapshot(vault, "other")
    assert film.effective_look is None
    expected = sync(vault, film.identity, 1)
    assert expected.look_text == "  Туман і зерно.  "
    assert sync(vault, film.identity, 1) == expected
    assert approved_look.snapshot(vault, "other") == other
    for revision, text in [(0, "stale"), (1, "conflict")]:
        with pytest.raises(approved_look.ApprovedLookError):
            sync(vault, film.identity, revision, text)

    def fail_replace(*args):
        raise OSError("failed to replace")
    monkeypatch.setattr(approved_look.os, "replace", fail_replace)
    with pytest.raises(approved_look.ApprovedLookError):
        sync(vault, film.identity, 2, "new")
    assert approved_look.snapshot(vault, "film").effective_look == expected


def test_legacy_binding_is_stable_and_expires_on_project_recreation(vault):
    project(vault, created_at=None)
    original = approved_look.snapshot(vault, "film").identity
    assert original.project_created_at is None
    assert original.legacy_instance_id
    assert approved_look.snapshot(vault, "film").identity == original
    sync(vault, original, 10)
    asyncio.run(routes_projects.delete_project("film", delete_agent_files=False))
    with pytest.raises(approved_look.ApprovedLookError):
        sync(vault, original, 11)
    project(vault, created_at=None)
    with pytest.raises(approved_look.ApprovedLookError):
        sync(vault, original, 11)
    assert not (vault / "film" / approved_look.PRIVATE_NAMESPACE).exists()
    current = approved_look.snapshot(vault, "film")
    assert current.identity != original
    assert approved_look.snapshot(vault, "film") == current


def test_concurrent_approvals_leave_the_latest_committed_revision(vault):
    project(vault)
    identity = approved_look.snapshot(vault, "film").identity

    def attempt(revision):
        try:
            sync(vault, identity, revision, f"look {revision}")
        except approved_look.ApprovedLookError as error:
            assert error.code == "approval_conflict"

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(attempt, [2, 4, 1, 3]))
    assert approved_look.snapshot(vault, "film").effective_look.approval_revision == 4


def test_corrupt_private_state_does_not_look_like_no_approval(vault):
    folder = project(vault)
    identity = approved_look.snapshot(vault, "film").identity
    sync(vault, identity, 1)
    (folder / approved_look.PRIVATE_NAMESPACE / "approved-look.json").write_text("{")
    with pytest.raises(approved_look.ApprovedLookError):
        approved_look.snapshot(vault, "film")


def test_private_paths_stay_out_of_asset_and_project_responses(vault):
    folder = project(vault)
    identity = approved_look.snapshot(vault, "film").identity
    sync(vault, identity, 1, "private text")
    private_path = folder / approved_look.PRIVATE_NAMESPACE / "approved-look.json"
    images = folder / "images"
    images.mkdir()
    alias = images / "look.png"
    alias.symlink_to(private_path)
    public = images / "public.png"
    public.write_bytes(b"public")
    assets_app = FastAPI()
    assets_app.mount("/assets", app.PrivateVaultFiles(directory=vault))
    client = TestClient(assets_app)

    assert client.get(f"/assets/film/{approved_look.PRIVATE_NAMESPACE}/approved-look.json").status_code == 404
    assert client.get("/assets/film/images/look.png").status_code == 404
    assert client.get("/assets/film/images/public.png").content == b"public"
    images = asyncio.run(routes_assets.list_images("film"))["images"]
    assert [image["filename"] for image in images] == ["public.png"]
    assert "private text" not in asyncio.run(routes_projects.get_project("film")).model_dump_json()
