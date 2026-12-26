// Past sessions: files as Claude Code writes them, held in memory, and the counts that come out of them. Pure: the
// engine is only a folder to read. What /achievements scan does with the counts is in hooks.test.ts.

import type { EngineInterface, FsEntry } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { countPast, sessionFiles } from '../src/scan'

const ROOT = 'C:\\Users\\me\\.claude\\projects'
const MINUTE = 60 // seconds, as all times here
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
/** When the sessions here begin: a Tuesday, noon wherever this runs. */
const START = new Date(2026, 10, 3, 12).getTime()

// ---- rows -----------------------------------------------------------------------------------

let ids = 0
/** What every row has, `s` seconds from the start. */
const row = (s: number, more: object) => ({ uuid: `row-${++ids}`, timestamp: new Date(START + s * 1000).toISOString(), entrypoint: 'claude-desktop', cwd: 'D:\\repo', isSidechain: false, ...more })
type Row = ReturnType<typeof row>
const user = (s: number, content: unknown, more = {}) => row(s, { type: 'user', message: { role: 'user', content }, ...more })
const USAGE = { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 100, cache_creation_input_tokens: 0 } // 115 in all
/** One block of an answer, and why the answer ended. */
const answer = (s: number, stop_reason: string, block: object, { message, ...more }: { message?: object; [key: string]: unknown } = {}) =>
  row(s, { type: 'assistant', message: { id: `msg-${++ids}`, model: 'claude-haiku-5-5', role: 'assistant', stop_reason, usage: USAGE, content: [block], ...message }, ...more })
const says = (s: number, text = 'Done.', more = {}) => answer(s, 'end_turn', { type: 'text', text }, more)
/** A tool call and, a second later, what came of it: a result, or why there's none. */
function calls(s: number, name: string, input: object, result: object | string = {}, more = {}): Row[] {
  const id = `toolu_${++ids}`
  const block = { type: 'tool_result', tool_use_id: id, content: 'ok' }
  return [
    answer(s, 'tool_use', { type: 'tool_use', id, name, input }, more),
    typeof result === 'string' ? user(s + 1, [{ ...block, content: result, is_error: true }], { toolUseResult: 'Error', ...more }) : user(s + 1, [block], { toolUseResult: result, ...more }),
  ]
}
const queued = (s: number, prompt: unknown, more = {}) => row(s, { type: 'attachment', attachment: { type: 'queued_command', commandMode: 'prompt', prompt, ...more } })
const system = (s: number, subtype: string, more = {}) => row(s, { type: 'system', subtype, ...more })
const notice = (id: string) => `<task-notification>\n<task-id>${id}</task-id>\n<status>completed</status>\n</task-notification>`
const command = (name: string) => `<command-name>/${name}</command-name>\n<command-message>${name}</command-message>`
/** Rows of a subagent's own file. */
const byAgent = (agentId: string, rows: Row[]) => rows.map(r => ({ ...r, isSidechain: true, agentId }))

// ---- files ----------------------------------------------------------------------------------

type Files = Record<string, (object | string)[]>
const encoder = new TextEncoder()

/** A folder of sessions: each file by its path, as rows or as text that stands there. The later one in the list is the newer one. */
function disk(files: Files, { transcriptPath = `${ROOT}\\repo\\now.jsonl`, isBroken = (_: string): boolean => false } = {}) {
  const held = Object.entries(files).map(([path, rows], i) => ({ path: `${ROOT}/${path}`, at: i, bytes: encoder.encode(rows.map(r => (typeof r === 'string' ? r : JSON.stringify(r))).join('\n')) }))
  const reads: number[] = []
  const list = async (folder: string): Promise<FsEntry[]> => {
    const entries = new Map<string, FsEntry>()
    for (const { path, at, bytes } of held) {
      if (!path.startsWith(`${folder}/`)) continue
      const [name, ...rest] = path.slice(folder.length + 1).split('/')
      entries.set(name!, { name: name!, kind: rest.length ? 'dir' : 'file', size: rest.length ? 0 : bytes.length, mtimeMs: at, isLink: false } as FsEntry)
    }
    if (!entries.size) throw Error('ENOENT')
    return [...entries.values()]
  }
  const read = async (path: string, { offset, length }: { offset: number; length: number }) => {
    reads.push(length)
    if (isBroken(path)) throw Error('EACCES')
    return new TextDecoder().decode(held.find(f => f.path === path)!.bytes.slice(offset, offset + length))
  }
  return { $: { session: { info: async () => ({ transcriptPath }) }, fs: { list, read } } as unknown as EngineInterface, reads }
}

