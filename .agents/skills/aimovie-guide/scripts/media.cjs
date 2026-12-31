'use strict';

// States which film and which material of the director a conversation works with, and tells what that opens.
// The media check (.agents/hooks/media-boundary.cjs) uses the same functions, so both read a statement alike.
// Only the check writes notes, because only it knows the conversation. The command below never does.

const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { fileKind, ignoredFiles, kinds, realPath, root } = require('./files.cjs');
const { JournalError, check, folder: progressFolder, journalFile, keyPattern, read, text } = require('./journal.cjs');

const notesFolder = path.join(progressFolder, 'conversations');
const notePattern = /^[a-f0-9]{64}\.jsonl$/;
const noteLifetime = 30 * 24 * 60 * 60 * 1000;
const statementLifetime = 10 * 60 * 1000;
const assetsFolder = path.join(root, 'backend', 'assets');
// The studio's shared folder of results. It belongs to no film.
const sharedFolder = 'generated';
// A check may take one second in all, so git gets only a part of it.
const gitTimeout = 500;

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
      const place = realPlace(line.path);
      if (place) material.set(line.path, { path: line.path, type: isFolder(place) ? 'folder' : 'file' });
      continue;
    }
    const other = namedFilm(line, films);
    if (other) material.set(other.key ?? other.projectId, { ...shownFilm(other), type: 'film' });
  }
  return { startedAt: starts[0] ?? null,
    open: { film: film && { ...shownFilm(film), places: placesOf(film) }, material: [...material.values()] } };
}

const isMedia = (file) => ['image', 'video', 'sound'].includes(fileKind(file));
const mediaTypes = [...kinds.image, ...kinds.video, ...kinds.sound];

// The local spelling of a path from any shell: C:\film, /c/film in Git Bash, and /mnt/c/film in WSL.
function localPath(file) {
  if (process.platform === 'win32') return file.replace(/^\/(?:(?:mnt|cygdrive)\/)?([a-z])(?=\/|$)/i, '$1:');
  if (fs.existsSync(file)) return file;
  return file.replace(/\\/g, '/').replace(/^(?:[a-z]:|\/(?:mnt|cygdrive)\/[a-z](?=\/)|\/[a-z](?=\/))/i, '') || '/';
}

// The place that a path really leads to, or null if there is nothing.
function realPlace(file) {
  try {
    return fs.realpathSync.native(localPath(file));
  } catch {
    return null;
  }
}

// The same for a folder or file of the studio that may not exist yet.
function placeOf(file) {
  try {
    return realPath(file);
  } catch {
    return path.resolve(file);
  }
}

// Upper and lower case count as equal, and so do the two ways to write a letter with an accent.
const comparable = (file) => file.normalize('NFC').toLowerCase();

function liesIn(folder, file) {
  const relative = path.relative(comparable(folder), comparable(file));
  return relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}

// A file system without a creation time gives the time of the last change.
function creationTime(file) {
  const { birthtimeMs, mtimeMs } = fs.statSync(file);
  return birthtimeMs || mtimeMs;
}

