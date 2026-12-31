import pytest
from conftest import LOOK, OTHER_LOOK
from core.drivers import comfy_camera
from core.drivers.base import GenerationStatus, ImageGenerationResponse
from core.schemas.camera import CameraAnglePreset


def angles(studio, project="film", **fields):
    return studio.http.post("/api/shots/angles", json={
        "source_image_path": f"/assets/{project}/shots/{project}-1/frame.png", "angles": ["side_left", "overhead"],
        "base_prompt": "A rider by a lamp", **fields})


def test_every_angle_has_the_look_of_the_film_that_owns_the_image(generation):
    for project, look in (("film", LOOK), ("other", OTHER_LOOK), ("plain", None)):
        body = angles(generation, project).json()
        assert [job["angle"] for job in body["sub_jobs"]] == ["side_left", "overhead"]
        prompts = generation.local.prompts[-2:]
        assert all("<sks>" in prompt and "rider" in prompt for prompt in prompts)
        assert all((look in prompt) if look else ("Visual style" not in prompt) for prompt in prompts)
    assert len({job["sub_job_id"] for job in body["sub_jobs"]}) == 2


def test_every_preset_can_be_prepared(generation):
    presets = [preset.value for preset in CameraAnglePreset]
    assert angles(generation, angles=presets, base_prompt=None).status_code == 200
    assert len(generation.jobs) == len(presets)


def test_a_late_failure_starts_no_angle(generation, monkeypatch):
    prepare = generation.local.prepare_prompt
    calls = []

    async def fail_later(request):
        calls.append(request)
        if len(calls) == 2:
            raise ValueError("broken workflow")
        return await prepare(request)
    monkeypatch.setattr(generation.local, "prepare_prompt", fail_later)
    generation.assert_refused(angles(generation))
    assert len(calls) == 2


def test_other_language_and_foreign_sources_are_refused(generation):
    generation.assert_refused(angles(generation, base_prompt="Вершник біля ліхтаря"))
    generation.assert_refused(angles(generation, look_source_project_id="other"), 403, "generation.look_source_rejected")
    generation.assert_refused(angles(generation, project_id="other"), 404, "generation.not_found")
    assert angles(generation, project_id="film").status_code == 200


@pytest.mark.parametrize("path", ["frame.png", "/assets/absent/frame.png", "/assets/../film/frame.png"])
def test_an_image_outside_the_films_has_no_look(generation, path):
    assert angles(generation, source_image_path=path).status_code == 200
    assert "Visual style" not in generation.local.prompts[0]


def test_a_new_frame_in_the_shared_folder_uses_the_film_of_the_request(generation):
    (generation.vault / "generated").mkdir()
    assert angles(generation, source_image_path="/assets/generated/new.png", project_id="film").status_code == 200
    assert all(LOOK in prompt for prompt in generation.local.prompts)


def test_the_3d_camera_sends_no_text_and_keeps_its_result(generation, monkeypatch):
    calls = []

    async def generate_angles(self, req):
        calls.append(req)
        return ImageGenerationResponse(job_id="camera", status=GenerationStatus.PROCESSING)
    monkeypatch.setattr(comfy_camera.ComfyCameraDriver, "generate_angles", generate_angles)
    response = angles(generation, method="3d_camera", base_prompt="Вершник")
    assert (response.status_code, response.json()["job_id"], generation.jobs) == (200, "camera", [])
    generation.assert_refused(
        angles(generation, method="3d_camera", look_source_project_id="other"), 403, "generation.look_source_rejected")
    assert len(calls) == 1
