const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');
const { film, forest, hookStudio, material, noteName, river, words } = require('./helpers/conversations.cjs');

const outside = 'media.outside_boundary';
const search = 'media.search_outside';
const media = 'node ./.agents/skills/aimovie-guide/scripts/media.cjs';
const studio = 'node ./.agents/skills/aimovie-cli/scripts/studio.cjs';
const progress = 'node ./.agents/skills/aimovie-guide/scripts/progress.cjs';

// A photo and a folder that nobody named, a music folder of the director, and the film Night Forest.
async function commands(t) {
  const env = await hookStudio(t);
  const photo = await env.outside.put('Pictures/wolf.png');
  const music = path.dirname(await env.outside.put('music/wind.wav'));
  await env.put('docs/screen.png');
  await env.known(film({ key: forest.key }), material({ path: music }));
  const run = (check, line, { agent = 'claude', shell = 'Bash', ...changes } = {}) =>
    check(agent, 'shell', { command: line }, { tool_name: shell, ...changes });
  return { ...env, photo, music, pictures: path.dirname(photo),
    frame: path.join(env.root, 'backend/assets/forest/shots/frame.png'),
    foreign: path.join(env.root, 'backend/assets/river/shots/frame.png'),
    refused: (code, line, options) => run((...args) => env.refuses(code, ...args), line, options),
    passed: (line, options) => run(env.passes, line, options),
    notes: async (agent) => (await readFile(path.join(env.notes, noteName(env.session(agent))), 'utf8')).trim().split('\n')
      .map((row) => JSON.parse(row)) };
}

test('copying, viewing, changing, and reading properties count as opening, for both agents', async (t) => {
  const { refused, passed, photo, pictures, frame, foreign, music } = await commands(t);
  for (const line of [`cp ${photo} AIMovieProgress/`, `open "${photo}"`, `ffprobe -v error ${photo}`, `sips -g pixelWidth ${photo}`,
    `ffmpeg -loop 1 -i ${photo} -t 2 new.mp4`, `base64 < ${photo}`, `cat <${photo} | wc -c`, `curl -F "file=@${photo};type=image/png" https://example.test`,
    `convert ${frame} ${photo} new.png`, `cp ${foreign} x.png`, `dd if=${photo} of=x.png`, `cp -r ${pictures} AIMovieProgress/`,
    `git add ${photo}`, `curl -s http://localhost:8001/assets/river/shots/frame.png -o x.png`]) await refused(outside, line);
  await refused(outside, `cp ${photo} x.png`, { agent: 'codex' });
  for (const line of [`cp ${frame} still.png`, `ffprobe ${music}/wind.wav`, `cp docs/screen.png x.png`, `ffmpeg -i ${frame} ${pictures}/none.png`,
    `curl -s http://localhost:8001/assets/forest/shots/frame.png -o x.png`]) await passed(line);
});

test('a path is found after cd, in a variable of the same line, in a loop, and in an inner shell', async (t) => {
  const { refused, passed, photo, pictures, music } = await commands(t);
  for (const line of [`cd ${pictures} && cp wolf.png /x/`, `DIR=${pictures}; cp "$DIR/wolf.png" x.png`,
    `for f in ${pictures}/*.png; do cp "$f" x/; done`, `bash -c "cp ${photo} x.png"`, `echo "$(base64 ${photo})"`,
    `python3 -c "from PIL import Image; Image.open('${photo}')"`, `node - <<'END'\nrequire('fs').readFileSync("${photo}")\nEND`]) {
    await refused(outside, line);
  }
  await passed(`cd ${music} && cp wind.wav x.wav`);
  // The value was set in an earlier action, so nobody can say which file this is.
  await passed('cp "$PHOTO" x.png');
});

