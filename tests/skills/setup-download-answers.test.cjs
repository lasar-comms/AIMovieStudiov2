const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { downloadId, downloadStudio } = require('./helpers/download-studio.cjs');
const { broken, consentId, damaged, resumed, timestamp } = require('./helpers/setup-records.cjs');

const words = 'Yes, go on';
const image = { number: 1, model: 'image' };
const video = { number: 2, model: 'video' };
const third = { number: 3, model: 'image' };
const stop = { stopRequestedAt: timestamp };
const slow = { image: { slow: 20 }, video: { slow: 20 } };
const running = { ...image, endedAt: undefined, process: { pid: 7, startedAt: 'fixture' } };
const stopped = { ...image, file: broken(400, 'stopped'), ...stop };

async function answers(t, places, options = { routes: slow }) {
  const studio = await downloadStudio(t, places, options);
  const partials = async () => (await fs.readdir(studio.directory)).filter((name) => name.endsWith('.part')).sort();
  const kept = await partials();
  // No answer deletes a partial file.
  studio.checks.push(async () => {
    const now = await partials();
    for (const name of kept) assert.ok(now.includes(name), name);
  });
  const answer = (command) => (number, said = words) => studio.setup[command](
    { downloadId: typeof number === 'number' ? downloadId(number) : number, words: said }, studio.options);
  const refused = async (work, code, details) => {
    work.catch(() => {}); // The check below waits for the record first.
    const before = await studio.text();
    await assert.rejects(work, (error) => {
      assert.equal(error.code, code);
      if (details) assert.deepEqual(error.details, details);
      return true;
    });
    assert.equal(await studio.text(), before, code);
    assert.deepEqual(studio.state.launched, []);
  };
  return { ...studio, resume: answer('downloadResume'), giveUp: answer('downloadGiveUp'), stop: () => studio.setup.downloadStop(studio.options),
    refused };
}

test('the director lets a download go on after every kind of question, and this is no automatic resume', async (t) => {
  for (const current of [stopped, { ...image, file: damaged(2) }, { ...image, file: broken(400), ...resumed(400, 2) },
    { ...image, file: broken(400, 'no_space') }]) {
    const studio = await answers(t, { current });
    const view = await studio.resume(1);
    assert.equal(view.state, 'running');
    const { download } = studio.read();
    assert.notEqual(download.id, downloadId(1));
    assert.deepEqual([download.consentId, download.automaticResumes, download.lastResume.words, download.stopRequestedAt],
      [consentId(1), current.automaticResumes, words, undefined]);
  }
});

test('a waiting download held back by a stop goes on under its own ID, without ComfyUI', async (t) => {
  const studio = await answers(t, { current: { ...image, used: true, ...stop }, waiting: video });
  studio.state.silent = true;
  const view = await studio.resume(2);
  assert.deepEqual([view.state, view.downloadId, view.waiting], ['running', downloadId(2), null]);
  assert.equal(studio.read().download.lastResume.words, words);
});

test('a given-up download starts when nothing is unfinished, and is queued otherwise', async (t) => {
  const givenUp = [{ ...video, file: broken(400) }];
  for (const places of [{ givenUp }, { givenUp, current: { ...image, used: true } }]) {
    const studio = await answers(t, places);
    const view = await studio.resume(2);
    assert.deepEqual([view.state, view.models, view.givenUp], ['running', ['video'], []]);
    assert.equal(studio.read().download.lastResume.receivedBytes, 400);
  }
  for (const current of [running, stopped]) {
    const studio = await answers(t, { givenUp, current });
    studio.state.process = current === running;
    const view = await studio.resume(2);
    assert.deepEqual([view.downloadId, view.waiting.models, view.givenUp], [downloadId(1), ['video'], []]);
    assert.deepEqual(studio.state.launched, []);
    const { waitingDownload } = studio.read();
    assert.deepEqual([waitingDownload.files[0].receivedBytes, waitingDownload.lastResume.words], [400, words]);
  }
});

test('a resume is refused with the reason, and nothing changes', async (t) => {
  const busy = await answers(t, { current: stopped, waiting: video, givenUp: [third] });
  await busy.refused(busy.resume(9), 'download.changed', {});
  await busy.refused(busy.resume(2), 'download.waits_for_current', { downloadId: downloadId(1) });
  // The queue holds one download, so a given-up one cannot join it.
  await busy.refused(busy.resume(3), 'download.waits_for_current', { downloadId: downloadId(1) });
  for (const said of ['', '  ', 7]) await busy.refused(busy.resume(1, said), 'input.invalid');
  await busy.refused(busy.resume('download-1'), 'input.invalid');
  await busy.refused(busy.setup.downloadResume({ downloadId: downloadId(1), words, extra: true }, busy.options), 'input.invalid');
  busy.state.silent = true;
  await busy.refused(busy.resume(1), 'engine.not_responding');

  const done = await answers(t, { current: { ...image, used: true } });
  await done.refused(done.resume(1), 'download.changed', {});
  for (const [places, number] of [[{ current: stopped }, 1], [{ givenUp: [video] }, 2], [{ current: { ...image, used: true, ...stop }, waiting: video }, 2],
    [{ current: stopped, givenUp: [video] }, 2]]) {
    const full = await answers(t, places);
    full.state.free = 1000;
    await full.refused(full.resume(number), 'download.not_enough_space');
  }
});

