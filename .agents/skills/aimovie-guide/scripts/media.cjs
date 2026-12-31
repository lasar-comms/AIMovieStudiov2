'use strict';

// States which film and which material of the director a conversation works with, and tells what that opens.
// The media check (.agents/hooks/media-boundary.cjs) uses the same functions, so both read a statement alike.
// Only the check writes notes, because only it knows the conversation. The command below never does.

const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { root } = require('./files.cjs');
const { JournalError, check, folder: progressFolder, journalFile, keyPattern, read, text } = require('./journal.cjs');

const notesFolder = path.join(progressFolder, 'conversations');
const notePattern = /^[a-f0-9]{64}\.jsonl$/;
const noteLifetime = 30 * 24 * 60 * 60 * 1000;
const statementLifetime = 10 * 60 * 1000;
const assetsFolder = path.join(root, 'backend', 'assets');
// The studio's shared folder of results. It belongs to no film.
const sharedFolder = 'generated';

const isProjectId = (value) => text(value) && !/[/\\\0]|^\.{1,2}$/.test(value) && value.toLowerCase() !== sharedFolder;
const isFullPath = (value) => text(value) && (path.posix.isAbsolute(value) || path.win32.isAbsolute(value));

// The local file behind a studio address such as /assets/forest/frame.png, or null if it would lead elsewhere.
function storedFile(address) {
  let parts;
  try {
    parts = decodeURIComponent(address.replace(/[?#].*$/, '')).split('/').slice(2);
  } catch {
    return null;
  }
  if (parts.some((part) => part === '..' || part.includes('\\') || part.includes('\0'))) return null;
  return path.join(assetsFolder, ...parts);
}

const options = {
  film: { key: '--key', projectId: '--project' },
  material: { key: '--key', projectId: '--project', path: '--path', words: '--words' },
};
const usage = 'Use film --key KEY, film --project ID, or material with --words "..." and one of --path PATH, --key KEY, --project ID';

// Reads a statement from the words that follow the name of this script.
function readStatement([type, ...words]) {
  check(Object.hasOwn(options, type ?? ''), usage);
  const statement = { type };
  for (let at = 0; at < words.length; at += 1) {
    const [, option, joined] = words[at].match(/^(--[a-z]+)(?:=([\s\S]*))?$/) ?? [];
    const field = Object.keys(options[type]).find((name) => options[type][name] === option);
    check(field && !(field in statement), usage);
    statement[field] = joined ?? words[at += 1];
    check(text(statement[field]), usage);
  }
  check(['key', 'projectId', 'path'].filter((field) => field in statement).length === 1, usage);
  check(type === 'film' || 'words' in statement, 'Give the words of the director with --words');
  check(!('key' in statement) || keyPattern.test(statement.key), 'Invalid key');
  check(!('projectId' in statement) || isProjectId(statement.projectId), 'Invalid project ID');
  if ('path' in statement) {
    check(isFullPath(statement.path), 'Give the full path');
    if (statement.path.startsWith('/assets/')) statement.path = storedFile(statement.path);
    check(statement.path, 'Invalid studio address');
  }
  return statement;
}

// The identifier comes from outside, so it never becomes a path.
const noteFile = (sessionId) => path.join(notesFolder, createHash('sha256').update(String(sessionId)).digest('hex') + '.jsonl');

function noteLine(sessionId, line) {
  fs.mkdirSync(notesFolder, { recursive: true });
  fs.appendFileSync(noteFile(sessionId), JSON.stringify({ ...line, at: new Date().toISOString() }) + '\n', { mode: 0o600 });
}

function readable(line) {
  if (!line || !Number.isFinite(Date.parse(line.at))) return false;
  if (line.type === 'start') return true;
  const targets = ['key', 'projectId', 'path'].filter((field) => text(line[field]));
  return targets.length === 1 && (line.type === 'film' ? targets[0] !== 'path' : line.type === 'material' && text(line.words))
    && (!line.projectId || isProjectId(line.projectId)) && (!line.path || isFullPath(line.path));
}

function readLines(file) {
  let contents;
  try {
    contents = fs.readFileSync(file, 'utf8');
  } catch {
    return [];
  }
  return contents.split('\n').flatMap((row) => {
    try {
      const line = JSON.parse(row);
      return readable(line) ? [line] : [];
    } catch {
      return [];
    }
  });
}

const readNote = (sessionId) => readLines(noteFile(sessionId));

function notes() {
  try {
    return fs.readdirSync(notesFolder).filter((name) => notePattern.test(name)).map((name) => path.join(notesFolder, name));
  } catch {
    return [];
  }
}

function changedWithin(file, time) {
  try {
    return Date.now() - fs.statSync(file).mtimeMs <= time;
  } catch {
    return false;
  }
}

function removeOldNotes() {
  for (const file of notes()) if (!changedWithin(file, noteLifetime)) fs.rmSync(file, { force: true });
}

// Every film with a journal. A damaged journal still has its folder, and it must not hide the others.
function savedFilms() {
  let entries;
  try {
    entries = fs.readdirSync(progressFolder);
  } catch {
    return [];
  }
  const keys = new Set(entries.map((entry) => entry.replace(/\.json$/, '')).filter((key) => keyPattern.test(key)));
  return [...keys].flatMap((key) => {
    try {
      const { projectId, name, savedElsewhere } = JSON.parse(fs.readFileSync(journalFile(key), 'utf8').replace(/^\uFEFF/, ''));
      return [{ key, projectId: isProjectId(projectId) ? projectId : null, name: text(name) ? name : null,
        saved: Array.isArray(savedElsewhere) ? savedElsewhere.map((entry) => entry?.path).filter(isFullPath) : [] }];
    } catch (error) {
      return error.code === 'ENOENT' && !fs.existsSync(path.join(progressFolder, key)) ? [] : [{ key, projectId: null, name: null, saved: [] }];
    }
  });
}

const placesOf = ({ key, projectId, saved = [] }) => [...(projectId ? [path.join(assetsFolder, projectId)] : []),
  ...(key ? [path.join(progressFolder, key)] : []), ...saved];

function isFolder(file) {
  try {
    return fs.statSync(file).isDirectory();
  } catch {
    return false;
  }
}

// The film that a statement names, or null if there is no such film.
function namedFilm({ key, projectId }, films) {
  if (key) return films.find((film) => film.key === key) ?? null;
  // Two journals can hold one project ID. Then only the stored media is certain.
  const own = films.filter((film) => film.projectId === projectId);
  if (own.length === 1) return own[0];
  return isFolder(path.join(assetsFolder, projectId)) ? { key: null, projectId, name: null } : null;
}

const shownFilm = (film) => ({ key: film.key, projectId: film.projectId, name: film.name });

// What the statements of one conversation open now, and when it began.
function whatIsOpen(lines, films = savedFilms()) {
  const starts = lines.filter(({ type }) => type === 'start').map(({ at }) => at)
    .sort((one, two) => Date.parse(one) - Date.parse(two));
  const last = lines.findLast(({ type }) => type === 'film');
  const film = last ? namedFilm(last, films) : null;
  const material = new Map();
  for (const line of lines.filter(({ type }) => type === 'material')) {
    if (line.path) {
      if (fs.existsSync(line.path)) material.set(line.path, { path: line.path, type: isFolder(line.path) ? 'folder' : 'file' });
      continue;
    }
    const other = namedFilm(line, films);
    if (other) material.set(other.key ?? other.projectId, { ...shownFilm(other), type: 'film' });
  }
  return { startedAt: starts[0] ?? null,
    open: { film: film && { ...shownFilm(film), places: placesOf(film) }, material: [...material.values()] } };
}

function requireReadable(target, file) {
  try {
    if (fs.statSync(file).isDirectory()) fs.opendirSync(file).closeSync();
    else fs.closeSync(fs.openSync(file, 'r'));
  } catch (error) {
    const reason = ['ENOENT', 'ENOTDIR'].includes(error.code) ? 'missing' : 'not_readable';
    throw new JournalError('media.not_found', reason === 'missing' ? 'This does not exist' : 'This cannot be read', { ...target, reason });
  }
}

function requireTarget(statement) {
  const { key, projectId, path: file } = statement;
  if (file) return requireReadable({ path: file }, file);
  if (projectId) {
    return savedFilms().some((film) => film.projectId === projectId) ? undefined
      : requireReadable({ projectId }, path.join(assetsFolder, projectId));
  }
  try {
    read(key);
  } catch (error) {
    if (error.code !== 'journal.not_found') throw error;
    throw new JournalError('media.not_found', 'There is no such film', { key, reason: 'missing' });
  }
}

// The check reads a statement from the command line, where a shell may have changed the slashes.
const spelled = (value) => value?.replace(/\\/g, '/');
const sameStatement = (one, two) => ['type', 'key', 'projectId', 'path', 'words']
  .every((field) => spelled(one[field]) === spelled(two[field]));

// The note that holds this statement from the last minutes. If several conversations made it, the latest one counts.
function findNoted(statement) {
  const found = notes().filter((file) => changedWithin(file, statementLifetime)).flatMap((file) => {
    const lines = readLines(file);
    const line = lines.findLast((entry) => sameStatement(entry, statement));
    return line && Date.now() - Date.parse(line.at) <= statementLifetime ? [{ lines, at: Date.parse(line.at) }] : [];
  });
  return found.sort((one, two) => two.at - one.at)[0]?.lines ?? null;
}

function state(args) {
  const statement = readStatement(args);
  requireTarget(statement);
  const lines = findNoted(statement);
  return { statement: statement.type, noted: lines !== null, open: lines && whatIsOpen(lines).open };
}

module.exports = { noteLine, readNote, readStatement, removeOldNotes, whatIsOpen };

if (require.main === module) {
  try {
    console.log(JSON.stringify(state(process.argv.slice(2)), null, 2));
  } catch (error) {
    const known = error instanceof JournalError;
    console.error(JSON.stringify({ code: known ? error.code : 'input.invalid', message: error.message, details: error.details ?? {} }));
    process.exitCode = error.exitCode ?? 1;
  }
}
