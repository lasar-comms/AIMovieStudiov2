"""Prepare the final text of an image or video request before any model starts.

A route resolves the film once, prepares every model job of the request, and only then submits.
Text of the film appears in refusals for the director. Do not log it.
"""

import asyncio
import json
from collections.abc import Iterable
from dataclasses import dataclass, replace
from pathlib import Path

from pydantic import ValidationError

from core.drivers.base import DriverCategory, PreparedPrompt
from core.logic import approved_look
from core.logic.prompt_builder import allow_look, apply_look
from core.logic.prompt_language import PromptLanguageError, english_prompt, strip_name_marks
from core.studio_error import StudioError
from core.workflows import WorkflowTextError


@dataclass(frozen=True)
class FilmContext:
    """The film of a request and the look that was approved when the request arrived."""

    project_id: str | None = None
    approval_revision: int | None = None
    look_text: str | None = None
    names: frozenset[str] = frozenset()
    identity: approved_look.ProjectIdentity | None = None


@dataclass(frozen=True)
class PreparedGeneration:
    """One model job with its final text. Later changes to the film do not affect it."""

    driver: object
    request: object
    prompt: PreparedPrompt
    project_id: str | None
    approval_revision: int | None

    def bind(self, **fields) -> "PreparedGeneration":
        """Set media or a seed that were not known earlier. The text stays."""
        return replace(self, request=self.request.model_copy(update=fields))

    async def submit(self):
        return await self.driver.generate_prepared(self.request, self.prompt)


def preparation_failed(reason: str) -> StudioError:
    return StudioError(422, "generation.prompt_preparation_failed", f"Generation did not start. {reason}")


def model_request(kind, **fields):
    """Build a driver request. Its own validation error would repeat the film text."""
    try:
        return kind(**fields)
    except ValidationError as error:
        settings = sorted({str(item["loc"][0]) for item in error.errors() if item["loc"]})
        raise StudioError(
            422, "generation.invalid_request",
            f"Generation did not start. Check these settings and try again: {', '.join(settings)}.",
        ) from None


def _library_names(vault: Path, project_id: str) -> set[str]:
    try:
        assets = json.loads((vault / project_id / "assets.json").read_text(encoding="utf-8"))
        names = {asset["name"].strip() for asset in assets if asset.get("name")}
    except FileNotFoundError:
        return set()
    # A prompt can use only the first name of a character.
    return names | {name.split()[0] for name in names if name[:1].isupper()}


async def film_context(
    vault: Path, project_id: str | None, look_source_project_id: str | None = None,
    names: Iterable[str] = (), source_access_verified: bool = False,
) -> FilmContext:
    """Read the film's approved look once. Without a film there is no look."""
    if look_source_project_id is not None and look_source_project_id != project_id:
        # Do not read the other film or say whether it exists.
        raise StudioError(
            403, "generation.look_source_rejected",
            "Generation uses the current film’s approved look." if source_access_verified
            else "The look source cannot be used.",
        )
    if project_id is None:
        return FilmContext(names=frozenset(names))
    try:
        saved = await asyncio.to_thread(approved_look.snapshot, vault, project_id)
        look = saved.effective_look
        library = _library_names(vault, project_id)
    except approved_look.ApprovedLookError as error:
        if error.code == "project_not_found":
            raise StudioError(404, "generation.not_found", "The film could not be found.") from None
        raise preparation_failed("The approved look could not be read. Try again.") from None
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        raise preparation_failed("The film’s library could not be read. Try again.") from None
    return FilmContext(
        project_id, look and look.approval_revision, look and look.look_text, frozenset(library.union(names)),
        saved.identity,
    )


async def film_is_current(vault: Path, film: FilmContext) -> bool:
    """Tell whether the project is still the film of the request, not a new one with the same ID."""
    try:
        return (await asyncio.to_thread(approved_look.snapshot, vault, film.project_id)).identity == film.identity
    except approved_look.ApprovedLookError as error:
        # An unreadable look does not mean another film.
        return error.code != "project_not_found"


def _checked(text: str | None, film: FilmContext, local: bool, subject: str) -> str | None:
    if not text:
        return text
    if not local:
        return strip_name_marks(text)
    try:
        return english_prompt(text, film.names)
    except PromptLanguageError as error:
        raise preparation_failed(
            f"{subject} for a local model must be in English. Translate these words and generate again: "
            f"{error.fragment}"
        ) from None


async def prepare_generation(driver, request, film: FilmContext) -> PreparedGeneration:
    """Return the job with its final text, or refuse it. Nothing is sent to a model here."""
    request = request.model_copy(deep=True)
    local = driver.category == DriverCategory.LOCAL
    try:
        fields = await driver.prepare_prompt(request)
        prompt = _checked(fields.prompt, film, local, "Instructions")
        negative = _checked(fields.negative_prompt, film, local, "The negative prompt")
        updates = {}
        if isinstance(getattr(fields, "fixed_text", None), dict):
            updates["fixed_text"] = {
                slot: _checked(text, film, local, "The workflow’s own text") for slot, text in fields.fixed_text.items()
            }
        if film.look_text:
            look = _checked(film.look_text, film, local, "The approved look")
            prompt, negative = apply_look(prompt, look), allow_look(negative, look)
        final = type(fields).model_validate({
            **fields.model_dump(), **updates, "prompt": prompt, "negative_prompt": negative,
        })
    except WorkflowTextError as error:
        raise preparation_failed(str(error)) from None
    except ValidationError:
        raise preparation_failed(
            "The instructions together with the approved look must fit in 4000 characters, and the negative "
            "prompt in 2000. Shorten the shot description."
        ) from None
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        raise preparation_failed("The selected model’s workflow could not be read. Check it in Settings.") from None
    return PreparedGeneration(driver, request, final, film.project_id, film.approval_revision)
