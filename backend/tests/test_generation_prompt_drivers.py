from types import SimpleNamespace

import httpx
import pytest

from core.drivers import fal_image, fal_video, replicate_driver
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