/** What the scan makes of these files, read `at` seconds after START. */
async function count(files: Files, at = 30 * DAY, on = disk(files)) {
  const { delta, base } = await countPast(on.$, (await sessionFiles(on.$)).files, START + at * 1000)
  return { ...delta, since: base.meta.installedAt }
}

// ---- tests ----------------------------------------------------------------------------------

test('a past session counts what it would have counted live', { timeoutMs: 30_000 }, async () => {
  const search = calls(50, 'mcp__docs__search', { q: 'x' })
  const { stats, sets, days, since } = await count({
    'repo/a.jsonl': [
      { type: 'mode', mode: 'normal', sessionId: 'a' },
      user(0, 'Could you please add a test?', { origin: { kind: 'human' }, permissionMode: 'auto' }),
      ...calls(10, 'Edit', { file_path: 'D:\\repo\\a.ts', old_string: 'a', new_string: 'bcd' }),
      ...calls(20, 'Bash', { command: 'git commit -qm "a test"' }, { stdout: '' }),
      ...calls(30, 'Bash', { command: 'npm test' }, 'Exit code 1\nboom'),
      ...calls(40, 'Bash', { command: 'rm -rf build' }, "The user doesn't want to proceed with this tool use. The tool use was rejected."),
      ...search, { ...search[1]!, uuid: 'its result, written down again' },
      says(60, "You're absolutely right.", { effort: 'max' }),
      system(61, 'stop_hook_summary'),
    ],
  })
  expect(stats).toEqual({
    sessions: 1, prompts: 1, 'prompts.polite': 1, 'prompts.questions': 1,
    tools: 4, 'tools.failed': 1, 'tools.refused': 1, 'tools.auto': 4, edits: 1, shell: 2, mcp: 1, 'git.commits': 1, 'commits.fast': 1,
    tokens: 6 * 115, 'tokens.output': 6 * 5, 'tokens.cached': 600, 'answers.haiku': 1, 'answers.right': 1, 'turns.max': 1,
  })
  expect(Object.keys(sets).sort()).toEqual(['languages', 'servers', 'surfaces'])
  expect(sets.languages).toEqual(['TypeScript'])
  expect(sets.surfaces).toEqual(['desktop'])
  expect(days).toEqual(['2026-11-03'])
  expect(since).toBe(START)
})

test('a request counts once, however many rows tell of it, and what Claude Code says in its place not at all', async () => {
  const same = (output_tokens: number) => ({ message: { id: 'msg-same', usage: { ...USAGE, output_tokens, cache_creation_input_tokens: undefined } } })
  const { stats } = await count({
    'repo/a.jsonl': [
      user(0, 'Begin'),
      answer(4, 'end_turn', { type: 'thinking', thinking: 'hm' }, same(1)),
      answer(5, 'end_turn', { type: 'text', text: 'Hi.' }, same(40)),
      user(50, 'Begin'),
      says(55, 'Hi.', { message: { usage: { output_tokens: 7 } } }),
      says(56),
      user(60, 'and now'),
      says(61, 'No response requested.', { message: { model: '<synthetic>' } }),
    ],
  })
  expect(stats).toEqual({ sessions: 1, prompts: 3, tokens: 150 + 7 + 115, 'tokens.output': 40 + 7 + 5, 'tokens.cached': 200, 'answers.haiku': 2 })
})

test('subagents count too, from files of their own, as part of the turn they work in', async () => {
  const team = Array.from({ length: 10 }, (_, i) => `a${i}`)
  const { stats, sets } = await count({
    'repo/a.jsonl': [
      user(0, 'Send ten'),
      ...team.flatMap((_, i) => calls(1 + i / 10, 'Agent', { subagent_type: 'Explore', prompt: 'look' }, { status: 'async_launched' })),
      ...calls(200, 'Read', { file_path: 'x' }),
      says(300),
      user(400, notice('a0'), { origin: { kind: 'task-notification' } }),
      says(410),
    ],
    ...Object.fromEntries(team.map(id => [
      `repo/a/subagents/${id === 'a9' ? 'workflows/w1/' : ''}agent-${id}.jsonl`,
      byAgent(id, [
        user(10, 'Look around, please. Why is that?'), ...calls(20, 'Read', { file_path: 'x' }), says(100, 'My mistake.'),
        // One gets another message once it's done.
        ...(id === 'a3' ? [user(120, 'Go on'), ...calls(130, 'Edit', { file_path: 'b.py' }), says(140)] : []),
      ]),
    ])),
    'repo/a/subagents/agent-a0.meta.json': ['{"agentType":"Explore"}'],
    'repo/a/subagents/model-calls/calls.jsonl': byAgent('a0', [user(10, 'Look'), ...calls(20, 'Read', { file_path: 'x' }), says(100)]), // not one of them
  })
  expect(stats).toEqual({
    sessions: 1, prompts: 1, tools: 22, reads: 11, edits: 1, agents: 10, 'agents.explore': 10, 'agents.background': 10, 'agents.swarm': 1, 'turns.delegated': 1,
    tokens: (13 + 20 + 2) * 115, 'tokens.output': 35 * 5, 'tokens.cached': 3500, 'answers.haiku': 2 + 11,
  })
  expect(sets.languages).toEqual(['Python'])
})

