import copy
import json
from types import SimpleNamespace

import httpx
import pytest

from core import workflows
from core.drivers import comfy_camera, comfy_image, comfy_video, fal_image, fal_video, replicate_driver
from core.drivers.base import GenerationStatus, ImageGenerationRequest, VideoGenerationRequest


@pytest.fixture(params=[
    *(("fal_image", model) for model in fal_image.FalImageDriver.MODEL_IDS),
    *(("fal_video", model) for model in fal_video.FalVideoDriver.MODEL_IDS),
    *(("replicate", model) for model in replicate_driver.ReplicateImageDriver.MODEL_IDS),
])
def hosted_driver(request, monkeypatch):
    provider, model = request.param
    calls = []

    def submit(endpoint, *, arguments):
        calls.append((endpoint, arguments))
        return SimpleNamespace(request_id="fixture-job")

    monkeypatch.setenv("FAL_KEY", "fixture-key")
    monkeypatch.setenv("REPLICATE_API_TOKEN", "fixture-token")
    if provider == "fal_image":
        monkeypatch.setattr(fal_image.fal_client, "submit", submit)
        driver = fal_image.FalImageDriver(model)
        yield driver, ImageGenerationRequest, calls, driver.MODEL_IDS[model]
    elif provider == "fal_video":
        monkeypatch.setattr(fal_video.fal_client, "submit", submit)
        driver = fal_video.FalVideoDriver(model)
        yield driver, VideoGenerationRequest, calls, driver.MODEL_IDS[model]
    else:
        class ReplicateClient:
            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                return None

            async def post(self, endpoint, *, headers, json, timeout):
                assert endpoint == "https://api.replicate.com/v1/predictions"
                assert headers["Authorization"] == "Bearer fixture-token"
                calls.append((json["model"], json["input"]))
                return httpx.Response(201, json={"id": "fixture-job"})

        monkeypatch.setattr(replicate_driver.httpx, "AsyncClient", ReplicateClient)
        driver = replicate_driver.ReplicateImageDriver(model)
        yield driver, ImageGenerationRequest, calls, driver.MODEL_IDS[model]


@pytest.mark.asyncio
@pytest.mark.parametrize("negative", ["no bloom", None])
async def test_hosted_prepared_text_reaches_submission(hosted_driver, negative):
    driver, request_type, calls, endpoint = hosted_driver
    request = request_type(
        prompt="A hound runs",
        negative_prompt=negative,
        extra_params={"prompt": "late override", "negative_prompt": "late negative", "seed": 73},
    )
    assert callable(getattr(driver, "prepare_prompt", None)), "Hosted driver must expose its prompt before submission"
    inputs = await driver.prepare_prompt(request)
    assert inputs.prompt == "A hound runs"
    assert inputs.negative_prompt == negative
    assert calls == []
    prepared = inputs.model_copy(update={"prompt": "A hound runs. Use matte film grain."})
    result = await driver.generate_prepared(request, prepared)
    assert result.status == GenerationStatus.IN_QUEUE
    assert len(calls) == 1
    sent_endpoint, payload = calls[0]
    assert sent_endpoint == endpoint
    assert payload["prompt"] == prepared.prompt
    assert payload.get("negative_prompt") == negative
    assert payload["seed"] == 73
    assert request.extra_params["prompt"] == "late override"


@pytest.mark.asyncio
async def test_legacy_hosted_calls_preserve_legacy_option_merging(hosted_driver):
    driver, request_type, calls, _ = hosted_driver
    await driver.generate(request_type(prompt="original", extra_params={"prompt": "legacy override"}))
    assert calls[0][1]["prompt"] == "legacy override"


class ComfySession:
    """Record every graph posted to ComfyUI and accept it."""

    def __init__(self):
        self.graphs = []

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        return False

    def post(self, url, *, json):
        assert url.endswith("/prompt")
        self.graphs.append(copy.deepcopy(json["prompt"]))
        return ComfyReply()


class ComfyReply:
    status = 200

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        return False

    async def json(self):
        return {"prompt_id": "fixture-prompt"}


