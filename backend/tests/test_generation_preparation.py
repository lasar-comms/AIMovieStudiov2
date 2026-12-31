import json
from types import SimpleNamespace

import pytest

from core import workflows
from core.drivers.base import (
    DriverCategory, HostedPromptDriver, ImageGenerationRequest, PreparedPrompt, PreparedWorkflowPrompt,
)
from core.logic import approved_look, generation_preparation
from core.studio_error import StudioError

LOOK = "Soft backlight and muted blue shadows."


class Driver(HostedPromptDriver):
    def __init__(self, category=DriverCategory.LOCAL, fixed=None):
        self.category = category
        self.fixed = fixed
        self.submitted = []

    async def prepare_prompt(self, request):
        if self.fixed is None:
            return await super().prepare_prompt(request)
        return PreparedWorkflowPrompt(
            prompt=request.prompt, negative_prompt=request.negative_prompt, fixed_text=self.fixed,
            workflow_name="custom", workflow_json="{}",
        )

    async def generate_prepared(self, request, prompt):
        self.submitted.append((request, prompt))
        return SimpleNamespace(job_id="job")


@pytest.fixture
def vault(tmp_path):
    for name, look in {"film": LOOK, "other": "Hard noon light.", "plain": None}.items():
        (tmp_path / name).mkdir()
        (tmp_path / name / "project.json").write_text(json.dumps({"created_at": "2026-12-31T10:00:00"}))
        (tmp_path / name / "assets.json").write_text(json.dumps([{"id": "a", "name": "Тарас Бульба"}]))
        if look:
            approve(tmp_path, name, 1, look)
    return tmp_path


def approve(vault, name, revision, look):
    approved_look.sync_approval(vault, approved_look.snapshot(vault, name).identity, revision, look)


def request(prompt="A rider stops by a lamp", negative=None):
    return ImageGenerationRequest(prompt=prompt, negative_prompt=negative)


async def prepare(vault, driver, project="film", req=None, **options):
    film = await generation_preparation.film_context(vault, project, **options)
    return await generation_preparation.prepare_generation(driver, req or request(), film)


async def refused(driver, coroutine):
    with pytest.raises(StudioError) as caught:
        await coroutine
    assert driver.submitted == []
    return caught.value


@pytest.mark.asyncio
@pytest.mark.parametrize("category", list(DriverCategory))
async def test_each_film_uses_its_own_look_with_precedence(vault, category):
    for project, look, foreign in (("film", LOOK, "noon"), ("other", "Hard noon light.", "backlight")):
        driver = Driver(category)
        prepared = await prepare(vault, driver, project, request("A rider stops, neon style"))
        assert prepared.prompt.prompt.startswith("A rider stops, neon style")
        assert look in prepared.prompt.prompt
        assert "precedence" in prepared.prompt.prompt.split(look)[1]
        assert foreign not in prepared.prompt.prompt
        assert (prepared.project_id, prepared.approval_revision) == (project, 1)
        assert driver.submitted == []


@pytest.mark.asyncio
async def test_prepared_input_does_not_follow_later_changes(vault):
    driver = Driver()
    req = request()
    prepared = await prepare(vault, driver, req=req)
    approve(vault, "film", 2, "Bright pastel colours.")
    req.extra_params["prompt"] = "changed"
    await prepared.submit()
    sent_request, sent = driver.submitted[0]
    assert LOOK in sent.prompt and sent_request.extra_params == {}
    assert "pastel" in (await prepare(vault, driver)).prompt.prompt


@pytest.mark.asyncio
async def test_film_without_a_look_and_standalone_work(vault):
    for project in ("plain", None):
        driver = Driver()
        prepared = await prepare(vault, driver, project)
        assert prepared.prompt == PreparedPrompt(prompt="A rider stops by a lamp")
        assert prepared.approval_revision is None
        error = await refused(driver, prepare(vault, driver, project, request("Вершник біля ліхтаря")))
        assert (error.status_code, error.code) == (422, "generation.prompt_preparation_failed")
        assert "Вершник біля ліхтаря" in error.message


@pytest.mark.asyncio
async def test_literal_film_text_stays_exact(vault):
    text = 'Тарас Бульба, <name>Оксана</name> and Тарас read "ВИХІД". She says <d>Ходімо!</d> <sks> front view'
    prepared = await prepare(vault, Driver(), req=request(text))
    assert prepared.prompt.prompt.startswith(text.replace("<name>", "").replace("</name>", ""))
    # A hosted model takes any language, but the name marks are only for the studio.
    prepared = await prepare(vault, Driver(DriverCategory.CLOUD), "plain", request("Їде <name>Оксана</name>"))
    assert prepared.prompt.prompt == "Їде Оксана"


@pytest.mark.asyncio
@pytest.mark.parametrize(("req", "fixed"), [
    (request(negative="розмите зображення"), None),
    (request(), {"4.text": "плівкове зерно"}),
])
async def test_every_local_instruction_is_checked(vault, req, fixed):
    driver = Driver(fixed=fixed)
    assert (await refused(driver, prepare(vault, driver, req=req))).code == "generation.prompt_preparation_failed"


@pytest.mark.asyncio
async def test_a_look_in_another_language_is_named_as_the_reason(vault):
    approve(vault, "film", 2, "М'яке світло")
    driver = Driver()
    assert "look" in (await refused(driver, prepare(vault, driver))).message
    assert "М'яке світло" in (await prepare(vault, Driver(DriverCategory.CLOUD))).prompt.prompt


@pytest.mark.asyncio
async def test_negative_words_do_not_forbid_the_look(vault):
    approve(vault, "film", 2, "Heavy film grain, no text, blurry background.")
    prepared = await prepare(vault, Driver(), req=request(negative="film grain, text, Blurry, extra limbs"))
    assert prepared.prompt.negative_prompt == "text, extra limbs"


@pytest.mark.asyncio
async def test_foreign_look_source_is_refused_before_reading(vault, monkeypatch):
    monkeypatch.setattr(approved_look, "snapshot", lambda *args: pytest.fail("read a look"))
    messages = set()
    for project, source in (("film", "other"), ("film", "absent"), (None, "other")):
        driver = Driver()
        error = await refused(driver, prepare(vault, driver, project, look_source_project_id=source))
        assert (error.status_code, error.code) == (403, "generation.look_source_rejected")
        assert source not in error.message
        messages.add(error.message)
    assert len(messages) == 1
    error = await refused(driver, prepare(
        vault, driver, "film", look_source_project_id="other", source_access_verified=True))
    assert "current film" in error.message


@pytest.mark.asyncio
async def test_own_look_source_and_a_mention_of_another_film_are_allowed(vault):
    prepared = await prepare(vault, Driver(), req=request("In the style of other"), look_source_project_id="film")
    assert LOOK in prepared.prompt.prompt and "noon" not in prepared.prompt.prompt


@pytest.mark.asyncio
async def test_failures_are_safe(vault, monkeypatch):
    driver = Driver()
    assert (await refused(driver, prepare(vault, driver, "absent"))).status_code == 404
    long = await refused(driver, prepare(vault, driver, req=request("word " * 799)))
    assert (long.status_code, "4000" in long.message, "word" in long.message) == (422, True, False)
    (vault / "film" / ".studio-private" / "approved-look.json").write_text("{")
    assert (await refused(driver, prepare(vault, driver))).code == "generation.prompt_preparation_failed"

    async def fail(request):
        raise workflows.WorkflowTextError("Workflow template 'x' not found")
    monkeypatch.setattr(driver, "prepare_prompt", fail)
    assert "not found" in (await refused(driver, prepare(vault, driver, "plain"))).message