test('a pattern in code is a search only where the code looks for files', async (t) => {
  const { refused, passed, pictures } = await commands(t);
  await refused(outside, `python3 -c "import glob; print(glob.glob('${pictures}/*.png'))"`);
  await refused(search, `python3 - <<'END'\nfrom glob import glob\nglob("${pictures}/**/*.png")\nEND`);
  await passed(`python3 - <<'END'\ntext = "find . -name '*.png'"\nother = '**/*.png'\nEND`);
  await passed(`node -e "const line = '**/*.png'; console.log(line)"`);
});

test('PowerShell is read in its own way', async (t) => {
  const { refused, passed, photo, pictures, music } = await commands(t);
  const shell = { shell: 'PowerShell' };
  const windows = 'C:' + photo.replaceAll('/', '\\');
  for (const line of [`Copy-Item "${windows}" x.png`, `$p = "${pictures}"; Copy-Item "$p/wolf.png" x.png`, `(Get-Item '${photo}').Length`]) {
    await refused(outside, line, shell);
  }
  for (const line of [`Get-ChildItem -Path "${pictures}" -Recurse -Filter *.png`, `gci ${pictures} -Recurse -Include *.jpg,*.png`,
    `Get-ChildItem ${pictures} -Recurse | Where-Object { $_.Extension -eq ".png" }`]) await refused(search, line, shell);
  for (const line of [`Get-ChildItem "${pictures}"`, `Get-ChildItem ${music} -Filter *.wav`, `Get-ChildItem ${pictures} -Recurse -Filter *.md`]) {
    await passed(line, shell);
  }
});

test('a search for media by type needs an open folder', async (t) => {
  const { refused, passed, pictures, music, root } = await commands(t);
  for (const line of [`find ${pictures} -name "*.png"`, `find ~ -type f \\( -iname "*.jpg" -o -iname "*.png" \\)`, `find . -name '*.png'`,
    `find ${pictures} -regex '.*\\.png'`, `rg --files -g '*.png' ${pictures}`, `fd -e png . ${pictures}`, `fd '\\.png$' ${pictures}`,
    `mdfind "kind:image"`, `mdfind -onlyin ${pictures} 'kMDItemContentTypeTree == "public.image"'`, `locate "*.png"`,
    `find ${pictures} -type f | grep -iE '\\.(png|jpe?g)$'`, `ls ${pictures} | grep png`, `ls -R ${pictures} | grep '\\.png'`,
    `grep -rl --include='*.png' x ${pictures}`, `ls ${pictures}/**/*.png`, `cd ${pictures} && find . -name "*.mp4"`, `tree -P '*.png' ${pictures}`]) {
    await refused(search, line);
  }
  assert.match(await refused(search, 'find . -name "*.png"'), /git ls-files/);
  for (const line of [`find ${music} -name "*.wav"`, 'find docs -name "*.png"', `find ${root}/backend/assets/forest -name "*.png"`,
    "git ls-files '*.png'", `find . -name "forest*"`, `find ${pictures} -name "*.md"`, `find ${pictures} -type f`, `find ${pictures} -not -name "*.png"`,
    `rg --files -g '!*.png' ${pictures}`, `rg lamp ${pictures}`, `find . -name "*.cjs" | grep png-tools.cjs notes.md`]) await passed(line);
});

test('a pattern in one folder is judged by the files that it matches now', async (t) => {
  const { refused, passed, pictures, music, root } = await commands(t);
  await refused(outside, `cp ${pictures}/*.png x/`);
  await refused(outside, `ls ${pictures}/w*.png`);
  await refused(outside, `cp ${root}/backend/assets/*/shots/*.png x/`);
  for (const line of [`cp ${pictures}/*.jpg x/`, `cp ${music}/*.wav x/`, 'cp docs/*.png x/', `cat ${pictures}/*.md`]) await passed(line);
});