@pytest.fixture
def comfy(monkeypatch):
    session = ComfySession()

    async def upload(self, _session, path):
        return f"uploaded-{path}"

    monkeypatch.setattr(comfy_image.ComfyImageDriver, "_get_session", lambda self: session)
    monkeypatch.setattr(comfy_image.ComfyImageDriver, "_resolve_local_path", lambda self, path: path)
    monkeypatch.setattr(comfy_image.ComfyImageDriver, "_upload_to_comfy", upload)
    monkeypatch.setattr(comfy_camera.ComfyCameraDriver, "_get_session", lambda self: session)
    return session


def custom_image_driver(graph):
    """Build a driver the way the registry does for a workflow the director added."""
    driver = comfy_image.ComfyImageDriver("director_flow")
    driver._workflow_t2i = driver._workflow_i2i = "director_flow"
    driver._workflows["director_flow"] = graph
    return driver


def encoder_graph(positive, negative=None):
    graph = {
        "1": {"class_type": "CLIPTextEncode", "inputs": {"text": positive, "clip": ["9", 0]}},
        "3": {"class_type": "KSampler", "inputs": {"seed": 0, "positive": ["1", 0]}},
        "4": {"class_type": "SaveImage", "inputs": {"images": ["3", 0]}},
        "9": {"class_type": "CLIPLoader", "inputs": {"clip_name": "encoder.safetensors"}},
    }
    if negative is not None:
        graph["2"] = {"class_type": "CLIPTextEncode", "inputs": {"text": negative, "clip": ["9", 0]}}
        graph["3"]["inputs"]["negative"] = ["2", 0]
    return graph


COMFY_IMAGE_SLOTS = [
    # model, shot type, positive slot, negative slot, needs a reference
    ("qwen_image", None, ("45", "text"), ("42", "text"), False),
    ("comfy_image", None, ("45", "text"), ("42", "text"), False),
    ("z_image", None, ("45", "text"), None, False),
    ("flux2", None, ("6", "text"), None, False),
    ("krea2", None, ("1", "prompt"), None, False),
    ("qwen_image_edit", None, ("126", "prompt"), ("124", "prompt"), True),
    ("qwen_image_edit", "establishing", ("126", "prompt"), ("124", "prompt"), True),
    ("qwen_multiangle", None, ("143:126", "prompt"), ("143:124", "prompt"), True),
    ("flux2_kontext", None, ("25", "text"), ("26", "text"), True),
]


@pytest.mark.asyncio
@pytest.mark.parametrize(("model", "shot_type", "positive", "negative", "reference"), COMFY_IMAGE_SLOTS)
async def test_comfy_image_prepared_text_reaches_the_graph(
    comfy, capsys, model, shot_type, positive, negative, reference,
):
    driver = comfy_image.ComfyImageDriver(model)
    request = ImageGenerationRequest(
        prompt="<sks> front view. A hound runs",
        negative_prompt="no bloom",
        reference_image_paths=["hound.png"] if reference else [],
        extra_params={"shot_type": shot_type} if shot_type else {},
    )
    assert callable(getattr(driver, "prepare_prompt", None)), "ComfyUI driver must expose its prompt before submission"
    inputs = await driver.prepare_prompt(request)
    assert inputs.prompt == request.prompt
    assert inputs.negative_prompt == ("no bloom" if negative else None)
    assert inputs.fixed_text == {}
    assert comfy.graphs == []

    prepared = inputs.model_copy(update={
        "prompt": "<sks> front view. A hound runs. Matte film grain.",
        "negative_prompt": "no bloom, no blur" if negative else None,
    })
    result = await driver.generate_prepared(request, prepared)
    assert result.status == GenerationStatus.PROCESSING
    assert len(comfy.graphs) == 1
    graph = comfy.graphs[0]
    assert graph[positive[0]]["inputs"][positive[1]] == prepared.prompt
    if negative:
        assert graph[negative[0]]["inputs"][negative[1]] == "no bloom, no blur"
    assert "{prompt}" not in json.dumps(graph)
    assert "hound runs" not in capsys.readouterr().out


@pytest.mark.asyncio
async def test_comfy_image_refuses_negative_text_without_a_slot(comfy):
    driver = comfy_image.ComfyImageDriver("z_image")
    request = ImageGenerationRequest(prompt="A hound runs")
    prepared = (await driver.prepare_prompt(request)).model_copy(update={"negative_prompt": "no bloom"})
    with pytest.raises(workflows.WorkflowTextError):
        await driver.generate_prepared(request, prepared)
    assert comfy.graphs == []