test('a forked session counts from where it went its own way', async () => {
  const first = [user(0, 'Start'), ...calls(1, 'Bash', { command: 'ls' }), says(10)]
  const { stats } = await count({
    'repo/a.jsonl': first,
    'repo/b.jsonl': [...first, user(2 * DAY, 'Hello, go on'), ...calls(2 * DAY + 10, 'Bash', { command: 'git commit -m x' }), says(2 * DAY + 20)],
    'other/c.jsonl': first, // nothing of its own
  })
  // Its commit came within two minutes, but not of a new session.
  expect(stats).toEqual({ sessions: 2, prompts: 2, tools: 2, shell: 2, 'shell.ls': 1, 'git.commits': 1, tokens: 4 * 115, 'tokens.output': 20, 'tokens.cached': 400, 'answers.haiku': 2 })
})

test('only what the person sent is a prompt', async () => {
  const NONE: Row[] = [
    user(1, 'Caveat: this is a note', { isMeta: true }),
    user(2, 'This session is being continued from a previous conversation', { isCompactSummary: true }),
    user(2, 'Only shown', { isVisibleInTranscriptOnly: true }),
    user(3, '<local-command-stdout>Set model to Haiku</local-command-stdout>'),
    user(4, '<bash-input>ls</bash-input>'),
    user(5, 'From another session', { origin: { kind: 'peer' } }),
    user(6, notice('b1'), { origin: { kind: 'task-notification' } }),
    user(7, notice('b2')),
    user(8, '<side-sessions-event>\nA session ended.\n</side-sessions-event>'),
    user(9, '<ci-monitor-event>\nCI failed.\n</ci-monitor-event>'),
    user(10, '<system-reminder>\nIt is late.\n</system-reminder>'),
    user(11, []),
    queued(12, notice('b3'), { commandMode: 'task-notification' }),
    queued(13, 'A note', { isMeta: true }),
    queued(13, 'From another session', { origin: { kind: 'peer' } }),
    system(14, 'local_command', { content: '<local-command-stdout>ok</local-command-stdout>', commandRun: { command: 'model', args: '' } }),
  ]
  expect((await count({ 'repo/a.jsonl': NONE })).stats).toEqual({ sessions: 1 })

  const { stats, sets } = await count({
    'repo/a.jsonl': [
      ...NONE,
      user(20, [{ type: 'text', text: '<system-reminder>\nIt is late.\n</system-reminder>\n' }, { type: 'text', text: 'ok' }]), // tiny once the note is off
      user(30, [{ type: 'image', source: {} }, { type: 'image', source: {} }]),
      user(40, 'From the train', { clientPlatform: 'ios' }),
      queued(50, [{ type: 'text', text: 'And one more thing' }], { origin: { kind: 'human' } }),
      user(60, command('help')),
      user(70, '<command-message>x</command-message>\n<command-name>/my-skill</command-name>'),
      system(80, 'local_command', { content: command('clear') }),
      user(90, '<create-pr-command>\nMake one.\n</create-pr-command>'), // a button they pressed
    ],
  })
  expect(stats).toEqual({ sessions: 1, prompts: 5, 'prompts.tiny': 1, images: 2, commands: 3, 'commands.help': 1, clears: 1 })
  expect(sets.surfaces).toEqual(['desktop', 'mobile'])
})