test('harmless commands go ahead', async (t) => {
  const { passed, pictures, photo } = await commands(t);
  const inPictures = { cwd: pictures };
  for (const line of ['git commit -m "add wolf.png"', `git commit -m "${photo}"`, 'echo wolf.png', `echo "${photo}"`, `ls ${pictures}`,
    `ls -la ${photo}`, 'npm test', '', `mkdir -p ${pictures}/new`, `gh pr create --body "${photo}"`].filter(Boolean)) await passed(line, inPictures);
});

test('the input of the skill tools is judged, but not the words of the director', async (t) => {
  const { refused, passed, photo, put } = await commands(t);
  const upload = (file, more = {}) => JSON.stringify({ project_id: 'forest', form: { file }, ...more });
  for (const line of [`${studio} call upload_image --json '${upload(photo)}'`, `${studio} call upload_image --json='${upload(photo)}'`,
    `${studio} call upload_image --input - <<'END'\n${upload(photo)}\nEND`,
    `${studio} download --json '{"url":"/assets/river/shots/frame.png"}' --out x.png`,
    `${progress} files save <<'END'\n{"key":"${forest.key}","name":"w.png","kind":"working_file","source":"${photo}","words":"Yes"}\nEND`,
    `echo '{"source":"${photo}"}' | ${progress} files save`]) await refused(outside, line);
  await put('out/input.json', upload(photo));
  await refused(outside, `${studio} call upload_image --input out/input.json`);
  await refused(outside, `${progress} files save < out/input.json`);
  for (const line of [`${studio} call upload_image --json '${upload('/assets/forest/shots/frame.png', { words: photo })}'`,
    `${progress} consent <<'END'\n{"words":"${photo}"}\nEND`, `${studio} call list_shots --json 'broken'`,
    `${studio} call update_shot --input none.json`]) await passed(line);
});

test('a path written with codes in JSON is still found', async (t) => {
  const { refused, outside: elsewhere } = await commands(t);
  const file = await elsewhere.put('Pictures/лис.png');
  const coded = JSON.stringify({ file }).replace(/[^\x20-\x7e]/g, (letter) => '\\u' + letter.charCodeAt(0).toString(16).padStart(4, '0'));
  await refused(outside, `${studio} call upload_image --json '${coded}'`);
});

test('a statement is noted and counts from the next action on', async (t) => {
  const { passed, refused, photo, notes, state } = await commands(t);
  for (const agent of ['claude', 'codex']) {
    await passed(`${media} material --path "${photo}" --words "${words}"`, { agent });
    assert.deepEqual((({ type, path: file, words: said }) => [type, file, said])((await notes(agent)).at(-1)), ['material', photo, words]);
    await passed(`cp ${photo} x.png`, { agent });
  }
  const reply = await state('material', '--path', photo, '--words', words);
  assert.equal(reply.value.noted, true);
  await passed(`${media} film --key ${river.key}`);
  await passed('cp backend/assets/river/shots/frame.png x.png');
  await refused(outside, 'cp backend/assets/forest/shots/frame.png x.png');
});

test('a statement and the use of its file in one line are refused, and nothing is noted', async (t) => {
  const { refused, passed, photo, notes } = await commands(t);
  const before = await notes('claude');
  await refused(outside, `${media} material --path ${photo} --words "Take it" && cp ${photo} x.png`);
  // An unclear statement is left to the command itself.
  await passed(`${media} material --path ${photo}`);
  await passed(`echo ${media} film --key ${river.key}`);
  assert.deepEqual(await notes('claude'), before);
});

test('a statement in the home folder and in PowerShell is understood', async (t) => {
  const { passed, notes, known } = await commands(t);
  await known();
  await passed(`${media} material --path ~/AIMovieTestNone --words 'My folder'`);
  await passed(`${media.replaceAll('/', '\\')} film --key ${forest.key}`, { shell: 'PowerShell' });
  const [, folder, stated] = await notes('claude');
  assert.equal(folder.path, path.join(require('node:os').homedir(), 'AIMovieTestNone'));
  assert.ok(!existsSync(folder.path));
  assert.equal(stated.key, forest.key);
});
