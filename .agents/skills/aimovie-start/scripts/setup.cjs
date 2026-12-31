'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { randomUUID, createHash } = require('node:crypto');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const rules = require('./setup-rules.cjs');
const engine = require('./engine.cjs');
const { readModels } = require('./models.cjs');

function inputError(message) {
  return new rules.SetupError('input.invalid', message);
}

async function jsonInput() {
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 1024 * 1024) throw inputError('The input is too large.');
    chunks.push(chunk);
  }
  let input;
  try {
    input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw inputError('Expected one JSON object on standard input.');
  }
  if (!rules.object(input)) throw inputError('Expected one JSON object on standard input.');
  return input;
}

function readAnswer(input) {
  const extra = new Map([
    ['engine_installed', ['value']], ['engine_folder', ['path']],
  ]).get(input.answer);
  if (!extra || !rules.text(input.words)) throw inputError('Expected an answer and the director’s words.');
  const keys = ['answer', 'words', ...extra];
  if (Object.keys(input).length !== keys.length || keys.some((key) => !Object.hasOwn(input, key))
      || (extra.includes('path') && !rules.absolute(input.path))
      || (extra.includes('value') && typeof input.value !== 'boolean')) {
    throw inputError('The fields do not match this answer.');
  }
  return input;
}

function fileFacts(file) {
  try {
    const stat = fs.statSync(file);
    return stat.isFile() ? { size: stat.size, modifiedAt: stat.mtime.toISOString() } : { missing: true };
  } catch (error) {
    return ['ENOENT', 'ENOTDIR'].includes(error.code) ? { missing: true } : null;
  }
}

async function status(directory = rules.progressDirectory()) {
  const record = rules.readRecord(directory);
  const life = await downloadLife(record?.download, actualProcessIdentity);
  return { ...rules.checkState(record), download: downloadState(record, life) };
}

async function skipCheck(input, directory = rules.progressDirectory()) {
  if (Object.keys(input).length !== 1 || !rules.text(input.words)) throw inputError('Expected the director’s words.');
  const saved = rules.checkState(rules.readRecord(directory));
  if (saved.check !== 'needed') return { check: saved.check };
  return rules.updateRecord((record) => {
    rules.skipCheck(record, input.words, new Date().toISOString());
    return { check: rules.checkState(record).check };
  }, directory);
}

const workflowDirectory = path.resolve(__dirname, '../../../../backend/core/workflows');
const comfyInstall = 'https://docs.comfy.org/installation';
const modelFolders = {
  unet: { api: 'diffusion_models', names: ['diffusion_models', 'unet'] },
  clip: { api: 'text_encoders', names: ['text_encoders', 'clip'] },
  text_encoders: { api: 'text_encoders', names: ['text_encoders', 'clip'] },
};

function engineFolderState(record, observed) {
  if (observed.state === 'running') return 'running';
  if (observed.scope === 'remote') return 'not_responding';
  const folder = record?.engine?.folder;
  if ((folder && fileFacts(path.join(folder, 'main.py'))?.missing) || record?.engine?.installed?.value === false) {
    return 'missing';
  }
  return 'not_responding';
}

// The running engine certainly reads its own folder. The studio's setting may still name an older install.
function configuredRoots(config, folder) {
  const configured = rules.absolute(config.models_dir) ? config.models_dir : null;
  const roots = [folder ? path.join(folder, 'models') : null, configured,
    ...(Array.isArray(config.extra_model_dirs) ? config.extra_model_dirs.filter(rules.absolute) : [])];
  return [...new Set(roots.filter(Boolean))];
}

function folderChoices(config, roots, folder, engineFolder) {
  const names = modelFolders[folder]?.names ?? [folder];
  const folders = roots.flatMap((root) => names.map((name) => path.join(root, name)));
  if (folder === 'checkpoints' && rules.absolute(config.checkpoints_dir)) {
    folders.splice(engineFolder ? names.length : 0, 0, config.checkpoints_dir);
  }
  return [...new Set(folders)];
}

function existingDirectories(choices) {
  const found = new Set();
  for (const folder of choices) {
    try {
      const resolved = fs.realpathSync(folder);
      if (fs.statSync(resolved).isDirectory()) found.add(resolved);
    } catch {
      // An unreadable directory cannot be a known destination.
    }
  }
  return [...found];
}

function freeSpace(folders) {
  const volumes = new Map();
  for (const folder of folders) {
    try {
      const stat = fs.statSync(folder, { bigint: true });
      if (volumes.has(stat.dev)) continue;
      const space = fs.statfsSync(folder, { bigint: true });
      let root = folder;
      while (path.dirname(root) !== root && fs.statSync(path.dirname(root), { bigint: true }).dev === stat.dev) {
        root = path.dirname(root);
      }
      const free = Number(space.bsize * space.bavail);
      volumes.set(stat.dev, { path: root, free: Number.isSafeInteger(free) ? free : null });
    } catch {
      // Free space is unknown for this volume.
    }
  }
  return [...volumes.values()];
}

function readEngine(studio, record, options) {
  return engine.readEngine(studio.engine, { docker: studio.docker, folder: record?.engine?.folder, ...options.engine });
}

async function collectCheck(model, options = {}) {
  const directory = options.directory ?? rules.progressDirectory();
  const record = rules.readRecord(directory);
  const studio = await engine.readStudio(options.studio);
  const observed = await readEngine(studio, record, options);
  return inspectFiles(model, { directory, record, studio, observed, sources: options.sources ?? rules.readSources() });
}

