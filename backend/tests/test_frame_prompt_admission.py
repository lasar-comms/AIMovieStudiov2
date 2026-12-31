import pytest
from conftest import LOOK, OTHER_LOOK


def frame(studio, project="film", **fields):
    return studio.http.post("/api/shots/frame", json={
        "shot_id": f"{project}-1", "prompt": "A rider stops by a lamp", "model_id": "qwen_image", **fields})


def variation(studio, project="film", **fields):
    return studio.http.post("/api/shots/variation", json={
        "project_id": project, "source_shot_id": f"{project}-1", "name": "Closer", "prompt": "A rider turns away",
        "model_id": "qwen_image_edit", **fields})


ADMISSIONS = [frame, variation]


@pytest.mark.parametrize("admit", ADMISSIONS)
@pytest.mark.parametrize("model", ["qwen_image_edit", "fal_flux_2"])
def test_each_film_uses_its_own_look(generation, admit, model):
    for project in ("film", "other", "plain"):
        assert admit(generation, project, model_id=model).status_code == 200
    first, second, third = generation.driver(model).prompts
    assert LOOK in first and OTHER_LOOK not in first and "precedence" in first and "rider" in first
    assert OTHER_LOOK in second and LOOK not in second
    assert "Visual style" not in third and "rider" in third


@pytest.mark.parametrize("admit", ADMISSIONS)
def test_a_repeated_request_uses_the_current_look(generation, admit):
    assert admit(generation).status_code == 200
    generation.approve("film", "Bright pastel colours.")
    assert admit(generation).status_code == 200
    before, after = generation.local.prompts
    assert LOOK in before and "pastel" not in before
    assert "pastel" in after and LOOK not in after


@pytest.mark.parametrize("admit", ADMISSIONS)
def test_refusal_starts_nothing_and_a_corrected_request_works(generation, admit, capsys):
    shots = generation.read("film", "shots.json")
    response = admit(generation, prompt="Вершник біля ліхтаря")
    generation.assert_refused(response)
    assert "Вершник біля ліхтаря" in response.json()["message"]
    assert generation.read("film", "shots.json") == shots
    assert admit(generation).status_code == 200
    assert len(generation.jobs) == 1
    printed = capsys.readouterr().out
    assert "rider" not in printed and "Вершник" not in printed


@pytest.mark.parametrize("admit", ADMISSIONS)
def test_a_foreign_look_source_is_refused(generation, admit):
    generation.assert_refused(admit(generation, look_source_project_id="other"), 403, "generation.look_source_rejected")
    assert admit(generation, look_source_project_id="film").status_code == 200


def test_text_added_from_the_scene_is_checked_for_a_local_model(generation):
    generation.write("film", "scenes.json", [{"id": "film-scene", "description": "Тиха вулиця вночі"}])
    generation.assert_refused(frame(generation))
    assert frame(generation, model_id="fal_flux_2").status_code == 200


def test_names_from_the_shot_keep_their_spelling(generation):
    shots = generation.read("film", "shots.json")
    shots[0]["assets"] = [{"asset_id": "a", "asset_name": "Оксана", "role": "character", "image_path": "/assets/film/a.png"}]
    generation.write("film", "shots.json", shots)
    assert frame(generation, prompt="Оксана stops by a lamp").status_code == 200
    assert "Оксана" in generation.local.prompts[0]


def test_a_frame_of_another_film_is_refused(generation):
    generation.assert_refused(frame(generation, project_id="other"), 404, "generation.not_found")
    assert frame(generation, project_id="film").status_code == 200


def test_the_saved_recipe_does_not_repeat_the_look(generation):
    assert frame(generation).status_code == 200
    recipe = generation.read("film", "shots.json")[0]["generation_recipe"]
    assert "rider" in recipe["resolved_prompt"]
    assert LOOK not in str(recipe)
