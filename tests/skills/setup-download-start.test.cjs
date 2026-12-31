const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { join } = require('node:path');
const { performance } = require('node:perf_hooks');
const { data, downloadId, downloadStudio } = require('./helpers/download-studio.cjs');
const { broken, consentId, damaged, resumed, timestamp } = require('./helpers/setup-records.cjs');

const image = { number: 1, model: 'image' };
const video = { number: 2, model: 'video' };
const slow = { slow: 20 };
const running = { ...image, endedAt: undefined, process: { pid: 7, startedAt: 'fixture' } };

// Checks a refusal and that it left the record as it was and started nothing.
async function refuses(studio, code, details = {}) {
  const before = await studio.text();
  await assert.rejects(studio.start(), (error) => {
    assert.equal(error.code, code);
    for (const [name, value] of Object.entries(details)) assert.deepEqual(error.details[name], value, name);
    return true;
  });
  assert.equal(await studio.text(), before);
  assert.deepEqual(studio.state.launched, []);
}

test('one agreed download starts', async (t) => {
  const studio = await downloadStudio(t, {}, { agreed: [image] });
  await studio.start();
  await studio.settle();
  const record = studio.read();
  assert.equal(record.download.automaticResumes, undefined);
  assert.deepEqual(record.unreportedDownloads.map((entry) => entry.consentId), [consentId(1)]);
  assert.deepEqual(await fs.readFile(join(studio.directory, 'fake_image.safetensors')), data);
});

test('another agreed download is queued behind the one that runs, and then follows by itself', async (t) => {
  const studio = await downloadStudio(t, {}, { agreed: [image], routes: { image: { slow: 1 } } });
  const first = await studio.start();
  const record = studio.read();
  record.consents.push({ ...record.consents[0], id: consentId(2),
    items: record.consents[0].items.map((item) => JSON.parse(JSON.stringify(item).replaceAll('image', 'video'))) });
  await require('../../.agents/skills/aimovie-start/scripts/setup-rules.cjs')
    .updateRecord((latest) => { latest.consents = record.consents; }, studio.directory);
  const view = await studio.start();
  assert.deepEqual([view.state, view.downloadId, view.waiting.models], ['running', first.downloadId, ['video']]);
  const again = await studio.start();
  assert.equal(again.waiting.downloadId, view.waiting.downloadId, 'a second start changes nothing');
  await studio.settle();
  assert.equal(studio.read().download.id, view.waiting.downloadId);
  assert.equal(studio.read().unreportedDownloads.length, 2);
  assert.equal(studio.state.launched.length, 1, 'one process carried both');
});

test('a running download with nothing new agreed is only looked at, without ComfyUI', async (t) => {
  const studio = await downloadStudio(t, { current: running, waiting: video });
  studio.state.process = true;
  studio.state.silent = true;
  const before = await studio.text();
  assert.equal((await studio.start()).state, 'running');
  assert.equal(await studio.text(), before);
  assert.equal(studio.state.looks, 0);
});

test('a broken download is resumed from the last byte and counted, also when the process fails to start', async (t) => {
  const places = { current: { ...image, file: { ...broken(400), damages: 1 }, ...resumed(300, 2) }, waiting: video };
  const studio = await downloadStudio(t, places, { routes: { image: slow } });
  const view = await studio.start();
  assert.equal(view.state, 'running');
  const { download, waitingDownload } = studio.read();
  assert.notEqual(download.id, downloadId(1));
  assert.deepEqual([download.consentId, download.automaticResumes, download.lastResume.receivedBytes, download.lastResume.words, download.files[0].damages],
    [consentId(1), 3, 400, undefined, 1]);
  assert.equal(waitingDownload.id, downloadId(2));

  const failing = await downloadStudio(t, places);
  failing.state.failStart = true;
  await assert.rejects(failing.start(), { code: 'download.start_failed' });
  assert.deepEqual([failing.read().download.automaticResumes, Boolean(failing.read().download.endedAt)], [3, true]);
  // Nothing arrived since, so the next look asks.
  failing.state.launched = [];
  await refuses(failing, 'download.ask_director', { reason: 'no_new_data', downloadId: failing.read().download.id });
});

test('where the director must be asked nothing is changed, and ComfyUI is not needed', async (t) => {
  for (const [reason, places, id, free] of [
    ['stopped_by_director', { current: { ...image, file: broken(400, 'stopped'), stopRequestedAt: timestamp } }, 1],
    ['damaged_twice', { current: { ...image, file: damaged(2) } }, 1],
    ['no_new_data', { current: { ...image, file: broken(400), ...resumed(400) } }, 1],
    ['no_space', { current: { ...image, file: broken(400) } }, 1, 100],
    ['stopped_by_director', { current: { ...image, used: true, stopRequestedAt: timestamp }, waiting: video }, 2],
    ['no_space', { current: { ...image, used: true }, waiting: video }, 2, 100],
  ]) {
    const studio = await downloadStudio(t, places);
    Object.assign(studio.state, { silent: true, free: free ?? 1e9 });
    await refuses(studio, 'download.ask_director', { reason, downloadId: downloadId(id) });
    if (free) await assert.rejects(studio.start(), (error) => error.details.volumes[0].missing > 0);
  }
});