// What each approved file of the starter models looks like to the studio, the disk, and the engine.
async function inspectFiles(model, { directory, record, sources, studio, observed }) {
  const specs = sources.models.filter(({ id }) => !model || id === model);
  const folder = observed.folder ?? record?.engine?.folder ?? null;
  const state = engineFolderState(record, observed);
  const roots = configuredRoots(studio.engine, folder);
  const papers = specs.map((spec) => {
    const workflow = JSON.parse(fs.readFileSync(path.join(workflowDirectory, spec.workflow), 'utf8'));
    return { spec, facts: rules.workflowFacts(workflow) };
  });
  const folders = [...new Set(specs.flatMap(({ files }) => files.filter(({ folder }) => folder).map(({ folder }) => folder)))];
  const fileReplies = await Promise.all(folders.map((name) =>
    observed.request?.('/models/' + encodeURIComponent(modelFolders[name]?.api ?? name)).catch(() => null)));
  const listed = new Map(folders.map((name, index) => [name, Array.isArray(fileReplies[index]) ? fileReplies[index] : null]));
  const locations = new Map(folders.map((name) => [name, existingDirectories(folderChoices(studio.engine, roots, name, folder))]));
  const modelFacts = new Map();
  for (const { spec, facts } of papers) {
    const entries = new Map(spec.files.map((file) => [file.name, file]));
    const files = [...new Set(facts.files.map(({ name }) => name))].map((name) => {
      const entry = entries.get(name);
      const approved = entry && !spec.incomplete.includes(name) ? entry : { name, purpose: entry?.purpose };
      const directories = locations.get(entry?.folder) ?? [];
      const copies = directories.map((folder) => {
        const file = path.join(folder, name);
        return { ...fileFacts(file), path: file };
      }).filter((info) => info.size !== undefined);
      const disk = copies.length === 1 ? copies[0] : null;
      const checked = record?.files.find((file) => file.name === name);
      const partial = record && listedFiles(record).some((file) => file.name === name
        && fileFacts(file.partialPath)?.size !== undefined);
      const names = listed.get(entry?.folder);
      const seen = names ? names.includes(name) : undefined;
      const report = rules.fileReport(approved, { disk, checked, partial, seen });
      return { entry: approved, report, seen, disk, directories };
    });
    const verdict = rules.memoryVerdict(spec.id, process.platform, spec.memory.bytes, observed.memory);
    modelFacts.set(spec.id, { files, verdict });
  }
  const settings = [];
  if (observed.neededAddress) {
    settings.push({ name: 'ComfyUI address', current: studio.engine.url, needed: observed.neededAddress,
      where: 'Open a project, then Settings → ComfyUI.' });
  }
  if (observed.scope === 'local' && !existingDirectories(roots).length) {
    settings.push({ name: 'ComfyUI models folder', current: studio.engine.models_dir || null, needed: 'The local ComfyUI models folder',
      where: 'Open a project, then Settings → ComfyUI.' });
  }
  const unseen = [...modelFacts.values()].flatMap(({ files }) => files)
    .filter(({ report }) => report.state === 'not_seen').map(({ disk }) => disk.path);
  const [own] = observed.folder ? existingDirectories([path.join(observed.folder, 'models')]) : [];
  const [configured] = rules.absolute(studio.engine.models_dir) ? existingDirectories([studio.engine.models_dir]) : [];
  if (own && configured && own !== configured && unseen.some((file) => file.startsWith(configured + path.sep))) {
    settings.push({ name: 'ComfyUI models folder', current: studio.engine.models_dir, needed: own,
      where: 'Open a project, then Settings → ComfyUI.' });
  }
  return { directory, studio, sources, observed, state, modelFacts, settings,
    folders: [...new Set([...locations.values()].flat())] };
}

// Each limit covers one stage. Together with a request that is still open they stay under 60 seconds.
const checkLimits = { studio: 15_000, engine: 18_000, models: 12_000 };