test('resuming what already runs changes nothing', async (t) => {
  const studio = await answers(t, { current: running });
  studio.state.process = true;
  const before = await studio.text();
  assert.equal((await studio.resume(1)).state, 'running');
  assert.equal(await studio.text(), before);
});

test('giving up a stopped download keeps it aside and lets the waiting one start, without ComfyUI', async (t) => {
  const studio = await answers(t, { current: stopped, waiting: video });
  studio.state.silent = true;
  const view = await studio.giveUp(1, 'Not now');
  assert.deepEqual([view.state, view.downloadId, view.waiting], ['running', downloadId(2), null]);
  assert.deepEqual(view.givenUp, [{ downloadId: downloadId(1), models: ['image'], receivedBytes: 400, totalSize: 2048 }]);
  assert.equal(studio.read().givenUpDownloads[0].words, 'Not now');

  const alone = await answers(t, { current: stopped });
  const none = await alone.giveUp(1);
  assert.deepEqual([none.state, none.next.move, none.givenUp.length], ['none', 'nothing', 1]);
  // Repeating the answer changes nothing.
  const before = await alone.text();
  await alone.giveUp(1);
  assert.equal(await alone.text(), before);
});

test('giving up a waiting download leaves the current one alone', async (t) => {
  const studio = await answers(t, { current: running, waiting: video });
  studio.state.process = true;
  const { download } = studio.read();
  const view = await studio.giveUp(2);
  assert.deepEqual([view.state, view.waiting, view.givenUp.length], ['running', null, 1]);
  assert.deepEqual(studio.read().download, download);
  assert.deepEqual(studio.state.launched, []);
});

test('giving up is refused while the download runs or when it is another one, and a failed start keeps the answer', async (t) => {
  const studio = await answers(t, { current: running, waiting: video });
  studio.state.process = true;
  await studio.refused(studio.giveUp(1), 'download.still_running', { downloadId: downloadId(1) });
  await studio.refused(studio.giveUp(9), 'download.changed', {});
  await studio.refused(studio.giveUp(1, ' '), 'input.invalid');
  const done = await answers(t, { current: { ...image, used: true } });
  await done.refused(done.giveUp(1), 'download.changed', {});

  const failing = await answers(t, { current: stopped, waiting: video });
  failing.state.failStart = true;
  await assert.rejects(failing.giveUp(1), (error) => error.code === 'download.start_failed' && error.details.log === 'fixture.log');
  assert.equal(failing.read().givenUpDownloads[0].id, downloadId(1));
  assert.equal(failing.read().download.id, downloadId(2));
});

test('a stop is recorded before the process gets its signal, and the waiting one stays in the queue', async (t) => {
  const studio = await answers(t, {}, { agreed: [image], routes: slow });
  await studio.start();
  let recorded;
  const { signal } = studio.options;
  studio.options.signal = (...given) => {
    recorded = studio.read().download.stopRequestedAt;
    return signal(...given);
  };
  const view = await studio.stop();
  assert.ok(recorded);
  assert.deepEqual([view.state, view.next.reason], ['stopped', 'stopped_by_director']);

  // The process dies before the signal reaches it.
  const dead = await answers(t, { current: { ...running, file: { state: 'downloading', receivedBytes: 400 } }, waiting: video });
  dead.state.process = true;
  dead.options.signal = () => {
    dead.state.process = false;
    throw Object.assign(new Error('gone'), { code: 'ESRCH' });
  };
  const after = await dead.stop();
  assert.deepEqual([after.state, after.next.reason, after.waiting.downloadId], ['stopped', 'stopped_by_director', downloadId(2)]);
});

test('a stop also holds a download that broke off and one that waits after a finished one', async (t) => {
  for (const [places, state] of [[{ current: { ...image, file: broken(400) } }, 'stopped'],
    [{ current: { ...image, used: true }, waiting: video }, 'finished']]) {
    const studio = await answers(t, places);
    const view = await studio.stop();
    assert.deepEqual([view.state, view.next], [state, { move: 'ask', reason: 'stopped_by_director' }]);
    await assert.rejects(studio.start(), { code: 'download.ask_director' });
  }
});

test('a stop with nothing unfinished and nothing waiting changes nothing', async (t) => {
  for (const places of [{}, { current: { ...image, used: true } }, { givenUp: [image] }]) {
    const studio = await answers(t, places);
    const before = await studio.text();
    await studio.stop();
    assert.equal(await studio.text(), before);
  }
});
