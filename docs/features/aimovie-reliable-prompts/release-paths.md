# Release paths — reliable prompts

The admissions below compose the request. The driver rows identify the last text inputs visible at submission. A release fixture observes both boundaries together and verifies the final provider payload or ComfyUI graph. The evidence for each fixture ID is in [Release evidence](#release-evidence), with the paths that stay blocked.

## Admissions

| Path and mode | Current prompt writers | Disposition | Admission fixture |
|---|---|---|---|
| POST `/api/shots/frame`, new or regenerated, with or without references | Storyboard or CLI supplies shot instructions. `routes_shots.generate_frame` adds scene, recipe, composition and continuity guidance and picks the establishing or subsequent edit workflow. | Prepare per request, then apply the selected image driver fixture. | FRAME-NEW, FRAME-REGEN, FRAME-ESTABLISH |
| POST `/api/shots/variation` | Source frame parameters and requested variation prompt, with the original image used as a reference. | Prepare the new request with the current approval. Test supported image-edit drivers. | FRAME-VARIATION |
| POST `/api/shots/angles`, `qwen_multiangle` | Route adds per-angle wording and the `<sks>` control token to the base prompt. ComfyUI injects the result into `qwen_multiangle`. | Prepare every angle before any submission. Assert the control token survives independently of translated text. | ANGLE-BATCH |
| POST `/api/shots/angles`, `3d_camera` | `ComfyCameraDriver.generate_angles` builds a depth/camera graph using a source image and numeric camera presets. | A textless transformation. Verify the submitted graph and preserve its camera controls. | ANGLE-DEPTH |
| POST `/api/shots/video` | Shot action, scene continuity, negative instructions and camera preset. Video driver can add motion text or switch workflow. | Prepare T2V, I2V, FLF2V, IA2V and R2V where the selected model supports them. | CLIP-NEW, CLIP-REGEN |
| POST `/api/shots/retake` | Multipart action instructions and controls in `routes_shots`, followed by the selected driver's video assembly. | Prepare the separate retake request using its own film and current look. | CLIP-RETAKE |
| POST `/api/shots/long-take` and GET `/api/shots/long-take/status/{job_id}` | Admission combines global instructions with continuity and each destination keyframe prompt. Initial or subsequent status requests submit segments. Status can also build and submit a keyframe prompt with Flux 2 or the Qwen Image fallback. | Prepare and freeze all segments and prompt-only keyframes before starting. Test repeated/concurrent polls, later-unit refusal, look changes and resolved image bindings. | TAKE-FIRST, TAKE-LATER, TAKE-KEYFRAME-FLUX, TAKE-KEYFRAME-QWEN |
| POST `/api/generate/image` | Generic query supplies positive/negative text; image driver can choose a reference workflow or change fields. | Prepare for the selected image model. Cover standalone and film-bound use. | GENERIC-IMAGE |
| POST `/api/render/video` | Generic query supplies positive/negative text and optional first, last and video references. Video driver adds model-specific behavior. | Prepare for the selected video model. Cover standalone and film-bound use. | GENERIC-VIDEO |
| POST `/api/generate/asset-sheet` and `/api/generate/character-sheet` | Dedicated `character_sheet` workflow has built-in positive/negative defaults. Other eligible drivers use ordinary image submission. | Asset production, outside the frame and clip API contract. Check the dedicated and fallback boundaries when verifying scope. | ASSET-SHEET, ASSET-SHEET-FALLBACK |
| POST `/api/generate/turnaround-sheet` | Dedicated `character_turnaround_view` workflow submits per-view instructions constructed from a description, custom prompt, template and negative defaults. | Asset production, outside the frame and clip API contract. Check the child graphs when verifying scope. | ASSET-TURNAROUND |
| POST `/api/generate/analyze-character` | `qwen_vl_caption` consumes an image and produces text. | Analysis, outside frame and clip generation. | EXCLUDE-CAPTION |
| POST `/api/generate/previs/render`, timeline render, video cleanup, take selection, asset save, download and export | Existing picture, video, camera state or geometry. | Textless or bookkeeping. Confirm no generation prompt is sent. Standard image, clip and render status endpoints read existing jobs. Long-take status is the exception listed above. | EXCLUDE-TRANSFORMS |

## Driver and workflow boundaries

Eligible admission cases combine with the following fixtures. Use the registry to enumerate accepted IDs and the workflow selector to enumerate the variants for each ID.

| Driver and selectable variants | Final text slots and writers | Boundary fixture |
|---|---|---|
| Fal image `fal_nano_banana`, `fal_krea`, `fal_flux_dev`, `fal_flux_pro`, `fal_flux_2` | SDK arguments `prompt` and optional `negative_prompt`. Late `extra_params` merge can override fields. | FAL-IMAGE, every accepted model ID with credentials stubbed |
| Replicate image `replicate_metaai`, `replicate_flux_schnell`, `replicate_flux_dev`, `replicate_sd_xl` | SDK prediction input `prompt` and optional `negative_prompt`. Check the late `extra_params` merge. | REPLICATE-IMAGE, every accepted model ID with credentials stubbed |
| Fal video `fal_seedance`, `fal_seedance_2`, `fal_seedance_2_5`, `fal_minimax_h3` | SDK arguments `prompt` and optional `negative_prompt`. Check `extra_params`, per-model frame and camera options and final mode-specific payload. | FAL-VIDEO, all accepted model IDs and supported modes |
| ComfyUI `qwen_image` and alias `comfy_image` | `CLIPTextEncode.inputs.text` positive and negative. | COMFY-QWEN, capture the graph posted to `/prompt` |
| ComfyUI `z_image`, `flux2`, `krea2` | `CLIPTextEncode.inputs.text` for Z-Image and Flux 2. `Krea2ImageNode.inputs.prompt` for Krea 2. The bundled graphs lack negative slots. | COMFY-Z, COMFY-FLUX, COMFY-KREA |
| ComfyUI `qwen_image_edit`, `qwen_image_edit_establishing`, `qwen_multiangle` | `TextEncodeQwenImageEditPlus.inputs.prompt` positive and negative. The dependencies and extra parameters determine the reference and workflow selection. | COMFY-QWEN-EDIT, COMFY-QWEN-ESTABLISH, COMFY-QWEN-ANGLE |
| ComfyUI `flux2_kontext` | Positive and negative `CLIPTextEncode.inputs.text` and the existing reference binding. | COMFY-FLUX-KONTEXT |
| ComfyUI `ltx_video_2_3` basic and `ltx_video_2_3_flf2v` | `CLIPTextEncode.inputs.text` positive and negative; late camera movement augmentation before injection. | COMFY-LTX-BASE, COMFY-LTX-FLF |
| ComfyUI `ltx_video_2_3_ia2v` | Positive `PrimitiveStringMultiline.inputs.value` passes through a switch into CLIP. `TextGenerateLTX2Prompt` can rewrite it. The bundled switch defaults to true, and the driver sets it from `enhance_prompt`, which is off unless requested. Negative `CLIPTextEncode.inputs.text`. | COMFY-LTX-IA2V-OFF, COMFY-LTX-IA2V-ON; capture the encoder-facing text in each mode. The prepared path refuses enhancement, because its result cannot be checked before the model reads it. |
| ComfyUI `minimax_h3` T2V/I2V and `minimax_h3_r2v` | `MiniMaxH3ImageToVideo.inputs.prompt` for base; `PrimitiveStringMultiline.inputs.value` feeds `MiniMaxH3ReferenceToVideo.inputs.prompt` for R2V. The ComfyUI integration submits through the MiniMax node; establish execution destination from configuration and verify the submitted prompt. | COMFY-H3-BASE, COMFY-H3-R2V |
| ComfyUI `wan_video` | Registry exposes the model. No bundled `wan_video` graph was found. When supplied, inspect actual CLIP/T5 text slots and any custom rewrites. | COMFY-WAN-MISSING, COMFY-WAN-INSTALLED; advertised path remains unqualified until its installed graph is verified. |
| Registered custom workflow, image or video | Stored graph selects encoders, text primitives, fixed wording, placeholders and possible dynamic prompt rewrites. | COMFY-CUSTOM-IMAGE, COMFY-CUSTOM-VIDEO; qualify actual graph variants, including fixed negative text. Opaque text-producing nodes block qualification. |

## Release evidence

Checked on 2026-12-31 with replaced network calls. No request went to a real ComfyUI, Fal or Replicate, so image quality and how closely a model obeys the text are not part of this evidence.

| Fixtures | Evidence |
|---|---|
| FRAME-*, ANGLE-BATCH, CLIP-*, GENERIC-*, TAKE-FIRST with every registered model of the FAL-*, REPLICATE-* and COMFY-* rows | `backend/tests/test_reliable_prompt_release.py` goes from the route through the real driver and workflow to the submitted payload. It checks the look of the film, the shot action, the absence of the other film's look, a repeated request after a new approval, and zero jobs for another language. It also fails when a model or a route is missing from the inventory. |
| TAKE-LATER, TAKE-KEYFRAME-FLUX, refusal in a later unit, concurrent polls, retry, deleted or replaced film | `test_long_take_preflight.py`, `test_long_take_progress.py`, and the keyframe case of the release suite. |
| COMFY-QWEN-ESTABLISH, COMFY-LTX-IA2V-ON, COMFY-CUSTOM-* with fixed or opaque text, ANGLE-DEPTH | `test_generation_prompt_drivers.py` and `test_angle_prompt_admission.py`. |
| Foreign look source, names and literal text, conflicting style, safe messages and logs | `test_generation_preparation.py`, `test_prompt_language.py`, `test_frame_prompt_admission.py`, `test_clip_prompt_admission.py`. |
| Approval, privacy of the saved look, pending and competing approvals | `test_approved_look.py`, `test_approved_look_api.py`, `tests/skills/look-approval.test.cjs`. |
| CLI: film context, refusal, exit codes, continued job | `tests/skills/gateway-generation-context.test.cjs`. |
| UI: refusal, kept inputs, retry, two films, partial long take | 13 scenarios of SCR-02 and SCR-03 passed in Chromium against the real backend with fake models. The repository has no browser test setup, so they are not a saved suite and have to be repeated by hand after a change of these screens. |

### Release blocks

| Path | State |
|---|---|
| `wan_video` | Blocked. The studio has no workflow for it, so a request is refused before a job starts. Qualify it when a graph is installed. |
| LTX IA2V with prompt enhancement | Blocked. The model would read a text that the studio cannot check. The studio refuses it and no longer offers it. |
| Custom workflows whose text comes from an unknown node | Blocked. The studio refuses them and names the reason. |
| TAKE-KEYFRAME-QWEN | The fallback driver is unreachable while Flux 2 is registered. Its own boundary is qualified as `qwen_image`. |

### Known limits

- The language check recognises other scripts, and two foreign words in a row in Latin script. A single foreign word or a short fragment with common English words can pass it.
- The approved look has precedence in the text of the prompt. A model can still follow it only in part.
- Asset sheets and turnarounds are outside this contract and keep their old prompts.

## Coverage rule

New fixtures should cover source text in multiple languages, names and literal text, conflicting visual instructions, missing look and preparation errors. Verify zero dispatch on refusal. Record UI and CLI evidence for retries and progress, switching between films and approvals arriving during pending work.