@pytest.mark.asyncio
@pytest.mark.parametrize("graph", [
    encoder_graph("a fixed picture with no place for the shot"),
    {**encoder_graph(["7", 0]), "7": {"class_type": "WildcardWriter", "inputs": {"seed": 1}}},
    {**encoder_graph(["7", 0]), "7": {"class_type": "StringConcatenate", "inputs": {"string_a": "{prompt}", "string_b": "x"}}},
    {**encoder_graph("{prompt}"), "4": {"class_type": "UnknownRefiner", "inputs": {"images": ["3", 0], "prompt": "зерно"}}},
    encoder_graph("{prompt}", "soft, {prompt}"),
    encoder_graph("{prompt}", "{negative_prompt}, {prompt}"),
], ids=["no-slot", "generated-text", "joined-text", "unknown-text-node", "different-wrappers", "mixed-slot"])
async def test_comfy_image_refuses_text_it_cannot_verify(comfy, graph):
    driver = custom_image_driver(graph)
    with pytest.raises(workflows.WorkflowTextError):
        await driver.prepare_prompt(ImageGenerationRequest(prompt="A hound runs"))
    assert comfy.graphs == []


@pytest.mark.asyncio
async def test_custom_workflow_wording_is_prepared_and_pinned(comfy):
    graph = encoder_graph(["7", 0], "розмиття")
    graph["7"] = {"class_type": "PrimitiveStringMultiline", "inputs": {"value": "плівка, {prompt}"}}
    driver = custom_image_driver(graph)
    request = ImageGenerationRequest(prompt="A hound runs", negative_prompt="no bloom")
    inputs = await driver.prepare_prompt(request)
    assert inputs.prompt == "плівка, A hound runs"
    assert inputs.negative_prompt is None
    assert inputs.fixed_text == {"2.text": "розмиття"}

    # Replacing the installed workflow must not change work that was already admitted.
    driver._workflows["director_flow"] = encoder_graph("replaced {prompt}")
    prepared = inputs.model_copy(update={"prompt": "film, A hound runs", "fixed_text": {"2.text": "blur"}})
    result = await driver.generate_prepared(request, prepared)
    assert result.status == GenerationStatus.PROCESSING
    sent = comfy.graphs[0]
    assert sent["7"]["inputs"]["value"] == "film, A hound runs"
    assert sent["2"]["inputs"]["text"] == "blur"


@pytest.mark.asyncio
async def test_unprepared_fixed_wording_is_refused(comfy):
    driver = custom_image_driver(encoder_graph("{prompt}", "розмиття"))
    request = ImageGenerationRequest(prompt="A hound runs")
    prepared = (await driver.prepare_prompt(request)).model_copy(update={"fixed_text": {}})
    with pytest.raises(workflows.WorkflowTextError):
        await driver.generate_prepared(request, prepared)
    assert comfy.graphs == []


@pytest.mark.asyncio
async def test_krea_receives_the_prompt_on_the_existing_path(comfy):
    await comfy_image.ComfyImageDriver("krea2").generate(ImageGenerationRequest(prompt="A hound runs"))
    assert comfy.graphs[0]["1"]["inputs"]["prompt"] == "A hound runs"


@pytest.mark.asyncio
async def test_depth_angles_stay_textless(comfy, monkeypatch):
    template = {
        "1": {"class_type": "LoadImage", "inputs": {"image": "SOURCE_IMAGE_PLACEHOLDER"}},
        "2": {"class_type": "Camera3D", "inputs": {"image": ["1", 0]}},
        "3": {"class_type": "SaveImage", "inputs": {"images": ["2", 0]}},
    }
    monkeypatch.setattr(comfy_camera.ComfyCameraDriver, "_load_workflow", lambda self: template)
    await comfy_camera.ComfyCameraDriver().generate_angles(comfy_camera.MultiAngleRequest(
        source_image_path="frame.png", angles=[comfy_camera.CameraAnglePreset.OVERHEAD],
    ))
    assert comfy.graphs[0]["2"]["inputs"]["y"] == 6
    assert workflows.instruction_texts(comfy.graphs[0]) == {}


@pytest.fixture
def comfy_clips(monkeypatch):
    session = ComfySession()
    monkeypatch.setattr(comfy_video.ComfyVideoDriver, "_get_session", lambda self: session)
    return session