test('a new agreement is queued behind a stopped download, which is resumed only without a question', async (t) => {
  const held = await downloadStudio(t, { current: { ...image, file: broken(400), ...resumed(400) } }, { agreed: [video] });
  const view = await held.start();
  assert.deepEqual([view.state, view.next.reason, view.waiting.models], ['stopped', 'no_new_data', ['video']]);
  assert.deepEqual(held.state.launched, []);

  const both = await downloadStudio(t, { current: { ...image, file: broken(400) } }, { agreed: [video], routes: { image: slow } });
  const resumedView = await both.start();
  assert.deepEqual([resumedView.state, resumedView.models, resumedView.waiting.models], ['running', ['image'], ['video']]);
  assert.equal(both.read().download.automaticResumes, 1);
});

test('the current download goes first, whichever model it is for', async (t) => {
  const studio = await downloadStudio(t, { current: { ...video, file: broken(400) } }, { agreed: [image], routes: { video: slow } });
  const view = await studio.start();
  assert.deepEqual([view.models, view.waiting.models], [['video'], ['image']]);
});

test('a second download that does not fit together with the first is not queued', async (t) => {
  const studio = await downloadStudio(t, { current: running }, { agreed: [video] });
  Object.assign(studio.state, { process: true, free: 3000 });
  await refuses(studio, 'download.not_enough_space');
  // Alone the first one fits, so it is still resumed.
  const stopped = await downloadStudio(t, { current: { ...image, file: broken(400) } }, { agreed: [video], routes: { image: slow } });
  stopped.state.free = 3000;
  const view = await stopped.start();
  assert.deepEqual([view.state, view.waiting], ['running', null]);
});

test('a waiting download starts after its finished predecessor, without ComfyUI', async (t) => {
  const studio = await downloadStudio(t, { current: { ...image, used: true }, waiting: video });
  studio.state.silent = true;
  await studio.start();
  await studio.settle();
  assert.deepEqual(studio.state.launched, [downloadId(2)]);
  assert.deepEqual(await fs.readFile(join(studio.directory, 'fake_video.safetensors')), data);
});

test('a silent ComfyUI changes nothing, and a given-up download is never started', async (t) => {
  const silent = await downloadStudio(t, { current: { ...image, file: broken(400) } });
  silent.state.silent = true;
  await refuses(silent, 'engine.not_responding');
  const givenUp = await downloadStudio(t, { givenUp: [{ ...image, file: broken(400) }] });
  await refuses(givenUp, 'consent.required');
});

test('two starts at the same moment run one process, and both get its state', async (t) => {
  const studio = await downloadStudio(t, {}, { agreed: [image], routes: { image: slow } });
  const views = await Promise.all([studio.start(), studio.start()]);
  assert.equal(studio.state.launched.length, 1);
  assert.deepEqual(views.map(({ state, downloadId: id }) => [state, id]), Array(2).fill(['running', studio.read().download.id]));
});

test('a download whose approved source changed gives way to the new agreement', async (t) => {
  const old = { ...image, source: 'https://example.test/old', file: broken(400) };
  const studio = await downloadStudio(t, { current: old }, { agreed: [{ ...image, number: 3 }], routes: { image: slow } });
  const view = await studio.start();
  assert.deepEqual([view.state, view.waiting, studio.read().download.consentId], ['running', null, consentId(3)]);
  await refuses(await downloadStudio(t, { current: old }), 'consent.required');
});

test('a download whose files are all in place already is finished, and the waiting one begins', async (t) => {
  const studio = await downloadStudio(t, { current: { ...image, file: broken(400) }, waiting: video });
  const place = join(studio.directory, 'fake_image.safetensors');
  await fs.writeFile(place, data);
  await studio.save({ ...studio.read(), files: [{ name: 'fake_image.safetensors', path: place, size: data.length, modifiedAt: timestamp, at: timestamp,
    expectedSha256: null, checksum: 'not_published' }] });
  await studio.start();
  await studio.settle();
  assert.deepEqual(studio.state.launched, [downloadId(2)]);
  assert.deepEqual(studio.read().unreportedDownloads.map(({ id }) => id), [downloadId(1), downloadId(2)]);
});

test('QG: the agent is free within 90 seconds of the agreement while a slow transfer goes on', async (t) => {
  // This source would need more than half an hour.
  const studio = await downloadStudio(t, {}, { agreed: [image], routes: { image: { slow: 1000 } } });
  const from = performance.now();
  const view = await studio.start();
  assert.ok(performance.now() - from <= 90_000);
  assert.equal(view.state, 'running');
  assert.equal((await studio.setup.downloadStatus(studio.options)).state, 'running');
  await assert.rejects(fs.stat(join(studio.directory, 'fake_image.safetensors')), { code: 'ENOENT' });
});
