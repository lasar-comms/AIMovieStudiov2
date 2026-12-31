const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const rules = require('../../.agents/skills/aimovie-start/scripts/setup-rules.cjs');
const { agreed, broken, consentId, damaged, downloadId, downloadsRecord, partial, previousRecords, resumed, setupRecord,
  timestamp } = require('./helpers/setup-records.cjs');

const later = '2026-12-29T00:00:00.000Z';
const stop = { stopRequestedAt: timestamp };
const finished = { number: 1, used: true };
const second = { number: 2, model: 'video' };
const nothing = { move: 'nothing', reason: null };
const resume = { move: 'resume', reason: null };
const ask = (reason) => ({ move: 'ask', reason });

function next(places, { running = false, spaceMissing = false, onDisk } = {}) {
  const record = rules.validateRecord(downloadsRecord(places));
  const received = record.download ? rules.receivedAmount(record, record.download, onDisk && (() => onDisk)) : 0;
  return rules.nextMove(record, { running, received, spaceMissing });
}

test('every row of the next move table, the first match wins', () => {
  const file = broken(400);
  for (const [name, places, facts, expected] of [
    ['runs', { current: { number: 1, file: damaged(2), ...stop } }, { running: true }, nothing],
    ['stopped by the director', { current: { number: 1, file: broken(400, 'stopped'), ...stop } }, {}, ask('stopped_by_director')],
    ['stopped, and also damaged twice', { current: { number: 1, file: damaged(2), ...stop } }, {}, ask('stopped_by_director')],
    ['finished after a stop, another waits', { current: { ...finished, ...stop }, waiting: second }, {}, ask('stopped_by_director')],
    ['finished after a stop, nothing waits', { current: { ...finished, ...stop } }, {}, nothing],
    ['finished', { current: finished }, { spaceMissing: true }, nothing],
    ['nothing was ever downloaded', {}, {}, nothing],
    ['damaged once', { current: { number: 1, file: damaged(1) } }, {}, resume],
    ['damaged twice', { current: { number: 1, file: damaged(2), ...resumed(0) } }, {}, ask('damaged_twice')],
    ['damaged a third time', { current: { number: 1, file: damaged(3) } }, {}, ask('damaged_twice')],
    ['damaged twice, then broken off', { current: { number: 1, file: { ...file, damages: 2 } } }, {}, ask('damaged_twice')],
    ['ran out of space', { current: { number: 1, file: broken(400, 'no_space') } }, {}, ask('no_space')],
    ['space is missing now', { current: { number: 1, file } }, { spaceMissing: true }, ask('no_space')],
    ['first break without any data', { current: { number: 1, file: broken(0) } }, {}, resume],
    ['a later break with new data', { current: { number: 1, file, ...resumed(399, 7) } }, {}, resume],
    ['a later break without new data', { current: { number: 1, file, ...resumed(400) } }, {}, ask('no_new_data')],
    ['the source began again', { current: { number: 1, file: broken(100), ...resumed(400) } }, {}, ask('no_new_data')],
    ['the disk has more than the record', { current: { number: 1, file: { state: 'downloading', receivedBytes: 400 },
      endedAt: undefined, ...resumed(400) } }, { onDisk: 900 }, resume],
    ['the process ended before the waiting one began', { current: { ...finished, ...resumed(2048) }, waiting: second }, {}, resume],
    ['the waiting one has no space', { current: finished, waiting: second }, { spaceMissing: true }, ask('no_space')],
  ]) assert.deepEqual(next(places, facts), expected, name);
});

test('the amount counts finished files in full and damaged ones as nothing', () => {
  const consent = { ...agreed(1), items: [...agreed(1, 'image', { used: true }).items, ...agreed(1, 'video').items] };
  const amount = (file, onDisk) => {
    const download = { id: downloadId(1), consentId: consent.id, startedAt: timestamp, files: [partial({ items: [consent.items[1]] }, 1, file)] };
    return rules.receivedAmount(setupRecord({ consents: [consent], download }), download, onDisk);
  };
  assert.equal(amount(broken(400)), 2448);
  assert.equal(amount(broken(400), () => 900), 2948);
  assert.equal(amount(broken(400), () => 9000), 4096);
  assert.equal(amount(damaged(1), () => 2048), 2048);
});

