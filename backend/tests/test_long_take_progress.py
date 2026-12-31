import asyncio
import json
import shutil

import pytest
from conftest import LOOK
from api import routes_shots
from core.drivers.base import GenerationStatus

FAILED = GenerationStatus.FAILED


def poll_together(job_id, count=5):
    async def run():
        return await asyncio.gather(*(routes_shots.check_long_take_status(job_id) for _ in range(count)))
    return asyncio.run(run())


def slow_submit(monkeypatch, driver):
    submit = driver.generate_prepared

    async def slowly(request, prompt):
        await asyncio.sleep(0.01)
        return await submit(request, prompt)
    monkeypatch.setattr(driver, "generate_prepared", slowly)


def test_concurrent_polls_start_each_unit_once(long_take, monkeypatch):
    slow_submit(monkeypatch, long_take.local)
    slow_submit(monkeypatch, long_take.keyframes)
    job = long_take.start(keyframe_paths=["/assets/film/a.png", "/assets/film/b.png", ""]).json()["job_id"]
    poll_together(job)
    assert len(long_take.keyframes.jobs) == 1
    long_take.finish(long_take.keyframes)
    poll_together(job)
    assert len(long_take.local.jobs) == 1
    long_take.finish(long_take.local)
    poll_together(job)
    assert len(long_take.local.jobs) == 2
    long_take.finish(long_take.local, status=FAILED)
    poll_together(job)
    assert len(long_take.local.jobs) == 3
    long_take.finish(long_take.local)
    poll_together(job, 1)
    result = long_take.poll(job).json()
    assert result["status"] == "completed" and result["video_url"].endswith("_longtake.mp4")
    assert len(long_take.stitched) == 1
    [take] = long_take.read("film", "shots.json")[0]["video_takes"]
    assert take["id"] == result["take_id"] and LOOK not in str(take)


def test_a_retry_repeats_the_text_with_a_new_seed_and_then_saves_the_finished_part(long_take):
    job = long_take.start().json()["job_id"]
    long_take.finish(long_take.local)
    long_take.poll(job)
    long_take.approve("film", "Bright pastel colours.")
    long_take.finish(long_take.local, status=FAILED)
    long_take.poll(job)
    (_, _), (first, text), (second, repeated) = long_take.local.jobs
    assert text == repeated and first.seed != second.seed
    long_take.finish(long_take.local, status=FAILED)
    result = long_take.poll(job).json()
    assert (result["status"], result["progress"]) == ("partial_failure", {"current": 1, "total": 2})
    assert result["video_url"] and len(long_take.local.jobs) == 3
    [take] = long_take.read("film", "shots.json")[0]["video_takes"]
    assert (take["partial"], take["segment_count"], take["total_segments"]) == (True, 1, 2)
    assert long_take.poll(job).json() == result


def test_a_first_segment_that_fails_twice_leaves_no_take(long_take):
    job = long_take.start().json()["job_id"]
    for _ in range(2):
        long_take.finish(long_take.local, status=FAILED)
        result = long_take.poll(job).json()
    assert result["status"] == "failed" and "No memory" in result["error"]
    assert long_take.read("film", "shots.json")[0]["video_takes"] == []


@pytest.mark.parametrize("lost", ["keyframes", "local"])
def test_an_unconfirmed_start_is_not_repeated(long_take, monkeypatch, lost):
    calls = []

    async def lose(request, prompt):
        calls.append(prompt)
        raise ConnectionError(prompt.prompt)
    job = long_take.start(keyframe_paths=["/assets/film/a.png", "/assets/film/b.png", ""]).json()["job_id"]
    if lost == "local":
        long_take.poll(job)
        long_take.finish(long_take.keyframes)
    monkeypatch.setattr(getattr(long_take, lost), "generate_prepared", lose)
    result = long_take.poll(job).json()
    assert result["status"] == "failed" and "rider" not in result["error"]
    long_take.poll(job)
    assert len(calls) == 1


def test_a_failed_keyframe_ends_the_take(long_take):
    job = long_take.start(keyframe_paths=["/assets/film/a.png", "/assets/film/b.png", ""]).json()["job_id"]
    long_take.poll(job)
    long_take.finish(long_take.keyframes, status=FAILED)
    assert long_take.poll(job).json()["status"] == "failed"
    assert long_take.local.jobs == []


def test_the_admitted_model_stays_after_the_choice_changes(long_take, monkeypatch):
    job = long_take.start().json()["job_id"]
    monkeypatch.setattr(routes_shots, "get_video_driver", lambda model_id: None)
    long_take.finish(long_take.local)
    assert long_take.poll(job).json()["status"] == "generating"
    assert len(long_take.local.jobs) == 2


@pytest.mark.parametrize("recreated", [True, False])
def test_a_late_result_never_lands_in_another_film(long_take, recreated):
    job = long_take.start().json()["job_id"]
    long_take.finish(long_take.local)
    long_take.poll(job)
    long_take.finish(long_take.local)
    shutil.rmtree(long_take.vault / "film")
    if recreated:
        (long_take.vault / "film").mkdir()
        long_take.write("film", "project.json", {"created_at": "2027-01-01T00:00:00"})
        long_take.write("film", "shots.json", [{"id": "film-1", "video_takes": []}])
    result = long_take.poll(job).json()
    assert result["status"] == "failed" and long_take.stitched == []
    if recreated:
        assert json.loads((long_take.vault / "film" / "shots.json").read_text()) == [{"id": "film-1", "video_takes": []}]
    else:
        assert not (long_take.vault / "film").exists()


def test_a_late_clip_never_lands_in_another_film(long_take):
    job = long_take.http.post("/api/shots/video", json={
        "project_id": "film", "shot_id": "film-1", "prompt": "A rider", "model_id": "ltx_video_2_3"}).json()["job_id"]
    long_take.finish(long_take.local)
    shutil.rmtree(long_take.vault / "film")
    response = long_take.http.get(f"/api/shots/video/status/{job}", params={"model_id": "ltx_video_2_3"})
    assert response.status_code == 200
    assert not (long_take.vault / "film").exists()
