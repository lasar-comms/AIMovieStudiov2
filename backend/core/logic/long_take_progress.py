"""Advance an admitted long take. Each attempt of a unit reaches its model at most once."""

import asyncio
from dataclasses import dataclass, field

from core.drivers.base import GenerationStatus
from core.logic.generation_preparation import FilmContext
from core.logic.long_take_preparation import LongTakePlan

TERMINAL = ("completed", "failed", "partial_failure")
_RETRIES = 1


@dataclass
class LongTakeProgress:
    film: FilmContext
    plan: LongTakePlan
    frames: list[str]
    status: str = "generating"
    error: str | None = None
    segment: int = 0
    segment_attempt: int = 0
    videos: list[str] = field(default_factory=list)
    # The claimed attempts by (kind, index, attempt). The value is the job ID once the model has answered.
    claims: dict[tuple[str, int, int], str | None] = field(default_factory=dict)
    # A poll that finds the lock taken only reports the recorded progress.
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)

    @property
    def total(self) -> int:
        return len(self.plan.segments)

    def fail(self, reason: str) -> None:
        self.status, self.error = "failed", reason

    async def start(self) -> None:
        """Start the first segment, or wait for the first poll when keyframe images are missing."""
        if all(self.frames):
            self.status = "generating"
            await self._start_segment()
        else:
            self.status = "preparing"

    async def advance(self) -> str | None:
        """Move one step. Returns the address of a segment that has just finished."""
        if self.status == "preparing":
            await self._advance_keyframe()
        elif self.status == "generating":
            return await self._check_segment()
        return None

    async def accept(self, video: str) -> None:
        """Record a saved segment and start the next one."""
        self.videos.append(video)
        self.segment += 1
        self.segment_attempt = 0
        if self.segment < self.total:
            await self._start_segment()

    async def _submit(self, kind: str, index: int, attempt: int, generation, name: str):
        claim = (kind, index, attempt)
        if claim in self.claims:
            return None
        self.claims[claim] = None
        try:
            response = await generation.submit()
        except Exception as error:
            # The model may have accepted the job, so another attempt could run it twice.
            print(f"[long-take] {name} start not confirmed: {type(error).__name__}")
            self.fail(f"{name} may not have started. Check the queue of the generation engine, then generate again.")
            return None
        self.claims[claim] = response.job_id
        if response.status == GenerationStatus.FAILED:
            self.fail(f"{name} failed: {response.error_message or 'unknown error'}")
        return response

    async def _advance_keyframe(self) -> None:
        index = self.frames.index("")
        generation = self.plan.keyframes[index]
        name = f"Keyframe {index + 1}"
        claim = ("keyframe", index, 0)
        if claim in self.claims:
            response = await generation.driver.check_status(self.claims[claim])
            if response.status == GenerationStatus.FAILED:
                self.fail(f"{name} failed: {response.error_message or 'unknown error'}")
        else:
            response = await self._submit(*claim, generation, name)
        if self.status == "failed" or not response:
            return
        images = response.image_paths or response.image_urls
        if images:
            self.frames[index] = images[0]
            if all(self.frames):
                await self.start()

    async def _start_segment(self) -> None:
        index, attempt = self.segment, self.segment_attempt
        generation = self.plan.segments[index]
        await self._submit("segment", index, attempt, generation.bind(
            first_frame_path=self.frames[index], last_frame_path=self.frames[index + 1],
            # The same seed would repeat the failure.
            seed=generation.request.seed + attempt * 10000,
        ), f"Segment {index + 1}")

    async def _check_segment(self) -> str | None:
        job_id = self.claims.get(("segment", self.segment, self.segment_attempt))
        if job_id is None:
            return None
        response = await self.plan.segments[self.segment].driver.check_status(job_id)
        if response.status == GenerationStatus.COMPLETED and response.video_url:
            return response.video_url
        if response.status == GenerationStatus.FAILED:
            if self.segment_attempt < _RETRIES:
                self.segment_attempt += 1
                await self._start_segment()
            else:
                self.fail(f"Segment {self.segment + 1} failed after a retry: {response.error_message or 'unknown error'}")
        return None
