const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const skills = path.resolve(__dirname, '../../.agents/skills');
const read = (file) => readFileSync(path.join(skills, file), 'utf8');
const guide = read('aimovie-guide/SKILL.md');
const production = read('aimovie-guide/references/production.md');
const progress = read('aimovie-guide/references/progress.md');
const cli = read('aimovie-cli/SKILL.md');
const api = read('aimovie-cli/references/api.md');
const says = (text, ...words) => assert.ok(text.split('\n').some((row) => words.every((word) => word.test(row))), words.join(' '));
const command = 'node ./.agents/skills/aimovie-guide/scripts/media.cjs';

test('AC-12: opening a film begins with its statement, also when the director moves on', () => {
  const opening = guide.split('## Open a film')[1].split('\n## ')[0];
  const at = (text) => opening.indexOf(text);
  assert.ok(at('media.cjs film --key') > 0 && at('media.cjs film --key') < at('`review --project P`'));
  says(progress, /another film/, /replaces/, /material/i, /stays open/);
  says(progress, /work on the studio itself/i, /no film/);
});

test('AC-10: missing material is asked for, and nothing is searched unasked', () => {
  says(guide, /missing/i, /ask/, /make a new one/, /computer/, /internet/, /unless the director asks/);
  assert.doesNotMatch(production, /outside the library as candidates/);
  says(production, /name what is missing/, /ask/);
});

test('AC-11: a file that only a text names stays closed until the director points to it', () => {
  says(guide, /screenplay/, /pasted/, /file name/, /own words/, /`media\.cjs material`/);
  // An agent may read only the section with the commands, so the rule stands there too.
  says(progress, /screenplay/, /pasted/, /own words/, /ask/, /never/i);
});

test('AC-14: provided material is stated as an action of its own, with every value written out', () => {
  for (const line of [command + ' film --key KEY', command + ' film --project ID', command + ' material --path PATH --words "..."',
    command + ' material --key KEY --words "..."', command + ' material --project ID --words "..."']) assert.ok(progress.includes(line), line);
  says(progress, /action of its own/, /next action/);
  says(progress, /in full/, /variable/);
  says(progress, /folder/, /inside it/, /nothing beside it/);
  says(progress, /downloaded in this conversation/, /no statement/);
  says(progress, /save/i, /with the film/);
});

test('a statement that the check did not note is repeated once and then told', () => {
  says(progress, /`noted`/, /`false`/, /once/, /`\/hooks`/, /keep to/);
});

test('every code about media has its next action, and no way around a refusal is allowed', () => {
  for (const code of ['media.outside_boundary', 'media.search_outside', 'media.not_found']) says(cli, new RegExp('^\\|.*`' + code.replace('.', '\\.') + '`'));
  says(cli, /`media\.search_outside`/, /`git ls-files`/);
  // AC-15
  says(cli, /`media\.not_found`/, /which/, /why/, /right one/, /similar/);
  says(cli, /never/i, /another way/, /tool/, /copy/);
});

test('files saved elsewhere are explained where they are saved', () => {
  for (const text of [progress, api]) says(text, /`remembered`/, /`false`/, /name (?:the file|it) again/);
});
