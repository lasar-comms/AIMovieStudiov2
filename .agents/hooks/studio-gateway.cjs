// Runs before a tool of an AI agent and refuses changes that go past the studio gateway (ADR-0005).
// Claude Code and Codex send the same input: JSON with tool_name and tool_input. Exit code 2 refuses the action,
// and the agent reads the reason from stderr. This prevents accidents; it does not stop a deliberate bypass.
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { expand, innerLine, plain, programOf, readCommands, resolve, valuesOf, withoutPrefix } = require('./command-line.cjs');

const root = path.resolve(__dirname, '../..');
const gateway = 'node .agents/skills/aimovie-cli/scripts/studio.cjs call OPERATION';
const reasons = {
  request: 'This sends a change to the studio or to ComfyUI past the studio gateway. Use: ' + gateway,
  storage: 'This changes the studio\'s stored files past the studio gateway. Use: ' + gateway,
};

// The usual ports, or on another port an address that only the studio or ComfyUI has.
const addresses = [
  /(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]):(?:8001|3000|8188)\b/i,
  /\/\/[^\s/'"]+:8188\b/,
  /(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|host\.docker\.internal|\b(?:10|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.[\d.]+|[\w-]+\.local)(?::\d+)?\/(?:(?:api\/)?(?:prompt|queue|interrupt|free|history|upload\/(?:image|mask))\b|api\/(?:assets|audio|export|generate|previs|projects|render|scenes|screenplay|settings|shots|timeline)\b)/i,
];
const skillScript = /^node(?:\.exe)?$/i;
const skillPath = /(?:^|\/)\.(?:agents|claude)\/skills\/[^/]+\/scripts\/[^/]+\.cjs$/;
// Programs that only show or store text, so a request inside their arguments is not sent.
const textOnly = new Set(['git', 'gh', 'grep', 'rg', 'cat', 'echo', 'printf', 'ls', 'head', 'tail', 'find']);
const curlSends = /(?:-X|--request)[\s=]*['"]?(?:POST|PUT|PATCH|DELETE)\b|\s-[A-Za-z]*[dFT](?=[\s'"@{=]|$)|\s--(?:data|form|json|upload-file)/;
const curlReads = /\s(?:-G|--get)\b/;
const codeSends = /\b(?:POST|PUT|PATCH|DELETE)\b|-Method\s+['"]?(?:post|put|patch|delete)\b|\.(?:post|put|patch|delete)\(|--post-(?:data|file)|\b(?:urlopen|Request)\([^)]*data\s*=/;
const codeSendsAnyCase = /-Method\s+['"]?(?:post|put|patch|delete)\b/i;
const codeWrites = /writeFile|appendFile|copyFile|createWriteStream|unlink|rmSync|rmtree|\brm\(|rename|write_text|write_bytes|shutil\.|os\.remove|json\.dump\(|open\([^)]*,\s*(?:mode\s*=\s*)?['"][wax]/;

const removes = new Set(['rm', 'rmdir', 'del', 'erase', 'rd', 'remove-item', 'ri']);
const moves = new Set(['mv', 'move', 'ren', 'move-item', 'mi', 'rename-item']);
const changesEveryPath = new Set([...removes, ...moves, 'unlink', 'touch', 'mkdir', 'truncate', 'tee', 'chmod', 'set-content',
  'add-content', 'clear-content', 'out-file', 'new-item', 'ni', 'tee-object']);
const changesLastPath = new Set(['cp', 'rsync', 'install', 'ln', 'copy', 'copy-item', 'cpi']);

const storageParts = plain(path.join(root, 'backend', 'assets')).toLowerCase().split('/').filter(Boolean);

const fits = (pattern, name) => pattern === name || (/[*?]/.test(pattern)
  && new RegExp('^' + pattern.replace(/[^\w*?]/g, '\\$&').replace(/\*+/g, '.*').replace(/\?/g, '.') + '$').test(name));

// Tells whether a path is 'inside' the stored files, is a 'parent' folder that holds them, or neither (null).
function placeOf(file, folder) {
  // The shell fills in the variable later, for example $ROOT/backend/assets/forest.
  if (/^\$/.test(file)) return /\/backend\/assets(?:\/|$)/i.test(file) ? 'inside' : /\/backend\/?$/i.test(file) ? 'parent' : null;
  // Windows and macOS do not tell upper and lower case apart in file names.
  const parts = resolve(folder, file).toLowerCase().split('/').filter(Boolean);
  if (!storageParts.every((name, index) => index >= parts.length || fits(parts[index], name))) return null;
  return parts.length >= storageParts.length ? 'inside' : 'parent';
}

const isStored = (file, folder) => placeOf(file, folder) === 'inside';

// The files and folders that a program writes to by an option or a rule of its own.
const ffmpegInputs = /^(?:-i|-attach|-fpre|-filter_complex_script|-filter_script(?::[^\s]+)?)$/;
const outputs = {
  ffmpeg: (rest) => rest.filter((word, index) => !word.startsWith('-') && !ffmpegInputs.test(rest[index - 1] ?? '')),
  curl: (rest) => [...valuesOf(rest, /^(?:-[fgikLnNOqRsSvZ#0-9]*o|--output(?:=|$)|--output-dir(?:=|$))(.*)$/),
    ...(rest.some((word) => /^(?:-[fgikLnNqRsSvZ#0-9]*O|--remote-name)/.test(word)) ? ['.'] : [])],
  wget: (rest) => {
    const files = valuesOf(rest, /^(?:-[cnNqv]*[OP]|--output-document(?:=|$)|--directory-prefix(?:=|$))(.*)$/);
    return files.length ? files : ['.'];
  },
  tar: (rest) => {
    const mode = /^-?[a-z]+$/i.test(rest[0] ?? '') ? rest[0] : '';
    if (/x/.test(mode) || rest.some((word) => /^(?:-[a-zA-Z]*x|--extract$|--get$)/.test(word))) {
      const folders = valuesOf(rest, /^(?:-C|--directory(?:=|$))(.*)$/);
      return folders.length ? folders : ['.'];
    }
    const lists = /t/.test(mode) || rest.includes('--list');
    return lists ? [] : [...(/f$/.test(mode) ? [rest[1]] : []), ...valuesOf(rest.slice(1), /^(?:-[a-zA-Z]*f|--file(?:=|$))(.*)$/)];
  },
  unzip: (rest) => {
    if (rest.some((word) => /^-[a-zA-Z]*[lptvzZ]/.test(word))) return [];
    const folders = valuesOf(rest, /^-d(.*)$/);
    return folders.length ? folders : ['.'];
  },
  zip: (rest) => rest.filter((word) => !word.startsWith('-')).slice(0, 1),
};
const powerShellOutput = /^-(?:OutFile|DestinationPath)$/i;

function findChanges(rest, folder) {
  const at = rest.findIndex((word) => /^-(?:delete|(?:exec|ok)(?:dir)?)$/.test(word));
  if (at < 0) return false;
  const stored = rest.slice(0, at).filter((word) => !word.startsWith('-') && isStored(word, folder));
  if (rest.includes('-delete') && stored.length) return true;
  return rest.some((word, index) => {
    if (!/^-(?:exec|ok)(?:dir)?$/.test(word)) return false;
    const end = rest.findIndex((next, position) => position > index && (next === ';' || next === '+'));
    const words = rest.slice(index + 1, end < 0 ? undefined : end);
    // Without a stored folder {} stays a plain name, because most of what is found lies elsewhere.
    const filled = stored.length ? words.map((part) => part.replaceAll('{}', stored[0])) : words;
    return writesStorage({ words: filled, writes: [], text: '', input: '' }, folder);
  });
}

function writesStorage({ words, writes, text, input }, folder) {
  const stored = (file) => isStored(file, folder);
  if (writes.some(stored)) return true;
  const [first, ...rest] = words;
  const program = programOf(first);
  const files = rest.filter((word) => !word.startsWith('-'));
  if (changesEveryPath.has(program)) {
    // Removing or moving a folder above takes the stored files along. The last path of a move is its goal.
    const taken = removes.has(program) ? files : moves.has(program) ? files.slice(0, -1) : [];
    return files.some(stored) || taken.some((file) => placeOf(file, folder) === 'parent');
  }
  if (changesLastPath.has(program)) {
    const named = rest.findIndex((word) => /^-(?:Destination|t)$/i.test(word));
    const goal = named >= 0 ? rest[named + 1] : files.at(-1);
    return goal !== undefined && stored(goal);
  }
  if (Object.hasOwn(outputs, program) && outputs[program](rest).some((file) => file !== undefined && stored(file))) return true;
  if (valuesOf(rest, powerShellOutput).some(stored)) return true;
  if (['sed', 'perl'].includes(program)) return rest.some((word) => /^-\w*i|^--in-place/.test(word)) && files.some(stored);
  if (program === 'dd') return rest.some((word) => word.startsWith('of=') && stored(word.slice(3)));
  if (program === 'find') return findChanges(rest, folder);
  const code = text + input;
  return /^(?:node|python[\d.]*|py|ruby|bun|deno)$/.test(program) && /backend[\\/]+assets/.test(code) && codeWrites.test(code);
}

function sendsChange({ words, text, input }) {
  const program = programOf(words[0]);
  if (textOnly.has(program)) return false;
  if (program === 'curl' && curlSends.test(text)) return !curlReads.test(text) || /(?:-X|--request)/.test(text);
  return codeSends.test(text + input) || codeSendsAnyCase.test(text);
}

// Collects the commands that may send a request, also from inner shells, and stops at the first change of a stored file.
function changesFiles(line, { folder, variables, powerShell }, others) {
  for (const command of readCommands(line, powerShell)) {
    variables.set('PWD', [folder]);
    command.words = withoutPrefix(command.words, variables);
    command.writes = command.writes.flatMap((file) => expand(file, variables));
    const [first, second] = command.words;
    if (['cd', 'pushd', 'set-location'].includes(programOf(first)) && second) folder = resolve(folder, second);
    if (skillScript.test(first ?? '') && command.words.slice(1).some((word) => skillPath.test(word))) {
      if (command.writes.some((file) => isStored(file, folder))) return true;
      continue;
    }
    if (writesStorage(command, folder)) return true;
    const inner = innerLine(command);
    if (!inner) others.push(command);
    else if (changesFiles(inner.line, { folder, variables: new Map(variables), powerShell: inner.powerShell }, others)) return true;
  }
  return false;
}

function checkCommand(line, folder, powerShell) {
  const others = [];
  if (changesFiles(line, { folder: plain(folder), variables: new Map(), powerShell }, others)) return reasons.storage;
  // Shared variables are already expanded. Both the address and the method belong to the same invocation.
  const changesStudio = others.some((command) => sendsChange(command) && addresses.some((address) =>
    address.test([command.text, command.input, ...command.words].join(' '))));
  return changesStudio ? reasons.request : null;
}

const patchedFiles = (patch) => [...patch.matchAll(/^\*\*\* (?:(?:Add|Update|Delete) File|Move to): (.+?)\s*$/gm)].map(([, file]) => file);

function text(value) {
  if (typeof value !== 'string' || !value) throw Error('Unknown input');
  return value;
}

// Gives the reason to refuse the action, or null.
function check({ tool_name: tool, tool_input: input, cwd }) {
  const folder = typeof cwd === 'string' ? cwd : process.cwd();
  const anyStored = (files) => files.some((file) => isStored(file, folder)) ? reasons.storage : null;
  switch (text(tool)) {
    case 'Bash':
    case 'PowerShell':
      return anyStored(patchedFiles(text(input?.command))) ?? checkCommand(input.command, folder, tool === 'PowerShell');
    case 'apply_patch': return anyStored(patchedFiles(text(input?.command)));
    case 'Write':
    case 'Edit': return anyStored([text(input?.file_path)]);
    case 'NotebookEdit': return anyStored([text(input?.notebook_path)]);
    default: return null;
  }
}

let reason = null;
try {
  reason = check(JSON.parse(readFileSync(0, 'utf8')));
} catch {
  // A changed format of the input must not stop all work. The studio itself still refuses direct changes.
  console.log(JSON.stringify({ systemMessage: 'The studio gateway hook could not read this action, so it was not checked.' }));
}
if (reason) {
  console.error(reason);
  process.exitCode = 2;
}
