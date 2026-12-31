const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { mkdir, utimes, writeFile } = require('node:fs/promises');
const { join } = require('node:path');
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

module.exports = { ago, film, forest, material, mediaStudio, noteName, river, sessionId, start, words };
