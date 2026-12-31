// Reads the command lines of Bash, PowerShell, and the shells inside them for the hooks. It only exports functions:
// a hook decides by itself what a command may do.
const path = require('node:path');

const shells = new Set(['bash', 'sh', 'zsh', 'dash', 'ksh']);
const powerShells = new Set(['powershell', 'pwsh']);
// Words that may stand in front of a program.
const prefixes = new Set(['sudo', 'env', 'command', 'time', 'nohup', 'xargs', 'export', 'local',
  'if', 'then', 'elif', 'else', 'while', 'until', 'do', '!', '{']);

// One spelling for all shells: C:\film, /c/film in Git Bash, and /mnt/c/film in WSL become /film.
const plain = (file) => file.replace(/\\/g, '/').replace(/^(?:[a-z]:|\/(?:mnt|cygdrive)\/[a-z](?=\/)|\/[a-z](?=\/))/i, '') || '/';
const resolve = (folder, file) => path.posix.resolve(plain(folder), plain(file));

// Text such as "$(cat <<'EOF' ... EOF)" inside double quotes. It may hold quotes of its own.
const quotedDocument = /\$\(cat <<-?\s*(['"]?)(\w+)\1\n[\s\S]*?\n[ \t]*\2[ \t]*(?=\n|$)/y;

function endOfQuote(line, from, powerShell) {
  const quote = line[from];
  let at = from + 1;
  while (at < line.length && line[at] !== quote) {
    quotedDocument.lastIndex = at;
    const document = quote === '"' && !powerShell && line[at] === '$' ? quotedDocument.exec(line) : null;
    // PowerShell protects a character with ` and takes \ as it is, so a folder may end in \".
    const protectedNext = quote === '"' && line[at] === (powerShell ? '`' : '\\');
    at += document ? document[0].length : protectedNext ? 2 : 1;
  }
  return at;
}

function quotedWord(value, quote, powerShell) {
  if (powerShell) return value.replace(/\\/g, '/');
  return (quote === '"' ? value.replace(/\\(["$`\\])/g, '$1') : value).replace(/\\(?=[\w.])/g, '/');
}

// Splits a command line into the commands it runs. Each has its words, the files it is redirected to, and the text
// that it gets as a here-document.
function readCommands(line, powerShell) {
  const commands = [];
  const waiting = [];
  let current;
  let word = null;
  let target = null;
  const start = () => { current = { words: [], writes: [], text: '', input: '' }; };
  const endWord = () => {
    if (word === null) return;
    if (target === 'write') current.writes.push(word);
    else if (target === 'here') waiting.push({ tag: word, command: current });
    else if (target === null) current.words.push(word);
    word = target = null;
  };
  const endCommand = () => {
    endWord();
    target = null;
    if (current.words.length || current.writes.length) commands.push(current);
    start();
  };
  start();
  for (let at = 0; at < line.length; at += 1) {
    const char = line[at];
    if (char === '\n') {
      endCommand();
      while (waiting.length) {
        const { tag, command } = waiting.shift();
        const rest = line.slice(at + 1);
        const end = rest.match(new RegExp('^[ \\t]*' + tag.replace(/[^\w]/g, '\\$&') + '[ \\t]*$', 'm'));
        const length = end ? end.index + end[0].length : rest.length;
        command.input += rest.slice(0, end ? end.index : length);
        at += length;
      }
    } else if (char === "'" || char === '"') {
      const end = endOfQuote(line, at, powerShell);
      word = (word ?? '') + quotedWord(line.slice(at + 1, end), char, powerShell);
      current.text += line.slice(at, end + 1);
      at = end;
    } else if (char === '\\' && powerShell) {
      word = (word ?? '') + '/';
      current.text += char;
    } else if (char === '\\' || (char === '`' && powerShell)) {
      // In front of a folder name \ is a Windows path; elsewhere it protects the next character.
      const next = line[at + 1] ?? '';
      if (char === '\\' && /[\w.]/.test(next)) word = (word ?? '') + '/';
      else {
        if (next !== '\n') word = (word ?? '') + next;
        at += 1;
      }
      current.text += next === '\n' ? ' ' : char;
    } else if (char === '#' && word === null) {
      while (at + 1 < line.length && line[at + 1] !== '\n') at += 1;
    } else if (char === '<' && line[at + 1] === '<' && line[at + 2] !== '<') {
      endWord();
      target = 'here';
      at += line[at + 2] === '-' ? 2 : 1;
    } else if (char === '>') {
      if (/^\d$/.test(word ?? '')) word = null;
      endWord();
      if (line[at + 1] === '>') at += 1;
      if (line[at + 1] === '|') at += 1;
      // 2>&1 joins two outputs and writes no file.
      if (line[at + 1] === '&') while (/[&\d-]/.test(line[at + 1] ?? '')) at += 1;
      else target = 'write';
    } else if (char === '&' && line[at + 1] === '>') {
      endWord();
    } else if (/[;|&()]/.test(char)) {
      endCommand();
    } else if (/\s/.test(char)) {
      endWord();
      current.text += char;
    } else {
      word = (word ?? '') + char;
      current.text += char;
    }
  }
  endCommand();
  return commands;
}

const programOf = (word = '') => word.split('/').at(-1).replace(/\.exe$/i, '').toLowerCase();

// Fills in the variables that this command line has set. A loop gives a variable several values, so one word may
// become several. An unknown variable stays as it is.
function expand(word, variables) {
  for (const { 0: whole, 1: braced, 2: bare, index } of word.matchAll(/\$(?:\{(\w+)\}|(\w+))/g)) {
    const values = variables.get(braced ?? bare);
    if (!values) continue;
    const endings = expand(word.slice(index + whole.length), variables);
    return values.flatMap((value) => endings.map((ending) => word.slice(0, index) + value + ending)).slice(0, 200);
  }
  return [word];
}

// Leaves out what stands in front of the program, and remembers the variables that are set there.
function withoutPrefix(words, variables) {
  let from = 0;
  for (; from < words.length; from += 1) {
    const [, name, value] = words[from].match(/^(\w+)=([\s\S]*)$/) ?? [];
    if (name) variables.set(name, expand(value, variables));
    else if (!prefixes.has(words[from])) break;
  }
  const rest = words.slice(from);
  if (rest[0] === 'for' && rest[2] === 'in') {
    variables.set(rest[1], rest.slice(3).flatMap((word) => expand(word, variables)).slice(0, 200));
    return [];
  }
  // PowerShell: $folder = "..."
  if (/^\$\w+$/.test(rest[0] ?? '') && rest[1] === '=') {
    variables.set(rest[0].slice(1), expand(rest[2] ?? '', variables));
    return rest.slice(2);
  }
  return rest.flatMap((word) => expand(word, variables));
}

// The values of an option. The pattern may catch a value that is joined to the option.
const valuesOf = (words, option) => words.flatMap((word, index) => {
  const found = word.match(option);
  return found ? [found[1] || words[index + 1]].filter(Boolean) : [];
});

// The command line that a program gets to run in another shell, or null.
function innerLine({ words: [first, ...rest], input }) {
  const program = programOf(first);
  if (program === 'eval') return { line: rest.join(' '), powerShell: false };
  const powerShell = powerShells.has(program);
  if (!powerShell && !shells.has(program)) return null;
  const at = rest.findIndex((word) => powerShell ? /^-c(?:ommand)?$/i.test(word) : /^-[a-z]*c$/.test(word));
  const line = at < 0 ? input : powerShell ? rest.slice(at + 1).join(' ') : rest[at + 1];
  return line ? { line, powerShell } : null;
}

module.exports = { expand, innerLine, plain, programOf, readCommands, resolve, valuesOf, withoutPrefix };
