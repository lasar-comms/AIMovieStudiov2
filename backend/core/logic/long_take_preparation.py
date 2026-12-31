"""Prepare every model job of a long take before the first one starts."""

from dataclasses import dataclass

from core.drivers.base import ImageGenerationRequest, VideoGenerationMode, VideoGenerationRequest
from core.logic.generation_preparation import FilmContext, PreparedGeneration, model_request, prepare_generation

# Stands for a keyframe that has no image yet. The real path replaces it when the segment starts.
PENDING_FRAME = "pending-keyframe"
_KEYFRAME_SIZES = {
    "16:9": (1024, 576), "9:16": (576, 1024), "1:1": (768, 768),
    "4:3": (1024, 768), "3:4": (768, 1024), "21:9": (1024, 440),
}


@dataclass(frozen=True)
class LongTakePlan:
    segments: tuple[PreparedGeneration, ...]
    keyframes: dict[int, PreparedGeneration]


def unit_prompt(global_prompt: str, keyframe_prompt: str) -> str:
    """Join the text of the whole take with what happens by one keyframe."""
    return ". ".join(filter(None, (global_prompt.strip(), keyframe_prompt.strip())))


async def prepare_long_take(
    driver, image_driver, film: FilmContext, *, prompt: str, negative_prompt: str | None,
    keyframe_paths: list[str], keyframe_prompts: list[str], aspect_ratio: str, seed: int, **segment_settings,
) -> LongTakePlan:
    width, height = _KEYFRAME_SIZES.get(aspect_ratio, _KEYFRAME_SIZES["16:9"])
    keyframes = {}
    for index, path in enumerate(keyframe_paths):
        if not path:
            keyframes[index] = await prepare_generation(image_driver, model_request(
                ImageGenerationRequest, prompt=unit_prompt(prompt, keyframe_prompts[index]),
                negative_prompt=negative_prompt, width=width, height=height, seed=seed % (2**32) + index,
            ), film)
    segments = []
    for index in range(len(keyframe_paths) - 1):
        segments.append(await prepare_generation(driver, model_request(
            VideoGenerationRequest, prompt=unit_prompt(prompt, keyframe_prompts[index + 1]),
            negative_prompt=negative_prompt, mode=VideoGenerationMode.I2V, seed=seed + index,
            # The workflow depends on having both frames, so they are named before they exist.
            first_frame_path=keyframe_paths[index] or PENDING_FRAME,
            last_frame_path=keyframe_paths[index + 1] or PENDING_FRAME, **segment_settings,
        ), film))
    return LongTakePlan(tuple(segments), keyframes)
