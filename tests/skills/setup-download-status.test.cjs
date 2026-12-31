const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { spawnSync } = require('node:child_process');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { broken, consentId, damaged, downloadId, downloadsRecord, resumed, sourceList, timestamp } = require('./helpers/setup-records.cjs');
const rules = require('../../.agents/skills/aimovie-start/scripts/setup-rules.cjs');
const setup = require('../../.agents/skills/aimovie-start/scripts/setup.cjs');

const size = 2048;
const image = 'fake_image.safetensors';
const alive = { endedAt: undefined, process: { pid: 7, startedAt: 'fixture' } };
const nothing = { move: 'nothing', reason: null };
const resume = { move: 'resume', reason: null };
const ask = (reason) => ({ move: 'ask', reason });
const second = { number: 2, model: 'video' };

// A saved record with real partial files, so that the amount on the disk can be read.
async function look(t, places, { onDisk = {}, free = 1e12, ...more } = {}) {
  const directory = await fs.realpath(await fs.mkdtemp(join(tmpdir(), 'aimovie-look-')));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const inside = (one) => one && { folder: directory, ...one };
  const record = downloadsRecord({ ...places, current: inside(places.current), waiting: inside(places.waiting),
    givenUp: (places.givenUp ?? []).map(inside) });
  const rows = [record.download, record.waitingDownload, ...(record.givenUpDownloads ?? [])].flatMap((one) => one?.files ?? []);
  for (const row of rows) {
    const amount = onDisk[row.name] ?? row.receivedBytes;
    if (amount) await fs.writeFile(row.partialPath, Buffer.alloc(amount));
  }
  const file = join(directory, 'setup.json');
  const save = (value) => fs.writeFile(file, JSON.stringify(value));
  await save(record);
  const spaces = [];
  const options = { directory, processIdentity: async (pid) => (pid === 7 ? 'fixture' : null), sources: sourceList(),
    storage: async (folder) => { spaces.push(folder); return { path: '/', free }; }, ...more };
  return { directory, file, options, spaces, record, save, status: () => setup.downloadStatus(options),
    read: () => rules.readRecord(directory), text: () => fs.readFile(file, 'utf8') };
}

test('every state gives the output of the contract', async (t) => {
  const none = await look(t, {});
  assert.deepEqual(await none.status(), { state: 'none', files: [], completed: [], models: [], receivedBytes: 0, totalSize: 0,
    remainingBytes: 0, next: nothing, news: [], waiting: null, givenUp: [] });

  const running = await look(t, { current: { number: 1, file: { state: 'downloading', receivedBytes: 500 }, ...alive }, waiting: second,
    givenUp: [{ number: 3, file: broken(100) }] });
  assert.deepEqual(await running.status(), {
    state: 'running', downloadId: downloadId(1), models: ['image'], receivedBytes: 500, totalSize: size, remainingBytes: size - 500,
    files: [{ name: image, state: 'downloading', receivedBytes: 500, size }], completed: [],
    next: nothing, news: [], waiting: { downloadId: downloadId(2), models: ['video'], totalSize: size },
    givenUp: [{ downloadId: downloadId(3), models: ['image'], receivedBytes: 100, totalSize: size }],
  });
  assert.deepEqual(running.spaces, [], 'free space is not read for a download that runs');

  const stopped = await look(t, { current: { number: 1, file: damaged(1) } });
  const view = await stopped.status();
  assert.deepEqual([view.state, view.next, view.receivedBytes, view.remainingBytes], ['stopped', resume, 0, size]);
  assert.deepEqual(view.news, [{ kind: 'stopped', downloadId: downloadId(1), models: ['image'] }]);
  assert.deepEqual((await stopped.status()).news, view.news, 'a stopped download stays news');
});