test('a turn lasts from what set it off to its last word, and ends the way it did', async () => {
  const turn = async (...rows: object[]) => (await count({ 'repo/a.jsonl': rows })).stats
  const T = { tokens: 115, 'tokens.output': 5, 'tokens.cached': 100, 'answers.haiku': 1 }
  const ONE = { sessions: 1, prompts: 1, ...T }
  // Quick, unless the hooks at its end took their time. A row that's older than the one before it was only written down late.
  expect(await turn(user(0, 'Quick'), says(2))).toEqual({ ...ONE, 'turns.fast': 1 })
  expect(await turn(user(0, 'Quick'), says(2), system(4, 'stop_hook_summary'))).toEqual(ONE)
  // Longer than half an hour, longer than two.
  expect(await turn(user(0, 'Slow'), says(31 * MINUTE))).toEqual({ ...ONE, 'turns.30min': 1 })
  expect(await turn(user(0, 'Slower'), says(3 * HOUR))).toEqual({ ...ONE, 'turns.30min': 1, 'turns.2h': 1 })
  // Between two turns nobody works. The second one starts with the notice, and tells that its command took long.
  const background = calls(1, 'Bash', { command: 'make' }, { stdout: '', backgroundTaskId: 'b1' })
  expect(await turn(user(0, 'Build it'), ...background, says(10), user(50 * MINUTE, notice('b1'), { origin: { kind: 'task-notification' } }), says(50 * MINUTE + 9))).toEqual({
    sessions: 1, prompts: 1, tools: 1, shell: 1, 'shell.make': 1, 'shell.background': 1, 'shell.slow': 1, tokens: 345, 'tokens.output': 15, 'tokens.cached': 300, 'answers.haiku': 2,
  })
  // The same notice while Claude is still at it belongs to the running turn, and so does a prompt sent then.
  expect((await turn(user(0, 'Build it'), ...background, queued(11 * MINUTE, notice('b1')), queued(12 * MINUTE, 'Hurry'), says(31 * MINUTE)))).toMatchObject({ prompts: 2, 'shell.slow': 1, 'turns.30min': 1, 'answers.haiku': 1 })
  // You stopped it; you said no to a call, which stops it as well; the API gave up; the limit was reached.
  const cut = [user(0, 'Begin'), says(2, 'So', { effort: 'max', message: { stop_reason: null } }), user(6, '[Request interrupted by user]')]
  expect(await turn(...cut)).toEqual({ ...ONE, interrupts: 1 })
  // Claude Code was closed in the middle of it, and opened again later.
  expect(await turn(cut[0]!, cut[1]!, user(3 * HOUR, 'And now the rest'), says(3 * HOUR + 9))).toEqual({ sessions: 1, prompts: 2, tokens: 230, 'tokens.output': 10, 'tokens.cached': 200, 'answers.haiku': 2 })
  // What comes after a stop is a turn of its own, whoever set it off.
  expect(await turn(...cut, user(20, notice('b1'), { origin: { kind: 'task-notification' } }), says(29))).toEqual({ sessions: 1, prompts: 1, interrupts: 1, tokens: 230, 'tokens.output': 10, 'tokens.cached': 200, 'answers.haiku': 2 })
  expect(await turn(user(0, 'Begin'), ...calls(1, 'Edit', {}, "The user doesn't want to take this action right now."), user(3, '[Request interrupted by user for tool use]'))).toEqual(ONE)
  const error = { isApiErrorMessage: true, message: { model: '<synthetic>', stop_reason: 'stop_sequence' } }
  expect(await turn(user(0, 'Begin'), says(5, 'API Error', error))).toEqual({ sessions: 1, prompts: 1, 'turns.failed': 1 })
  expect(await turn(user(0, 'Begin'), says(5, 'You hit your limit', { ...error, apiError: 'usage_limit_reached' }))).toEqual({ sessions: 1, prompts: 1, 'turns.failed': 1, 'limits.hit': 1 })
  // The hundredth turn of one conversation.
  expect(await turn(...Array.from({ length: 100 }, (_, i) => [user(100 * i, 'Begin'), says(100 * i + 9)]).flat())).toMatchObject({ prompts: 100, 'sessions.long': 1 })
})