test('a record of the previous version opens unchanged and its finished download is no news', async (t) => {
  const directory = await fs.mkdtemp(join(tmpdir(), 'aimovie-next-move-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  for (const record of [...Object.values(previousRecords()), downloadsRecord({ current: finished })]) {
    await fs.writeFile(join(directory, 'setup.json'), JSON.stringify(record));
    assert.deepEqual(rules.readRecord(directory), record);
  }
  assert.deepEqual(next({ current: finished }), nothing);
});

test('damaged new parts are refused', () => {
  const good = () => downloadsRecord({ current: { number: 1, file: broken(1), ...resumed(0), ...stop }, waiting: second,
    givenUp: [{ number: 3, file: damaged(1) }], unreported: [3] });
  rules.validateRecord(good());
  for (const [name, change] of [
    ['one agreement in two places', (record) => { record.waitingDownload.consentId = consentId(1); }],
    ['given up and still current', (record) => { record.givenUpDownloads[0].consentId = consentId(1); }],
    ['given up twice', (record) => { record.givenUpDownloads.push({ ...record.givenUpDownloads[0], id: downloadId(9) }); }],
    ['a queue without files', (record) => { record.waitingDownload.files = []; }],
    ['a waiting file in transfer', (record) => { record.waitingDownload.files[0].state = 'downloading'; }],
    ['a queue of an unknown agreement', (record) => { record.waitingDownload.consentId = consentId(9); }],
    ['given up without words', (record) => { delete record.givenUpDownloads[0].words; }],
    ['news twice', (record) => { record.unreportedDownloads.push(record.unreportedDownloads[0]); }],
    ['news without a time', (record) => { delete record.unreportedDownloads[0].finishedAt; }],
    ['a negative number of damages', (record) => { record.download.files[0].damages = -1; }],
    ['a resume without an amount', (record) => { delete record.download.lastResume.receivedBytes; }],
    ['resumes in words', (record) => { record.download.automaticResumes = 'one'; }],
    ['a stop without a time', (record) => { record.download.stopRequestedAt = true; }],
  ]) {
    const record = good();
    change(record);
    assert.throws(() => rules.validateRecord(record), { name: 'TypeError' }, name);
  }
});

test('a verified download becomes news, and the waiting one follows in the same process', () => {
  const process = { pid: 7, startedAt: 'fixture' };
  const last = { number: 1, used: true, endedAt: undefined, process };
  const run = (places) => {
    const record = JSON.parse(JSON.stringify(downloadsRecord(places)));
    const id = rules.finishDownload(record, later);
    rules.validateRecord(record);
    assert.deepEqual(record.unreportedDownloads, [{ id: downloadId(1), consentId: consentId(1), finishedAt: later }]);
    return { id, record };
  };
  const alone = run({ current: last });
  assert.equal(alone.id, null);
  assert.equal(alone.record.download.endedAt, later);

  const { id, record } = run({ current: last, waiting: second });
  assert.equal(id, downloadId(2));
  assert.deepEqual([record.download.id, record.download.startedAt, record.download.process, record.download.endedAt],
    [downloadId(2), later, process, undefined]);
  assert.equal(record.waitingDownload, undefined);

  const held = run({ current: { ...last, ...stop }, waiting: second });
  assert.equal(held.id, null);
  assert.equal(held.record.waitingDownload.id, downloadId(2));
  assert.equal(held.record.download.endedAt, later);
});

test('a resume continues the agreement under a new ID and keeps what was counted', () => {
  const record = downloadsRecord({ current: { number: 1, file: broken(400), ...resumed(100, 3), ...stop } });
  const { files } = record.download;
  const id = rules.resumeDownload(record, record.download, { files, received: 400, at: later });
  rules.validateRecord(record);
  assert.notEqual(id, downloadId(1));
  assert.deepEqual(record.download, { id, consentId: consentId(1), startedAt: later, files, automaticResumes: 4,
    lastResume: { at: later, receivedBytes: 400 } });
  rules.resumeDownload(record, record.download, { files, received: 500, words: 'Go on', at: later });
  assert.equal(record.download.automaticResumes, 4);
  assert.deepEqual(record.download.lastResume, { at: later, receivedBytes: 500, words: 'Go on' });
});

test('giving up keeps the partial files, frees the place, and can be taken back', () => {
  const file = { state: 'downloading', receivedBytes: 400 };
  const record = downloadsRecord({ current: { number: 1, file, endedAt: undefined, ...resumed(100) }, waiting: second });
  const { partialPath } = record.download.files[0];
  rules.giveUpDownload(record, downloadId(1), 'Not now', later);
  rules.validateRecord(record);
  assert.equal(record.download.id, downloadId(2));
  assert.equal(record.waitingDownload, undefined);
  const [entry] = record.givenUpDownloads;
  assert.deepEqual([entry.id, entry.words, entry.at, entry.automaticResumes], [downloadId(1), 'Not now', later, 1]);
  assert.deepEqual([entry.files[0].partialPath, entry.files[0].state, entry.files[0].reason], [partialPath, 'interrupted', 'process_died']);

  rules.queueDownload(record, { consentId: entry.consentId, files: entry.files, words: 'Take it after all', received: 400 }, later);
  rules.validateRecord(record);
  assert.equal(record.givenUpDownloads, undefined);
  assert.equal(record.waitingDownload.files[0].partialPath, partialPath);
  assert.equal(record.waitingDownload.lastResume.words, 'Take it after all');

  rules.giveUpDownload(record, record.waitingDownload.id, 'No, leave it', later);
  assert.equal(record.waitingDownload, undefined);
  assert.equal(record.download.id, downloadId(2));

  rules.giveUpDownload(record, downloadId(2), 'Neither', later);
  rules.validateRecord(record);
  assert.equal(record.download, undefined);
  assert.equal(record.givenUpDownloads.length, 2);
});
