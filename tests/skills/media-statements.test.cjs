const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { existsSync, readdirSync } = require('node:fs');
const { chmod, readFile, stat, symlink } = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');
const { ago, film, forest, material, mediaStudio, noteName, river, sessionId, start, words } = require('./helpers/conversations.cjs');
const { savedElsewhere } = require('./helpers/journals.cjs');

const script = path.join(__dirname, '../../.agents/skills/aimovie-guide/scripts/media.cjs');
const { readStatement } = require(script);

async function states(studio, ...args) {
  const reply = await studio.state(...args);
  assert.equal(reply.code, 0, reply.stderr);
  return reply.value;
}

async function fails(studio, code, ...args) {
  const reply = await studio.state(...args);
  assert.equal(reply.error?.code, code, reply.stderr || reply.stdout);
  assert.equal(reply.code, 1);
  return reply.error.details;
}

// Runs functions of the module as the hook does, in a studio of its own.
function inHook(studio, code) {
  const run = spawnSync(process.execPath, ['-e', 'const media = require(' + JSON.stringify(script) + ');'
    + 'console.log(JSON.stringify((' + code + ') ?? null))'], { env: studio.env, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

const placesOf = (studio, { key, projectId }, ...saved) =>
  [path.join(studio.root, 'backend', 'assets', projectId), studio.folder(key), ...saved];

test('a statement is read from the words of a command, in each of its forms', () => {
  assert.deepEqual(readStatement(['film', '--key', forest.key]), { type: 'film', key: forest.key });
  assert.deepEqual(readStatement(['film', '--project=forest']), { type: 'film', projectId: 'forest' });
  assert.deepEqual(readStatement(['material', '--path', '/music', '--words', words]), { type: 'material', path: '/music', words });
  assert.deepEqual(readStatement(['material', '--words', words, '--key', river.key]), { type: 'material', key: river.key, words });
  assert.deepEqual(readStatement(['material', '--project', 'river', '--words', words]), { type: 'material', projectId: 'river', words });
});

test('an unclear statement is refused and states nothing', async (t) => {
  const studio = await mediaStudio(t);
  for (const args of [[], ['film'], ['open', '--key', forest.key], ['film', '--key', forest.key, '--project', 'forest'],
    ['film', '--path', '/music'], ['film', '--key', '../film'], ['film', '--project', '../forest'], ['film', '--project', 'generated'],
    ['film', '--key', forest.key, '--words', words], ['material', '--path', 'music', '--words', words], ['material', '--path', '/music'],
    ['material', '--path', '/music', '--words', '  '], ['material', '--path', '/assets/../../etc/a.png', '--words', words],
    ['material', '--path', '/music', '--path', '/other', '--words', words], ['material', '--path', '/music', '--words', words, 'more']]) {
    assert.throws(() => readStatement(args), { code: 'input.invalid' }, args.join(' '));
    await fails(studio, 'input.invalid', ...args);
  }
  assert.ok(!existsSync(studio.notes));
});

test('the current film opens its stored media, its folder, and what it saved elsewhere', async (t) => {
  const saved = '/Users/test-user/Movies/night.mp4';
  const studio = await mediaStudio(t, { journals: [{ ...forest, savedElsewhere: savedElsewhere(saved) }, river] });
  await studio.note([start(), film({ key: forest.key })]);
  assert.deepEqual(await states(studio, 'film', '--key', forest.key), { statement: 'film', noted: true, open: {
    film: { key: forest.key, projectId: 'forest', name: 'Night Forest', places: placesOf(studio, forest, saved) }, material: [] } });
});

test('a film without a journal is stated by its project, and its later journal counts too', async (t) => {
  const studio = await mediaStudio(t);
  await studio.put('backend/assets/lake/frame.png');
  await studio.note([start(), film({ projectId: 'lake' })]);
  const { open } = await states(studio, 'film', '--project', 'lake');
  assert.deepEqual(open.film, { key: null, projectId: 'lake', name: null, places: [path.join(studio.root, 'backend', 'assets', 'lake')] });
  await studio.note([start(), film({ projectId: 'forest' })]);
  assert.deepEqual((await states(studio, 'film', '--project', 'forest')).open.film.places, placesOf(studio, forest));
});

test('a new film replaces the current one, and material adds up', async (t) => {
  const studio = await mediaStudio(t);
  const music = path.join(studio.outside.root, 'backend');
  const readme = path.join(studio.outside.root, 'README.md');
  await studio.note([start(), film({ key: forest.key }, ago(9)), material({ path: music }, ago(8)), material({ path: readme }, ago(7)),
    film({ key: river.key }, ago(5)), material({ key: forest.key }, ago(4))]);
  const { statement, open } = await states(studio, 'material', '--key', forest.key, '--words', words);
  assert.equal(statement, 'material');
  assert.equal(open.film.name, 'Quiet River');
  assert.deepEqual(open.material, [{ path: music, type: 'folder' }, { path: readme, type: 'file' },
    { key: forest.key, projectId: 'forest', name: 'Night Forest', type: 'film' }]);
});

test('a studio address is the local file it stands for', async (t) => {
  const studio = await mediaStudio(t);
  const file = await studio.put('backend/assets/river/shots/лис 1.png');
  await studio.note([start(), material({ path: file })]);
  const address = '/assets/river/shots/' + encodeURIComponent('лис 1.png');
  const { noted, open } = await states(studio, 'material', '--path', address, '--words', words);
  assert.deepEqual([noted, open.film, open.material], [true, null, [{ path: file, type: 'file' }]]);
});

test('what is missing or cannot be read is named with its reason and opens nothing', async (t) => {
  const studio = await mediaStudio(t);
  const gone = path.join(studio.outside.root, 'gone.wav');
  await studio.note([start(), film({ projectId: 'gone' }), material({ path: gone })]);
  assert.deepEqual(await fails(studio, 'media.not_found', 'material', '--path', gone, '--words', words), { path: gone, reason: 'missing' });
  assert.deepEqual(await fails(studio, 'media.not_found', 'film', '--project', 'gone'), { projectId: 'gone', reason: 'missing' });
  const key = 'project-' + '0'.repeat(64);
  assert.deepEqual(await fails(studio, 'media.not_found', 'film', '--key', key), { key, reason: 'missing' });
  assert.deepEqual(inHook(studio, 'media.whatIsOpen(media.readNote(' + JSON.stringify(sessionId) + '))').open, { film: null, material: [] });
  await studio.put('AIMovieProgress/' + river.key + '/film.json', '{');
  await fails(studio, 'journal.damaged', 'film', '--key', river.key);
  if (process.platform === 'win32' || process.getuid() === 0) return;
  const closed = await studio.outside.put('closed.wav');
  await chmod(closed, 0);
  assert.deepEqual(await fails(studio, 'media.not_found', 'material', '--path', closed, '--words', words), { path: closed, reason: 'not_readable' });
});

test('a statement that was not noted, or long ago, says so and is not an error', async (t) => {
  const studio = await mediaStudio(t);
  const missing = { statement: 'film', noted: false, open: null };
  assert.deepEqual(await states(studio, 'film', '--key', forest.key), missing);
  assert.ok(!existsSync(studio.notes), 'the command never writes a note');
  for (const lines of [[start()], [start(), film({ key: river.key })], [start(), film({ key: forest.key }, ago(11))]]) {
    await studio.note(lines);
    assert.deepEqual(await states(studio, 'film', '--key', forest.key), missing);
  }
  await studio.note([start(), material({ path: studio.outside.root })]);
  const other = await states(studio, 'material', '--path', studio.outside.root, '--words', 'Other words');
  assert.equal(other.noted, false);
});

test('the same statement in two conversations shows the one that made it last', async (t) => {
  const studio = await mediaStudio(t);
  await studio.note([start(), material({ key: river.key }, ago(3)), film({ key: forest.key }, ago(1))], { session: 'one' });
  await studio.note([start(), film({ key: forest.key }, ago(2))], { session: 'two' });
  assert.equal((await states(studio, 'film', '--key', forest.key)).open.material.length, 1);
});

test('a damaged line is skipped, and the earliest start counts', async (t) => {
  const studio = await mediaStudio(t);
  const first = ago(50);
  await studio.note([start(ago(20)), '{"type":"film","key"', '[]', { type: 'film', at: ago(3) }, film({ key: forest.key }), start(first)]);
  const { open, startedAt } = inHook(studio, 'media.whatIsOpen(media.readNote(' + JSON.stringify(sessionId) + '))');
  assert.deepEqual([open.film.name, startedAt], ['Night Forest', first]);
});

test('the hook adds lines to the note of its conversation, which only the user can read', async (t) => {
  const studio = await mediaStudio(t);
  const id = '../../outside';
  inHook(studio, `media.noteLine(${JSON.stringify(id)}, { type: 'start' })`);
  inHook(studio, `media.noteLine(${JSON.stringify(id)}, { type: 'film', key: ${JSON.stringify(forest.key)} })`);
  assert.deepEqual(readdirSync(studio.notes), [noteName(id)]);
  const file = path.join(studio.notes, noteName(id));
  const lines = (await readFile(file, 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
  assert.deepEqual(lines.map(({ at, ...line }) => [Number.isFinite(Date.parse(at)), line]),
    [[true, { type: 'start' }], [true, { type: 'film', key: forest.key }]]);
  if (process.platform !== 'win32') assert.equal((await stat(file)).mode & 0o777, 0o600);
  assert.equal((await states(studio, 'film', '--key', forest.key)).noted, true);
  assert.equal(studio.status(), '');
});

test('notes unchanged for 30 days are removed, and nothing else is', async (t) => {
  const studio = await mediaStudio(t);
  await studio.note([start()], { session: 'old', days: 31 });
  await studio.note([start()], { session: 'recent', days: 29 });
  await studio.note([start()], { name: 'my-notes.jsonl', days: 90 });
  await symlink(path.join(studio.root, 'README.md'), path.join(studio.notes, 'link'));
  inHook(studio, 'media.removeOldNotes()');
  assert.deepEqual(readdirSync(studio.notes).sort(), [noteName('recent'), 'link', 'my-notes.jsonl'].sort());
});