test('a finish is news exactly once, and only for the look at the download', async (t) => {
  const entry = { kind: 'finished', downloadId: downloadId(1), models: ['image'], files: [{ name: image, size, checksum: 'not_published' }] };
  for (const [state, current] of [['finished', { number: 1, used: true }], ['running', { ...second, ...alive }]]) {
    const f = await look(t, { current, unreported: state === 'finished' ? [1] : [] });
    const { consents } = downloadsRecord({ current: { number: 1, used: true, folder: f.directory } });
    const record = { ...f.record, consents: state === 'finished' ? f.record.consents : [...f.record.consents, ...consents],
      unreportedDownloads: [{ id: downloadId(1), consentId: consentId(1), finishedAt: timestamp }],
      files: [{ name: image, path: join(f.directory, image), size, modifiedAt: timestamp, at: timestamp, expectedSha256: null, checksum: 'not_published' }] };
    await f.save(record);
    // The other commands leave the news for the look.
    const stopped = await setup.downloadStop({ ...f.options, processIdentity: async () => null, signal: () => assert.fail('signalled') });
    assert.ok(!stopped.news.some(({ kind }) => kind === 'finished'), state);
    await setup.status(f.directory);
    assert.equal(f.read().unreportedDownloads.length, 1);
    await f.save(record);
    // Two looks at the same moment.
    const looks = await Promise.all([f.status(), f.status()]);
    assert.deepEqual(looks.flatMap(({ news }) => news), [entry], state);
    assert.deepEqual(looks.map((one) => one.state), [state, state]);
    assert.deepEqual((await f.status()).news, []);
    assert.equal(f.read().unreportedDownloads, undefined);
  }
});

test('a look that brings no news writes nothing', async (t) => {
  const f = await look(t, { current: { number: 1, file: broken(10) } });
  const before = await f.text();
  await f.status();
  assert.equal(await f.text(), before);
});

test('the next move uses the amount on the disk and the free space', async (t) => {
  const next = async (places, options) => (await (await look(t, places, options)).status()).next;
  const file = broken(400);
  const died = { number: 1, file: { state: 'downloading', receivedBytes: 400 }, endedAt: undefined,
    process: { pid: 9, startedAt: 'gone' }, ...resumed(400) };
  assert.deepEqual(await next({ current: died }), ask('no_new_data'));
  assert.deepEqual(await next({ current: died }, { onDisk: { [image]: 900 } }), resume);
  assert.deepEqual(await next({ current: { number: 1, file } }, { free: 1000 }), ask('no_space'));
  assert.deepEqual(await next({ current: { number: 1, file } }, { free: null }), resume);
  assert.deepEqual(await next({ current: { number: 1, file, stopRequestedAt: timestamp } }), ask('stopped_by_director'));
  const finished = { number: 1, used: true };
  assert.deepEqual(await next({ current: finished, waiting: second }), resume);
  assert.deepEqual(await next({ current: finished, waiting: second }, { free: 1000 }), ask('no_space'));
  assert.deepEqual(await next({ current: { ...finished, stopRequestedAt: timestamp }, waiting: second }), ask('stopped_by_director'));
});

test('an unreadable source list or a damaged record is named, and the look works from the command line', async (t) => {
  const f = await look(t, { current: { number: 1, file: broken(10) } }, { sources: () => { throw new Error('unreadable'); } });
  const view = await f.status();
  assert.deepEqual([view.models, view.state, view.remainingBytes], [null, 'stopped', size - 10]);
  const script = resolve(__dirname, '../../.agents/skills/aimovie-start/scripts/setup.cjs');
  const run = () => spawnSync(process.execPath, [script, 'download', 'status'],
    { env: { ...process.env, AIMOVIE_PROGRESS_DIR: f.directory, AIMOVIE_URL: 'http://127.0.0.1:1' }, encoding: 'utf8' });
  assert.equal(JSON.parse(run().stdout).downloadId, downloadId(1));
  await fs.writeFile(f.file, '{');
  assert.equal(JSON.parse(run().stderr).code, 'record.damaged');
});

// The engine answers, and both starter models lack their file.
const engineFacts = (directory, list, unseen = []) => async () => ({ directory, state: 'running', observed: { scope: 'local' }, sources: list,
  modelFacts: new Map(list.models.map((model) => [model.id, { verdict: { verdict: 'fits' }, files: model.files.map((entry) => ({ entry,
    directories: [directory], disk: null, report: { state: unseen.includes(model.id) ? 'not_seen' : 'missing', blocked: null,
      path: join(directory, entry.name) } })) }])) });

