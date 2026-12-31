const assert = require('node:assert/strict');
const { mkdir, symlink } = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');
const { ago, film, forest, material, mediaStudio, river, start } = require('./helpers/conversations.cjs');
const { savedElsewhere } = require('./helpers/journals.cjs');

// The conversation begins after every file of the test was made, so none of them counts as made by the agent.
const later = start(ago(-60));

async function rules(t, options) {
  const studio = await mediaStudio(t, options);
  const judge = (lines, files, { search = false, facts = '{}' } = {}) => studio.inHook(
    `((judge) => input.files.map((file) => ${search ? 'judge.search(file)' : 'judge.files([file])'}))(media.boundary(input.lines, ${facts}))`, { lines, files });
  // What each file gets: open, unchecked, or the code of the refusal.
  const answers = (...args) => judge(...args).map((one) => one === null ? 'open' : one.code ?? 'unchecked');
  return { ...studio, putOutside: studio.outside.put, judge, answers };
}

const stored = (studio, { projectId }) => path.join(studio.root, 'backend', 'assets', projectId, 'shots', 'frame.png');
const closed = 'media.outside_boundary';

test('the current film opens its own media and no other film', async (t) => {
  const studio = await rules(t);
  const saved = await studio.putOutside('exports/night.mp4');
  await studio.film({ ...forest, savedElsewhere: savedElsewhere(saved) });
  const files = [stored(studio, forest), await studio.put('AIMovieProgress/' + forest.key + '/files/still.png'), saved,
    stored(studio, river), await studio.put('AIMovieProgress/' + river.key + '/files/still.png')];
  assert.deepEqual(studio.answers([later, film({ key: forest.key })], files), ['open', 'open', 'open', closed, closed]);
  assert.deepEqual(studio.answers([later, film({ projectId: 'river' })], files), [closed, closed, closed, 'open', 'open']);
  assert.deepEqual(studio.answers([later], files), Array(5).fill(closed));
});

test('another film as a source opens as a whole or by one item, and stays when the film changes', async (t) => {
  const studio = await rules(t);
  const item = stored(studio, river);
  const other = await studio.put('backend/assets/river/shots/other.png');
  const lines = (target) => [later, film({ key: forest.key }), material(target)];
  assert.deepEqual(studio.answers(lines({ key: river.key }), [item, other, stored(studio, forest)]), ['open', 'open', 'open']);
  assert.deepEqual(studio.answers(lines({ path: item }), [item, other, stored(studio, forest)]), ['open', closed, 'open']);
  assert.deepEqual(studio.answers(lines({ path: path.dirname(item) }), [item, other]), ['open', 'open']);
  assert.deepEqual(studio.answers([later, material({ path: item }), film({ projectId: 'lake' })], [item]), ['open']);
});

test('a provided folder opens what lies inside it and nothing beside it', async (t) => {
  const studio = await rules(t);
  const inside = await studio.putOutside('music/deep/wind.wav');
  const beside = await studio.putOutside('music-old/wind.wav');
  const lines = [later, material({ path: path.join(studio.outside.root, 'music') })];
  assert.deepEqual(studio.answers(lines, [inside, beside]), ['open', closed]);
  assert.deepEqual(studio.answers([later, material({ path: beside })], [inside, beside]), [closed, 'open']);
});

test('a provided folder that only contains the studio does not open its films', async (t) => {
  const studio = await rules(t);
  const photo = await studio.putOutside('wolf.png');
  // Both studios of the test lie in one folder, as the studio lies in the home folder of the director.
  assert.deepEqual(studio.answers([later, material({ path: path.dirname(studio.root) }), material({ path: studio.root })],
    [stored(studio, forest), photo]), [closed, 'open']);
});

test('the studio\'s own files are open, also before they are committed, and ignored ones are not', async (t) => {
  const studio = await rules(t);
  const files = [await studio.put('docs/screenshot.png'), await studio.put('out/render.png'), await studio.put('backend/assets/generated/wolf.png')];
  assert.deepEqual(studio.answers([later], files), ['open', closed, closed]);
});

test('a file in a film folder that git would track is still media of the film', async (t) => {
  const studio = await rules(t, { ignored: ['/out/'] });
  assert.deepEqual(studio.answers([later], [stored(studio, forest)]), [closed]);
});