const script = 'node ./.agents/skills/aimovie-guide/scripts/media.cjs';
const quoted = (value) => '"' + value + '"';
// Quotes a value for the command that a refusal names.
const argument = (value) => quoted(value.replace(/(["$`])/g, '\\$1'));
const nameOf = ({ name, projectId, key }) => quoted(name ?? projectId ?? key);

// Judges files and searches by what a conversation has stated. An answer is null if nothing stands against the action,
// {code, reason} if it is refused, and {unchecked: true} if git did not say whether the file is the studio's own.
function boundary(lines, { films = savedFilms(), findIgnored = (files) => ignoredFiles(files, gitTimeout) } = {}) {
  const { startedAt, open } = whatIsOpen(lines, films);
  const provided = open.material.flatMap((entry) => entry.type === 'film' ? [] : realPlace(entry.path) ?? []);
  const openFilms = [open.film, ...open.material.filter(({ type }) => type === 'film')].filter(Boolean);
  const isOpenFilm = (film) => openFilms.some(({ key, projectId }) =>
    (key && key === film.key) || (projectId && projectId === film.projectId));
  // The two folders that hold one folder for each film.
  const filmFolders = [
    { base: placeOf(assetsFolder), isFilm: isProjectId, field: 'projectId' },
    { base: placeOf(progressFolder), isFilm: (name) => keyPattern.test(name), field: 'key' },
  ];

  // The films that a place belongs to, each with the folder or the saved file that ties it to the film.
  function owners(place) {
    const saved = films.flatMap((film) => film.saved.map(placeOf).filter((file) => liesIn(file, place))
      .map((file) => ({ film, tie: file, savedElsewhere: true })));
    return [...saved, ...filmFolders.flatMap(({ base, isFilm, field }) => {
      if (!liesIn(base, place)) return [];
      const [name, ...rest] = path.relative(base, place).split(path.sep);
      // A file beside the folders of the films belongs to none of them.
      if (!isFilm(name) || (!rest.length && !isFolder(place))) return [];
      const film = films.find((one) => one[field] === name) ?? { key: null, projectId: null, name: null, [field]: name };
      return [{ film, tie: path.join(base, name) }];
    })];
  }

  // A provided folder that merely contains the studio does not open the films in it.
  const isProvided = (place, owner) => provided.some((given) => liesIn(given, place)
    && (!owner || (owner.savedElsewhere ? !liesIn(given, root) : liesIn(owner.tie, given))));
  const isMadeHere = (place) => startedAt !== null && creationTime(place) >= Date.parse(startedAt);
  const isFilmOpen = (place, films) => films.some((owner) => isOpenFilm(owner.film) || isProvided(place, owner));

  const holdsFilm = (folder) => filmFolders.some(({ base, isFilm }) => {
    try {
      return liesIn(folder, base) && fs.readdirSync(base).some(isFilm);
    } catch {
      return false;
    }
  });

  function refusal(code, file, film, hint = '') {
    const given = localPath(file);
    const subject = (code === 'media.search_outside' ? 'This searches for media by type, and ' : '') + quoted(given);
    const names = [open.film, ...open.material].filter(Boolean)
      .map((entry) => entry.path ? quoted(entry.path) : 'the film ' + nameOf(entry));
    const about = !film ? subject + ' is not among the media open in this conversation.' + (open.film ? '' : ' No film is stated in this conversation yet.')
      : open.film ? subject + ' belongs to another film, ' + nameOf(film) + '.'
        : subject + ' belongs to the film ' + nameOf(film) + ', and no film is stated in this conversation.';
    const target = film && (film.key ? '--key ' + film.key : '--project ' + argument(film.projectId));
    return { code, reason: [about,
      'Open now: ' + (names.length ? [names.slice(0, -1).join(', '), names.at(-1)].filter(Boolean).join(' and ')
        : 'only the studio\'s own files and what was made in this conversation') + '.',
      hint, 'Use these, or ask the director for the material.',
      film ? 'If the director works on that film now, state it: ' + script + ' film ' + target + '.' : '',
      'Only if the director named this ' + (code === 'media.search_outside' ? 'folder' : 'file') + ', state it first: '
        + script + ' material --path ' + argument(given) + ' --words "...".',
      'Do not open it another way.'].filter(Boolean).join(' ') };
  }

  // Judges the files of one action together, so that git is asked only once. What does not exist is not refused,
  // because the action fails by itself.
  function files(given) {
    const refuse = (file, film) => refusal('media.outside_boundary', file, film);
    const inStudio = new Map();
    for (const file of given) {
      const place = realPlace(file);
      if (!place || !isMedia(place) || isFolder(place)) continue;
      const films = owners(place);
      if (films.length) {
        if (!isFilmOpen(place, films)) return refuse(file, films[0].film);
      } else if (!isProvided(place) && !isMadeHere(place)) {
        if (!liesIn(root, place)) return refuse(file);
        inStudio.set(place, file);
      }
    }
    if (!inStudio.size) return null;
    const ignored = findIgnored([...inStudio.keys()]);
    if (!ignored) return { unchecked: true };
    const place = [...inStudio.keys()].find((one) => ignored.has(one));
    return place ? refuse(inStudio.get(place)) : null;
  }

  // Judges a search for files by a media type, by the folder it starts from.
  function search(given) {
    const place = realPlace(given);
    if (!place) return null;
    const films = owners(place);
    const inStudio = liesIn(root, place);
    const refuse = (film) => refusal('media.search_outside', given, film,
      inStudio && !film ? 'To find the studio\'s own files, search those that git knows: git ls-files.' : '');
    if (films.length) return isFilmOpen(place, films) ? null : refuse(films[0].film);
    return isProvided(place) || isMadeHere(place) || (inStudio && !holdsFilm(place)) ? null : refuse();
  }

  return { files, search };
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

module.exports = {
  boundary, isFullPath, isMedia, localPath, mediaTypes, noteLine, readNote, readStatement, removeOldNotes, storedFile, whatIsOpen,
};

if (require.main === module) {
  try {
    console.log(JSON.stringify(state(process.argv.slice(2)), null, 2));
  } catch (error) {
    const known = error instanceof JournalError;
    console.error(JSON.stringify({ code: known ? error.code : 'input.invalid', message: error.message, details: error.details ?? {} }));
    process.exitCode = error.exitCode ?? 1;
  }
}
