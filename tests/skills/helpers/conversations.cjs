const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { mkdir, utimes, writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const { hookInput } = require('./hook-inputs.cjs');
const { flowJournal, projectKey } = require('./journals.cjs');
const { runProcess } = require('./processes.cjs');
const { studioRepository } = require('./repository.cjs');

const media = join(__dirname, '../../../.agents/skills/aimovie-guide/scripts/media.cjs');
const sessionId = '00000000-0000-4000-8000-000000000001';
const words = 'Use the music from my folder';
const forest = flowJournal({ name: 'Night Forest' });
const river = flowJournal({ key: projectKey('river'), projectId: 'river', name: 'Quiet River' });

const noteName = (session = sessionId) => createHash('sha256').update(session).digest('hex') + '.jsonl';
const ago = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
const start = (at = ago(30)) => ({ type: 'start', at });
const film = (target, at = ago(1)) => ({ type: 'film', at, ...target });
const material = (target, at = ago(1)) => ({ type: 'material', at, words, ...target });

// A studio with two films, a folder of the director outside it, and the notes of its conversations.
async function mediaStudio(t, { journals = [forest, river], ...options } = {}) {
  const studio = await studioRepository(t, { ignored: ['/AIMovieProgress/', '/out/', '/backend/assets/'], ...options });
  const outside = await studioRepository(t, { git: false });
  for (const journal of journals) {
    await studio.film(journal);
    await studio.put('backend/assets/' + journal.projectId + '/shots/frame.png');
  }
  const notes = join(studio.root, 'AIMovieProgress', 'conversations');
  const note = async (lines, { session, name = noteName(session), days = 0 } = {}) => {
    await mkdir(notes, { recursive: true });
    const file = join(notes, name);
    await writeFile(file, lines.map((line) => typeof line === 'string' ? line : JSON.stringify(line)).join('\n') + '\n');
    if (days) await utimes(file, new Date(ago(days * 1440)), new Date(ago(days * 1440)));
    return file;
  };
  const env = { ...process.env, AIMOVIE_ROOT: studio.root, AIMOVIE_PROGRESS_DIR: '' };
  const state = (...args) => runProcess([media, ...args], env);
  // Runs functions of the module as the hook does, with the folders of this studio.
  const inHook = (code, input) => JSON.parse(execFileSync(process.execPath, ['-e', 'const media = require('
    + JSON.stringify(media) + ');const input = ' + JSON.stringify(input ?? null) + ';console.log(JSON.stringify((' + code + ') ?? null))'],
  { env, encoding: 'utf8' }));
  return { ...studio, outside, notes, note, env, state, inHook };
}

const hook = join(__dirname, '../../../.agents/hooks/media-boundary.cjs');

// Sends the input of an agent program to the real hook process, as if the studio of the test were the repository.
async function hookStudio(t, options) {
  const studio = await mediaStudio(t, options);
  const send = (input) => runProcess([hook], studio.env, input);
  const act = (agent, kind, toolInput, changes) =>
    send(hookInput(agent, kind, { cwd: studio.root, tool_input: toolInput, ...changes }));
  const passes = async (...args) => {
    const reply = await act(...args);
    assert.deepEqual([reply.code, reply.stdout, reply.stderr], [0, '', ''], JSON.stringify(args));
  };
  const refuses = async (code, ...args) => {
    const reply = await act(...args);
    assert.deepEqual([reply.code, reply.stdout], [2, ''], JSON.stringify(args) + reply.stderr);
    assert.ok(reply.stderr.startsWith(code + ': '), reply.stderr);
    return reply.stderr;
  };
  const session = (agent) => hookInput(agent, 'start').session_id;
  // What both agents have stated. The conversation begins after every file of the test was made.
  const known = async (...lines) => {
    for (const agent of ['claude', 'codex']) await studio.note([start(ago(-60)), ...lines], { session: session(agent) });
  };
  return { ...studio, send, act, passes, refuses, session, known };
}

module.exports = { ago, film, forest, hookStudio, material, mediaStudio, noteName, river, sessionId, start, words };
