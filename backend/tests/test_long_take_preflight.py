import pytest
from conftest import LOOK

TEXT_KEYFRAMES = {"keyframe_paths": ["/assets/film/a.png", "", ""]}


def assert_nothing_started(studio, response, **expected):
    studio.assert_refused(response, **expected)
    assert studio.keyframes.jobs == []


def test_a_late_segment_stops_the_whole_take(long_take):
    response = long_take.start(keyframe_prompts=["", "The rider stops", "Вершник повертається"])
    assert_nothing_started(long_take, response)
    assert "Вершник повертається" in response.json()["message"]
    assert long_take.start().status_code == 200


def test_a_late_keyframe_of_another_model_stops_the_whole_take(long_take, monkeypatch):
    prepare = long_take.keyframes.prepare_prompt

    async def fail_on_the_last(request):
        if "turns" in request.prompt:
            raise ValueError("broken workflow")
        return await prepare(request)
    monkeypatch.setattr(long_take.keyframes, "prepare_prompt", fail_on_the_last)
    assert_nothing_started(long_take, long_take.start(**TEXT_KEYFRAMES))


@pytest.mark.parametrize(("fields", "expected"), [
    ({"look_source_project_id": "other"}, {"status": 403, "code": "generation.look_source_rejected"}),
    ({"prompt": "rider " * 700}, {"code": "generation.invalid_request"}),
    ({"negative_prompt": "розмите тло"}, {}),
])
def test_other_refusals_start_nothing(long_take, fields, expected):
    assert_nothing_started(long_take, long_take.start(**fields), **expected)


def test_every_unit_is_frozen_with_the_look_of_the_request(long_take, capsys):
    job = long_take.start(**TEXT_KEYFRAMES).json()
    assert (job["status"], job["total_segments"], long_take.jobs) == ("generating", 2, [])
    long_take.approve("film", "Bright pastel colours.")
    long_take.write("film", "scenes.json", [])
    for _ in range(2):
        long_take.poll(job["job_id"])
        long_take.finish(long_take.keyframes)
        long_take.poll(job["job_id"])
    long_take.finish(long_take.local)
    long_take.poll(job["job_id"])
    keyframes, segments = long_take.keyframes.prompts, long_take.local.prompts
    assert ["stops" in keyframes[0], "turns" in keyframes[1]] == [True, True]
    assert ["stops" in segments[0], "turns" in segments[1]] == [True, True]
    assert all(LOOK in prompt and "pastel" not in prompt and "A quiet street" in prompt for prompt in keyframes + segments)
    frames = [(request.first_frame_path, request.last_frame_path) for request, _ in long_take.local.jobs]
    assert frames == [("/assets/film/a.png", "/assets/generated/0.png"), ("/assets/generated/0.png", "/assets/generated/1.png")]
    assert "rider" not in capsys.readouterr().out
