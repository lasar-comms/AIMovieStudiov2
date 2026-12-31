"""The release inventory: every way to a model, from the route to the text that the model reads.

Unlike the other tests of the routes, these use the real drivers and workflows. Only the network is replaced.
"""

import json
import subprocess
from types import SimpleNamespace

import httpx
import pytest
from conftest import LOOK, OTHER_LOOK

from api import routes_generate, routes_render, routes_shots
from core import drivers, workflows
from core.drivers import comfy_camera, comfy_image, comfy_video, fal_image, fal_video, replicate_driver
from test_generation_prompt_drivers import ComfySession, encoder_graph

UKRAINIAN = "Вершник їде"
CUSTOM = {"director_image": "image", "director_clip": "video"}
FRAME = "/assets/film/shots/film-1/frame.png"

TEXT_IMAGES = ("qwen_image", "comfy_image", "z_image", "krea2", "flux2", "director_image")
EDIT_IMAGES = ("qwen_image_edit", "flux2_kontext")
HOSTED_IMAGES = tuple(
    [f"fal_{name}" for name in fal_image.FalImageDriver.MODEL_IDS]
    + [f"replicate_{name}" for name in replicate_driver.ReplicateImageDriver.MODEL_IDS])
LOCAL_CLIPS = ("ltx_video_2_3", "minimax_h3", "director_clip")
HOSTED_CLIPS = tuple(f"fal_{name}" for name in fal_video.FalVideoDriver.MODEL_IDS)


@pytest.fixture
def release(generation, monkeypatch):
    """The films of the other tests with the real drivers. `sent` holds the texts of each started job."""
    sent = []

    class Comfy(ComfySession):
        def post(self, url, *, json):
            sent.append(list(workflows.instruction_texts(json["prompt"]).values()))
            return super().post(url, json=json)

    session = Comfy()

    async def upload(self, _session, path):
        return "uploaded.png"

    for driver in (comfy_image.ComfyImageDriver, comfy_video.ComfyVideoDriver, comfy_camera.ComfyCameraDriver):
        monkeypatch.setattr(driver, "_get_session", lambda self: session)
        if hasattr(driver, "_upload_to_comfy"):
            monkeypatch.setattr(driver, "_upload_to_comfy", upload)
    monkeypatch.setattr(comfy_image.ComfyImageDriver, "_resolve_local_path", lambda self, path: path)
    monkeypatch.setattr(comfy_video.ComfyVideoDriver, "_resolve_to_local_abs", lambda self, path: path)

    def submit(endpoint, *, arguments):
        sent.append([arguments[name] for name in ("prompt", "negative_prompt") if arguments.get(name)])
        return SimpleNamespace(request_id="job")

    class Replicate:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def post(self, endpoint, *, headers, json, timeout):
            submit(json["model"], arguments=json["input"])
            return httpx.Response(201, json={"id": "job"})

    monkeypatch.setattr(fal_image.fal_client, "submit", submit)
    monkeypatch.setattr(replicate_driver.httpx, "AsyncClient", Replicate)
    monkeypatch.setenv("FAL_KEY", "test")
    monkeypatch.setenv("REPLICATE_API_TOKEN", "test")

    # Workflows that the director added.
    monkeypatch.setattr("api.routes_settings.get_custom_workflow_by_id", lambda model: {
        "category": CUSTOM[model], "display_name": model} if model in CUSTOM else None)
    for driver in (comfy_image.ComfyImageDriver, comfy_video.ComfyVideoDriver):
        load = driver._load_workflow
        monkeypatch.setattr(driver, "_load_workflow", lambda self, name, load=load: (
            encoder_graph("{prompt}", "{negative_prompt}") if name in CUSTOM else load(self, name)))
    for cache in ("_comfy_image_cache", "_comfy_video_cache"):
        monkeypatch.setattr(drivers, cache, {})
    for module in (routes_shots, routes_generate, routes_render):
        for name in ("get_image_driver", "get_video_driver"):
            if hasattr(module, name):
                monkeypatch.setattr(module, name, getattr(drivers, name))
    monkeypatch.setattr(routes_shots, "_long_take_jobs", {})
    # A retake cuts its two frames out of the selected take with ffmpeg.
    monkeypatch.setattr(subprocess, "run", lambda *args, **options: None)
    monkeypatch.setattr(routes_shots, "_video_jobs", {})
    generation.sent = sent
    return generation


