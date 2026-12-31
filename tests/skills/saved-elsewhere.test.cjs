const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const { mkdir, readFile, symlink, writeFile } = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');
const { flowFilm, localFilm } = require('./helpers/film.cjs');
const { flowJournal, journalFilm, savedElsewhere } = require('./helpers/journals.cjs');
const { studioRepository } = require('./helpers/repository.cjs');

const noTools = ['ffmpeg', 'ffprobe'].some((binary) => spawnSync(binary, ['-version']).status !== 0)
  && 'FFmpeg and ffprobe are required for file checks';
const take = '/assets/forest/shots/s1-1/take.mp4';
const paths = (journal) => (journal.savedElsewhere ?? []).map((entry) => entry.path);

// A folder of the director, far from the studio and from the journals.
async function elsewhere(t) {
  return (await studioRepository(t, { git: false })).root;
}

// Another live process holds the journals for the whole test.
async function holdJournals(folder) {
  await mkdir(path.join(folder, '.writers'), { recursive: true });
  await writeFile(path.join(folder, '.writers', '1-' + process.pid + '-00000000-0000-4000-8000-000000000001'), '');
}

async function workingFiles(t) {
  const repository = await studioRepository(t);
  const journal = flowJournal();
  await repository.film(journal);
  const outside = await elsewhere(t);
  const save = (name, place, input = {}) => repository.run(['files', 'save'],
    { key: journal.key, name, kind: 'working_file', text: 'Blue nights', place, ...input });
  const read = async () => (await repository.run(['read', journal.key])).value;
  return { ...repository, key: journal.key, outside, save, read };
}

test('a working file saved to an asked place is remembered by its film', async (t) => {
  const { save, read, outside, key } = await workingFiles(t);
  const before = await read();
  const { value } = await save('style.md', outside);
  const file = path.join(outside, 'style.md');
  assert.deepEqual([value.file, value.place, value.remembered, value.key], [file, 'asked', true, key]);
  const after = await read();
  assert.deepEqual(paths(after), [file]);
  assert.equal(value.revision, after.revision);
  assert.equal(after.revision, before.revision + 1);
  assert.equal(after.history.length, before.history.length + 1);
  assert.ok(Date.parse(after.savedElsewhere[0].at));
});

test('a file in the film folder changes nothing in the journal', async (t) => {
  const { save, read } = await workingFiles(t);
  const before = await read();
  const { value } = await save('style.md');
  assert.equal(value.remembered, null);
  assert.ok(!('revision' in value));
  assert.deepEqual(await read(), before);
});

test('the real place of a file is remembered, not the link to it', async (t) => {
  const { save, read, outside, put, root } = await workingFiles(t);
  await put('out/real/any.md');
  await symlink(path.join(root, 'out', 'real'), path.join(outside, 'link'));
  await save('style.md', path.join(outside, 'link'));
  assert.deepEqual(paths(await read()), [path.join(root, 'out', 'real', 'style.md')]);
});

test('saving to the same place again only renews the time', async (t) => {
  const { save, read, outside, film } = await workingFiles(t);
  const file = path.join(outside, 'style.md');
  await film(flowJournal({ savedElsewhere: savedElsewhere(file) }));
  await save('style.md', outside);
  const { savedElsewhere: [entry, ...rest] } = await read();
  assert.deepEqual([entry.path, rest], [file, []]);
  assert.notEqual(entry.at, savedElsewhere(file)[0].at);
});

test('the file stays when the journal cannot be changed', async (t) => {
  const { save, read, outside, root, text } = await workingFiles(t);
  await holdJournals(path.join(root, 'AIMovieProgress'));
  const { code, value } = await save('style.md', outside);
  assert.deepEqual([code, value.remembered, 'revision' in value], [0, false, false]);
  assert.equal(await text(path.join(outside, 'style.md')), 'Blue nights');
  assert.deepEqual(paths(await read()), []);
});