def custom_video_driver(monkeypatch, graph):
    driver = comfy_video.ComfyVideoDriver(model_id="director_clip")
    monkeypatch.setattr(driver, "_load_workflow", lambda name: copy.deepcopy(graph))
    return driver


COMFY_VIDEO_SLOTS = [
    # model, request fields, positive slots, negative slot
    ("ltx_video_2_3", {}, ["129:128.text"], "129:112.text"),
    ("ltx_video_2_3", {"mode": "i2v", "first_frame_path": "a.png"}, ["129:128.text"], "129:112.text"),
    ("ltx_video_2_3", {"mode": "i2v", "first_frame_path": "a.png", "last_frame_path": "b.png"},
     ["129:128.text"], "129:112.text"),
    ("ltx_video_2_3", {"mode": "ia2v", "first_frame_path": "a.png", "reference_audio_path": "a.wav"},
     ["340:319.value"], "340:314.text"),
    ("minimax_h3", {}, ["104.prompt"], None),
    ("minimax_h3", {"mode": "r2v", "reference_image_paths": ["a.png"]}, ["138.value", "138.string"], None),
]


@pytest.mark.asyncio
@pytest.mark.parametrize(("model", "fields", "positive", "negative"), COMFY_VIDEO_SLOTS)
async def test_comfy_video_prepared_text_reaches_the_graph(comfy_clips, capsys, model, fields, positive, negative):
    driver = comfy_video.ComfyVideoDriver(model_id=model)
    request = VideoGenerationRequest(
        prompt="A hound runs", negative_prompt="no bloom",
        camera_movement={"preset": "pan_left", "speed": "slow"}, **fields,
    )
    assert callable(getattr(driver, "prepare_prompt", None)), "ComfyUI video driver must expose its prompt before submission"
    inputs = await driver.prepare_prompt(request)
    assert inputs.prompt == "A hound runs, camera pans left at slow speed"
    assert inputs.negative_prompt == ("no bloom" if negative else None)
    assert comfy_clips.graphs == []

    prepared = inputs.model_copy(update={"prompt": "Matte film grain. A hound runs. The camera moves left."})
    result = await driver.generate_prepared(request, prepared)
    assert result.status == GenerationStatus.PROCESSING
    expected = {slot: prepared.prompt for slot in positive}
    if negative:
        expected[negative] = "no bloom"
    assert workflows.instruction_texts(comfy_clips.graphs[0]) == expected
    assert "hound runs" not in capsys.readouterr().out


@pytest.mark.asyncio
async def test_unverified_prompt_enhancement_is_refused(comfy_clips):
    driver = comfy_video.ComfyVideoDriver()
    plain = VideoGenerationRequest(prompt="A hound runs", mode="ia2v")
    enhanced = plain.model_copy(update={"extra_params": {"enhance_prompt": True}})
    with pytest.raises(workflows.WorkflowTextError, match="enhancement"):
        await driver.prepare_prompt(enhanced)
    # The setting cannot be turned on between preparation and submission either.
    with pytest.raises(workflows.WorkflowTextError):
        await driver.generate_prepared(enhanced, await driver.prepare_prompt(plain))
    assert comfy_clips.graphs == []


@pytest.mark.asyncio
async def test_custom_clip_workflow_is_prepared_and_pinned(comfy_clips, monkeypatch):
    driver = custom_video_driver(monkeypatch, encoder_graph("film, PROMPT_PLACEHOLDER", "blur"))
    request = VideoGenerationRequest(prompt="A hound runs")
    inputs = await driver.prepare_prompt(request)
    assert (inputs.prompt, inputs.fixed_text) == ("film, A hound runs", {"2.text": "blur"})
    monkeypatch.setattr(driver, "_load_workflow", lambda name: encoder_graph("replaced PROMPT_PLACEHOLDER"))
    await driver.generate_prepared(request, inputs)
    assert workflows.instruction_texts(comfy_clips.graphs[0]) == {"1.text": "film, A hound runs", "2.text": "blur"}


@pytest.mark.asyncio
async def test_missing_clip_workflow_is_refused(comfy_clips):
    with pytest.raises(workflows.WorkflowTextError, match="not found"):
        await comfy_video.ComfyVideoDriver(model_id="wan_video").prepare_prompt(VideoGenerationRequest(prompt="A hound runs"))