def frame(studio, model, text="A rider passes", **fields):
    return studio.http.post("/api/shots/frame", json={
        "project_id": "film", "shot_id": "film-1", "model_id": model, "prompt": text,
        "reference_image_paths": [] if model in TEXT_IMAGES else [FRAME], **fields})


def variation(studio, model, text="A rider passes"):
    return studio.http.post("/api/shots/variation", json={
        "project_id": "film", "source_shot_id": "film-1", "name": "Closer", "model_id": model, "prompt": text})


def angles(studio, model, text="A rider passes"):
    return studio.http.post("/api/shots/angles", json={
        "project_id": "film", "source_image_path": FRAME, "angles": ["front", "back"], "method": model, "base_prompt": text})


def image(studio, model, text="A rider passes"):
    return studio.http.post("/api/generate/image", params={
        "project_id": "film", "model_id": model, "prompt": text}, json=[] if model in TEXT_IMAGES else [FRAME])


def clip(studio, model, text="A rider passes", **fields):
    return studio.http.post("/api/shots/video", json={
        "project_id": "film", "shot_id": "film-1", "model_id": model, "prompt": text, "skip_continuity": True, **fields})


def retake(studio, model, text="A rider passes"):
    shots = studio.read("film", "shots.json")
    shots[0]["video_clip_path"] = "/assets/film/shots/film-1/take.mp4"
    studio.write("film", "shots.json", shots)
    return studio.http.post("/api/shots/retake", params={
        "project_id": "film", "shot_id": "film-1", "start_seconds": 0, "end_seconds": 2, "model_id": model, "prompt": text})


def render(studio, model, text="A rider passes"):
    return studio.http.post("/api/render/video", params={"project_id": "film", "model_id": model, "prompt": text})


def long_take(studio, model, text="A rider passes"):
    return studio.http.post("/api/shots/long-take", json={
        "project_id": "film", "shot_id": "film-1", "model_id": model, "prompt": "A square",
        "keyframe_paths": [FRAME, FRAME, FRAME], "keyframe_prompts": ["", "A rider passes", text]})


def by_mode(**fields):
    def admit(studio, model, text="A rider passes"):
        return clip(studio, model, text, first_frame_path=FRAME, **fields)
    admit.__name__ = "clip_" + "_".join([fields["mode"], *sorted(set(fields) - {"mode"})])
    return admit


PATHS = [
    *((admit, model) for admit in (frame, image) for model in TEXT_IMAGES + EDIT_IMAGES + HOSTED_IMAGES),
    *((variation, model) for model in EDIT_IMAGES + HOSTED_IMAGES),  # A variation needs its source frame.
    *((retake, model) for model in LOCAL_CLIPS + HOSTED_CLIPS),
    (angles, "qwen_multiangle"),
    *((admit, model) for admit in (clip, by_mode(mode="i2v"), render) for model in LOCAL_CLIPS + HOSTED_CLIPS),
    *((by_mode(mode="i2v", last_frame_path=FRAME), model) for model in ("ltx_video_2_3", "minimax_h3")),
    (by_mode(mode="ia2v", reference_audio_path="/assets/film/a.wav"), "ltx_video_2_3"),
    (by_mode(mode="r2v", reference_image_paths=[FRAME]), "minimax_h3"),
    *((long_take, model) for model in ("ltx_video_2_3", "minimax_h3", "fal_seedance", "fal_seedance_2", "fal_seedance_2_5")),
]
IDS = [f"{admit.__name__}-{model}" for admit, model in PATHS]


