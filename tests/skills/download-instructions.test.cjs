const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const skills = path.resolve(__dirname, '../../.agents/skills');
const read = (file) => readFileSync(path.join(skills, file), 'utf8');
const setup = read('aimovie-start/references/setup.md');
const guide = read('aimovie-guide/SKILL.md');
const flow = read('aimovie-guide/references/flow.md');
const cli = read('aimovie-cli/SKILL.md');
const says = (text, ...words) => assert.ok(text.split('\n').some((row) => words.every((word) => word.test(row))), words.join(' '));

test('nothing asks for regular progress reports', () => {
  const texts = readdirSync(skills, { recursive: true }).filter((file) => file.endsWith('.md') && !file.includes('runtime')).map(read);
  assert.ok(texts.length > 10);
  for (const text of texts) assert.doesNotMatch(text, /report progress|every minute|progress (?:at least|every)/i);
});

test('AC-01: one message at the start, with the next work in it', () => {
  says(setup, /once/, /how large/, /goes on by itself/, /same message/, /does not need the model/);
});

test('AC-02: waiting work is named, and only the director changes the model', () => {
  says(cli, /`model\.not_installed`/, /how much is left/, /other work/, /only the director/i, /unfinished (?:flow )?step/);
});

test('AC-03: when only waiting work remains, it is said once and the agent stops', () => {
  says(guide, /only work that waits for a download remains/i, /once/, /how much is left/, /ask to continue/, /stop/, /not look again/);
});

test('AC-05: there are four moments for a look, and silence otherwise', () => {
  says(setup, /only when/, /director asks/, /step is finished/, /needs the model/, /film is opened/);
  says(setup, /only the amount/i, /say nothing/i, /how much is left/);
  says(guide, /`files find`/, /`setup\.cjs download status`/, /finished/);
});

test('AC-06: a finish is told once and confirms nothing', () => {
  says(setup, /`finished`/, /once/, /waiting work/, /confirmed/, /first real result/);
});

test('AC-08: opening a film includes the state of the download', () => {
  const opening = guide.split('## Open a film')[1].split('\n## ')[0];
  says(opening, /`setup\.cjs download status`/, /one sentence/, /running/, /stopped/, /`news`/);
});

test('each next move and each question has its action, asked once per conversation', () => {
  for (const reason of ['stopped_by_director', 'damaged_twice', 'no_space', 'no_new_data']) says(setup, new RegExp('^\\| `ask`.*`' + reason + '`'));
  says(setup, /^\| `resume`/, /`files\[\]\.reason`/, /`download start`/, /other work/);
  says(setup, /^\| `nothing`/, /`news`/);
  says(setup, /once per conversation/, /`download resume`/, /`download give-up`/);
  says(setup, /`stopped`/, /`next`/);
});

test('the queue and the given-up downloads are described', () => {
  says(setup, /`waiting`/, /follows/, /by itself/);
  says(setup, /`givenUp`/, /director/, /`download resume`/);
});

test('the flow reference has the common sequences', () => {
  const row = (situation, ...commands) => {
    const found = flow.split('\n').find((line) => line.startsWith('| ' + situation));
    assert.ok(found, situation);
    let from = 0;
    for (const command of commands) {
      const at = found.indexOf('`' + command, from);
      assert.ok(at > 0, situation + ' ' + command);
      from = at;
    }
  };
  row('Starter model is missing', 'setup.cjs download list', 'setup.cjs consent', 'setup.cjs download start');
  row('Second starter model', 'setup.cjs download list', 'setup.cjs consent', 'setup.cjs download start');
  row('Download broke off', 'setup.cjs download status', 'setup.cjs download start', 'download resume', 'download give-up');
  row('The director wants the second model first', 'setup.cjs download stop', 'download give-up');
  row('The director returns to a given-up download', 'setup.cjs download status', 'download resume');
});
