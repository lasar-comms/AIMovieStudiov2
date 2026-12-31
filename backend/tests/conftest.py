"""A small studio for tests of what the generation routes hand to a model."""

import json

import pytest
from fastapi.testclient import TestClient

import app
from api import routes_generate, routes_render, routes_shots
from core.drivers.base import (
    DriverCategory, DriverInfo, GenerationStatus, HostedPromptDriver, ImageGenerationResponse, VideoGenerationRequest,
    VideoGenerationResponse,
)
from core.logic import approved_look

LOOK = "Soft backlight and muted blue shadows."
OTHER_LOOK = "Hard noon light."


class FakeDriver(HostedPromptDriver):
    """Records the final text of each job. It never contacts a model."""

    def __init__(self, category):
        self.category = category
        self.jobs = []
        self.statuses = {}
        self.fail_next = 0

    def get_info(self):
        return DriverInfo(
            driver_id="fake", display_name="Fake", category=self.category,
            supported_features=["first_last_frame"],
        )

    async def generate(self, request):
        raise AssertionError("a route sent a prompt that was not prepared")

    async def generate_prepared(self, request, prompt):
        job_id = f"job-{id(self)}-{len(self.jobs)}"
        self.jobs.append((request, prompt))
        response = VideoGenerationResponse if isinstance(request, VideoGenerationRequest) else ImageGenerationResponse
        if self.fail_next:
            self.fail_next -= 1
            return response(job_id=job_id, status=GenerationStatus.FAILED, error_message="No memory")
        return response(job_id=job_id, status=GenerationStatus.PROCESSING)

    async def check_status(self, job_id):
        return self.statuses.get(job_id) or VideoGenerationResponse(job_id=job_id, status=GenerationStatus.PROCESSING)

    @property
    def prompts(self):
        return [prompt.prompt for _, prompt in self.jobs]


class Studio:
    def __init__(self, vault):
        self.vault = vault
        self.http = TestClient(app.app, headers={"x-aimovie-client": "studio-ui"})
        self.local = FakeDriver(DriverCategory.LOCAL)
        self.cloud = FakeDriver(DriverCategory.CLOUD)

    def driver(self, model_id="qwen_image"):
        return {"unknown": None}.get(model_id, self.cloud if model_id.startswith("fal_") else self.local)

    def write(self, project, name, value):
        (self.vault / project / name).write_text(json.dumps(value), encoding="utf-8")

    def read(self, project, name):
        return json.loads((self.vault / project / name).read_text(encoding="utf-8"))

    def approve(self, project, text):
        current = approved_look.snapshot(self.vault, project)
        revision = current.effective_look.approval_revision + 1 if current.effective_look else 1
        approved_look.sync_approval(self.vault, current.identity, revision, text)

    @property
    def jobs(self):
        return self.local.jobs + self.cloud.jobs

    def assert_refused(self, response, status=422, code="generation.prompt_preparation_failed"):
        assert response.status_code == status, response.text
        assert response.json()["code"] == code
        assert response.json()["detail"] == response.json()["message"]
        assert self.jobs == []


@pytest.fixture
def generation(tmp_path, monkeypatch):
    """Two films with different looks and one without a look. Each has a scene and two shots."""
    studio = Studio(tmp_path)
    for module in (routes_shots, routes_generate, routes_render):
        monkeypatch.setattr(module, "VAULT_DIR", tmp_path, raising=False)
        for name in ("get_image_driver", "get_video_driver"):
            if hasattr(module, name):
                monkeypatch.setattr(module, name, studio.driver)
    for project, look in {"film": LOOK, "other": OTHER_LOOK, "plain": None}.items():
        (tmp_path / project).mkdir()
        studio.write(project, "project.json", {"created_at": "2026-12-31T10:00:00"})
        studio.write(project, "assets.json", [])
        studio.write(project, "scenes.json", [{"id": f"{project}-scene", "description": "A quiet street"}])
        studio.write(project, "shots.json", [
            {"id": f"{project}-{number}", "project_id": project, "scene_id": f"{project}-scene", "name": f"Shot {number}",
             "sequence_order": number, "assets": [], "video_takes": [],
             "frame_image_path": f"/assets/{project}/shots/{project}-{number}/frame.png"}
            for number in (1, 2)
        ])
        if look:
            studio.approve(project, look)
    return studio