@pytest.mark.parametrize(("admit", "model"), PATHS, ids=IDS)
def test_the_model_reads_the_look_of_its_own_film(release, admit, model):
    response = admit(release, model)
    assert response.status_code == 200, response.text
    assert release.sent, response.text
    assert all(LOOK in " ".join(texts) for texts in release.sent)
    assert all("rider passes" in " ".join(texts) for texts in release.sent)
    assert OTHER_LOOK not in json.dumps(release.sent)
    # A repeated request takes the approval that is in effect by then.
    release.sent.clear()
    release.approve("film", "Bright pastel colours.")
    assert admit(release, model).status_code == 200
    assert release.sent and all("Bright pastel colours." in " ".join(texts) and LOOK not in " ".join(texts)
                                for texts in release.sent)


@pytest.mark.parametrize(("admit", "model"), [
    path for path in PATHS if not path[1].startswith(("fal_", "replicate_"))
], ids=[name for name in IDS if "-fal_" not in name and "-replicate_" not in name])
def test_a_local_model_is_not_started_with_another_language(release, admit, model):
    response = admit(release, model, UKRAINIAN)
    assert (response.status_code, response.json()["code"]) == (422, "generation.prompt_preparation_failed"), response.text
    assert UKRAINIAN in response.json()["message"]
    assert release.sent == []


def test_a_model_without_its_workflow_is_refused(release):
    for admit in (clip, render, long_take):
        response = admit(release, "wan_video")
        assert response.json()["code"] == "generation.prompt_preparation_failed", response.text
    assert release.sent == []


@pytest.mark.parametrize("project", ["film", "plain"])
def test_missing_keyframes_are_drawn_in_the_same_look(release, project):
    response = release.http.post("/api/shots/long-take", json={
        "project_id": project, "shot_id": f"{project}-1", "model_id": "ltx_video_2_3", "prompt": "A square",
        "keyframe_paths": [FRAME, "", FRAME], "keyframe_prompts": ["", "A rider passes", ""]})
    assert response.status_code == 200, response.text
    release.approve(project, "Bright pastel colours.")
    release.http.get(f"/api/shots/long-take/status/{response.json()['job_id']}")
    [texts] = release.sent
    assert "rider passes" in texts[0] and "pastel" not in texts[0]
    assert (LOOK in texts[0]) == (project == "film")


def test_every_registered_model_is_in_the_inventory(release):
    images = {info.driver_id for info in drivers.list_image_drivers()}
    clips = {info.driver_id for info in drivers.list_video_drivers()}
    assert images <= {*TEXT_IMAGES, *EDIT_IMAGES, *HOSTED_IMAGES, "qwen_multiangle"}
    assert clips <= {*LOCAL_CLIPS, *HOSTED_CLIPS, "wan_video"}


def test_every_route_that_can_start_a_model_is_classified():
    """A new route fails here until someone decides whether it sends a prompt."""
    tested = {"/shots/frame", "/shots/variation", "/shots/angles", "/shots/video", "/shots/retake", "/shots/long-take",
              "/generate/image", "/render/video"}
    library = {"/generate/asset-sheet", "/generate/character-sheet", "/generate/turnaround-sheet"}
    without_prompt = {
        "/generate/analyze-character", "/generate/previs/render", "/generate/loras/upload", "/generate/models/upload",
        "/generate/models/upload-to", "/shots", "/shots/", "/shots/{project_id}/{shot_id}", "/shots/{project_id}/reorder",
        "/render/download/{job_id}", "/shots/video/take/select", "/shots/video/take", "/shots/video/cleanup",
    }
    found = {
        prefix + route.path
        for prefix, module in (("/shots", routes_shots), ("/generate", routes_generate), ("/render", routes_render))
        for route in module.router.routes if route.methods - {"GET", "HEAD"}
    }
    assert found - library - without_prompt - tested == set()
    assert tested <= found
