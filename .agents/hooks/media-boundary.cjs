// Runs when a conversation of an AI agent begins and before an action that can reach media (ADR-0002). It refuses to open
// or search for media beyond the current film, the material of the director, and the studio's own files. Claude Code and
// Codex send the same input: JSON with session_id, cwd, tool_name, and tool_input. Exit code 2 refuses the action, and the
// agent reads the reason from stderr. This prevents accidents; it does not stop a deliberate bypass.
const { readFileSync } = require('node:fs');
const { homedir } = require('node:os');
const path = require('node:path');
const { fileURLToPath } = require('node:url');
const { boundary, isFullPath, isMedia, localPath, mediaTypes, noteLine, readNote, removeOldNotes,
  storedFile } = require('../skills/aimovie-guide/scripts/media.cjs');

const studioAddress = /^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?(?=\/assets\/)/i;

function text(value) {
  if (typeof value !== 'string' || !value) throw Error('Unknown input');
  return value;
}

const optionalText = (value) => value === undefined || value === null ? undefined : text(value);

// A failed note must not stop the work. The check then judges by what it knows.
function tryTo(action) {
  try {
    action();
  } catch {
    // Nothing to say: the statement command reports what was not noted.
  }
}

// The local file or folder that a value stands for, or null if it names something else, such as a page on the internet.
function placeOf(value, folder) {
  if (/^file:\/\//i.test(value)) {
    try {
      return fileURLToPath(value);
    } catch {
      return null;
    }
  }
  const address = value.replace(studioAddress, '');
  if (address.startsWith('/assets/')) return storedFile(address);
  if (/^[a-z][a-z\d+.-]+:\/\//i.test(value) || value.includes('\0')) return null;
  const file = localPath(value.replace(/^~(?=[/\\]|$)/, () => homedir()));
  return isFullPath(file) ? file : path.resolve(folder, file);
}

const wildcard = /[*?[{]/;

// Every spelling of a pattern with braces: *.{png,jpg} becomes *.png and *.jpg.
function withoutBraces(pattern) {
  const [whole, list] = pattern.match(/\{([^{}]*)\}/) ?? [];
  return whole ? list.split(',').flatMap((part) => withoutBraces(pattern.replace(whole, () => part))).slice(0, 200) : [pattern];
}

// Whether a pattern asks for files by a media type, such as *.png, *.{md,jpg}, or *.[Mm][Pp]4.
function asksForMedia(pattern) {
  return !pattern.startsWith('!') && withoutBraces(pattern).some((one) => {
    const type = one.split(/[/\\]/).at(-1).match(/\.([^.]+)$/)?.[1].toLowerCase();
    if (!type) return false;
    if (!wildcard.test(type)) return isMedia('any.' + type);
    // *.* and *.m* ask for far more than media.
    if (type.replace(/\[[^\]]*\]/g, 'x').replace(/[*?]/g, '').length < 2) return false;
    const source = type.replace(/\[!/g, '[^').replace(/[$()+.|\\{}]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
    try {
      const matches = new RegExp('^' + source + '$');
      return mediaTypes.some((name) => matches.test(name));
    } catch {
      return false;
    }
  });
}

// The folder in which a pattern starts, or the whole path if it names one file.
function startOf(pattern) {
  // In front of a folder name \ is a Windows path; elsewhere it protects the next character.
  const parts = pattern.replace(/\\(?=[\w.*])/g, '/').split('/');
  const at = parts.findIndex((part) => wildcard.test(part));
  if (at < 0) return pattern;
  return at === 0 ? '.' : parts.slice(0, at).join('/') + '/';
}

function* textsIn(value) {
  if (typeof value === 'string') yield value;
  else if (value && typeof value === 'object') for (const part of Object.values(value)) yield* textsIn(part);
}

// What an action opens and where it searches: {file} or {search} with a full path.
function targetsOf(tool, input, folder) {
  const file = (value) => ({ file: placeOf(value, folder) });
  switch (tool) {
    case 'Read': return [file(text(input?.file_path))];
    case 'view_image': return [file(text(input?.path))];
    case 'Glob': {
      const pattern = text(input?.pattern);
      const base = placeOf(optionalText(input.path) ?? folder, folder);
      const place = placeOf(startOf(pattern), base);
      if (!wildcard.test(pattern)) return [{ file: place }];
      return asksForMedia(pattern) ? [{ search: place }] : [];
    }
    case 'Grep': {
      text(input?.pattern);
      const base = optionalText(input.path) ?? folder;
      const glob = optionalText(input.glob);
      return [file(base), ...(glob && asksForMedia(glob) ? [{ search: placeOf(base, folder) }] : [])];
    }
    case 'Bash':
    case 'PowerShell':
      text(input?.command);
      return [];
    default:
      if (!tool.startsWith('mcp__')) return [];
      return [...textsIn(input)].map(file);
  }
}

// Gives the first refusal, or the news that git did not answer, or null.
function judge(targets, lines) {
  const known = targets.filter(({ file, search }) => file || search);
  if (!known.length) return null;
  const rules = boundary(lines);
  let unchecked = null;
  for (const { file, search } of known) {
    const answer = search ? rules.search(search) : rules.file(file);
    if (answer?.code) return answer;
    unchecked ??= answer;
  }
  return unchecked;
}

function check({ session_id: session, hook_event_name: event, tool_name: tool, tool_input: input, cwd }) {
  text(session);
  if (event === 'SessionStart') {
    tryTo(() => noteLine(session, { type: 'start' }));
    tryTo(removeOldNotes);
    return null;
  }
  if (event !== 'PreToolUse') throw Error('Unknown event');
  const targets = targetsOf(text(tool), input, typeof cwd === 'string' ? cwd : process.cwd());
  const lines = readNote(session);
  if (!lines.some(({ type }) => type === 'start')) {
    // The hook did not run at the beginning, so nothing older counts as made in this conversation.
    lines.push({ type: 'start', at: new Date().toISOString() });
    tryTo(() => noteLine(session, { type: 'start' }));
  }
  return judge(targets, lines);
}

let answer;
try {
  answer = check(JSON.parse(readFileSync(0, 'utf8')));
} catch {
  // A changed format of the input must not stop all work.
  answer = { unchecked: true };
}
if (answer?.code) {
  console.error(answer.code + ': ' + answer.reason);
  process.exitCode = 2;
} else if (answer?.unchecked) {
  console.log(JSON.stringify({ systemMessage: 'The media check could not read this action, so it was not checked.' }));
}
