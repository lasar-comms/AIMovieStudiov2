// What Claude Code and Codex send to a hook on stdin. "recorded" was written down by a probe hook, "documented" comes
// from the published schemas and source code. Paths and identifiers are invented, and fields about the model are left out.
// How the samples were made: docs/features/aimovie-thrifty-agent/hook-inputs.md
const cwd = '/Users/test-user/studio';
const image = cwd + '/shots/lamp.png';
const session = '00000000-0000-4000-8000-000000000001';

const claude = (rest) => ({
  session_id: session,
  transcript_path: '/Users/test-user/.claude/projects/studio/' + session + '.jsonl',
  cwd, ...rest,
});
const claudeTool = (number, tool_name, tool_input, rest) => claude({
  prompt_id: '00000000-0000-4000-8000-000000000002', permission_mode: 'default', ...rest,
  hook_event_name: 'PreToolUse', tool_name, tool_input, tool_use_id: 'toolu_example' + number,
});
const codex = (rest) => ({
  session_id: '00000000-0000-4000-8000-000000000003', transcript_path: null, cwd, model: 'example-model', permission_mode: 'default', ...rest,
});
const codexTool = (number, tool_name, tool_input) => codex({
  turn_id: '00000000-0000-4000-8000-000000000004',
  hook_event_name: 'PreToolUse', tool_name, tool_input, tool_use_id: 'call_example' + number,
});

const recorded = (kind, input) => ({ agent: 'claude', kind, source: 'recorded', input });
const documented = (kind, input) => ({ agent: 'codex', kind, source: 'documented', input });

const hookInputs = [
  recorded('start', claude({ hook_event_name: 'SessionStart', source: 'startup' })),
  recorded('resume', claude({ hook_event_name: 'SessionStart', source: 'resume' })),
  recorded('view', claudeTool(1, 'Read', { file_path: image })),
  recorded('glob', claudeTool(2, 'Glob', { pattern: 'shots/*.png' })),
  recorded('grep', claudeTool(3, 'Grep', { pattern: 'studio', glob: '*.md', output_mode: 'files_with_matches' })),
  recorded('shell', claudeTool(4, 'Bash', { command: 'ls shots', description: 'List files in shots directory' })),
  recorded('tool', claudeTool(5, 'mcp__demo__image_size', { path: image }, { mcp_server: { name: 'demo', source: 'dynamic' } })),
  recorded('subagent', claudeTool(6, 'Read', { file_path: image }, { agent_id: 'example-agent', agent_type: 'general-purpose' })),
  documented('start', codex({ hook_event_name: 'SessionStart', source: 'startup' })),
  documented('resume', codex({ hook_event_name: 'SessionStart', source: 'resume' })),
  documented('view', codexTool(1, 'view_image', { path: image })),
  documented('shell', codexTool(2, 'Bash', { command: 'ls shots' })),
  documented('tool', codexTool(3, 'mcp__demo__image_size', { path: image })),
];

// A copy of one sample, with some of its fields replaced.
function hookInput(agent, kind, changes = {}) {
  const sample = hookInputs.find((one) => one.agent === agent && one.kind === kind);
  if (!sample) throw Error('No sample for ' + agent + ' ' + kind);
  return structuredClone({ ...sample.input, ...changes });
}

module.exports = { hookInputs, hookInput };
