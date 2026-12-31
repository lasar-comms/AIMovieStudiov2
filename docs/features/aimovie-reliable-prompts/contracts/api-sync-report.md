---
status: Draft
owner: Backend Lead
reviewers: []
updated_at: "2026-12-31"
feature_size: S
---

# Contract sync report — aimovie-reliable-prompts

Size S and route quick. Found [SAD §6](../sad.md#6-runtime-view), [spec §4–5](../spec.md#4-user-stories) and [data model](../data-model.md). The SAD declares backend service, web frontend and CLI. The web frontend consumes the HTTP contract. The [OpenAPI draft](./openapi.yaml), [CLI draft](./cli.md) and [async dispatch contract](./events.md) include the feature's changes and preserve the surrounding route shapes where possible.

Existing routes, operation IDs, parameters and request models come from the [CLI route snapshot](../../../../.agents/skills/aimovie-cli/references/openapi.json) and the [live route definitions](../../../../backend/api/). Result shapes come from the existing [driver types](../../../../backend/core/drivers/base.py), [angle types](../../../../backend/core/schemas/camera.py) and route returns. The new approval payload projects the data model. A project-scoped PUT acknowledges the effective revision and keeps private look state out of ordinary project reads. The current local service has no bearer check. All listed operations explicitly inherit the existing trusted-operator boundary via `security: []`; the template scheme is declared for compatibility with the template. Gateway policy controls the CLI workflow and cannot establish per-film access.

## Coverage in both directions

| User story and AC | HTTP / CLI contract | SAD outcomes |
|---|---|---|
| US-01, AC-01 and AC-09 | `POST /api/shots/frame`, `/variation`, `/angles`, `POST /api/generate/image`; `shot`, `job`, `regenerate` | F1 includes look present and absent, prepared success and refusal. Model-backed angle preflight applies to all requested children. |
| US-02, AC-02 and AC-09 | `POST /api/shots/video`, `/retake`, `/long-take`, `POST /api/render/video`; `clip`, `job`, `regenerate` | F2 preserves action and motion and preflights the complete request before any child starts. |
| US-03, AC-03 and AC-08 | All eight admissions | F1–F3 cover permitted no-look generation, local verification with literal restoration, and pre-dispatch refusal. |
| US-04, AC-04 | All admissions return an actionable preparation response; normal CLI / UI action sends current inputs | F2–F4 cover zero model jobs, no automatic substitution, retry success and repeated refusal. |
| US-05, AC-05–07 and AC-10 | All admissions with film context; six corresponding status routes; CLI `resume` and `finish` | F5 covers both explicit foreign-source outcomes and current-film or ordinary text input. Polling returns existing work or coordinates the next child, including one eligible retry, terminal failure, partial result and completion. A new admission resolves its own film and look. |
| US-05, AC-06 and AC-10; also supports AC-01, AC-02, AC-04 and AC-08 | `PUT /api/projects/{project_id}/approved-look`; guided `approve-idea` | F6 covers legacy reuse or confirmation before HTTP, refusal on conflict, recoverable write failure, exact repeat and valid newer approval. |

The AC and SAD determine which paths are included. FastAPI paths for sheet assets, analysis, audio, project management, downloads and editing remain outside this frame and clip delta. The release inventory must classify adjacent paths if they can generate shot frames or clips. It must include supported hosted and local destinations, distinct keyframe models, custom-workflow slots, LTX IA2V enhancement, and camera variants. No-look and foreign-source rules also apply to generic routes when a trusted film binding is present.

## Drift checklist

| Check | Result |
|---|---|
| Endpoint ↔ data model | ✓ Admissions read project and effective approval where bound and freeze the generation inputs. Status reads use the generation job and, for deferred children, the attempt state. F6 uses private look state and its effective approval. Existing inputs remain grounded in the existing route schemas. |
| Error code ↔ repository | ✓ under the new-code convention. The backend uses inline FastAPI `HTTPException(detail=…)` and validation errors. It has no central typed error registry for these routes. The dotted HTTP codes are contract proposals. The CLI error example uses the current `studio.request_failed` definition. Consumers support the existing response during rollout. |
| Validation ↔ constraint | ✓ with replay limited to existing process state and approval revisions. The documented data constraints match the model. The approval revision is a non-negative safe integer, identity variants are exclusive and approved visual text is non-empty. Existing request constraints and defaults are retained. Preparation validates final text after expansion against the selected driver and workflow limits. Keyframe count and occupancy continue to use the existing cross-field validator. |
| OpenAPI ↔ sequence | ✓ The contract records the approved replay, identity binding and error compatibility decisions below. |

The long-take branch returning a failed or partial job uses the existing HTTP 200 status shape. Admission refusal uses an HTTP error before any model job starts. The existing job map and terminal grace retention govern old job references. No provider result is reassigned to the currently open film.

## Integration decisions

The feature owner approved the compatibility rollout.

| ID | Decision |
|---|---|
| API-01 | Admissions keep process-local guarantees. There is no required replay header or durable HTTP replay store. Continue admitted work through its job or reservation. Approval replay is scoped to the film identity, revision and exact text. |
| API-02 | Undated films require explicit guided identity confirmation before requesting an instance ID. Record the ID on the confirmed journal. Retry the same pending revision and text during guided resume. A successfully saved CLI approval reports pending sync in its JSON without changing the save exit code. |
| API-03 | Add structured `code`, `message` and optional `details` to feature-specific errors while also returning the legacy `detail` field. Existing framework validation responses remain valid. Clients prefer the structured message and retain the legacy fallback. |

## Field origins

High means a data-model field or current typed request field. Medium means a current response, computed wire shape or protocol value. Low marks a sequence-derived projection or an unresolved integration decision. The paths below describe contract fields and refer to the runtime sources above.

| Path | Origin | Confidence |
|---|---|---|
| `generate_shot_frame.body.shot_id` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_frame.body.prompt` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_frame.body.negative_prompt` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_frame.body.model_id` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_frame.body.width` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_frame.body.height` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_frame.body.seed` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_frame.body.denoise` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_frame.body.cfg` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_frame.body.steps` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_frame.body.reference_image_paths` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_frame.body.composition_preset` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_frame.body.horizontal_angle` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_frame.body.vertical_angle` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_frame.body.zoom` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_frame.body.prompt_override` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_frame.body.extra_params` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_frame.body.project_id` | Data model → Generation job.project_id; SAD §5–6 film binding | high |
| `generate_shot_frame.body.look_source_project_id` | SAD F5 and §8 → explicit source identity, using Project.project_id | low |
| `generate_shot_frame.200.job_id` | Data model → Generation job.job_id; existing driver or parent job reference | high |
| `generate_shot_frame.200.status` | Existing driver response or route-specific return and asset state | medium |
| `generate_shot_frame.200.image_paths` | Existing driver response or route-specific return and asset state | medium |
| `generate_shot_frame.200.image_urls` | Existing driver response or route-specific return and asset state | medium |
| `generate_shot_frame.200.error_message` | Existing driver response or route-specific return and asset state | medium |
| `generate_shot_frame.200.metadata` | Existing driver response or route-specific return and asset state | medium |
| `generate_shot_variation.body.project_id` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_variation.body.source_shot_id` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_variation.body.scene_id` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_variation.body.name` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_variation.body.prompt` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_variation.body.negative_prompt` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_variation.body.model_id` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_variation.body.width` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_variation.body.height` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_variation.body.seed` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_variation.body.denoise` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_variation.body.reference_image_paths` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_variation.body.extra_params` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_variation.body.shot_type` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_variation.body.look_source_project_id` | SAD F5 and §8 → explicit source identity, using Project.project_id | low |
| `generate_shot_variation.200.shot` | Existing driver response or route-specific return and asset state | medium |
| `generate_shot_variation.200.generation` | Existing driver response or route-specific return and asset state | medium |
| `generate_shot_variation.200.generation.job_id` | Data model → Generation job.job_id; existing driver or parent job reference | high |
| `generate_shot_variation.200.generation.status` | Existing driver response or route-specific return and asset state | medium |
| `generate_shot_variation.200.generation.image_paths` | Existing driver response or route-specific return and asset state | medium |
| `generate_shot_variation.200.generation.image_urls` | Existing driver response or route-specific return and asset state | medium |
| `generate_shot_variation.200.generation.error_message` | Existing driver response or route-specific return and asset state | medium |
| `generate_shot_variation.200.generation.metadata` | Existing driver response or route-specific return and asset state | medium |
| `generate_camera_angles.body.source_image_path` | Existing FastAPI request / CLI route snapshot | high |
| `generate_camera_angles.body.angles` | Existing FastAPI request / CLI route snapshot | high |
| `generate_camera_angles.body.model_id` | Existing FastAPI request / CLI route snapshot | high |
| `generate_camera_angles.body.method` | Existing FastAPI request / CLI route snapshot | high |
| `generate_camera_angles.body.base_prompt` | Existing FastAPI request / CLI route snapshot | high |
| `generate_camera_angles.body.depth_model` | Existing FastAPI request / CLI route snapshot | high |
| `generate_camera_angles.body.width` | Existing FastAPI request / CLI route snapshot | high |
| `generate_camera_angles.body.height` | Existing FastAPI request / CLI route snapshot | high |
| `generate_camera_angles.body.seed` | Existing FastAPI request / CLI route snapshot | high |
| `generate_camera_angles.body.reference_image_paths` | Existing FastAPI request / CLI route snapshot | high |
| `generate_camera_angles.body.extra_params` | Existing FastAPI request / CLI route snapshot | high |
| `generate_camera_angles.body.project_id` | Data model → Generation job.project_id; SAD §5–6 film binding | high |
| `generate_camera_angles.body.look_source_project_id` | SAD F5 and §8 → explicit source identity, using Project.project_id | low |
| `generate_camera_angles.200.job_id` | Data model → Generation job.job_id; existing driver or parent job reference | high |
| `generate_camera_angles.200.status` | Existing driver response or route-specific return and asset state | medium |
| `generate_camera_angles.200.method` | Existing driver response or route-specific return and asset state | medium |
| `generate_camera_angles.200.sub_jobs` | Existing driver response or route-specific return and asset state | medium |
| `generate_camera_angles.200.sub_jobs[].sub_job_id` | Data model → Dispatch attempt.provider_job_id; existing angles result projection | medium |
| `generate_camera_angles.200.sub_jobs[].angle` | Existing driver response or route-specific return and asset state | medium |
| `generate_camera_angles.200.sub_jobs[].status` | Existing driver response or route-specific return and asset state | medium |
| `generate_camera_angles.200.sub_jobs[].error_message` | Existing driver response or route-specific return and asset state | medium |
| `generate_camera_angles.200.angles` | Existing driver response or route-specific return and asset state | medium |
| `generate_camera_angles.200.error_message` | Existing driver response or route-specific return and asset state | medium |
| `generate_camera_angles.200.angle_images` | Existing driver response or route-specific return and asset state | medium |
| `generate_shot_video.body.project_id` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_video.body.shot_id` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_video.body.prompt` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_video.body.negative_prompt` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_video.body.model_id` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_video.body.mode` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_video.body.duration_seconds` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_video.body.seed` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_video.body.first_frame_path` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_video.body.last_frame_path` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_video.body.reference_image_paths` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_video.body.reference_video_path` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_video.body.reference_audio_path` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_video.body.camera_movement` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_video.body.aspect_ratio` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_video.body.soundscape` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_video.body.music` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_video.body.prompt_override` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_video.body.skip_continuity` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_video.body.extra_params` | Existing FastAPI request / CLI route snapshot | high |
| `generate_shot_video.body.look_source_project_id` | SAD F5 and §8 → explicit source identity, using Project.project_id | low |
| `generate_shot_video.200.job_id` | Data model → Generation job.job_id; existing driver or parent job reference | high |
| `generate_shot_video.200.status` | Existing driver response or route-specific return and asset state | medium |
| `generate_shot_video.200.video_path` | Existing driver response or route-specific return and asset state | medium |
| `generate_shot_video.200.video_url` | Existing driver response or route-specific return and asset state | medium |
| `generate_shot_video.200.error_message` | Existing driver response or route-specific return and asset state | medium |
| `generate_shot_video.200.metadata` | Existing driver response or route-specific return and asset state | medium |
| `generate_shot_video.200.shot_id` | Data model → Generation job.shot_id; existing shot-specific route result | high |
| `generate_shot_video.200.take_id` | Existing driver response or route-specific return and asset state | medium |
| `generate_shot_video.200.continuity_warning` | Existing driver response or route-specific return and asset state | medium |
| `generate_shot_video.200.is_retake` | Existing driver response or route-specific return and asset state | medium |
| `generate_retake.query.project_id` | Existing FastAPI request / CLI route snapshot | high |
| `generate_retake.query.shot_id` | Existing FastAPI request / CLI route snapshot | high |
| `generate_retake.query.start_seconds` | Existing FastAPI request / CLI route snapshot | high |
| `generate_retake.query.end_seconds` | Existing FastAPI request / CLI route snapshot | high |
| `generate_retake.query.prompt` | Existing FastAPI request / CLI route snapshot | high |
| `generate_retake.query.model_id` | Existing FastAPI request / CLI route snapshot | high |
| `generate_retake.query.seed` | Existing FastAPI request / CLI route snapshot | high |
| `generate_retake.query.extra_params` | Existing FastAPI request / CLI route snapshot | high |
| `generate_retake.query.look_source_project_id` | SAD F5 and §8 → explicit source identity, using Project.project_id | low |
| `generate_retake.200.job_id` | Data model → Generation job.job_id; existing driver or parent job reference | high |
| `generate_retake.200.status` | Existing driver response or route-specific return and asset state | medium |
| `generate_retake.200.video_path` | Existing driver response or route-specific return and asset state | medium |
| `generate_retake.200.video_url` | Existing driver response or route-specific return and asset state | medium |
| `generate_retake.200.error_message` | Existing driver response or route-specific return and asset state | medium |
| `generate_retake.200.metadata` | Existing driver response or route-specific return and asset state | medium |
| `generate_retake.200.shot_id` | Data model → Generation job.shot_id; existing shot-specific route result | high |
| `generate_retake.200.take_id` | Existing driver response or route-specific return and asset state | medium |
| `generate_retake.200.continuity_warning` | Existing driver response or route-specific return and asset state | medium |
| `generate_retake.200.is_retake` | Existing driver response or route-specific return and asset state | medium |
| `generate_long_take.body.project_id` | Existing FastAPI request / CLI route snapshot | high |
| `generate_long_take.body.shot_id` | Existing FastAPI request / CLI route snapshot | high |
| `generate_long_take.body.prompt` | Existing FastAPI request / CLI route snapshot | high |
| `generate_long_take.body.negative_prompt` | Existing FastAPI request / CLI route snapshot | high |
| `generate_long_take.body.model_id` | Existing FastAPI request / CLI route snapshot | high |
| `generate_long_take.body.keyframe_paths` | Existing FastAPI request / CLI route snapshot | high |
| `generate_long_take.body.keyframe_prompts` | Existing FastAPI request / CLI route snapshot | high |
| `generate_long_take.body.segment_duration` | Existing FastAPI request / CLI route snapshot | high |
| `generate_long_take.body.seed` | Existing FastAPI request / CLI route snapshot | high |
| `generate_long_take.body.aspect_ratio` | Existing FastAPI request / CLI route snapshot | high |
| `generate_long_take.body.camera_movement` | Existing FastAPI request / CLI route snapshot | high |
| `generate_long_take.body.extra_params` | Existing FastAPI request / CLI route snapshot | high |
| `generate_long_take.body.skip_continuity` | Existing FastAPI request / CLI route snapshot | high |
| `generate_long_take.body.reference_image_paths` | Existing FastAPI request / CLI route snapshot | high |
| `generate_long_take.body.look_source_project_id` | SAD F5 and §8 → explicit source identity, using Project.project_id | low |
| `generate_long_take.200.job_id` | Data model → Generation job.job_id; existing driver or parent job reference | high |
| `generate_long_take.200.take_id` | Existing driver response or route-specific return and asset state | medium |
| `generate_long_take.200.shot_id` | Data model → Generation job.shot_id; existing shot-specific route result | high |
| `generate_long_take.200.total_segments` | Existing driver response or route-specific return and asset state | medium |
| `generate_long_take.200.total_duration` | Existing driver response or route-specific return and asset state | medium |
| `generate_long_take.200.status` | Existing driver response or route-specific return and asset state | medium |
| `generate_image.query.prompt` | Existing FastAPI request / CLI route snapshot | high |
| `generate_image.query.model_id` | Existing FastAPI request / CLI route snapshot | high |
| `generate_image.query.negative_prompt` | Existing FastAPI request / CLI route snapshot | high |
| `generate_image.query.width` | Existing FastAPI request / CLI route snapshot | high |
| `generate_image.query.height` | Existing FastAPI request / CLI route snapshot | high |
| `generate_image.query.seed` | Existing FastAPI request / CLI route snapshot | high |
| `generate_image.query.extra_params` | Existing FastAPI request / CLI route snapshot | high |
| `generate_image.query.project_id` | Data model → Generation job.project_id; SAD §5–6 film binding | high |
| `generate_image.query.look_source_project_id` | SAD F5 and §8 → explicit source identity, using Project.project_id | low |
| `generate_image.body.reference_image_paths[]` | Existing FastAPI request / CLI route snapshot | high |
| `generate_image.200.job_id` | Data model → Generation job.job_id; existing driver or parent job reference | high |
| `generate_image.200.status` | Existing driver response or route-specific return and asset state | medium |
| `generate_image.200.image_paths` | Existing driver response or route-specific return and asset state | medium |
| `generate_image.200.image_urls` | Existing driver response or route-specific return and asset state | medium |
| `generate_image.200.error_message` | Existing driver response or route-specific return and asset state | medium |
| `generate_image.200.metadata` | Existing driver response or route-specific return and asset state | medium |
| `render_video.query.prompt` | Existing FastAPI request / CLI route snapshot | high |
| `render_video.query.model_id` | Existing FastAPI request / CLI route snapshot | high |
| `render_video.query.negative_prompt` | Existing FastAPI request / CLI route snapshot | high |
| `render_video.query.duration_seconds` | Existing FastAPI request / CLI route snapshot | high |
| `render_video.query.seed` | Existing FastAPI request / CLI route snapshot | high |
| `render_video.query.first_frame_path` | Existing FastAPI request / CLI route snapshot | high |
| `render_video.query.last_frame_path` | Existing FastAPI request / CLI route snapshot | high |
| `render_video.query.reference_video_path` | Existing FastAPI request / CLI route snapshot | high |
| `render_video.query.project_id` | Data model → Generation job.project_id; SAD §5–6 film binding | high |
| `render_video.query.look_source_project_id` | SAD F5 and §8 → explicit source identity, using Project.project_id | low |
| `render_video.200.job_id` | Data model → Generation job.job_id; existing driver or parent job reference | high |
| `render_video.200.status` | Existing driver response or route-specific return and asset state | medium |
| `render_video.200.video_path` | Existing driver response or route-specific return and asset state | medium |
| `render_video.200.video_url` | Existing driver response or route-specific return and asset state | medium |
| `render_video.200.error_message` | Existing driver response or route-specific return and asset state | medium |
| `render_video.200.metadata` | Existing driver response or route-specific return and asset state | medium |
| `check_generation_status.path.job_id` | Data model → Generation job.job_id; existing status lookup | high |
| `check_generation_status.query.model_id` | Existing FastAPI request / CLI route snapshot | high |
| `check_generation_status.200.job_id` | Data model → Generation job.job_id; existing driver or parent job reference | high |
| `check_generation_status.200.status` | Existing driver response or route-specific return and asset state | medium |
| `check_generation_status.200.image_paths` | Existing driver response or route-specific return and asset state | medium |
| `check_generation_status.200.image_urls` | Existing driver response or route-specific return and asset state | medium |
| `check_generation_status.200.error_message` | Existing driver response or route-specific return and asset state | medium |
| `check_generation_status.200.metadata` | Existing driver response or route-specific return and asset state | medium |
| `check_angles_status.path.job_id` | Data model → Generation job.job_id; existing status lookup | high |
| `check_angles_status.query.model_id` | Existing FastAPI request / CLI route snapshot | high |
| `check_angles_status.200.job_id` | Data model → Generation job.job_id; existing driver or parent job reference | high |
| `check_angles_status.200.status` | Existing driver response or route-specific return and asset state | medium |
| `check_angles_status.200.image_paths` | Existing driver response or route-specific return and asset state | medium |
| `check_angles_status.200.image_urls` | Existing driver response or route-specific return and asset state | medium |
| `check_angles_status.200.error_message` | Existing driver response or route-specific return and asset state | medium |
| `check_angles_status.200.metadata` | Existing driver response or route-specific return and asset state | medium |
| `check_angles_status.200.angle_images` | Existing driver response or route-specific return and asset state | medium |
| `check_video_status.path.job_id` | Data model → Generation job.job_id; existing status lookup | high |
| `check_video_status.query.model_id` | Existing FastAPI request / CLI route snapshot | high |
| `check_video_status.200.job_id` | Data model → Generation job.job_id; existing driver or parent job reference | high |
| `check_video_status.200.status` | Existing driver response or route-specific return and asset state | medium |
| `check_video_status.200.video_path` | Existing driver response or route-specific return and asset state | medium |
| `check_video_status.200.video_url` | Existing driver response or route-specific return and asset state | medium |
| `check_video_status.200.error_message` | Existing driver response or route-specific return and asset state | medium |
| `check_video_status.200.metadata` | Existing driver response or route-specific return and asset state | medium |
| `check_long_take_status.path.job_id` | Data model → Generation job.job_id; existing status lookup | high |
| `check_long_take_status.200.status` | Existing driver response or route-specific return and asset state | medium |
| `check_long_take_status.200.progress` | Existing driver response or route-specific return and asset state | medium |
| `check_long_take_status.200.progress.current` | Existing driver response or route-specific return and asset state | medium |
| `check_long_take_status.200.progress.total` | Existing driver response or route-specific return and asset state | medium |
| `check_long_take_status.200.video_url` | Existing driver response or route-specific return and asset state | medium |
| `check_long_take_status.200.take_id` | Existing driver response or route-specific return and asset state | medium |
| `check_long_take_status.200.shot_id` | Data model → Generation job.shot_id; existing shot-specific route result | high |
| `check_long_take_status.200.error` | Existing driver response or route-specific return and asset state | medium |
| `check_status.path.job_id` | Data model → Generation job.job_id; existing status lookup | high |
| `check_status.query.model_id` | Existing FastAPI request / CLI route snapshot | high |
| `check_status.200.job_id` | Data model → Generation job.job_id; existing driver or parent job reference | high |
| `check_status.200.status` | Existing driver response or route-specific return and asset state | medium |
| `check_status.200.image_paths` | Existing driver response or route-specific return and asset state | medium |
| `check_status.200.image_urls` | Existing driver response or route-specific return and asset state | medium |
| `check_status.200.error_message` | Existing driver response or route-specific return and asset state | medium |
| `check_status.200.metadata` | Existing driver response or route-specific return and asset state | medium |
| `check_render_status.path.job_id` | Data model → Generation job.job_id; existing status lookup | high |
| `check_render_status.query.model_id` | Existing FastAPI request / CLI route snapshot | high |
| `check_render_status.200.job_id` | Data model → Generation job.job_id; existing driver or parent job reference | high |
| `check_render_status.200.status` | Existing driver response or route-specific return and asset state | medium |
| `check_render_status.200.video_path` | Existing driver response or route-specific return and asset state | medium |
| `check_render_status.200.video_url` | Existing driver response or route-specific return and asset state | medium |
| `check_render_status.200.error_message` | Existing driver response or route-specific return and asset state | medium |
| `check_render_status.200.metadata` | Existing driver response or route-specific return and asset state | medium |
| `sync_approved_look.path.project_id` | Data model → Project and effective look; F6 | high |
| `sync_approved_look.body.approval_revision` | Data model → Project and effective look; F6 | high |
| `sync_approved_look.body.look_text` | Data model → Project and effective look; F6 | high |
| `sync_approved_look.body.project_created_at` | Data model → Project and effective look; F6 | high |
| `sync_approved_look.body.legacy_instance_id` | Data model → Project and effective look; F6 | high |
| `sync_approved_look.200.approval_revision` | Data model → Project and effective look; F6 | high |
| All HTTP error responses → `code` | SAD F1–F6 failure outcomes and proposed dotted codes; API-03 | medium |
| All HTTP error responses → `message`, `details` | SAD F1–F6 safe reason and retry; optional protocol extension; API-03 | medium |
| CLI generation → `project_id`, `reservation_id`, existing command inputs and flags | CLI commands and journal-backed job input; Project.project_id and existing reservation state | high |
| CLI approval → `key`, `revision`, `description`, `words` | Current journal CLI validation and approval evidence | high |
| CLI approval → `lookText`, `flow.idea.lookApproval.syncStatus` | Data model → Film journal and look approval sync; CLI projection | high |
| Async → `job_id`, `unit_kind`, `unit_index`, `attempt_number`, `destination`, `workflow`, `instruction_slots` | Data model → Generation job, Prepared unit and Dispatch attempt; F1–F5 | high |
| Async → `provider_job_id`, `failure_class`, `seed`, job status, progress and saved take fields | Data model → Dispatch attempt; F5 and existing progression contract | medium |
