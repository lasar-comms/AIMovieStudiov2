const assert = require('node:assert/strict');
const { readFile, readdir } = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');
const { flowFilm, key, project } = require('./helpers/film.cjs');

const lookText = 'Soft backlight and muted blue shadows.';
const syncOperation = 'sync_approved_look_api_projects__project_id__approved_look_put';
const bindOperation = 'bind_approved_look_api_projects__project_id__approved_look_bind_post';

const approve = async (film, fields = {}) => film.writeOnline('approve-idea', { key, revision: (await film.read()).revision,
  description: 'A quiet forest', words: 'I approve this look', lookText, ...fields });
const saved = async (film) => (await film.read()).flow.idea.lookApproval;
const fail = (status) => () => { throw Object.assign(new Error('Refused'), { status }); };

test('an approved look is saved as pending before it is sent, and confirmed after the studio answers', async (t) => {
  const film = await flowFilm(t);
  const { revision } = await film.read();
  let atRequest;
  film.fake.respond(syncOperation, async ({ body }) => {
    const folder = path.join(film.fake.progressDir, key);
    const [file] = (await readdir(folder)).filter((name) => name.endsWith('.json'));
    atRequest = { body, look: JSON.parse(await readFile(path.join(folder, file), 'utf8')).flow.idea.lookApproval };
    return { approval_revision: body.approval_revision };
  });
  const result = await approve(film);
  assert.deepEqual(atRequest, {
    body: { approval_revision: revision + 1, look_text: lookText, project_created_at: project.created_at },
    look: { approvalRevision: revision + 1, lookText, syncStatus: 'pending' },
  });
  assert.deepEqual(await saved(film), { approvalRevision: revision + 1, lookText, syncStatus: 'confirmed' });
  assert.deepEqual(result.look, { approvalRevision: revision + 1, syncStatus: 'confirmed' });
  assert.equal(result.revision, (await film.read()).revision);
});

test('a failed or lost answer leaves the look pending, and a review repeats the same approval', async (t) => {
  const film = await flowFilm(t);
  film.fake.respond(syncOperation, fail(503));
  const result = await approve(film);
  assert.equal(result.look.syncStatus, 'pending');
  assert.equal(result.look.reason.status, 503);
  const { approvalRevision } = await saved(film);
  // The studio saved this approval, but its answer was lost.
  film.fake.looks.set(project.id, { revision: approvalRevision, text: lookText });
  film.fake.respond(syncOperation, undefined);
  const review = await film.ok(['review']);
  assert.deepEqual(review.look, { approvalRevision, syncStatus: 'confirmed' });
  assert.equal(review.revision, (await film.read()).revision);
  assert.equal((await saved(film)).syncStatus, 'confirmed');
  await film.ok(['review']);
  assert.equal(film.fake.count(syncOperation), 2, 'a confirmed look is not sent again');
});

test('a late answer does not confirm a newer approval', async (t) => {
  const film = await flowFilm(t);
  film.fake.respond(syncOperation, fail(503));
  await approve(film);
  film.fake.respond(syncOperation, async ({ body }) => {
    film.fake.respond(syncOperation, fail(503));
    await approve(film, { lookText: 'Hard noon light.' });
    return { approval_revision: body.approval_revision };
  });
  const { look } = await film.ok(['sync-look']);
  const newer = await saved(film);
  assert.deepEqual([newer.lookText, newer.syncStatus], ['Hard noon light.', 'pending']);
  assert.deepEqual(look, { approvalRevision: newer.approvalRevision, syncStatus: 'pending' });
});

test('the studio is not asked when no exact look was approved, and an earlier look stays', async (t) => {
  const film = await flowFilm(t);
  const idea = { description: 'A forest in blue light', words: 'Yes', lookText: undefined };
  assert.equal((await approve(film, idea)).look, null);
  assert.equal(await saved(film), undefined);
  assert.equal(film.fake.count(syncOperation), 0);
  assert.deepEqual(await film.ok(['sync-look']), { look: null });
  await approve(film);
  const look = await saved(film);
  assert.deepEqual((await approve(film, idea)).look, { approvalRevision: look.approvalRevision, syncStatus: 'confirmed' });
  assert.deepEqual(await saved(film), look);
});

test('an undated film is bound once, and its look keeps that identity', async (t) => {
  const film = await flowFilm(t, { journal: { createdAt: undefined,
    identityLink: { projectId: project.id, at: project.created_at, words: 'This film' } } });
  delete film.fake.projects.get(project.id).created_at;
  assert.equal((await approve(film)).look.syncStatus, 'confirmed');
  const { legacyInstanceId } = await saved(film);
  assert.equal(legacyInstanceId, film.fake.looks.get(project.id).instance);
  await approve(film, { lookText: 'Hard noon light.' });
  assert.equal(film.fake.count(bindOperation), 1);
  assert.equal(film.fake.looks.get(project.id).text, 'Hard noon light.');
  // A new folder with the same name is not the film that the director confirmed.
  film.fake.looks.set(project.id, { instance: 'another' });
  assert.equal((await approve(film)).look.reason.status, 409);
});

test('a look is changed only through the approved idea', async (t) => {
  const film = await flowFilm(t);
  const { useInstead } = await film.fails('operation.unclassified', ['call', 'sync_approved_look'], { body: { look_text: lookText } });
  assert.equal(useInstead, 'sync-look');
  assert.equal(film.fake.count(syncOperation), 0);
});