test('an editing file and a download outside the film folder are remembered', async (t) => {
  const film = await flowFilm(t);
  const outside = await elsewhere(t);
  film.fake.timelines.set('forest', { fps: 24, format: { aspectRatio: '16:9', width: 160, height: 90 }, audioTracks: [],
    videoTracks: [{ id: 'v', clips: ['s1-1', 's2-1'].map((id, index) => ({ id, name: id, startTime: index * 2,
      sourceUrl: film.shot(id).video_takes[0].path, trimInSeconds: 0, trimOutSeconds: 2, width: 160, height: 90 })) }] });
  film.fake.respond('export_edl_api_export__project_id__edl_get', () => Buffer.from('TITLE: Forest\n'));
  film.fake.respond('export_xml_api_export__project_id__xml_get', () => Buffer.from('<xml/>'));
  const files = [];
  for (const [command, input, name] of [[['export', 'edl'], {}, 'film.edl'], [['export', 'xml'], {}, 'film.xml'],
    [['download'], { url: take }, 'take.mp4']]) {
    files.push(path.join(outside, name));
    const result = await film.ok(command, input, ['--out', files.at(-1)]);
    const journal = await film.read();
    assert.deepEqual([result.remembered, result.key, result.revision], [true, film.key, journal.revision], name);
    assert.deepEqual(paths(journal), files);
  }
  const inFolder = path.join(film.fake.progressDir, film.key, 'files');
  await mkdir(inFolder, { recursive: true });
  const kept = await film.ok(['download'], { url: take }, ['--out', path.join(inFolder, 'take.mp4')]);
  assert.equal(kept.remembered, null);
  assert.deepEqual(paths(await film.read()), files);
});

test('a render is remembered once it is written, and a failed copy is not', { skip: noTools }, async (t) => {
  const film = await flowFilm(t);
  const outside = await elsewhere(t);
  film.fake.timelines.set('forest', { fps: 24, format: { aspectRatio: '16:9', width: 160, height: 90 }, audioTracks: [],
    videoTracks: [{ id: 'v', clips: ['s1-1', 's2-1'].map((id, index) => ({ id, name: id, startTime: index * 2,
      sourceUrl: film.shot(id).video_takes[0].path, trimInSeconds: 0, trimOutSeconds: 2, width: 160, height: 90 })) }] });
  const video = path.join(film.fake.progressDir, 'fixture.mp4');
  execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=160x90:r=24', '-t', '4', '-pix_fmt', 'yuv420p', video]);
  const rendered = '/assets/forest/renders/film.mp4';
  film.fake.media.set(rendered, await readFile(video));
  film.fake.respond('render_timeline_api_timeline__project_id__render_post',
    () => ({ job_id: 'render-1', status: 'completed', video_url: rendered }));
  await film.fails('export.not_saved', ['export', 'draft'], {}, ['--out', path.join(outside, 'missing', 'draft.mp4')]);
  assert.deepEqual(paths(await film.read()), []);
  const files = [];
  for (const mode of ['draft', 'film']) {
    files.push(path.join(outside, mode + '.mp4'));
    const result = await film.ok(['export', mode], {}, ['--out', files.at(-1)]);
    const journal = await film.read();
    assert.deepEqual([result.remembered, result.key, result.revision], [true, film.key, journal.revision], mode);
    assert.deepEqual(paths(journal), files);
  }
  assert.ok(!('remembered' in await film.ok(['export', 'draft'])));
});

test('a download that no film can remember still succeeds and says so', async (t) => {
  const film = await flowFilm(t);
  const outside = await elsewhere(t);
  const get = (url, name) => film.ok(['download'], { url, project_id: undefined }, ['--out', path.join(outside, name)]);
  film.fake.media.set('/assets/generated/wolf.png', Buffer.from('wolf'));
  assert.equal((await get('/assets/generated/wolf.png', 'wolf.png')).remembered, false);
  await holdJournals(film.fake.progressDir);
  assert.equal((await get(take, 'take.mp4')).remembered, false);
  assert.equal(await readFile(path.join(outside, 'take.mp4'), 'utf8'), take);
  const unknown = await localFilm(t, { journal: null });
  unknown.fake.media.set('/assets/forest/frame.png', Buffer.from('frame'));
  assert.equal((await unknown.ok(['download'], { url: '/assets/forest/frame.png' },
    ['--out', path.join(outside, 'frame.png')])).remembered, false);
});

test('only the commands that save a file change the list, and a damaged list is refused', async (t) => {
  const film = await journalFilm(t);
  const changes = { savedElsewhere: savedElsewhere('/Users/test-user/a.png') };
  assert.deepEqual(await film.fails('save', { source: 'user', note: 'Saved', changes }, 'journal.field_protected'), { field: 'savedElsewhere' });
  const { run, film: put } = await studioRepository(t);
  const [entry] = savedElsewhere('/Users/test-user/a.png');
  for (const list of [{}, [{ path: entry.path }], [{ ...entry, path: 'a.png' }], [entry, entry]]) {
    const journal = flowJournal({ savedElsewhere: list });
    await put(journal);
    assert.equal((await run(['read', journal.key])).error?.code, 'journal.damaged', JSON.stringify(list));
  }
  const valid = flowJournal({ savedElsewhere: [entry] });
  await put(valid);
  assert.deepEqual((await run(['read', valid.key])).value.savedElsewhere, [entry]);
});
