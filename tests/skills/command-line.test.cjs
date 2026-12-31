const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { tmpdir } = require('node:os');
const path = require('node:path');
const test = require('node:test');

const file = path.resolve(__dirname, '../../.agents/hooks/command-line.cjs');
const { expand, innerLine, plain, programOf, readCommands, resolve, valuesOf, withoutPrefix } = require(file);

const words = (line, powerShell = false) => readCommands(line, powerShell).map((command) => command.words);

test('loading the module does nothing by itself, from any folder', () => {
  const run = spawnSync(process.execPath, ['-e', 'require(' + JSON.stringify(file) + ')'], { cwd: tmpdir(), input: '{}', encoding: 'utf8' });
  assert.deepEqual([run.status, run.stdout, run.stderr], [0, '', '']);
});

test('one folder has one spelling on Windows, in Git Bash, WSL, on macOS, and on Linux', () => {
  for (const film of ['C:\\film', 'c:/film', '/c/film', '/mnt/c/film', '/cygdrive/c/film', '/film']) assert.equal(plain(film), '/film', film);
  assert.equal(plain('/Users/test-user/film'), '/Users/test-user/film');
  assert.equal(plain('/home/test-user/film'), '/home/test-user/film');
  assert.equal(plain('C:'), '/');
  assert.equal(resolve('C:\\studio\\shots', '..\\lamp.png'), '/studio/lamp.png');
  assert.equal(resolve('/studio', '/mnt/d/lamp.png'), '/lamp.png');
});

test('quotes, escapes, and comments keep a word together', () => {
  assert.deepEqual(words('cp "my lamp.png" \'the wolf.png\' a\\ b.png # not this'), [['cp', 'my lamp.png', 'the wolf.png', 'a b.png']]);
  assert.deepEqual(words('open C:\\film\\lamp.png'), [['open', 'C:/film/lamp.png']]);
});

test('a line is split into its commands, with the files they are redirected to', () => {
  const [first, second, third] = readCommands('cat a.txt > b.txt 2>&1 && ls | wc -l');
  assert.deepEqual([first.words, first.writes], [['cat', 'a.txt'], ['b.txt']]);
  assert.deepEqual([second.words, third.words], [['ls'], ['wc', '-l']]);
});

test('a here-document is the input of its command and not a command', () => {
  const [first, second, ...rest] = readCommands("node - <<'END'\nrm lamp.png\nEND\nls");
  assert.deepEqual(first.words, ['node', '-']);
  assert.match(first.input, /rm lamp\.png/);
  assert.deepEqual([second.words, rest], [['ls'], []]);
});

test('variables and loops give every value that a word can have', () => {
  const variables = new Map();
  assert.deepEqual(withoutPrefix(['DIR=/film', 'sudo', 'ls', '$DIR/a.png'], variables), ['ls', '/film/a.png']);
  assert.deepEqual(withoutPrefix(['for', 'n', 'in', 'a', 'b'], variables), []);
  assert.deepEqual(expand('${DIR}/$n.png', variables), ['/film/a.png', '/film/b.png']);
  assert.deepEqual(expand('$UNKNOWN/a.png', variables), ['$UNKNOWN/a.png']);
});

test('inner shells give their own line', () => {
  const inner = (line, powerShell) => innerLine(readCommands(line, powerShell)[0]);
  assert.deepEqual(inner('bash -lc "ls shots"'), { line: 'ls shots', powerShell: false });
  assert.deepEqual(inner('eval ls shots'), { line: 'ls shots', powerShell: false });
  assert.deepEqual(inner('pwsh -Command "Get-Item a.png"'), { line: 'Get-Item a.png', powerShell: true });
  assert.equal(inner('ls shots'), null);
});

test('PowerShell keeps \\ as it is and sets variables in its own way', () => {
  assert.deepEqual(words('Copy-Item "C:\\film\\" D:\\out', true), [['Copy-Item', 'C:/film/', 'D:/out']]);
  const variables = new Map();
  withoutPrefix(words('$dir = "C:\\film"', true)[0], variables);
  assert.deepEqual(expand('$dir/a.png', variables), ['C:/film/a.png']);
});

test('a program is named without its folder and ending, and options give their values', () => {
  assert.equal(programOf('/usr/bin/FFmpeg.exe'), 'ffmpeg');
  assert.deepEqual(valuesOf(['--output=a.png', '--output', 'b.png'], /^--output(?:=|$)(.*)$/), ['a.png', 'b.png']);
});