test('a list counts what the other downloads still need, and knows what is already agreed', async (t) => {
  const reserve = (bytes) => bytes + Math.ceil(bytes / 10);
  const list = async (places, model, { unseen, ...options } = {}) => {
    const f = await look(t, places, options);
    return setup.downloadList(model, { ...f.options, inspect: engineFacts(f.directory, sourceList(), unseen) });
  };
  const running = { number: 1, file: { state: 'downloading', receivedBytes: 500 }, ...alive };
  const other = await list({ current: running }, 'video');
  assert.equal(other.volumes[0].needed, reserve(2 * size) - 500);
  assert.deepEqual([other.consentCovers, Boolean(other.offerId), other.givenUpDownloadId], [false, true, null]);
  assert.deepEqual(other.items.map(({ model }) => model), ['video']);
  const tight = await list({ current: running }, 'video', { free: reserve(size) });
  assert.equal(tight.offerId, null);
  assert.ok(tight.volumes[0].missing > 0);

  const own = await list({ current: running, waiting: second }, 'image');
  assert.deepEqual([own.consentCovers, own.offerId, own.volumes[0].needed], [true, null, reserve(2 * size) - 500]);
  assert.equal((await list({ current: running, waiting: second }, 'video')).consentCovers, true);
  // The files of a running download may be in place already without ComfyUI seeing them.
  assert.equal((await list({ current: running }, 'image', { unseen: ['image'] })).consentCovers, true);

  const set = await list({ givenUp: [{ number: 3, file: broken(100) }] }, 'image');
  assert.deepEqual([set.consentCovers, set.offerId, set.givenUpDownloadId, set.volumes[0].needed],
    [true, null, downloadId(3), reserve(size) - 100]);
  // Other files need a new agreement.
  const changed = await list({ givenUp: [{ number: 3, source: 'https://example.test/old' }] }, 'image');
  assert.deepEqual([changed.consentCovers, Boolean(changed.offerId), changed.givenUpDownloadId], [false, true, null]);
});

test('the state of a starter model is read without using up the news', async (t) => {
  const amounts = (received) => ({ receivedBytes: received, totalSize: size, remainingBytes: size - received });
  const running = { number: 1, file: { state: 'downloading', receivedBytes: 500 }, ...alive };
  const file = broken(300);
  for (const [model, places, expected] of [
    ['image', {}, null],
    ['video', { current: running }, null],
    ['image', { current: running }, { state: 'running', downloadId: downloadId(1), ...amounts(500) }],
    ['video', { current: running, waiting: second }, { state: 'waiting', downloadId: downloadId(2), ...amounts(0) }],
    ['image', { current: { number: 1, file } }, { state: 'stopped', downloadId: downloadId(1), ...amounts(300) }],
    ['image', { givenUp: [{ number: 1, file }] }, { state: 'given_up', downloadId: downloadId(1), ...amounts(300) }],
    ['image', { current: { number: 1, used: true }, unreported: [1] }, { state: 'finished', downloadId: downloadId(1), ...amounts(size) }],
  ]) {
    const f = await look(t, places);
    const before = await f.text();
    assert.deepEqual(await setup.modelDownload(model, f.options), expected, JSON.stringify(places));
    assert.equal(await f.text(), before);
  }
  // The second download has taken the place of the finished one, whose finish may be told already.
  const f = await look(t, { current: { ...second, ...alive } });
  const { consents } = downloadsRecord({ current: { number: 1, used: true, folder: f.directory } });
  for (const [unreportedDownloads, id] of [[[{ id: downloadId(1), consentId: consentId(1), finishedAt: timestamp }], downloadId(1)], [[], null]]) {
    await f.save({ ...f.record, consents: [...f.record.consents, ...consents], unreportedDownloads });
    assert.deepEqual(await setup.modelDownload('image', f.options), { state: 'finished', downloadId: id, ...amounts(size) });
  }
  assert.equal(await setup.modelDownload('image', { ...f.options, directory: join(f.directory, 'none') }), null);
});
