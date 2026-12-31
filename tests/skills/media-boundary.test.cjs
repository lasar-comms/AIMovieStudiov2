const assert = require('node:assert/strict');
const { readdirSync } = require('node:fs');
const { chmod, mkdir, readFile } = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');
const { ago, film, forest, hookStudio, material, noteName, start } = require('./helpers/conversations.cjs');
const { hookInput } = require('./helpers/hook-inputs.cjs');

const notice = { systemMessage: 'The media check could not read this action, so it was not checked.' };
const outside = 'media.outside_boundary';
const search = 'media.search_outside';
const agents = ['claude', 'codex'];

test('viewing is judged for each agent in the form that it sends', async (t) => {
  const { known, passes, refuses, root, outside: elsewhere, put } = await hookStudio(t);
  await known(film({ key: forest.key }));
  const photo = await elsewhere.put('wolf.png');
  const frame = path.join(root, 'backend/assets/forest/shots/frame.png');
  for (const [agent, field] of [['claude', 'file_path'], ['codex', 'path']]) {
    assert.match(await refuses(outside, agent, 'view', { [field]: photo }), /Open now: the film "Night Forest"/);
    await passes(agent, 'view', { [field]: frame });
    await passes(agent, 'view', { [field]: path.join(elsewhere.root, 'none.png') });
    await passes(agent, 'view', { [field]: path.join(elsewhere.root, 'README.md') });
    await refuses(outside, agent, 'view', { [field]: 'backend/assets/river/shots/frame.png' });
  }
  await refuses(outside, 'claude', 'subagent', { file_path: photo });
  await passes('claude', 'view', { file_path: await put('docs/screen.png') });
});

test('a search that asks for media is judged by its folder, and any other search goes ahead', async (t) => {
  const { known, passes, refuses, root, put, outside: elsewhere } = await hookStudio(t);
  const music = path.dirname(await elsewhere.put('music/wind.wav'));
  await put('docs/screen.png');
  await known(material({ path: music }));
  for (const input of [{ pattern: '**/*.png' }, { pattern: '**/*.{md,png}' }, { pattern: '*.PNG', path: elsewhere.root },
    { pattern: elsewhere.root + '/**/*.wav' }, { pattern: '**/forest*.mp4', path: elsewhere.root }]) {
    await refuses(search, 'claude', 'glob', input);
  }
  for (const input of [{ pattern: '**/*.wav', path: music }, { pattern: '**/*.md', path: elsewhere.root }, { pattern: '**/forest*' },
    { pattern: 'docs/*.png' }, { pattern: '**/*.safetensors', path: elsewhere.root }]) await passes('claude', 'glob', input);
  await refuses(search, 'claude', 'grep', { pattern: 'x', glob: '*.png', path: elsewhere.root });
  await passes('claude', 'grep', { pattern: 'lamp.png', path: root });
  await passes('claude', 'grep', { pattern: 'x', type: 'js' });
});

test('one named file in a search is judged as that file', async (t) => {
  const { known, passes, refuses, outside: elsewhere } = await hookStudio(t);
  await known();
  const photo = await elsewhere.put('wolf.png');
  await refuses(outside, 'claude', 'glob', { pattern: photo });
  await refuses(outside, 'claude', 'grep', { pattern: 'x', path: photo });
  await passes('claude', 'glob', { pattern: 'none.png', path: elsewhere.root });
});

test('in the input of an external tool every path to media is judged, and other text is left alone', async (t) => {
  const { known, passes, refuses, outside: elsewhere } = await hookStudio(t);
  await known();
  const photo = await elsewhere.put('wolf.png');
  for (const agent of agents) {
    await refuses(outside, agent, 'tool', { path: photo });
    await refuses(outside, agent, 'tool', { files: [{ source: photo }], note: 'x' });
    await refuses(outside, agent, 'tool', { url: 'file://' + photo });
    await passes(agent, 'tool', { text: 'Describe wolf.png in one sentence', url: 'https://example.test/wolf.png' });
    await passes(agent, 'tool', {});
  }
});

test('a conversation begins with a note of its start and without a word', async (t) => {
  const { send, notes, note, session } = await hookStudio(t);
  await note([start()], { session: 'old', days: 31 });
  for (const agent of agents) {
    const reply = await send(hookInput(agent, 'start'));
    assert.deepEqual([reply.code, reply.stdout, reply.stderr], [0, '', '']);
    const rows = (await readFile(path.join(notes, noteName(session(agent))), 'utf8')).trim().split('\n');
    assert.deepEqual(rows.map((row) => JSON.parse(row).type), ['start']);
  }
  assert.equal(readdirSync(notes).length, 2);
});

test('a resumed conversation keeps what it stated and what it made', async (t) => {
  const { send, passes, note, session, root, outside: elsewhere } = await hookStudio(t);
  await note([start(ago(30)), film({ key: forest.key })], { session: session('claude') });
  const made = await elsewhere.put('shot.png');
  await send(hookInput('claude', 'resume'));
  await passes('claude', 'view', { file_path: made });
  await passes('claude', 'view', { file_path: path.join(root, 'backend/assets/forest/shots/frame.png') });
});

test('without a start the first check writes it, and earlier files do not count as made here', async (t) => {
  const { refuses, passes, notes, session, outside: elsewhere } = await hookStudio(t);
  await refuses(outside, 'claude', 'view', { file_path: await elsewhere.put('wolf.png') });
  const rows = (await readFile(path.join(notes, noteName(session('claude'))), 'utf8')).trim().split('\n');
  assert.deepEqual(rows.map((row) => JSON.parse(row).type), ['start']);
  await passes('claude', 'view', { file_path: await elsewhere.put('made.png') });
});

test('an action that cannot be read goes ahead with a notice', async (t) => {
  const { send, known } = await hookStudio(t);
  await known();
  for (const input of ['not an object', [], {}, hookInput('claude', 'view', { tool_input: { name: 'a.png' } }),
    hookInput('claude', 'view', { tool_input: null }), hookInput('claude', 'glob', { tool_input: { query: '*.png' } }),
    hookInput('claude', 'shell', { tool_input: { script: 'ls' } }), hookInput('codex', 'view', { tool_input: { file: 'a.png' } }),
    hookInput('claude', 'view', { session_id: undefined }), hookInput('claude', 'view', { hook_event_name: 'Later' })]) {
    const reply = await send(input);
    assert.deepEqual([reply.code, reply.value, reply.stderr], [0, notice, ''], JSON.stringify(input));
  }
});

test('without an answer from git a file of the repository goes ahead with the notice', async (t) => {
  const { put, known, act } = await hookStudio(t, { git: false });
  await known();
  const reply = await act('claude', 'view', { file_path: await put('docs/screen.png') });
  assert.deepEqual([reply.code, reply.value], [0, notice]);
});

const noRights = process.platform === 'win32' || process.getuid() === 0;
test('notes that cannot be written do not stop the check', { skip: noRights }, async (t) => {
  const { refuses, passes, send, notes, put, outside: elsewhere } = await hookStudio(t);
  await mkdir(notes, { recursive: true });
  await chmod(notes, 0o500);
  try {
    assert.equal((await send(hookInput('claude', 'start'))).code, 0);
    await refuses(outside, 'claude', 'view', { file_path: await elsewhere.put('wolf.png') });
    await passes('claude', 'view', { file_path: await put('docs/screen.png') });
  } finally {
    await chmod(notes, 0o700);
  }
});
