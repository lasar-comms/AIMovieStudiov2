const fs = require('node:fs/promises');
const { statSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { startFileSource } = require('./file-source.cjs');
const { downloadId, downloadsRecord, sourceList } = require('./setup-records.cjs');
const rules = require('../../../.agents/skills/aimovie-start/scripts/setup-rules.cjs');
const setup = require('../../../.agents/skills/aimovie-start/scripts/setup.cjs');
const { runDownload } = require('../../../.agents/skills/aimovie-start/scripts/download.cjs');

const data = Buffer.alloc(2048, 42);

// Two starter models with one file each, a local source, and downloads that run inside the test instead of in a
// process of their own. "agreed" adds agreements that no download uses yet, as {number, model}.
async function downloadStudio(t, places = {}, { agreed = [], routes = {} } = {}) {
  const directory = await fs.realpath(await fs.mkdtemp(join(tmpdir(), 'aimovie-downloads-')));
  const files = Object.fromEntries(['image', 'video'].map((model) => ['/fake_' + model, { data, ...routes[model] }]));
  const server = await startFileSource(files);
  const inside = (one) => one && { folder: directory, source: server.url + '/fake_' + (one.model ?? 'image'), ...one };
  const record = downloadsRecord({ current: inside(places.current), waiting: inside(places.waiting), givenUp: (places.givenUp ?? []).map(inside) });
  for (const one of agreed) record.consents.push(...downloadsRecord({ current: inside(one) }).consents);
  for (const row of [record.download, record.waitingDownload, ...(record.givenUpDownloads ?? [])].flatMap((one) => one?.files ?? [])) {
    if (row.receivedBytes) await fs.writeFile(row.partialPath, data.subarray(0, row.receivedBytes));
  }
  const file = join(directory, 'setup.json');
  const save = (value) => fs.writeFile(file, JSON.stringify(value));
  await save(record);

  const sources = sourceList({ data, url: server.url });
  for (const model of sources.models) model.incomplete = [];
  const read = () => rules.readRecord(directory);
  const state = { free: 1e9, silent: false, looks: 0, launched: [], failStart: false };
  const workers = [];
  // What the studio and ComfyUI would say about the files that are on the disk now.
  const inspect = async () => {
    state.looks += 1;
    if (state.silent) return { directory, state: 'not_responding', observed: { scope: 'local' }, modelFacts: new Map() };
    const modelFacts = new Map(sources.models.map((model) => [model.id, { verdict: { verdict: 'fits' }, files: model.files.map((entry) => {
      const place = join(directory, entry.name);
      const known = read()?.files.some(({ name }) => name === entry.name);
      const disk = statSync(place, { throwIfNoEntry: false }) ? { path: place } : null;
      return { entry, disk, directories: [directory], report: { state: known ? 'installed' : disk ? 'not_compared' : 'missing', blocked: null } };
    }) }]));
    return { directory, state: 'running', observed: { scope: 'local' }, sources, modelFacts };
  };
  const launch = (id) => {
    state.launched.push(id);
    if (state.failStart) return { log: 'fixture.log', failure: Promise.resolve(new Error('failed')) };
    const controller = new AbortController();
    const worker = runDownload(id, { directory, sources, signal: controller.signal, ca: server.ca, identity: 'fixture', freeSpace: () => state.free })
      .then(() => null, (error) => error);
    workers.push({ controller, worker });
    return { log: 'fixture.log', failure: worker };
  };
  const alive = () => workers.length > 0;
  const options = { directory, inspect, launch, sources, storage: async () => ({ path: directory, free: state.free }),
    processIdentity: async () => (alive() || state.process ? 'fixture' : null), signal: () => workers.at(-1).controller.abort() };
  const settle = () => Promise.all(workers.map(({ worker }) => worker));
  const checks = [];
  t.after(async () => {
    try {
      for (const check of checks) await check();
    } finally {
      for (const { controller } of workers) controller.abort();
      await settle();
      await server.stop();
      await fs.rm(directory, { recursive: true, force: true });
    }
  });
  return { directory, routes: files, options, state, checks, read, save, settle, setup, text: () => fs.readFile(file, 'utf8'),
    requests: () => server.requests.map(({ path }) => path), start: () => setup.downloadStart(options) };
}

module.exports = { data, downloadId, downloadStudio };
