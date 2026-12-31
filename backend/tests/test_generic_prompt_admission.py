import pytest
from conftest import LOOK, OTHER_LOOK


def image(studio, model="qwen_image", **fields):
    return studio.http.post("/api/generate/image", params={"prompt": "A rider by a lamp", "model_id": model, **fields})


def video(studio, model="ltx_video_2_3", **fields):
    return studio.http.post("/api/render/video", params={"prompt": "A rider by a lamp", "model_id": model, **fields})


ADMISSIONS = [image, video]


@pytest.mark.parametrize("admit", ADMISSIONS)
@pytest.mark.parametrize("model", ["qwen_image", "fal_flux_2"])
def test_a_named_film_adds_its_look_and_standalone_work_has_none(generation, admit, model):
    for film in ({"project_id": "film"}, {"project_id": "other"}, {"project_id": "plain"}, {}):
        assert admit(generation, model, **film).status_code == 200
    first, second, third, standalone = generation.driver(model).prompts
    assert LOOK in first and OTHER_LOOK not in first
    assert OTHER_LOOK in second and LOOK not in second
    assert third == standalone == "A rider by a lamp"


@pytest.mark.parametrize("admit", ADMISSIONS)
def test_refusals_start_nothing(generation, admit):
    generation.assert_refused(admit(generation, prompt="Вершник біля ліхтаря"))
    generation.assert_refused(admit(generation, negative_prompt="розмите тло", project_id="film"))
    generation.assert_refused(admit(generation, project_id="absent"), 404, "generation.not_found")
    generation.assert_refused(admit(generation, prompt="rider " * 700), code="generation.invalid_request")
    for film in ({"project_id": "film"}, {}):
        generation.assert_refused(
            admit(generation, look_source_project_id="other", **film), 403, "generation.look_source_rejected")
    assert not (generation.vault / "absent").exists()
    assert admit(generation, "fal_flux_2", prompt="Вершник біля ліхтаря").status_code == 200
