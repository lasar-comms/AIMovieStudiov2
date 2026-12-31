// Runs when a conversation of an AI agent begins and before an action that can reach media (ADR-0002). It refuses to open
// or search for media beyond the current film, the material of the director, and the studio's own files. Claude Code and
// Codex send the same input: JSON with session_id, cwd, tool_name, and tool_input. Exit code 2 refuses the action, and the
// agent reads the reason from stderr. This prevents accidents; it does not stop a deliberate bypass.
const { readdirSync, readFileSync, statSync } = require('node:fs');
const { homedir } = require('node:os');
const path = require('node:path');
const { fileURLToPath } = require('node:url');
const { innerLine, programOf, readCommands, valuesOf, withoutPrefix } = require('./command-line.cjs');
const { boundary, isFullPath, isMedia, localPath, mediaTypes, noteLine, readNote, readStatement, removeOldNotes,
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

// Tells whether a name fits a pattern of a shell. A pattern that cannot be read fits nothing.
function matcher(pattern) {
  const source = pattern.replace(/\[!/g, '[^').replace(/[$()+.|\\{}]/g, '\\$&').replace(/\*+/g, '.*').replace(/\?/g, '.');
  try {
    const whole = new RegExp('^' + source + '$', 'i');
    return (name) => whole.test(name);
  } catch {
    return () => false;
  }
}

// Whether a pattern asks for files by a media type, such as *.png, *.{md,jpg}, or *.[Mm][Pp]4.
function asksForMedia(pattern) {
  return !pattern.startsWith('!') && withoutBraces(pattern).some((one) => {
    const type = one.split(/[/\\]/).at(-1).match(/\.([^.]+)$/)?.[1].toLowerCase();
    if (!type) return false;
    if (!wildcard.test(type)) return isMedia('any.' + type);
    // *.* and *.m* ask for far more than media.
    if (type.replace(/\[[^\]]*\]/g, 'x').replace(/[*?]/g, '').length < 2) return false;
    const matches = matcher(type);
    return mediaTypes.some((name) => matches(name));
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

// The files that a pattern such as shots/*.png matches now.
function matchesOf(pattern, folder) {
  let found = [startOf(pattern)];
  for (const part of pattern.slice(found[0] === '.' ? 0 : found[0].length).split('/').filter(Boolean)) {
    const fits = matcher(part);
    found = found.flatMap((place) => {
      const base = placeOf(place, folder);
      if (!wildcard.test(part)) return [path.join(base, part)];
      try {
        return readdirSync(base).filter((name) => (part.startsWith('.') || !name.startsWith('.')) && fits(name)).map((name) => path.join(base, name));
      } catch {
        return [];
      }
    }).slice(0, 5000);
  }
  return found;
}

// Every text in a value, except in the fields that are left out.
function* textsIn(value, leftOut = []) {
  if (typeof value === 'string') yield value;
  else if (value && typeof value === 'object') {
    for (const [name, part] of Object.entries(value)) if (!leftOut.includes(name)) yield* textsIn(part, leftOut);
  }
}

const skillScript = /(?:^|\/)\.(?:agents|claude)\/skills\/([^/]+\/scripts\/[^/]+)\.cjs$/;
// Programs that only print or store their words.
const printing = new Set(['echo', 'printf', 'write-host', 'write-output', 'basename', 'dirname', 'mkdir', 'which', 'gh', 'cd', 'pushd', 'popd',
  'set-location', 'set-content', 'add-content']);
// Programs that list names. They open no file, but a pattern or a type makes them a search.
const listing = new Set(['ls', 'dir', 'get-childitem', 'gci', 'tree', 'du', 'test', '[', 'test-path']);
const finders = new Set(['find', 'fd', 'fdfind', 'rg', 'ls', 'dir', 'get-childitem', 'gci', 'tree']);
const filters = new Set(['grep', 'egrep', 'fgrep', 'rg', 'select-string', 'sls', 'findstr', 'where-object', 'where', '?']);
const patternFirst = new Set(['grep', 'egrep', 'fgrep', 'rg', 'sed', 'awk', 'select-string', 'sls', 'findstr']);
const copying = new Set(['cp', 'mv', 'rsync', 'scp', 'ditto', 'copy', 'copy-item', 'cpi', 'move', 'move-item', 'mi', 'robocopy']);
const interpreters = /^(?:node|python[\d.]*|py|ruby|perl|bun|deno)$/;
const gitUses = new Set(['add', 'hash-object', 'diff']);
const mediaKind = /kind:\s*"?(?:image|photo|picture|movie|video|music|audio|sound)|public\.(?:image|movie|video|audio)/i;
const typeInExpression = new RegExp('(?:^|[.|(*])(?:' + mediaTypes.join('|') + '|jpe\\?g|tiff?)(?:$|[^\\w])', 'i');
// An expression such as \.png$ or \.(png|jpe?g)$. The reader of commands may have turned its \ into /.
const expressionAsksForMedia = (value) => typeInExpression.test(value.replace(/[\\/]/g, ''));

// The words that are neither options nor the values of the named options.
const plainWords = (words, withValue = /(?!)/) => words.filter((word, index) => !word.startsWith('-') && !withValue.test(words[index - 1] ?? ''));

function isDirectory(file) {
  try {
    return statSync(file).isDirectory();
  } catch {
    return false;
  }
}

// Where a command searches for media by type, as it was typed, or null if it does not.
function searchedPlaces(program, rest) {
  const orHere = (places) => places.length ? places : ['.'];
  const named = (option) => valuesOf(rest, option);
  switch (program) {
    case 'find': {
      const first = rest.findIndex((word) => /^(?:-(?![HLPE]$)|[(!])/.test(word));
      const asks = rest.some((word, index) => {
        if (['!', '-not'].includes(rest[index - 1])) return false;
        const pattern = rest[index + 1] ?? '';
        return /^-i?(?:name|path|wholename)$/.test(word) ? asksForMedia(pattern) : /^-i?regex$/.test(word) && expressionAsksForMedia(pattern);
      });
      return asks ? orHere(plainWords(rest.slice(0, first < 0 ? undefined : first))) : null;
    }
    case 'fd':
    case 'fdfind': {
      const [pattern = '', ...places] = plainWords(rest, /^(?:-[a-zA-Z]*[eEdtxXS]|--(?:extension|exclude|max-depth|type|exec|size))$/);
      const asks = named(/^(?:-[a-zA-Z]*e|--extension(?:=|$))(.*)$/).some((type) => isMedia('any.' + type.replace(/^\./, '')));
      return asks || asksForMedia(pattern) || expressionAsksForMedia(pattern) ? orHere(places) : null;
    }
    case 'rg':
    case 'grep': {
      const globs = named(program === 'rg' ? /^(?:-g|--i?glob(?:=|$))(.*)$/ : /^--include(?:=|$)(.*)$/);
      const words = plainWords(rest, /^(?:-[a-zA-Z]*[gtTABCmef]|--(?:i?glob|include|exclude|type|regexp|file))$/);
      const patternGiven = rest.some((word) => /^(?:--files$|-[a-zA-Z]*[ef]$|--regexp|--file)/.test(word));
      return globs.some(asksForMedia) ? orHere(words.slice(patternGiven ? 0 : 1)) : null;
    }
    case 'mdfind': {
      const query = plainWords(rest, /^-onlyin$/).join(' ');
      return mediaKind.test(query) || expressionAsksForMedia(query) ? [...named(/^-onlyin()$/), '/'].slice(0, 1) : null;
    }
    case 'locate':
    case 'plocate': return plainWords(rest).some((word) => asksForMedia(word) || expressionAsksForMedia(word)) ? ['/'] : null;
    case 'tree': return named(/^-P(.*)$/).some((list) => list.split('|').some(asksForMedia)) ? orHere(plainWords(rest, /^-[PIL]$/)) : null;
    case 'get-childitem':
    case 'gci':
    case 'dir':
    case 'ls': {
      const asked = named(/^-(?:Filter|Include)()$/i).flatMap((list) => list.split(','));
      const places = [...named(/^-(?:Literal)?Path()$/i), ...plainWords(rest, /^-[A-Z]\w+$/i)];
      return asked.some(asksForMedia) ? orHere(places.slice(0, 1)) : null;
    }
    default: return null;
  }
}

// Where a listing starts whose names go on to a filter, such as ls Pictures | grep png.
function listedPlaces({ words: [first, ...rest] }, folder) {
  const places = rest.map((word) => placeOf(word, folder)).filter((place) => place && isDirectory(place));
  return finders.has(programOf(first)) ? places.length ? places : [folder] : [];
}

// The JSON that a skill tool gets. A path in it is written with the signs of JSON, so the raw text comes first.
function skillInput({ words, text: raw, input }, previous, folder) {
  const sources = [raw.match(/--json[\s=]+'([^']*)'/)?.[1], ...valuesOf(words, /^--json(?:=|$)([\s\S]*)$/), input];
  const read = (file) => {
    try {
      return readFileSync(placeOf(file, folder), 'utf8').replace(/^\uFEFF/, '');
    } catch {
      return '';
    }
  };
  for (const file of [...valuesOf(words, /^--input(?:=|$)(.*)$/), ...valuesOf(words, /^<(.*)$/)]) if (file !== '-') sources.push(read(file));
  if (['echo', 'printf'].includes(programOf(previous?.words[0]))) sources.push(previous.text.match(/'([^']*)'/)?.[1], previous.words.at(-1));
  for (const source of sources) {
    try {
      const value = JSON.parse(source);
      if (value && typeof value === 'object') return value;
    } catch {
      // The next source may be the readable one.
    }
  }
  return {};
}

// The words that may name a file which the program uses.
function usedWords(program, rest) {
  if (patternFirst.has(program)) return plainWords(rest).slice(1);
  if (program === 'git') return gitUses.has(plainWords(rest)[0]) ? rest : [];
  // Code in the command line is not a path, but it may hold some.
  return interpreters.test(program) ? plainWords(rest, /^(?:-[a-zA-Z]*[cep]|--(?:eval|print))$/) : rest;
}

// The quoted texts in code that may be paths. A pattern counts only where the code looks for files with it.
function textsInCode(code) {
  return [...code.matchAll(/(glob\w*\(\s*)?(['"`])((?:(?!\2)[^\n])+)\2/gi)]
    .filter(([, search, , value]) => search || !wildcard.test(value)).map(([, , , value]) => value);
}

// Reads a command line into what it opens, where it searches, and what it states.
function readLine(line, { folder, variables, powerShell }, found) {
  let previous;
  for (const command of readCommands(line, powerShell)) {
    variables.set('PWD', [folder]);
    command.words = withoutPrefix(command.words, variables);
    const [first = '', ...rest] = command.words;
    const program = programOf(first);
    const open = (word) => found.targets.push(...wordTargets(word, folder));
    const look = (places) => places.forEach((place) => found.targets.push({ search: placeOf(place, folder) }));

    // Commands inside $(...) and `...` run too, except in single quotes.
    if (!powerShell) {
      const active = command.text.replace(/'[^']*'/g, '');
      for (const [, one, two] of active.matchAll(/\$\(([^()]*)\)|`([^`]+)`/g)) {
        readLine(one ?? two, { folder, variables: new Map(variables), powerShell }, found);
      }
    }
    const inner = innerLine(command);
    const script = program === 'node' ? rest.findIndex((word) => skillScript.test(word)) : -1;
    if (inner) {
      readLine(inner.line, { folder, variables: new Map(variables), powerShell: inner.powerShell }, found);
    } else if (script >= 0 && rest[script].match(skillScript)[1] === 'aimovie-guide/scripts/media') {
      try {
        found.statements.push(readStatement(rest.slice(script + 1).map((word) => word.replace(/^~(?=\/)/, () => homedir()))));
      } catch {
        // The command itself says what is wrong with the statement.
      }
    } else if (script >= 0) {
      const input = skillInput(command, previous, folder);
      for (const value of textsIn(input, ['words'])) found.targets.push({ file: placeOf(value, folder) });
      plainWords(rest.slice(script + 1), /^--json$/).forEach(open);
    } else if (['cd', 'pushd', 'set-location'].includes(program)) {
      folder = placeOf(rest.find((word) => !word.startsWith('-')) ?? '~', folder) ?? folder;
    } else {
      look(searchedPlaces(program, rest) ?? []);
      const words = usedWords(program, rest);
      if (filters.has(program) && previous && plainWords(rest).length <= (program.startsWith('where') ? Infinity : 1)
        && rest.some(expressionAsksForMedia)) look(listedPlaces(previous, folder));
      if (listing.has(program)) words.filter((word) => wildcard.test(word) && !word.includes(',')).forEach(open);
      else if (!printing.has(program) && !['find', 'mdfind', 'locate'].includes(program)) words.forEach(open);
      if (interpreters.test(program)) textsInCode(rest.join('\n') + '\n' + command.input).forEach(open);
      // A copied folder takes along the media in it.
      if (copying.has(program)) plainWords(rest).slice(0, -1).filter((word) => isDirectory(placeOf(word, folder))).forEach((word) => open(word.replace(/\/*$/, '/*')));
    }
    previous = command;
  }
  return found;
}

// A word of a command may hold a path behind a sign, such as file=@wolf.png;type=image/png or <wolf.png.
function wordTargets(word, folder) {
  return [...new Set([word, ...word.split(/[=@|;,<]/)])].filter((part) => part && !part.startsWith('-')).flatMap((part) => {
    if (!wildcard.test(part) || /^[a-z][a-z\d+.-]+:\/\//i.test(part)) return [{ file: placeOf(part, folder) }];
    if (part.includes('**') && asksForMedia(part)) return [{ search: placeOf(startOf(part), folder) }];
    return withoutBraces(part).flatMap((one) => matchesOf(one, folder)).map((file) => ({ file }));
  });
}

function readShell(line, folder, powerShell) {
  const home = powerShell ? line.replace(/\$env:(?:USERPROFILE|HOME)\b/gi, () => homedir()) : line;
  return readLine(home, { folder, variables: new Map([['HOME', [homedir()]]]), powerShell }, { targets: [], statements: [] });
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
  for (const { search } of known) {
    const refusal = search && rules.search(search);
    if (refusal) return refusal;
  }
  return rules.files(known.flatMap(({ file }) => file ?? []));
}

function check({ session_id: session, hook_event_name: event, tool_name: tool, tool_input: input, cwd }) {
  text(session);
  if (event === 'SessionStart') {
    tryTo(() => noteLine(session, { type: 'start' }));
    tryTo(removeOldNotes);
    return null;
  }
  if (event !== 'PreToolUse') throw Error('Unknown event');
  const folder = typeof cwd === 'string' ? cwd : process.cwd();
  const { targets, statements } = ['Bash', 'PowerShell'].includes(text(tool))
    ? readShell(text(input?.command), folder, tool === 'PowerShell') : { targets: targetsOf(tool, input, folder), statements: [] };
  const lines = readNote(session);
  if (!lines.some(({ type }) => type === 'start')) {
    // The hook did not run at the beginning, so nothing older counts as made in this conversation.
    lines.push({ type: 'start', at: new Date().toISOString() });
    tryTo(() => noteLine(session, { type: 'start' }));
  }
  const answer = judge(targets, lines);
  // A statement counts from the next action on. What stands beside it is judged by what was open before.
  if (!answer?.code) for (const statement of statements) tryTo(() => noteLine(session, statement));
  return answer;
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
