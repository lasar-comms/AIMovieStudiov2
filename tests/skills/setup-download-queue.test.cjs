const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { startFileSource } = require('./helpers/file-source.cjs');
const { consentId, downloadId, downloadsRecord, sourceList, timestamp } = require('./helpers/setup-records.cjs');
const rules = require('../../.agents/skills/aimovie-start/scripts/setup-rules.cjs');
const { runDownload } = require('../../.agents/skills/aimovie-start/scripts/download.cjs');

const data = Buffer.alloc(8192, 'x');

// The image file is next in line for transfer, and the video file waits behind it.
async function queue(t, { image = {}, video = {}, waiting = true, current = {} } = {}) {
  const directory = await fs.realpath(await fs.mkdtemp(join(tmpdir(), 'aimovie-queue-')));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const routes = { '/fake_image': { data, ...image }, '/fake_video': { data, ...video } };
  const server = await startFileSource(routes);
  t.after(server.stop);
  const place = (number, model) => ({ number, model, folder: directory, size: data.length, source: server.url + '/fake_' + model });
  await fs.writeFile(join(directory, 'setup.json'), JSON.stringify(downloadsRecord({
    current: { ...place(1, 'image'), endedAt: undefined, ...current }, ...(waiting ? { waiting: place(2, 'video') } : {}) })));
  const list = rules.validateSources({ ...sourceList({ data, url: server.url }),
    models: sourceList({ data, url: server.url }).models.map((model) => ({ ...model, workflow: 'fixture.json',
      memory: { bytes: null, note: 'Unknown' }, files: model.files.map((file) => ({ ...file, purpose: 'Draws' })) })) });
  const read = () => rules.readRecord(directory);
  const run = (options = {}) => runDownload(downloadId(1), { directory, sources: list, ca: server.ca, identity: 'fixture', ...options });
  const paths = () => server.requests.map(({ path }) => path);
  return { directory, routes, list, read, run, paths, file: (model) => join(directory, 'fake_' + model + '.safetensors') };
}

const news = (record) => (record.unreportedDownloads ?? []).map(({ id }) => id);

test('the waiting download follows in the same process, and both are news', async (t) => {
  let between;
  const f = await queue(t, { video: { meanwhile: () => { between = f.read(); } } });
  await f.run();
  // Nobody was there to start the second one, and nothing was left unsaved between the two.
  assert.deepEqual([between.download.id, between.download.process, between.waitingDownload],
    [downloadId(2), { pid: process.pid, startedAt: 'fixture' }, undefined]);
  assert.deepEqual(news(between), [downloadId(1)]);
  assert.ok(between.consents[0].items[0].usedAt);
  const record = f.read();
  assert.deepEqual(news(record), [downloadId(1), downloadId(2)]);
  assert.deepEqual([record.download.id, record.download.files, Boolean(record.download.endedAt)], [downloadId(2), [], true]);
  for (const model of ['image', 'video']) assert.deepEqual(await fs.readFile(f.file(model)), data);
  assert.deepEqual((await fs.readdir(f.directory)).filter((name) => name.endsWith('.part')), []);
});

test('one download alone is finished and becomes news in the write that verifies its last file', async (t) => {
  const f = await queue(t, { waiting: false });
  const seen = [];
  const update = rules.updateRecord;
  const spy = t.mock.method(rules, 'updateRecord', async (...given) => {
    const result = await update(...given);
    seen.push(f.read());
    return result;
  });
  await f.run();
  spy.mock.restore();
  const verified = seen.find(({ files }) => files.length);
  assert.deepEqual(news(verified), [downloadId(1)]);
  assert.ok(verified.download.endedAt && verified.consents[0].items[0].usedAt);
});

test('the second waits while the first is broken off or damaged, and every damaged copy is counted', async (t) => {
  for (const [behavior, state, damages] of [[{ cutAt: 100 }, 'interrupted', undefined], [{ damaged: true }, 'damaged', 1]]) {
    const f = await queue(t, { image: behavior });
    await f.run();
    const record = f.read();
    assert.deepEqual([record.download.id, record.download.files[0].state, record.download.files[0].damages], [downloadId(1), state, damages]);
    assert.ok(record.download.endedAt);
    assert.equal(record.waitingDownload.id, downloadId(2));
    assert.deepEqual(news(record), []);
    assert.deepEqual(f.paths(), ['/fake_image']);
    if (!damages) continue;
    const again = async () => {
      await rules.updateRecord((latest) => { delete latest.download.endedAt; delete latest.download.process; }, f.directory);
      await f.run();
      return f.read().download.files[0]?.damages;
    };
    assert.equal(await again(), 2);
    // A later attempt that breaks off in another way does not forget the damaged copies.
    Object.assign(f.routes['/fake_image'], { damaged: false, cutAt: 100 });
    assert.equal(await again(), 2);
  }
});

test('a stop during the last file finishes the first and holds back the second', async (t) => {
  const f = await queue(t, { image: { meanwhile: () => rules.updateRecord((record) => { record.download.stopRequestedAt = timestamp; }, f.directory) } });
  await f.run();
  const record = f.read();
  assert.deepEqual([record.download.id, record.download.files, Boolean(record.download.endedAt)], [downloadId(1), [], true]);
  assert.equal(record.waitingDownload.id, downloadId(2));
  assert.deepEqual(news(record), [downloadId(1)]);
  assert.deepEqual(f.paths(), ['/fake_image']);
});

test('the second is checked on its own: sources, agreement, and space', async (t) => {
  const f = await queue(t);
  let reads = 0;
  // The approved list changes while the first file is on its way.
  await assert.rejects(f.run({ sources: () => {
    reads += 1;
    const list = structuredClone(f.list);
    if (reads > 1) list.models[1].files[0].source.url += '-new';
    return list;
  } }), { code: 'consent.required' });
  const record = f.read();
  assert.deepEqual([record.download.id, record.download.files.length, Boolean(record.download.endedAt)], [downloadId(2), 1, true]);
  assert.deepEqual(f.paths(), ['/fake_image']);

  const full = await queue(t);
  let checks = 0;
  await full.run({ freeSpace: () => (++checks > 1 ? 1 : 1e12) });
  assert.equal(full.read().download.id, downloadId(2));
  assert.equal(full.read().download.files[0].reason, 'no_space');
  assert.deepEqual(news(full.read()), [downloadId(1)]);
});

test('an agreement that is used up elsewhere does not become news twice', async (t) => {
  const f = await queue(t, { waiting: false });
  await f.run();
  await assert.rejects(f.run(), { code: 'consent.required' });
  assert.deepEqual(f.read().unreportedDownloads.map((entry) => entry.consentId), [consentId(1)]);
});