test('media made in this conversation is open, unless it lies in another film', async (t) => {
  const studio = await rules(t);
  const files = [await studio.putOutside('shot.png'), await studio.put('backend/assets/generated/wolf.png'),
    await studio.put('backend/assets/river/new.png')];
  assert.deepEqual(studio.answers([start()], files), ['open', 'open', closed]);
  assert.deepEqual(studio.answers([later], files), [closed, closed, closed]);
  assert.deepEqual(studio.answers([], files), [closed, closed, closed]);
});

test('without an answer from git a file in the repository is not checked, and outside it nothing changes', async (t) => {
  const studio = await rules(t);
  const files = [await studio.put('docs/screenshot.png'), await studio.putOutside('wolf.png'), stored(studio, forest)];
  assert.deepEqual(studio.answers([later], files, { facts: '{ findIgnored: () => null }' }), ['unchecked', closed, closed]);
});

test('a path is judged by the place it leads to, in any spelling', async (t) => {
  const studio = await rules(t);
  const wolf = await studio.putOutside('private/wolf.png');
  const music = await studio.putOutside('music/wind.wav');
  const link = path.join(path.dirname(music), 'innocent.txt');
  await symlink(wolf, link);
  const lines = [later, material({ path: path.dirname(music) })];
  assert.deepEqual(studio.answers(lines, [link, music]), [closed, 'open']);
  for (const form of [wolf, 'C:' + wolf, 'C:' + wolf.replaceAll('/', '\\'), '/c' + wolf, '/mnt/c' + wolf]) {
    assert.deepEqual(studio.answers(lines, [form]), [closed], form);
  }
  // Where upper and lower case name different files, the louder folder does not exist and opens nothing.
  const loud = [later, material({ path: path.dirname(music).toUpperCase() })];
  assert.deepEqual(studio.answers(loud, [music]), [process.platform === 'linux' ? closed : 'open']);
});

test('what does not exist, a folder, and a file that is no media are not refused', async (t) => {
  const studio = await rules(t);
  const files = [path.join(studio.outside.root, 'none.png'), studio.outside.root, await studio.putOutside('notes.md'),
    await studio.putOutside('model.safetensors')];
  assert.deepEqual(studio.answers([later], files), Array(4).fill('open'));
});

test('a search for media needs an open folder, or a part of the repository without films', async (t) => {
  const studio = await rules(t);
  const music = path.dirname(await studio.putOutside('music/wind.wav'));
  await studio.put('docs/screenshot.png');
  const outside = 'media.search_outside';
  const expected = [[music, 'open'], [studio.outside.root, outside], [path.join(studio.root, 'docs'), 'open'], [studio.root, outside],
    [path.join(studio.root, 'backend'), outside], [path.join(studio.root, 'backend/assets/forest'), 'open'],
    [path.join(studio.root, 'backend/assets/river'), outside], [path.join(studio.root, 'none'), 'open']];
  assert.deepEqual(studio.answers([later, film({ key: forest.key }), material({ path: music })], expected.map(([place]) => place),
    { search: true }), expected.map(([, answer]) => answer));
  const made = path.join(studio.outside.root, 'made');
  await mkdir(made);
  assert.deepEqual(studio.answers([start()], [made], { search: true }), ['open']);
  const [inStudio, elsewhere] = studio.judge([later], [studio.root, studio.outside.root], { search: true });
  assert.match(inStudio.reason, /git ls-files/);
  assert.doesNotMatch(elsewhere.reason, /git ls-files/);
});

test('a refusal says what is closed, what is open, and the ways on', async (t) => {
  const studio = await rules(t);
  const wolf = await studio.putOutside('wolf $one.png');
  const music = path.dirname(await studio.putOutside('music/wind.wav'));
  const lines = [later, film({ key: forest.key }), material({ path: music })];
  const [foreign, otherFilm] = studio.judge(lines, [wolf, stored(studio, river)]);
  assert.match(foreign.reason, /is not among the media open in this conversation/);
  assert.ok(foreign.reason.includes('Open now: the film "Night Forest" and "' + music + '"'), foreign.reason);
  assert.match(foreign.reason, /ask the director/);
  assert.ok(foreign.reason.includes('media.cjs material --path "' + wolf.replace('$', '\\$') + '" --words "..."'));
  assert.match(foreign.reason, /Do not open it another way/);
  assert.match(otherFilm.reason, /belongs to another film, "Quiet River"/);
  const [none, photo] = studio.judge([later], [stored(studio, river), wolf]);
  assert.match(none.reason, /belongs to the film "Quiet River", and no film is stated in this conversation/);
  assert.ok(none.reason.includes('media.cjs film --key ' + river.key));
  assert.match(photo.reason, /No film is stated in this conversation yet/);
});
