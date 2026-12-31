const assert = require('node:assert/strict');
const test = require('node:test');
const { localFilm, project } = require('./helpers/film.cjs');

const operations = {
  frame: 'generate_shot_frame_api_shots_frame_post',
  video: 'generate_shot_video_api_shots_video_post',
  image: 'generate_image_api_generate_image_post',
  angles: 'generate_camera_angles_api_shots_angles_post',
  variation: 'generate_shot_variation_api_shots_variation_post',
  retake: 'generate_retake_api_shots_retake_post',
  longTake: 'generate_long_take_api_shots_long_take_post',
};
const frame = '/assets/forest/opening.png';

async function filmWithShot(t) {
  const film = await localFilm(t);
  film.fake.media.set(frame, Buffer.from('frame'));
  film.fake.shots.set(project.id, new Map([['opening', { id: 'opening', project_id: project.id, name: 'Opening',
    frame_image_path: frame, video_takes: [{ id: 'one', path: '/assets/forest/one.mp4', selected: true }],
    video_clip_path: '/assets/forest/one.mp4', generation_recipe: { params: { user_prompt: 'Fog' }, model_id: 'qwen_image' } }],
    ['empty', { id: 'empty', project_id: project.id, name: 'Empty', video_takes: [] }]]));
  const sent = (operation) => film.fake.requests.filter(({ operationId }) => operationId === operation);
  // Replacing the saved frame needs the director's agreement first.
  const agreed = async (...request) => {
    const reply = await film.run(...request);
    const error = reply.code ? JSON.parse(reply.stderr.trim().split('\n').at(-1)) : {};
    if (error.code !== 'consent.required') return reply;
    await film.consent(error.details);
    return film.run(...request);
  };
  return { ...film, sent, agreed };
}
const refusal = (status, code, message) => () => {
  throw Object.assign(new Error(message), { status, fields: { code, message } });
};

test('every request for a frame or a clip names its film', async (t) => {
  const body = { shot_id: 'opening', prompt: 'Fog' };
  const commands = [
    [operations.frame, ['shot'], { shot_id: 'opening', body: { prompt: 'Fog' } }],
    [operations.frame, ['regenerate'], { shot_id: 'opening' }],
    [operations.frame, ['job', 'generate_shot_frame'], { body }],
    [operations.video, ['clip'], { shot_id: 'opening', body: { prompt: 'Fog' } }],
    [operations.angles, ['job', 'generate_camera_angles'], { body: { shot_id: 'opening', angles: ['front'] } }],
    [operations.variation, ['job', 'generate_shot_variation'], { body: { source_shot_id: 'opening', name: 'Closer', prompt: 'Closer' } }],
    [operations.longTake, ['job', 'generate_long_take'], { body: { ...body, keyframe_paths: ['', ''], keyframe_prompts: ['Fog', 'Rain'] } }],
    [operations.retake, ['job', 'generate_retake'],
      { query: { shot_id: 'opening', prompt: 'Fog', start_seconds: 0, end_seconds: 1 } }],
    [operations.image, ['job', 'generate_image'], { query: { prompt: 'Fog' } }, '--for', 'frame'],
  ];
  for (const [operation, command, input, ...flags] of commands) {
    const film = await filmWithShot(t);
    const reply = await film.agreed(command, input, ['--submit-only', ...flags]);
    const [request] = film.sent(operation);
    assert.ok(request, command.join(' ') + ': ' + reply.stderr);
    assert.equal(request.body?.project_id ?? request.query.project_id, project.id, command.join(' '));
  }
});

test('a picture for the library is not drawn in the look of the film', async (t) => {
  for (const [input, ...flags] of [
    [{ query: { prompt: 'Lamp' }, save: { name: 'Lamp', asset_type: 'prop' } }],
    [{ query: { prompt: 'Fox' } }, '--for', 'reference'],
  ]) {
    const film = await filmWithShot(t);
    const reply = await film.run(['job', 'generate_image'], input, ['--submit-only', ...flags]);
    const [request] = film.sent(operations.image);
    assert.ok(request, reply.stderr);
    assert.equal(request.query.project_id, undefined);
  }
});

test('a refusal gives the reason and the next step, and holds nothing back', async (t) => {
  const film = await filmWithShot(t);
  const message = 'Generation did not start. The prompt for a local model must be in English: туман';
  film.fake.respond(operations.frame, refusal(422, 'generation.prompt_preparation_failed', message));
  const request = [['shot'], { shot_id: 'empty', body: { prompt: 'туман', model_id: 'qwen_image' } }, ['--submit-only']];
  const reply = await film.run(...request);
  const error = JSON.parse(reply.stderr.trim().split('\n').at(-1));
  assert.equal(reply.code, 1);
  assert.equal(reply.stdout, '');
  assert.equal(error.code, 'studio.request_failed');
  assert.ok(error.message.startsWith(message), error.message);
  assert.match(error.message, /same command and model/);
  assert.deepEqual(error.details, { status: 422, reason: 'generation.prompt_preparation_failed' });
  assert.deepEqual((await film.read()).reservations, []);
  film.fake.respond(operations.frame, undefined);
  await film.ok(['shot'], { shot_id: 'empty', body: { prompt: 'Fog', model_id: 'qwen_image' } }, ['--submit-only']);
  assert.deepEqual(film.sent(operations.frame).map(({ body }) => [body.model_id, body.prompt.split('. ').at(-1)]),
    [['qwen_image', 'туман'], ['qwen_image', 'Fog']]);
});

test('another film as the source of the look is refused without its details', async (t) => {
  const film = await filmWithShot(t);
  film.fake.respond(operations.frame, refusal(403, 'generation.look_source_rejected', 'The look source cannot be used.'));
  const details = await film.fails('studio.request_failed', ['job', 'generate_shot_frame'],
    { body: { shot_id: 'empty', prompt: 'Fog', look_source_project_id: 'river' } }, ['--submit-only']);
  assert.deepEqual(details, { status: 403, reason: 'generation.look_source_rejected', exitCode: 1 });
});

test('an error of an older studio is shown as before', async (t) => {
  const film = await filmWithShot(t);
  film.fake.respond(operations.frame, () => { throw Object.assign(new Error('Unknown model'), { status: 400 }); });
  const reply = await film.run(['shot'], { shot_id: 'empty', body: { prompt: 'Fog' } }, ['--submit-only']);
  const error = JSON.parse(reply.stderr.trim().split('\n').at(-1));
  assert.match(error.message, /^HTTP 400 .*Unknown model/);
  assert.deepEqual(error.details, { status: 400 });
});

test('a started job is continued without sending it again', async (t) => {
  const film = await filmWithShot(t);
  const started = await film.ok(['shot'], { shot_id: 'empty', body: { prompt: 'Fog' } }, ['--submit-only']);
  film.fake.respond(operations.frame, refusal(422, 'generation.prompt_preparation_failed', 'No'));
  const [reservation] = (await film.read()).reservations;
  assert.ok(JSON.stringify(started).includes(reservation.id));
  await film.ok(['resume'], { reservation_id: reservation.id });
  assert.equal(film.sent(operations.frame).length, 1);
});