async function within(limit, work, late) {
  let timer;
  try {
    return await Promise.race([work, new Promise((resolve, reject) => {
      timer = setTimeout(() => late instanceof Error ? reject(late) : resolve(late), limit);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

// Results saved in the journals of all films on this computer.
function savedGenerations(directory) {
  const journal = require('../../aimovie-guide/scripts/journal.cjs');
  return path.resolve(journal.folder) === directory ? journal.projects().flatMap(({ generations }) => generations ?? []) : [];
}

const asksFolder = ({ state, folder, scopeReasons, late }) => state === 'running' && !folder && !late
  && scopeReasons.length === 1 && scopeReasons[0] === 'program';

function engineQuestion(record, observed, state) {
  if (asksFolder(observed)) return 'folder';
  const silent = state === 'not_responding' && observed.scope !== 'remote' && !observed.neededAddress;
  return silent && !record?.engine?.folder && !record?.engine?.installed ? 'installed' : null;
}

function studioProblem({ code }) {
  return code === 'studio.unexpected_service'
    ? { code, message: 'Another program answers at the address of the studio.', fix: 'Close that program, then start the studio.' }
    : { code: 'studio.unavailable', message: 'The studio did not answer.', fix: 'Start the studio server and check again.' };
}

function engineProblem(observed, state) {
  if (state === 'missing') {
    return { code: 'engine.missing', message: 'ComfyUI, which runs the local models, is not installed.',
      fix: 'Install ComfyUI and start it: ' + comfyInstall };
  }
  return { code: 'engine.not_responding', message: 'ComfyUI did not answer.',
    fix: observed.neededAddress ? 'Change the ComfyUI address in the studio settings to ' + observed.neededAddress + '.'
      : observed.scope === 'remote' ? 'Start ComfyUI on the other computer, or correct its address in the studio settings.'
        : 'Start ComfyUI and check again.' };
}

function saveCheck(record, observed, passed, at) {
  if (observed.state === 'running' && record.engine?.installed) delete record.engine.installed;
  if (observed.folder && observed.scope === 'local') record.engine = { ...record.engine, folder: observed.folder };
  if (passed) rules.passCheck(record, at);
}

// The disks of the models folders and of the studio itself, where films are saved.
function diskSpace(folders, options) {
  const root = options.studio?.root ?? (process.env.AIMOVIE_ROOT || path.resolve(__dirname, '../../../..'));
  const volumes = (options.space ?? freeSpace)([...folders, ...existingDirectories([root])]);
  return volumes.length ? volumes : null;
}

// Looks at the studio and the engine without changing either. A problem is part of the result.
async function check(options = {}) {
  const directory = path.resolve(options.directory ?? rules.progressDirectory());
  const limits = options.limits ?? checkLimits;
  const record = rules.readRecord(directory);
  let studio;
  try {
    studio = await within(limits.studio, engine.readStudio(options.studio), new rules.SetupError('studio.unavailable', 'Too slow.'));
  } catch (error) {
    if (!(error instanceof rules.SetupError)) throw error;
    return { check: rules.checkState(record).check, passed: false, studio: { state: 'not_responding' },
      engine: { state: 'not_checked', scope: 'unconfirmed', folder: record?.engine?.folder ?? null, ask: null },
      models: null, graphicsMemory: null, volumes: diskSpace([], options), problems: [studioProblem(error)],
      settings: [], restartNeeded: null, hasProject: null };
  }
  const read = (resource) => within(limits.engine, studio.request(resource).catch(() => null), null);
  const silent = { state: 'not_responding', scope: 'unconfirmed', scopeReasons: [], folder: null, memory: null };
  const [observed, projects, drivers] = await Promise.all([
    within(limits.engine, readEngine(studio, record, { engine: { remote: true, identifyWithin: limits.engine * 0.75, ...options.engine } }), silent),
    read('/api/projects/'), read('/api/generate/drivers'),
  ]);
  const [files, catalogue] = await Promise.all([
    within(limits.models, inspectFiles(undefined,
      { directory, record, studio, observed, sources: options.sources ?? rules.readSources() }), null),
    drivers && within(limits.models, readModels({ drivers, comfyConfig: studio.engine, engine: observed, record,
      generations: options.generations?.() ?? savedGenerations(directory) }), null),
  ]);
  const state = engineFolderState(record, observed);
  const passed = state === 'running';
  const now = new Date().toISOString();
  const saved = await rules.updateRecord((latest) => {
    saveCheck(latest, observed, passed, now);
    return { ...rules.checkState(latest), folder: latest.engine?.folder ?? null };
  }, directory);
  const ask = engineQuestion(record, observed, state);
  return {
    check: saved.check, passed, studio: { state: 'running' },
    engine: { state, scope: observed.scope, folder: ask === 'folder' || observed.scope === 'remote' ? null : saved.folder, ask },
    models: catalogue && catalogue.models.filter(({ local }) => local)
      .map(({ modelId, name, installed, confirmed }) => ({ modelId, name, installed, confirmed })),
    graphicsMemory: observed.memory ? { total: observed.memory } : null,
    volumes: diskSpace(files?.folders ?? [], options),
    problems: passed ? [] : [engineProblem(observed, state)],
    settings: files?.settings ?? [], restartNeeded: studio.restartNeeded,
    hasProject: Array.isArray(projects) ? projects.length > 0 : null,
  };
}

// The folder is saved only when it is the one that the answering program runs from.
async function answerFolder(input, options) {
  const directory = options.directory ?? rules.progressDirectory();
  const record = rules.readRecord(directory);
  const studio = await engine.readStudio(options.studio);
  if (!asksFolder(await readEngine(studio, record, options))) {
    throw new rules.SetupError('answer.not_asked', 'The folder of ComfyUI was not asked for.', {}, 2);
  }
  const { folder, folderReason } = await readEngine(studio, { engine: { folder: input.path } }, options);
  if (!folder) {
    throw new rules.SetupError('engine.folder_not_verified', 'This is not the folder of the ComfyUI that answers.',
      { reason: folderReason ?? 'not_proven' }, 2);
  }
  return rules.updateRecord((latest) => {
    latest.engine = { folder };
    return { saved: true };
  }, directory);
}

async function answer(input, options = {}) {
  const given = readAnswer(input);
  if (given.answer === 'engine_folder') return answerFolder(given, options);
  return rules.updateRecord((record) => rules.saveAnswer(record, given, new Date().toISOString()),
    options.directory ?? rules.progressDirectory());
}

function readModelOption(args, required = false) {
  if (!args.length && !required) return undefined;
  if (args.length === 2 && args[0] === '--model' && rules.modelIds.includes(args[1])) return args[1];
  throw inputError('Expected --model image or --model video.');
}


function requireLocal(context) {
  const { observed, state } = context;
  if (observed.scope === 'remote' || observed.neededAddress || (state === 'running' && observed.scope !== 'local')) {
    throw new rules.SetupError('engine.not_local', 'Local generation could not be confirmed.',
      { facts: observed.scopeReasons }, 2);
  }
  if (state === 'missing') throw new rules.SetupError('engine.missing', 'ComfyUI is missing.',
    { purpose: 'Runs the local generation models.', instructions: comfyInstall }, 2);
  if (state !== 'running') throw new rules.SetupError('engine.not_responding', 'ComfyUI is not responding.', {}, 2);
}

function volumeAt(folder) {
  const volumes = freeSpace([folder]);
  return volumes[0] ?? { path: folder, free: null };
}

function modelItems(context, model) {
  return context.modelFacts.get(model).files.map(({ entry, directories }) => ({ name: entry.name, size: entry.size, source: entry.source?.url,
    destination: directories.length ? path.join(directories[0], entry.name) : null }));
}

function downloadPlan(context, chosen) {
  const files = Object.fromEntries([...context.modelFacts].filter(([id]) => !chosen || id === chosen)
    .map(([model, facts]) => [model, facts.files.map(({ entry, report, directories }) => ({
      ...report,
      item: { model, name: entry.name, size: entry.size, source: entry.source?.url, purpose: entry.purpose,
        // Folders come in a fixed order: the engine's own root first, and the current folder name before the old one.
        destination: directories.length ? path.join(directories[0], entry.name) : null,
        license: entry.license, checksumPublished: entry.sha256 !== null },
    }))]));
  return rules.downloadSelection(files);
}

const places = ({ download, waitingDownload, givenUpDownloads = [] }) => [download, waitingDownload, ...givenUpDownloads].filter(Boolean);
const listedFiles = (record) => places(record).flatMap(({ files }) => files);

function partialFor(record, item) {
  return listedFiles(record).find((file) => file.name === item.name && file.source === item.source
    && file.size === item.size && path.dirname(file.partialPath) === path.dirname(item.destination));
}

// The amount that the disk really holds. An unreadable file leaves the amount that was saved.
function onDisk(file) {
  const facts = fileFacts(file.partialPath);
  return facts ? facts.size ?? 0 : file.receivedBytes;
}

async function plannedSpace(record, items, storage) {
  return rules.downloadSpace(await Promise.all(items.map(async (item) => {
    if (!item.destination) throw new rules.SetupError('download.destination_unknown',
      'The model folder could not be found.', { file: item.name }, 2);
    const volume = await storage(path.dirname(item.destination));
    const partial = partialFor(record, item);
    return { ...item, free: volume.free, volume: volume.path, received: partial && partial.state !== 'damaged' ? onDisk(partial) : 0 };
  })));
}

// The agreed files that a download still has to fetch.
function unfinishedItems(record, download) {
  if (!download) return [];
  const { items } = consentOf(record, download);
  return download.files.map(({ name }) => items.find((item) => item.name === name)).filter(Boolean);
}

// The files of a plan together with what the current and the waiting download still need, so that all of them fit.
function withOtherDownloads(record, items) {
  const others = [record.download, record.waitingDownload].flatMap((download) => unfinishedItems(record, download));
  return [...items, ...others.filter((other) => !items.some(({ destination }) => destination === other.destination))];
}

function installedItem(context, agreed) {
  return [...context.modelFacts.values()].some(({ files }) => files.some(({ entry, disk, report }) =>
    report.state === 'installed' && entry.name === agreed.name && entry.size === agreed.size
    && entry.source?.url === agreed.source && disk?.path === agreed.destination));
}

// The place of a download that is agreed for exactly these files of a model.
function agreedPlace(record, files) {
  return places(record).find((download) => {
    if (download === record.download && rules.isFinished(record, download)) return false;
    const { items } = consentOf(record, download);
    return files.length > 0 && files.every((file) => items.some((item) => !rules.changedFields(item, file).length));
  });
}

function saveConsent(input, directory = rules.progressDirectory()) {
  if (!rules.object(input) || Object.keys(input).length !== 2 || !rules.text(input.words)
    || !/^offer-[a-f0-9-]{36}$/i.test(input.offerId ?? '')) {
    throw inputError('Expected offerId and the director’s words.');
  }
  return rules.updateRecord((record) => rules.acceptOffer(record, input.offerId, input.words,
    new Date().toISOString()), directory);
}

async function downloadList(chosen, options = {}) {
  const context = await (options.inspect ?? collectCheck)(undefined, options);
  requireLocal(context);
  const record = rules.readRecord(context.directory);
  const { items, withheld } = downloadPlan(context, chosen);
  const volumes = await plannedSpace(record ?? {}, record ? withOtherDownloads(record, items) : items, options.storage ?? volumeAt);
  // Files in place that ComfyUI does not see yet still belong to their agreement.
  const files = items.length ? items : modelItems(context, chosen);
  return rules.updateRecord((latest) => {
    const { consent } = rules.matchConsent(latest, items,
      { satisfied: (item) => installedItem(context, item) });
    const place = agreedPlace(latest, files);
    const covered = Boolean(consent || place);
    const enough = volumes.every(({ missing }) => missing === 0);
    const offer = rules.storeOffer(latest, covered || !enough ? [] : items, new Date().toISOString());
    return { offerId: offer?.id ?? null, fit: context.modelFacts.get(chosen).verdict, items, withheld, volumes,
      totalSize: items.reduce((total, item) => total + item.size, 0), consentCovers: covered,
      givenUpDownloadId: latest.givenUpDownloads?.includes(place) ? place.id : null };
  }, context.directory);
}

async function actualProcessIdentity(pid) {
  const startedAt = await engine.processStart(pid);
  return startedAt ? String(startedAt) : null;
}

async function downloadLife(download, identity) {
  if (!download || download.endedAt) return 'ended';
  if (download.process) {
    return await identity(download.process.pid) === download.process.startedAt ? 'live' : 'ended';
  }
  return Date.now() - Date.parse(download.startedAt) < 10_000 ? 'starting' : 'ended';
}

const consentOf = (record, { consentId }) => record.consents.find(({ id }) => id === consentId);

function downloadState(record, life) {
  if (!record?.download) return 'none';
  if (life !== 'ended') return 'running';
  return rules.isFinished(record, record.download) ? 'finished' : 'stopped';
}

// Tells the starter models of an agreement. Without a readable source list nobody knows them.
function modelNames({ sources = rules.readSources }) {
  try {
    const { models } = typeof sources === 'function' ? sources() : sources;
    return ({ items }) => models.filter(({ files }) => files.some(({ name }) => items.some((item) => item.name === name))).map(({ id }) => id);
  } catch {
    return () => null;
  }
}

function amounts(record, download) {
  const totalSize = consentOf(record, download).items.reduce((total, { size }) => total + size, 0);
  const receivedBytes = rules.receivedAmount(record, download);
  return { receivedBytes, totalSize, remainingBytes: totalSize - receivedBytes };
}

const completedFiles = (record, { items }) => record.files.filter((file) => items.some((item) =>
  item.usedAt && item.name === file.name && item.destination === file.path)).map(({ name, size, checksum }) => ({ name, size, checksum }));

async function nextMove(record, life, { storage = volumeAt } = {}) {
  const running = life !== 'ended';
  const { download, waitingDownload } = record;
  const open = download && !rules.isFinished(record, download) ? download : waitingDownload;
  const volumes = running || !open ? [] : await plannedSpace(record, unfinishedItems(record, open), storage);
  const spaceMissing = volumes.some(({ missing }) => missing > 0);
  const next = rules.nextMove(record, { running, spaceMissing, received: download ? rules.receivedAmount(record, download, onDisk) : 0 });
  return { next, volumes };
}

// The state of the downloads. "finished" holds the news that this look takes out of the record.
async function downloadView(record, life, options = {}, finished = []) {
  const state = downloadState(record, life);
  const models = modelNames(options);
  if (!record) {
    return { state, files: [], completed: [], models: [], receivedBytes: 0, totalSize: 0, remainingBytes: 0,
      next: { move: 'nothing', reason: null }, news: [], waiting: null, givenUp: [] };
  }
  const { download, waitingDownload: waiting, givenUpDownloads: givenUp = [] } = record;
  const describe = (one) => ({ downloadId: one.id, models: models(consentOf(record, one)) });
  const news = finished.map((entry) => ({ kind: 'finished', ...describe(entry), files: completedFiles(record, consentOf(record, entry)) }));
  if (state === 'stopped') news.push({ kind: 'stopped', ...describe(download) });
  const files = (download?.files ?? []).map(({ name, size, state, reason, receivedBytes }) => {
    const died = life === 'ended' && !download.endedAt && !['damaged', 'interrupted'].includes(state);
    return { name, size, state: died ? 'interrupted' : state, receivedBytes,
      ...(died ? { reason: 'process_died' } : reason ? { reason } : {}) };
  });
  return { state, ...(download ? { ...describe(download), ...amounts(record, download) }
    : { models: [], receivedBytes: 0, totalSize: 0, remainingBytes: 0 }),
  files, completed: download ? completedFiles(record, consentOf(record, download)) : [],
  next: (await nextMove(record, life, options)).next, news,
  waiting: waiting ? { ...describe(waiting), totalSize: amounts(record, waiting).totalSize } : null,
  givenUp: givenUp.map((entry) => {
    const { receivedBytes, totalSize } = amounts(record, entry);
    return { ...describe(entry), receivedBytes, totalSize };
  }) };
}

async function lookAtDownload(options = {}, record = rules.readRecord(options.directory), finished = []) {
  return downloadView(record, await downloadLife(record?.download, options.processIdentity ?? actualProcessIdentity), options, finished);
}

// Only this look takes the finished downloads out of the record, so that each is told once.
async function downloadStatus(options = {}) {
  const record = rules.readRecord(options.directory);
  if (!record?.unreportedDownloads?.length) return lookAtDownload(options, record);
  const taken = await rules.updateRecord((latest) => {
    const finished = latest.unreportedDownloads ?? [];
    delete latest.unreportedDownloads;
    return { finished, record: structuredClone(latest) };
  }, options.directory);
  return lookAtDownload(options, taken.record, taken.finished);
}

// Where the download of a starter model stands. It only reads, so the news stays for the look at the download.
async function modelDownload(model, options = {}) {
  const record = rules.readRecord(options.directory);
  if (!record) return null;
  const models = modelNames(options);
  const isFor = (consent) => models(consent)?.includes(model);
  const describe = (state, download) => ({ state, downloadId: download.id, ...amounts(record, download) });
  const place = places(record).find((download) => isFor(consentOf(record, download)));
  if (place) {
    if (place === record.waitingDownload) return describe('waiting', place);
    if (place !== record.download) return describe('given_up', place);
    return describe(downloadState(record, await downloadLife(place, options.processIdentity ?? actualProcessIdentity)), place);
  }
  // A second download has taken the place of the finished one.
  const consent = record.consents.findLast((entry) => entry.kind === 'download' && isFor(entry) && entry.items.every(({ usedAt }) => usedAt));
  if (!consent) return null;
  const told = record.unreportedDownloads?.find(({ consentId }) => consentId === consent.id);
  return describe('finished', { id: told?.id ?? null, consentId: consent.id, files: [] });
}

function spawnDownload(id, directory) {
  const runtime = path.resolve(__dirname, '../runtime');
  const log = path.join(runtime, id + '.log');
  fs.mkdirSync(runtime, { recursive: true, mode: 0o700 });
  const fd = fs.openSync(log, 'wx', 0o600);
  try {
    const child = spawn(process.execPath, [path.join(__dirname, 'download.cjs'), id], {
      env: { ...process.env, AIMOVIE_PROGRESS_DIR: directory }, detached: true, stdio: ['ignore', fd, fd],
      windowsHide: true,
    });
    const failure = new Promise((resolve) => {
      child.on('exit', (code) => resolve(code ? new Error('Download exited.') : null));
      child.on('error', resolve);
    });
    child.unref();
    return { log, failure };
  } finally {
    fs.closeSync(fd);
  }
}

// Picks the files that one of the given agreements covers as they are now.
function chooseDownload(context, record, consents = record.consents) {
  // Each model is agreed on its own. An agreement of the older setup may cover both.
  const full = downloadPlan(context);
  const plans = [...rules.modelIds.map((model) => downloadPlan(context, model)), full];
  let reasons = { reason: 'none_recorded' };
  for (const plan of plans) {
    if (!plan.items.length) continue;
    const matched = rules.matchConsent({ consents }, plan.items, { satisfied: (item) => installedItem(context, item) });
    if (matched.consent) return { ...plan, consent: matched.consent };
    const closer = matched.reason === 'changed' && reasons.reason === 'changed'
      && matched.changes.length < reasons.changes.length;
    if (reasons.reason === 'none_recorded' || matched.reason === 'used_up' || closer) reasons = matched;
  }
  const withheld = full.withheld.find(({ reason }) => reason === 'mismatch')
    ?? full.withheld.find(({ reason }) => reason === 'not_seen')
    ?? full.withheld.find(({ reason }) => reason === 'blocked_file');
  if (withheld && !full.items.length) {
    const code = { mismatch: 'file.mismatch', not_seen: 'model.not_ready', blocked_file: 'download.file_blocked' }[withheld.reason];
    throw new rules.SetupError(code, 'The requested model files are not available for download.',
      { files: withheld.files }, 2);
  }
  throw new rules.SetupError('consent.required', 'The exact file list must be agreed first.',
    { reasons: [reasons.reason], ...(reasons.changes ? { changes: reasons.changes } : {}) }, 2);
}

const notEnoughSpace = (volumes) => new rules.SetupError('download.not_enough_space',
  'There is not enough verified free space.', { volumes }, 2);

const askDirector = ({ id }, reason, volumes) => new rules.SetupError('download.ask_director',
  'The director decides whether this download goes on.', { downloadId: id, reason, ...(reason === 'no_space' ? { volumes } : {}) }, 2);

// Agreements that no download has taken up yet.
function openConsents(record) {
  const taken = new Set(places(record).map(({ consentId }) => consentId));
  return record.consents.filter(({ kind, id, items }) => kind === 'download' && !taken.has(id) && items.some(({ usedAt }) => !usedAt));
}

const missingItems = (context, { items }) => items.filter((item) => !item.usedAt && !installedItem(context, item));

function markInstalled(record, consentId, context, at) {
  for (const item of consentOf(record, { consentId }).items) if (!item.usedAt && installedItem(context, item)) item.usedAt = at;
}

const fileRows = (record, items) => items.map((item) => partialFor(record, item) ?? {
  name: item.name, size: item.size, source: item.source, state: 'waiting', receivedBytes: 0,
  partialPath: item.destination + '.aimovie-' + randomUUID() + '.part',
});

// Saves a decision only if the downloads are still what it was based on. Otherwise gives null.
function saveDecision(old, directory, change) {
  const key = (record) => JSON.stringify([record?.download, record?.waitingDownload, ...(record?.givenUpDownloads ?? [])]
    .map((one) => one && [one.id, one.endedAt, one.process?.pid, one.stopRequestedAt]));
  return rules.updateRecord((record) => key(record) === key(old) ? { id: change(record, new Date().toISOString()) ?? null } : null, directory);
}

function resumeDownload(record, download, plan, context, words, at) {
  markInstalled(record, download.consentId, context, at);
  const files = fileRows(record, plan.items);
  return rules.resumeDownload(record, download, { files, words, at, received: rules.receivedAmount(record, { ...download, files }, onDisk) });
}

// Decides and saves what a start does. Gives the ID of the download whose process must begin, if there is one.
async function decideStart(old, directory, options) {
  const life = await downloadLife(old?.download, options.processIdentity ?? actualProcessIdentity);
  const running = life !== 'ended';
  const waiting = old?.waitingDownload;
  const current = old?.download && !rules.isFinished(old, old.download) ? old.download : null;
  const stopped = Boolean(current) && !running;
  const open = old && (!waiting || stopped) ? openConsents(old) : [];
  if (running && !open.length) return { id: null };
  const { next, volumes } = old ? await nextMove(old, life, options) : { next: { move: 'nothing' } };
  const question = next.move === 'ask' ? askDirector(current ?? waiting, next.reason, volumes) : null;
  if (question && !open.length) throw question;
  if (!running && !current && waiting) return saveDecision(old, directory, rules.takeWaiting);

  const context = await (options.inspect ?? collectCheck)(undefined, options);
  requireLocal(context);
  if (!old?.consents.length) throw new rules.SetupError('consent.required', 'No download has been agreed.',
    { reasons: ['none_recorded'] }, 2);
  if (stopped && !question && !missingItems(context, consentOf(old, current)).length) {
    const saved = await saveDecision(old, directory, (record, at) => {
      markInstalled(record, current.consentId, context, at);
      record.download.files = [];
      return rules.finishDownload(record, at);
    });
    return saved?.id ? saved : null;
  }

  let problem = question;
  const plan = (consents) => {
    try {
      return chooseDownload(context, old, consents);
    } catch (error) {
      problem ??= error;
      return null;
    }
  };
  const resumed = stopped && !question ? plan([consentOf(old, current)]) : null;
  const added = open.length || !current ? plan(open) : null;
  // A new agreement for the same files takes the place of one that can no longer be used.
  const replaces = stopped && !resumed && added?.items.some(({ name }) => current.files.some((file) => file.name === name));
  const starts = added && !running && (!current || replaces) ? added : null;
  let queued = added && !starts && !waiting ? added : null;
  if (!resumed && !starts && !queued) {
    if (running) return { id: null };
    throw problem;
  }
  const space = (items) => plannedSpace(old, items, options.storage ?? volumeAt);
  const fits = (list) => list.every(({ missing }) => missing === 0);
  const own = resumed ?? starts;
  const ownSpace = own ? await space(own.items) : [];
  if (!fits(ownSpace)) throw notEnoughSpace(ownSpace);
  if (queued) {
    const together = await space(withOtherDownloads(old, queued.items));
    if (!fits(together)) {
      if (!resumed) throw notEnoughSpace(together);
      queued = null;
    }
  }
  return saveDecision(old, directory, (record, at) => {
    if (queued) {
      markInstalled(record, queued.consent.id, context, at);
      rules.queueDownload(record, { consentId: queued.consent.id, files: fileRows(record, queued.items) }, at);
    }
    if (resumed) return resumeDownload(record, record.download, resumed, context, undefined, at);
    if (!starts) return null;
    markInstalled(record, starts.consent.id, context, at);
    record.download = { id: 'download-' + randomUUID(), consentId: starts.consent.id, startedAt: at, files: fileRows(record, starts.items) };
    return record.download.id;
  });
}

// Starts the process of a saved download and waits only until it has reported itself, not for the transfer.
async function launchDownload(id, directory, options) {
  const identity = options.processIdentity ?? actualProcessIdentity;
  let log;
  try {
    const launched = (options.launch ?? spawnDownload)(id, directory);
    log = launched.log;
    let failed = false;
    launched.failure.then((error) => { failed = Boolean(error); });
    const deadline = Date.now() + 10_000;
    while (!failed && Date.now() < deadline) {
      const record = rules.readRecord(directory);
      if (record.download?.id !== id || record.download.endedAt || record.download.process) {
        return downloadView(record, await downloadLife(record.download, identity), options);
      }
      await delay(40);
    }
  } catch {
    // Persist the failed start below so the next attempt can reuse the same consent.
  }
  await rules.updateRecord((record) => {
    if (record.download?.id === id && !record.download.process && !record.download.endedAt) {
      record.download.endedAt = new Date().toISOString();
    }
  }, directory);
  throw new rules.SetupError('download.start_failed', 'The download process did not report its start.', { log });
}

// Decides again when another command or the download itself changed the record meanwhile.
async function decideAndLaunch(decide, options) {
  const directory = options.directory ?? rules.progressDirectory();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const saved = await decide(rules.readRecord(directory), directory, options);
    if (saved?.id) return launchDownload(saved.id, directory, options);
    if (saved) break;
  }
  return lookAtDownload(options);
}

const downloadStart = (options = {}) => decideAndLaunch(decideStart, options);

function readDecision(input) {
  if (!rules.object(input) || Object.keys(input).length !== 2 || !rules.text(input.words)
    || !/^download-[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(input.downloadId ?? '')) {
    throw inputError('Expected downloadId and the director’s words.');
  }
  return input;
}

const downloadChanged = () => new rules.SetupError('download.changed', 'This download is no longer open.', {}, 2);

const waitsFor = ({ id }) => new rules.SetupError('download.waits_for_current',
  'Another download comes first.', { downloadId: id }, 2);

async function requireSpace(record, items, options) {
  const volumes = await plannedSpace(record, items, options.storage ?? volumeAt);
  if (volumes.some(({ missing }) => missing !== 0)) throw notEnoughSpace(volumes);
}

// The director agreed to go on with the named download. This covers one resume and lifts an earlier stop.
async function downloadResume(input, options = {}) {
  const { downloadId, words } = readDecision(input);
  return decideAndLaunch(async (old, directory) => {
    const running = await downloadLife(old?.download, options.processIdentity ?? actualProcessIdentity) !== 'ended';
    const current = old?.download && !rules.isFinished(old, old.download) ? old.download : null;
    const named = old && places(old).find(({ id }) => id === downloadId);
    if (!named || (named === old.download && !running && !current)) throw downloadChanged();
    if (named === old.download && running) return { id: null };
    if (named === old.waitingDownload) {
      if (current || running) throw waitsFor(old.download);
      await requireSpace(old, unfinishedItems(old, named), options);
      return saveDecision(old, directory, (record, at) => {
        const received = rules.receivedAmount(record, record.waitingDownload, onDisk);
        record.waitingDownload.lastResume = { at, receivedBytes: received, words };
        return rules.takeWaiting(record, at);
      });
    }
    // A given-up download joins the queue behind an unfinished one, and the queue holds one.
    const queued = named !== current && Boolean(current || running);
    if (queued && old.waitingDownload) throw waitsFor(old.download);
    const context = await (options.inspect ?? collectCheck)(undefined, options);
    requireLocal(context);
    const plan = chooseDownload(context, old, [consentOf(old, named)]);
    await requireSpace(old, queued ? withOtherDownloads(old, plan.items) : plan.items, options);
    return saveDecision(old, directory, (record, at) => {
      const prior = places(record).find(({ id }) => id === downloadId);
      if (!queued) return resumeDownload(record, prior, plan, context, words, at);
      markInstalled(record, prior.consentId, context, at);
      const files = fileRows(record, plan.items);
      const received = rules.receivedAmount(record, { ...prior, files }, onDisk);
      rules.queueDownload(record, { consentId: prior.consentId, files, words, received }, at);
      return null;
    });
  }, options);
}

// The director does not want the named download for now. Nothing is deleted, and the waiting one may begin.
async function downloadGiveUp(input, options = {}) {
  const { downloadId, words } = readDecision(input);
  return decideAndLaunch(async (old, directory) => {
    if (old?.givenUpDownloads?.some(({ id }) => id === downloadId)) return { id: null };
    const isCurrent = old?.download?.id === downloadId;
    if (isCurrent && await downloadLife(old.download, options.processIdentity ?? actualProcessIdentity) !== 'ended') {
      throw new rules.SetupError('download.still_running', 'This download is running.', { downloadId }, 2);
    }
    if (isCurrent ? rules.isFinished(old, old.download) : old?.waitingDownload?.id !== downloadId) throw downloadChanged();
    return saveDecision(old, directory, (record, at) => {
      rules.giveUpDownload(record, downloadId, words, at);
      return isCurrent ? record.download?.id : null;
    });
  }, options);
}

// Saves the director's request first, so that the download is not resumed without a question, however its process ends.
async function requestStop(old, starting, directory) {
  return rules.updateRecord((record) => {
    const { download } = record;
    if (download?.id !== old.id || download.endedAt !== old.endedAt || download.process?.pid !== old.process?.pid) return false;
    const at = new Date().toISOString();
    download.stopRequestedAt ??= at;
    if (starting) {
      download.endedAt = at;
      for (const file of download.files) Object.assign(file, { state: 'interrupted', reason: 'stopped' });
    }
    return true;
  }, directory);
}

async function downloadStop(options = {}) {
  const directory = options.directory ?? rules.progressDirectory();
  const identity = options.processIdentity ?? actualProcessIdentity;
  let download;
  let life;
  for (let saved = false; !saved;) {
    const record = rules.readRecord(directory);
    download = record?.download;
    life = await downloadLife(download, identity);
    const open = life !== 'ended' || (download && (record.waitingDownload || !rules.isFinished(record, download)));
    if (!open) return downloadView(record, life, options);
    saved = await requestStop(download, life === 'starting', directory);
  }
  if (life !== 'live') return lookAtDownload(options);
  try {
    (options.signal ?? process.kill)(download.process.pid, 'SIGTERM');
  } catch (error) {
    if (error.code !== 'ESRCH') throw error;
  }
  const deadline = Date.now() + 10_000;
  do {
    const view = await lookAtDownload(options);
    if (view.state !== 'running' || view.downloadId !== download.id) return view;
    await delay(40);
  } while (Date.now() < deadline);
  return lookAtDownload(options);
}


function sameFile(before, after) {
  return before.ino === after.ino && before.dev === after.dev && before.size === after.size
    && before.mtimeMs === after.mtimeMs && before.ctimeMs === after.ctimeMs && after.isFile();
}

async function hashFile(handle) {
  const digest = createHash('sha256');
  for await (const bytes of handle.createReadStream({ autoClose: false, start: 0 })) digest.update(bytes);
  return digest.digest('hex');
}

async function compare(chosen, options = {}) {
  const context = await (options.inspect ?? collectCheck)(chosen, options);
  const files = [];
  const progress = options.report ?? ((message) => process.stderr.write(message + '\n'));
  for (const [model, { files: candidates }] of context.modelFacts) {
    for (const { disk, entry } of candidates) {
      if (!disk || !Object.hasOwn(entry, 'sha256')) continue;
      // Model files are often links to a shared store. Read the file that the link names.
      const target = await fs.promises.realpath(disk.path).catch(() => null);
      if (!target) continue;
      const before = await fs.promises.lstat(target).catch(() => null);
      if (!before?.isFile()) continue;
      const latest = rules.readRecord(context.directory);
      if (before.size !== entry.size) {
        const differs = !latest?.models[model].confirmation || await rules.updateRecord((record) => {
          const now = fileFacts(disk.path);
          if (now?.size === undefined || now.size === entry.size) return false;
          rules.removeConfirmation(record, model, 'file_changed', entry.name, new Date().toISOString());
          return true;
        }, context.directory);
        if (differs) files.push({ name: entry.name, checksum: 'mismatch' });
        continue;
      }
      const cached = latest?.files.find((file) => file.name === entry.name && file.path === disk.path
        && file.size === before.size && file.modifiedAt === before.mtime.toISOString()
        && file.expectedSha256 === entry.sha256);
      if (cached) {
        files.push({ name: entry.name, checksum: cached.checksum });
        continue;
      }
      let checksum = 'not_published';
      if (entry.sha256 !== null) {
        const handle = await fs.promises.open(target, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW)
          .catch((error) => { if (!['ENOENT', 'ELOOP'].includes(error.code)) throw error; return null; });
        if (!handle) continue;
        let timer;
        try {
          if (!sameFile(before, await handle.stat())) continue;
          const message = 'Comparing ' + entry.name;
          progress(message);
          timer = setInterval(() => progress(message), 9000);
          timer.unref();
          const actual = await (options.hash ?? hashFile)(handle, entry);
          if (!sameFile(before, await handle.stat())) continue;
          checksum = actual === entry.sha256.toLowerCase() ? 'match' : 'mismatch';
        } finally {
          if (timer) clearInterval(timer);
          await handle.close();
        }
      }
      const saved = await rules.updateRecord((record) => {
        let current;
        try {
          if (fs.realpathSync(disk.path) !== target) return false;
          current = fs.lstatSync(target);
        } catch { return false; }
        if (!sameFile(before, current)) return false;
        rules.saveFileFacts(record, model, { name: entry.name, path: disk.path, size: before.size,
          modifiedAt: before.mtime.toISOString(), expectedSha256: entry.sha256,
          checksum, at: new Date().toISOString() });
        return true;
      }, context.directory);
      if (saved) files.push({ name: entry.name, checksum });
    }
  }
  return { files };
}

async function main(args) {
  const [command] = args;
  if (command === 'compare') return compare(readModelOption(args.slice(1)));
  if (command === 'download') {
    const [, action, ...options] = args;
    if (action === 'list') return downloadList(readModelOption(options, true));
    if (options.length) throw inputError('This download command takes no options.');
    if (action === 'start') return downloadStart();
    if (action === 'status') return downloadStatus();
    if (action === 'stop') return downloadStop();
    if (action === 'resume') return downloadResume(await jsonInput());
    if (action === 'give-up') return downloadGiveUp(await jsonInput());
    throw inputError('Expected download list, start, status, stop, resume, or give-up.');
  }
  if (args.length !== 1) throw inputError('Expected one setup command.');
  switch (command) {
    case 'consent':
      return saveConsent(await jsonInput());
    case 'status':
      return status();
    case 'check':
      return check();
    case 'skip-check':
      return skipCheck(await jsonInput());
    case 'answer':
      return answer(await jsonInput());
    default:
      throw inputError('Unknown setup command.');
  }
}

if (require.main === module) {
  main(process.argv.slice(2)).then(
    (result) => process.stdout.write(JSON.stringify(result) + '\n'),
    (error) => {
      const known = error instanceof rules.SetupError;
      process.exitCode = known ? error.exitCode : 1;
      const output = known
        ? { code: error.code, message: error.message, details: error.details }
        : { code: 'setup.failed', message: 'The setup command failed.', details: {} };
      process.stderr.write(JSON.stringify(output) + '\n');
    },
  );
}

module.exports = { main, status, check, checkLimits, skipCheck, answer, collectCheck, saveConsent, compare,
  downloadList, downloadStart, downloadStatus, downloadStop, downloadResume, downloadGiveUp,
  modelDownload };
