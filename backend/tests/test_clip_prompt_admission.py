import subprocess

import pytest
from conftest import LOOK, OTHER_LOOK
from api import routes_shots


def clip(studio, project="film", **fields):
    return studio.http.post("/api/shots/video", json={
        "project_id": project, "shot_id": f"{project}-1", "prompt": "A rider gallops, neon style",
        "model_id": "ltx_video_2_3", **fields})


def retake(studio, project="film", **fields):
    return studio.http.post("/api/shots/retake", params={
        "project_id": project, "shot_id": f"{project}-1", "start_seconds": 1, "end_seconds": 3,
        "prompt": "A rider gallops, neon style", "model_id": "ltx_video_2_3", **fields})


ADMISSIONS = [clip, retake]


@pytest.fixture(autouse=True)
def cutter(generation, monkeypatch):
    calls = []
    monkeypatch.setattr(subprocess, "run", lambda *args, **options: calls.append(args))
    monkeypatch.setattr(routes_shots, "_video_jobs", {})
    for project in ("film", "other", "plain"):
        shots = generation.read(project, "shots.json")
        shots[0]["video_clip_path"] = f"/assets/{project}/clip.mp4"
        generation.write(project, "shots.json", shots)
    return calls


@pytest.mark.parametrize("admit", ADMISSIONS)
@pytest.mark.parametrize("model", ["ltx_video_2_3", "fal_seedance_2_5"])
def test_motion_stays_and_the_look_of_the_film_has_precedence(generation, admit, model):
    for project in ("film", "other", "plain"):
        response = admit(generation, project, model_id=model)
        assert response.status_code == 200 and response.json()["take_id"]
    first, second, third = generation.driver(model).prompts
    assert first.index("rider gallops") < first.index(LOOK) < first.index("precedence")
    assert OTHER_LOOK in second and LOOK not in second
    assert "Visual style" not in third and "rider gallops" in third


@pytest.mark.parametrize("admit", ADMISSIONS)
def test_refusal_starts_nothing_and_a_corrected_request_works(generation, cutter, admit):
    generation.assert_refused(admit(generation, prompt="Вершник мчить"))
    generation.assert_refused(admit(generation, look_source_project_id="other"), 403, "generation.look_source_rejected")
    assert cutter == [] and routes_shots._video_jobs == {}
    generation.approve("film", "Bright pastel colours.")
    assert admit(generation, look_source_project_id="film").status_code == 200
    [prompt] = generation.local.prompts
    assert "pastel" in prompt and LOOK not in prompt


@pytest.mark.parametrize("admit", ADMISSIONS)
def test_an_oversized_request_is_refused_without_repeating_it(generation, admit):
    response = admit(generation, prompt="rider " * 700)
    generation.assert_refused(response, code="generation.invalid_request")
    assert "rider" not in response.text


def test_the_scene_and_the_dialogue_are_part_of_the_prepared_text(generation):
    shots = generation.read("film", "shots.json")
    shots[0]["assets"] = [{"asset_id": "a", "asset_name": "Оксана", "role": "character"}]
    generation.write("film", "shots.json", shots)
    assert clip(generation, model_id="minimax_h3", prompt="@Оксана says: Ходімо додому!").status_code == 200
    [prompt] = generation.local.prompts
    assert "A quiet street" in prompt and "<d>[English] Ходімо додому!</d>" in prompt
    generation.write("film", "scenes.json", [{"id": "film-scene", "description": "Тиха вулиця"}])
    assert clip(generation).status_code == 422


def test_the_saved_request_does_not_repeat_the_look(generation):
    assert clip(generation).status_code == 200
    [job] = routes_shots._video_jobs.values()
    assert "rider" in str(job["request"]) and LOOK not in str(job["request"])
