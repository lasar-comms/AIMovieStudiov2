const assert = require('node:assert/strict');
const test = require('node:test');
const { hookInputs, hookInput } = require('./helpers/hook-inputs.cjs');

const kinds = {
  claude: ['start', 'resume', 'view', 'glob', 'grep', 'shell', 'tool', 'subagent'],
  codex: ['start', 'resume', 'view', 'shell', 'tool'],
};
// The field of tool_input that the media check reads for each kind of action.
const fields = { view: ['file_path', 'path'], subagent: ['file_path'], glob: ['pattern'], grep: ['pattern'], shell: ['command'], tool: ['path'] };

test('there is one sample for each agent and kind of action, and each says where it comes from', () => {
  const found = {};
  for (const { agent, kind, source } of hookInputs) {
    (found[agent] ??= []).push(kind);
    assert.ok(['recorded', 'documented'].includes(source), agent + ' ' + kind);
  }
  assert.deepEqual(found, kinds);
  assert.ok(hookInputs.filter(({ agent }) => agent === 'claude').every(({ source }) => source === 'recorded'));
});

test('every sample has the fields that the check reads', () => {
  for (const { agent, kind, input } of hookInputs) {
    const name = agent + ' ' + kind;
    assert.match(input.session_id, /^[0-9a-f-]{36}$/, name);
    assert.ok(input.cwd.startsWith('/'), name);
    if (['start', 'resume'].includes(kind)) {
      assert.equal(input.hook_event_name, 'SessionStart', name);
      assert.equal(input.source, kind === 'start' ? 'startup' : 'resume', name);
      continue;
    }
    assert.equal(input.hook_event_name, 'PreToolUse', name);
    assert.ok(input.tool_name, name);
    assert.ok(fields[kind].some((field) => typeof input.tool_input[field] === 'string'), name);
  }
});

test('in Claude Code a subagent and a resumed conversation keep the identifier of the conversation', () => {
  const start = hookInput('claude', 'start');
  assert.equal(hookInput('claude', 'resume').session_id, start.session_id);
  assert.equal(hookInput('claude', 'subagent').session_id, start.session_id);
  assert.ok(hookInput('claude', 'subagent').agent_id);
});

test('a sample can be changed for a test without touching the others', () => {
  const input = hookInput('claude', 'view', { cwd: '/elsewhere', tool_input: { file_path: '/elsewhere/a.png' } });
  assert.equal(input.cwd, '/elsewhere');
  input.tool_input.file_path = '/changed.png';
  assert.notEqual(hookInput('claude', 'view').tool_input.file_path, '/changed.png');
  assert.throws(() => hookInput('claude', 'unknown'), /unknown/);
});

test('no sample holds a personal path or a real identifier', () => {
  const text = JSON.stringify(hookInputs);
  for (const [, user] of text.matchAll(/\/(?:Users|home)\/([^/"]+)/g)) assert.equal(user, 'test-user');
  assert.doesNotMatch(text, /\/private\/|\/tmp\/|scratchpad/);
  for (const [id] of text.matchAll(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g)) assert.match(id, /^00000000-0000-4000-8000-/);
  for (const [, id] of text.matchAll(/"(?:toolu|call)_([^"]+)"/g)) assert.match(id, /^example\d+$/);
});