test('a compaction, which is written down ahead of time, moves nothing', async () => {
  const { stats } = await count({
    'repo/a.jsonl': [
      user(0, 'Begin'), ...calls(1, 'Read', { file_path: 'x' }),
      system(9 * HOUR, 'compact_boundary', { compactMetadata: { trigger: 'auto' } }),
      user(15, 'This session is being continued', { isCompactSummary: true }),
      ...calls(20, 'Read', { file_path: 'y' }), says(30),
      user(2 * HOUR, 'Begin'), says(2 * HOUR + 10),
    ],
    'repo/a/subagents/agent-a1.jsonl': byAgent('a1', [user(2, 'Look'), ...calls(HOUR, 'Read', { file_path: 'z' }), system(HOUR + 2, 'stop_hook_summary')]),
  })
  // And what it left behind is stamped before the rows above it.
  expect((await count({ 'repo/a.jsonl': [user(9 * HOUR, 'Begin'), says(9 * HOUR + 10), user(20, 'This session is being continued', { isCompactSummary: true }), says(9 * HOUR + 20)] })).stats).toEqual({
    sessions: 1, prompts: 1, tokens: 230, 'tokens.output': 10, 'tokens.cached': 200, 'answers.haiku': 2,
  })
  // The first request is gone from the turn's bill, as it is live.
  expect(stats).toEqual({ sessions: 1, prompts: 2, compactions: 1, tools: 3, reads: 3, tokens: 460, 'tokens.output': 20, 'tokens.cached': 400, 'answers.haiku': 3 })
})

test('a turn that is still going on is left to the session it runs in', async () => {
  const done = [user(0, 'First'), ...calls(1, 'Read', { file_path: 'x' }), says(10)]
  const going = [user(100, 'Second'), ...calls(101, 'Read', { file_path: 'y' }), ...calls(110, 'Read', { file_path: 'z' })]
  const file = { 'repo/a.jsonl': [...done, ...going], 'repo/a/subagents/agent-a1.jsonl': byAgent('a1', [user(102, 'Look'), ...calls(103, 'Read', { file_path: 'w' })]) }
  const { stats } = await count({ 'repo/a.jsonl': done }, HOUR)
  expect(stats).toMatchObject({ prompts: 1, reads: 1 })
  expect((await count(file, HOUR)).stats).toEqual(stats)
  // Stopped, so it's over.
  expect((await count({ 'repo/a.jsonl': [...file['repo/a.jsonl'], user(120, '[Request interrupted by user]')] }, HOUR)).stats).toMatchObject({ prompts: 2, reads: 3 })
  // A day later nobody is at it any more.
  expect((await count(file, 2 * DAY)).stats).toMatchObject({ prompts: 2, reads: 4, 'answers.haiku': 3 })
  // Nothing from after the scan began counts, whole turns included.
  expect((await count({ 'repo/a.jsonl': [...done, user(HOUR, 'Third'), says(HOUR + 5)] }, HOUR)).stats).toEqual(stats)
  // Nor does what came after the last turn, as long as the session may be open: it saves that with its next one.
  const after = {
    'repo/a.jsonl': [...done, system(20, 'local_command', { content: command('help') }), system(9 * HOUR, 'compact_boundary'), user(30, command('cost'))],
    'repo/a/subagents/agent-a1.jsonl': byAgent('a1', [user(2, 'Look'), ...calls(40, 'Read', { file_path: 'w' })]),
  }
  expect((await count(after, HOUR)).stats).toEqual(stats)
  expect((await count(after, 2 * DAY)).stats).toEqual({ ...stats, commands: 2, 'commands.help': 1, compactions: 1, tools: 2, reads: 2, tokens: 345, 'tokens.output': 15, 'tokens.cached': 300, 'answers.haiku': 2 })
  // A session with nothing but its first turn, still running.
  expect((await count({ 'repo/a.jsonl': going }, HOUR)).stats).toEqual({})
})

test('what this version does not know is skipped, and the rest counts', async () => {
  const good = [user(0, 'Begin'), ...calls(1, 'Read', { file_path: 'x' }), says(10)]
  const { stats } = await count({ 'repo/a.jsonl': good })
  const junk = [
    '', 'null', '42', '"type":"user"', '{"type":"user","message":', '{"type":"user"}', '{"type":"user","timestamp":"yesterday","message":{"content":"hi"}}',
    row(2, { type: 'user' }), row(2, { type: 'assistant' }), user(2, 42), user(2, [null]), user(2, { type: 'user' }), row(2, { type: 'attachment', attachment: { type: 'queued_command' } }),
    row(2, { type: 'attachment', attachment: { type: 'hook_success', about: { type: 'user' } } }), row(2, { type: 'hologram', about: { type: 'user' } }), system(2, 'local_command'),
    user(2, [{ type: 'tool_result', tool_use_id: 'nobody asked', content: 'ok' }]), answer(2, 'tool_use', { type: 'tool_use', id: 'never answered', name: 'Read' }, { message: { usage: undefined } }),
    row(2, { type: 'user', isSidechain: true, message: { content: 'What an old version noted of a subagent' } }),
  ]
  expect((await count({ 'repo/a.jsonl': [...junk, ...good, ...junk], 'repo/a/subagents/agent-x.jsonl': [user(2, [null]), '{"type":"assistant"', user(2, 42)] })).stats).toEqual(stats)
  expect((await count({ 'repo/a.jsonl': good, 'repo/b.jsonl': [row(2, { type: 'hologram', about: { type: 'user' } })] })).stats).toEqual(stats)
  // A subagent's rows count in the order they stand in, whatever time they say.
  const [call, result] = calls(5, 'Read', { file_path: 'y' }) as [Row, Row]
  expect((await count({ 'repo/a.jsonl': good, 'repo/a/subagents/agent-x.jsonl': byAgent('x', [user(2, 'Look'), { ...user(3, 'and'), timestamp: 'soon' }, call, { ...result, timestamp: user(4, '').timestamp }]) })).stats).toMatchObject({ reads: 2 })
  // One file that can't be read, a session's or a subagent's, takes nothing from the others.
  const files = { 'repo/a.jsonl': good, 'repo/b.jsonl': [user(0, 'Mine')], 'repo/a/subagents/agent-b.jsonl': byAgent('b', [user(2, 'Look')]) }
  expect((await count(files, 30 * DAY, disk(files, { isBroken: path => /b\.jsonl$/.test(path) }))).stats).toEqual(stats)
})

test('a file is read in pieces, wherever they cut it', async () => {
  const MB = 1 << 20
  const text = 'żółć€🏆 '.repeat(700) // letters of two, three and four bytes
  const rows = Array.from({ length: 200 }, (_, i) => user(i * 10, `${i}${text}`))
  const files = { 'repo/a.jsonl': [...rows, user(5000, '€'.repeat(MB)), user(5010, 'ok')] } // one row alone is longer than two pieces
  const on = disk(files)
  const { stats } = await count(files, 30 * DAY, on)
  expect(stats).toEqual({ sessions: 1, prompts: 202, 'prompts.emoji': 200, 'prompts.long': 1, 'prompts.tiny': 1 })
  expect(on.reads.length).toBeGreaterThan(5)
  expect(Math.max(...on.reads)).toBeLessThanOrEqual(4 * MB) // the most the engine gives at once
})

test('days count wherever they lie, by the local clock', async () => {
  const at = (day: number, hour: number) => (new Date(2026, 10, day, hour).getTime() - START) / 1000
  const session = (s: number) => [user(s, 'Begin'), says(s + 5)]
  const { days, stats, sets } = await count({ 'b/new.jsonl': session(at(8, 3)), 'a/old.jsonl': [...session(at(6, 23)), ...session(at(7, 0.01))] })
  expect(days.sort()).toEqual(['2026-11-06', '2026-11-07', '2026-11-08'])
  expect(stats).toMatchObject({ sessions: 2, 'prompts.night': 1, 'prompts.midnight': 1 })
  expect(sets.nights).toEqual(['2026-11-08'])
})

test('the files: every project’s sessions, the oldest first, and only where Claude Code keeps them', async () => {
  const files: Files = { 'repo/2.jsonl': ['x'], 'other/1.jsonl': ['x', 'y'], 'repo/2/subagents/agent-a.jsonl': ['x'], 'repo/memory/MEMORY.md': ['x'], 'repo/notes.txt': ['x'], 'loose.jsonl': ['x'], 'repo/3.jsonl': ['x'] }
  const found = await sessionFiles(disk(files).$)
  expect(found.folder).toBe(ROOT)
  expect(found.files).toEqual([{ path: `${ROOT}/repo/2.jsonl`, size: 1, mtimeMs: 0 }, { path: `${ROOT}/other/1.jsonl`, size: 3, mtimeMs: 1 }, { path: `${ROOT}/repo/3.jsonl`, size: 1, mtimeMs: 6 }])
  // This session leaves none here, or they lie somewhere else.
  for (const transcriptPath of ['', 'now.jsonl', 'C:\\Users\\me\\Desktop\\now.jsonl', '/home/me/projects.jsonl']) expect(await sessionFiles(disk(files, { transcriptPath }).$)).toEqual({ folder: '', files: [] })
  expect((await sessionFiles(disk(files, { transcriptPath: '/home/me/.claude/projects/-repo/now.jsonl' }).$)).folder).toBe('/home/me/.claude/projects')
  expect((await sessionFiles(disk({}).$)).files).toEqual([])
})
