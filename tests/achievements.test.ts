// Every achievement: scenarios that must unlock it, each on a fresh game, and near misses that
// must not. Pure: the tracker and the game, no engine.

import { describe, expect, test } from 'claude-code/testing'

import { BY_ID, CATALOG, points, rank } from '../src/catalog'
import { empty, Game, markDays, merge, read, restart, TOAST_MS } from '../src/profile'
import * as track from '../src/track'
import { onTool, scratch } from '../src/track'
import { cardOf, progressOf, scanText, shareText, statsOf, summaryText, toastText, widgetText } from '../src/ui'

type ToolIn = Parameters<typeof onTool>[1]
type ToolOut = Parameters<typeof onTool>[2]
type PromptIn = Parameters<typeof track.onPrompt>[1]
type TurnIn = Parameters<typeof track.onTurn>[1]
type Usage = Parameters<typeof track.onUsage>[1]
type Run = (g: Game) => void

const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const WARSAW = -60 // what getTimezoneOffset gives in Warsaw in winter
/** A time on the clock in Warsaw, in winter. */
const warsaw = (year: number, month: number, day: number, hour = 12, minute = 0) => Date.UTC(year, month - 1, day, hour - 1, minute)
const NOON = warsaw(2026, 12, 22) // a Tuesday

const OK: ToolOut = { result: {} }
// How a call can end other than well: a hook refused it, it failed, you said no, you stopped it (in two wordings) or
// Claude before its turn came, and a rule blocked it.
const NO = "The user doesn't want to proceed with this tool use. The tool use was rejected (eg. if it was a file edit, the new_string was NOT written to the file). STOP what you are doing and wait for the user to tell you how to proceed."
const failed = (result: string): ToolOut => ({ isError: true, result: `Error: ${result}` })
const DENIED: ToolOut = { deny: 'refused by a hook' }
const FAILED = failed('Exit code 1\nit broke')
const REFUSED = failed(NO)
const STOPPED = [failed('Exit code 137\n[Request interrupted by user for tool use]'), failed(`${NO} Correction to the text above: this call was stopped while running, not refused before it ran.`)]
const UNRUN = failed("The user doesn't want to take this action right now. STOP what you are doing and wait for the user to tell you how to proceed.")
const BLOCKED = failed('Permission to use Bash with command rm -rf x has been denied.')
const USAGE = { input_tokens: 10, output_tokens: 20, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, model: 'claude-haiku-5-5' }

/** Counts, then checks, `n` times: what a hook does per event. */
const step = (g: Game, count: () => void, n = 1) => {
  for (let i = 0; i < n; i++) {
    count()
    g.check()
  }
}
const cycle = <T>(items: readonly T[], n: number, f: (x: T) => void) => {
  for (let i = 0; i < n; i++) f(items[i % items.length]!)
}
const list = <T>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i))

const add = (g: Game, stat: string) => step(g, () => g.add(stat))
const tool = (g: Game, e: ToolIn, r: ToolOut = OK, n = 1, now = NOON) => step(g, () => onTool(g, e, r, now, WARSAW), n)
const bash = (g: Game, command: string, r: ToolOut = OK, n = 1, now = NOON) => tool(g, { tool: 'Bash', command }, r, n, now)
const git = (g: Game, gitOperation: object, n = 1, now = NOON) => tool(g, { tool: 'Bash', command: 'git' }, { result: { gitOperation } }, n, now)
const edit = (g: Game, file_path: string, r: ToolOut = OK, more: Partial<ToolIn> = {}) => tool(g, { tool: 'Edit', file_path, ...more }, r)
const write = (g: Game, file_path: string, content: string, result: object = { type: 'create' }) => tool(g, { tool: 'Write', file_path, content }, { result })
const prompt = (g: Game, text = 'fix the build', more: Partial<PromptIn> = {}, n = 1, now = NOON, offset = WARSAW) =>
  step(g, () => track.onPrompt(g, { text, origin: { kind: 'composer' }, ...more }, now, offset), n)
const phone = (g: Game) => prompt(g, 'from the couch', { origin: { kind: 'bridge' } })
const at = (g: Game, now: number, offset = WARSAW) => prompt(g, 'fix the build', {}, 1, now, offset)
const turn = (g: Game, more: Partial<TurnIn> = {}, n = 1, now = NOON) =>
  step(g, () => track.onTurn(g, { reason: 'answer', durationMs: 8000, answer: 'Done.', usage: USAGE, ...more }, now), n)
const tokens = (n: number) => ({ ...USAGE, input_tokens: n, output_tokens: 0 })
const usage = (g: Game, u: Usage, turns = 1, now = NOON) => step(g, () => track.onUsage(g, u, turns, now, WARSAW))
const command = (g: Game, kind = 'composer', name = 'model') => step(g, () => track.onCommand(g, { command: name, origin: { kind } }))
const stop = (g: Game, now = NOON) => step(g, () => track.onInterrupt(g, { reason: 'stop', source: 'user' }, now))
const clear = (g: Game, now = NOON) => step(g, () => track.onClear(g, now))
const remark = (g: Game, text: string) => step(g, () => track.onRemark(g, text))
const resume = (g: Game, source = 'resume') => step(g, () => track.onSessionStart(g, { source }))

type Case = { yes: Run[]; no: Run[] }
/** What unlocks at the `n`th time: each of `runs` counts once, not twice, and none of `misses` counts at all. */
const nth = (n: number, stat: string, runs: Run[], misses: Run[] = []): Case => {
  const from = (start: number, run: Run): Run => g => {
    g.base.stats[stat] = start
    run(g)
  }
  return { yes: runs.map(run => from(n - 1, run)), no: [...runs.map(run => from(n - 2, run)), ...misses.map(run => from(n - 1, run))] }
}
const each = <T>(items: readonly T[], f: (g: Game, x: T) => void): Run[] => items.map(x => g => f(g, x))
const run = (commands: readonly string[], r?: ToolOut) => each(commands, (g, c) => bash(g, c, r))
const pwsh = (commands: readonly string[], r?: ToolOut) => each(commands, (g, command) => tool(g, { tool: 'PowerShell', command }, r))
const say = (...texts: string[]) => each(texts, (g, text) => prompt(g, text))
/** With `best` as the best streak up to yesterday, a prompt today. */
const streak = (best: number): Run => g => {
  g.base = { ...g.base, days: { last: '2026-12-21', streak: best, best } }
  at(g, NOON)
}
/** With these unlocked already. */
const own = (g: Game, ids: readonly string[]) => void (g.base = { ...g.base, unlocked: Object.fromEntries(ids.map(id => [id, 1])) })

/** Nine unlocks, never more than two in one turn. */
function nine(g: Game): void {
  add(g, 'sessions') // Achievement Unlocked
  prompt(g) // First Contact
  prompt(g)
  bash(g, 'date') // It's Alive!, Hello, Terminal
  prompt(g)
  edit(g, 'notes.txt') // Pair Programmer
  command(g) // Command Performance
  prompt(g)
  resume(g) // Welcome Back
  step(g, () => track.onCompact(g, {})) // Spring Cleaning
  prompt(g)
  usage(g, { context: { percent: 95 } }) // Packed Like Sardines
  expect(g.stat('unlocked')).toBe(9)
}

const STATUS = ['git status', 'git status -sb', 'cd app && git status', 'git -C D:/repo status', 'git --no-pager status', 'git -c color.ui=always status', 'ls; git status --porcelain', '(git status)', '"C:/Program Files/Git/bin/git.exe" status']
const NOT_STATUS = ['git stash', 'echo git status', 'git log', 'git statusline', '# git status', 'git commit -m "x; git status"', "cat <<'EOF'\ngit status\nEOF"]
// As Claude writes them: quiet, so git prints nothing for Claude Code to read a commit or a push off.
const COMMIT: ToolIn[] = [
  ...[
    'git commit -q -m "Fix the build"', 'cd app && git add -A && git commit -qm "x" && git log --oneline -1', "git commit -q -F - <<'EOF'\nTitle\n\nBody\nEOF\ngit status --short",
    'git -C "D:/my repo" -c user.name="A B" -c core.autocrlf=false commit -q -m x', 'GIT_AUTHOR_NAME="A B" GIT_EDITOR=true git commit -q', 'git init -q; git add .; git commit -qm init',
    `git commit -m "$(cat <<'EOF'\nIt's "done"; git push\n\nCo-Authored-By: x\nEOF\n)"`, 'git commit -m "say \\"hi; there\\""',
  ].map(command => ({ tool: 'Bash', command })),
  { tool: 'PowerShell', command: "git -C $repo add a.ts; git -C $repo commit -q -m @'\nTitle\n'@" },
]
const NOT_COMMIT = ['git commit --amend --no-edit -q', 'git commit -q --amend -m x', 'git commit --dry-run', 'git commit-graph write', 'git log --grep commit', 'echo git commit', 'git show commit', "cat > a.sh <<'EOF'\ngit commit -m x\nEOF"]
const PUSH: ToolIn[] = [
  ...[
    'git push -q origin main', 'git commit -qm x && git push -q -u origin fix/a 2>&1 | tail -3', 'GIT_TERMINAL_PROMPT=0 git push -q', 'for i in 1 2 3; do git push -q && break; done', 'if git push -q; then echo ok; fi',
  ].map(command => ({ tool: 'Bash', command })),
  { tool: 'PowerShell', command: 'git fetch; if ($?) { git push -q }' }, { tool: 'PowerShell', command: '$out = git push -q' },
]
const NOT_PUSH = ['git stash push -m x', 'git push --dry-run origin main', 'echo git push', 'git log origin/push', `git commit -m "$(cat <<'EOF'\ngit push\nEOF\n)"`]
const SEARCH: ToolIn[] = [
  { tool: 'Grep' }, { tool: 'Glob' }, { tool: 'Bash', command: 'rg TODO' }, { tool: 'Bash', command: 'grep -rn foo src' },
  { tool: 'Bash', command: 'find . -name "*.ts"' }, { tool: 'Bash', command: 'git grep foo' }, { tool: 'Bash', command: 'cd src && fd main' },
  { tool: 'PowerShell', command: 'Select-String -Path *.ts -Pattern foo' },
]
const NOT_SEARCH: ToolIn[] = [{ tool: 'Bash', command: 'echo grep' }, { tool: 'Bash', command: 'findstr foo' }, { tool: 'Bash', command: 'ripgrep-all x' }]
const EDITS: ToolIn[] = [{ tool: 'Edit', file_path: 'a.ts' }, { tool: 'Write', file_path: 'b.md' }, { tool: 'MultiEdit', file_path: 'c.py' }, { tool: 'NotebookEdit', notebook_path: 'd.ipynb' }]
const TESTS = [
  'npm test', 'npm t', 'npm run test', 'npm run test:unit -- --run', 'npm --prefix web test', 'pnpm -r test', 'yarn test', 'yarn jest', 'bun test', 'npx jest src', 'npx vitest run', 'vitest run', 'node --test', 'node --import tsx --test tests/',
  'deno test', 'pytest -q', 'python -m pytest', 'python3 -m unittest discover', 'py -3 -m pytest', 'uv run pytest', 'poetry run pytest -x', 'coverage run -m pytest', 'tox', 'go test ./...', 'cargo test', 'cargo nextest run', 'dotnet test',
  'mvn -q test', './gradlew clean test', './mvnw verify', 'mix test', 'swift test', 'flutter test', 'bundle exec rspec', 'bundle exec rake test', 'bin/rails test', 'php artisan test', 'python manage.py test', 'vendor/bin/phpunit', 'composer test',
  'make test', 'make -C lib check', 'ctest --output-on-failure', 'bats tests', 'npx playwright test', 'npx cypress run', 'cd web && CI=1 npm test -- --watch=false', '"C:/x y/claude.exe" plugin test D:/repo', './node_modules/.bin/jest',
  'npx turbo run test', 'npx nx test app', 'ng test', 'zig build test', 'just test', 'xcodebuild test -scheme App', 'forge test', 'npm test 2>&1 | tail -5',
]
const NOT_TESTS = [
  'npm run build', 'npx jest --version', 'pytest --help', 'pytest --collect-only', 'echo npm test', 'test -f a.txt', 'git commit -m "npm test"', 'cat tests/a.test.ts', 'npm install jest', 'npm install --save-dev @testing-library/react', 'npm i test',
  'yarn add pytest', 'go build ./...', 'ls tests', 'npm run latest', 'go run test.go', 'docker run test', 'cargo new test', 'dotnet new test', 'pip install pytest',
]
const CONFLICT = '<<<<<<< HEAD\nconst a = 1\n=======\nconst a = 2\n>>>>>>> main\n'
const LONG_REGEX = String.raw`^(?:\s*)(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_]\w*)`.padEnd(501, '|x')
/** Edits a file whose diff says these lines went out and came in, near `line`. */
const patch = (g: Game, file: string, out: number, came: number, line = 1) =>
  edit(g, file, { result: { structuredPatch: [{ newStart: line, newLines: came, lines: [...list(out, () => '-x'), ...list(came, () => '+y')] }] } })
/** Saves, as the end of a turn does. */
const keep = (g: Game) => {
  const snap = g.snapshot()
  g.commit(merge(g.base, snap), snap, g.version + 1, 0)
}
const TEN = ['a.ts', 'b.py', 'c.rs', 'd.go', 'e.java', 'f.rb', 'g.php', 'h.sql', 'i.css', 'j.sh']
const TEN_MORE = ['k.js', 'l.kt', 'm.swift', 'n.c', 'o.cpp', 'p.cs', 'q.scala', 'r.dart', 's.lua', 't.ex']
/** Something every `minutes`, for this long, from `from` on. */
const busy = (g: Game, ms: number, minutes = 20, from = NOON) => {
  for (let t = 0; t < ms; t += minutes * MINUTE) tool(g, { tool: 'Read' }, OK, 1, from + t)
  tool(g, { tool: 'Read' }, OK, 1, from + ms)
}
const TODOS = (n: number, status: string) => list(n, () => ({ content: 'x', status }))
const agent = (g: Game, more: Partial<ToolIn> = {}, result: object = {}, n = 1) => tool(g, { tool: 'Agent', ...more }, { result }, n)
const start = (g: Game, id: string) => step(g, () => track.onAgent(g, { agent_id: id }))
const PLUGINS = list(10, i => ({ name: `p${i}`, scope: 'user', state: 'enabled' }))
const OPEN = CATALOG.filter(a => !a.secret).map(a => a.id)
const SECRET = CATALOG.filter(a => a.secret).map(a => a.id)
/** Open ones that a first prompt and a first command leave alone, the shelf's own aside. */
const OTHERS = CATALOG.filter(a => !a.secret && !/Shelf/.test(a.category) && !['first-contact', 'its-alive', 'hello-terminal'].includes(a.id)).map(a => a.id)
/** Owning `n` that aren't secret, a first prompt later. The shelf's own come first, so none of them joins in on the way. */
const shelf = (n: number, id: string): Run => g => {
  const first = ['shiny-things', 'high-score', 'hat-trick', 'collector', 'halfway-there', 'achievement-hunter'].filter(x => x !== id)
  own(g, [...first, ...OPEN.filter(x => !first.includes(x) && x !== id && x !== 'first-contact')].slice(0, n - 1))
  prompt(g)
  expect(g.stat('unlocked.open') - (g.isUnlocked(id) ? 1 : 0)).toBe(n)
}

const CASES: Record<string, Case> = {
  // ---- 👋 Welcome Aboard
  'achievement-unlocked': nth(1, 'sessions', [g => step(g, () => track.onSession(g, { cwd: 'D:/repo', surface: 'terminal' }))]),
  'first-contact': nth(
    1,
    'prompts',
    [g => prompt(g), phone, g => prompt(g, 'from the app', { origin: { kind: 'sdk' } }), g => prompt(g, '<event> tags, how do they work?')],
    [
      g => prompt(g, '/help', { command: { name: 'help' } }),
      g => prompt(g, 'hook text', { isMeta: true }),
      ...each(['task-notification', 'peer', 'scheduled-trigger'], (g, kind) => prompt(g, 'not typed', { origin: { kind } })),
      ...each(['side-sessions-event', 'ci-monitor-event', 'cross-session-message from="a"'], (g, tag) => prompt(g, `<${tag}>\nNot typed either.`, { origin: { kind: 'sdk' } })), // the desktop app's own
    ],
  ),
  'its-alive': nth(1, 'tools', [OK, FAILED, ...STOPPED].map(r => g => tool(g, { tool: 'Read' }, r)), [...[DENIED, REFUSED, UNRUN].map((r): Run => g => tool(g, { tool: 'Read' }, r)), g => tool(g, { tool: 'Read', tool_use_id: 'toolu_plugin_1' })]), // a mod's own call
  'pair-programmer': nth(1, 'edits', each(EDITS, (g, e) => tool(g, e)), [...[FAILED, REFUSED].map((r): Run => g => edit(g, 'a.ts', r)), g => edit(g, 'a.ts', { result: { staged: true } })]),
  commitment: nth(
    1,
    'git.commits',
    [g => git(g, { commit: { kind: 'committed' } }), g => git(g, { commit: { kind: 'cherry-picked' } }), ...each(COMMIT, (g, e) => tool(g, e)), g => bash(g, 'git commit -m x', { result: { gitOperation: { commit: { kind: 'committed' } } } })],
    [g => git(g, { commit: { kind: 'amended' } }), g => bash(g, 'git commit -m x', FAILED), ...run(NOT_COMMIT)],
  ),
  'ship-it': nth(1, 'git.pushes', [g => git(g, { push: { branch: 'main' } }), ...each(PUSH, (g, e) => tool(g, e))], [g => bash(g, 'git push', FAILED), ...run(NOT_PUSH), ...pwsh(["git commit -q -m @'\nIt's in; git push\n'@"])]),
  'command-performance': nth(1, 'commands', [g => command(g)], [g => command(g, 'scheduled-trigger')]),
  'welcome-back': nth(1, 'resumes', [resume], each(['startup', 'clear', 'compact', 'fork'], resume)),
  'dear-claude': nth(
    1,
    'edits.claudemd',
    each(['CLAUDE.md', 'D:\\repo\\CLAUDE.md', 'pkg/claude.local.md', '/home/me/.claude/CLAUDE.md'], (g, f) => edit(g, f)),
    [...each(['docs/CLAUDE.md.bak', 'MYCLAUDE.md', 'claude-notes.md'], (g, f: string) => edit(g, f)), g => edit(g, 'CLAUDE.md', FAILED)],
  ),
  'trophy-room': nth(1, 'trophies', [g => add(g, 'trophies')]),
  'read-the-manual': nth(1, 'commands.help', [g => command(g, 'composer', 'help')], [g => command(g), g => command(g, 'scheduled-trigger', 'help')]),

  // ---- 💬 Talk to Me (tests/words.test.ts has what counts in each language)
  'getting-chatty': { yes: [g => prompt(g, 'x', {}, 100)], no: [g => (prompt(g, 'x', {}, 99), prompt(g, 'x', { isMeta: true }))] },
  'regular-customer': nth(500, 'prompts', [g => prompt(g)]),
  'prompt-engineer': nth(2500, 'prompts', [g => prompt(g)]),
  'the-claude-whisperer': nth(10_000, 'prompts', [g => prompt(g)]),
  'pen-pals-for-life': nth(50_000, 'prompts', [g => prompt(g)]),
  'please-and-thank-you': nth(250, 'prompts.polite', say('please', 'thanks', 'thanks, now the tests please'), say('pleased to meet you')),
  'gratitude-journal': nth(500, 'prompts.thanks', say('Thanks!', 'thanks thanks thanks'), say('please')),
  'good-bot': nth(25, 'prompts.praise', say('good bot'), say('robot')),
  'no-need-to-apologize': nth(10, 'prompts.sorry', say('sorry, my bad'), say('no excuses')),
  'person-of-few-words': nth(50, 'prompts.tiny', say('k'), say('okay')),
  novelist: nth(1, 'prompts.long', say('x'.repeat(20_001)), say('x'.repeat(20_000))),
  'stack-trace-sommelier': nth(25, 'prompts.traces', say('oops\n    at a.js:1:2\n    at b.js:3:4'), say('oops')),
  'toddler-mode': nth(100, 'prompts.why', say('why? why?'), say('because')),
  'and-then-what': nth(100, 'prompts.continue', say('go on'), say('continue on error should be set in the workflow, so that it deploys')),
  'its-still-broken': nth(25, 'prompts.broken', say("still doesn't work, same error"), say('it works')),
  'never-mind-figured-it-out': nth(10, 'prompts.nevermind', say('nvm'), say('nvm use 22')),
  'inquiring-mind': nth(1000, 'prompts.questions', say('is it? is it?'), say('is it? it is.')),
  'emoji-fluent': nth(50, 'prompts.emoji', say('🚀🚀'), say(':rocket:')),
  'picture-this': nth(10, 'images', [g => prompt(g, 'look', { attachments: [{ type: 'image' }] })], [g => prompt(g, 'read this', { attachments: [{ type: 'document' }, { type: 'audio' }] })]),
  'show-dont-tell': { yes: [g => prompt(g, 'look', { attachments: list(4, () => ({ type: 'image' })) }, 25)], no: [g => prompt(g, 'look', { attachments: list(3, () => ({ type: 'image' })) }, 33)] },
  ultrathink: nth(1, 'prompts.ultrathink', say('ultrathink it'), say('think')),
  'indoor-voice-please': nth(1, 'prompts.caps', say('WHY DOES IT NEVER EVER WORK'), say('WHY DOES IT NEVER EVER WORK, claude')),
  'small-talk': {
    yes: say('hi', 'Hello, Claude!'),
    no: [...say('hi, fix the build'), g => (prompt(g), prompt(g, 'hi')), ...each(['resume', 'fork'], (g, source) => (resume(g, source), prompt(g, 'hi')))],
  },
  'the-answer': nth(1, 'prompts.42', say('42'), say('42 it is')),
  'magic-word': nth(1, 'prompts.sudo', say('sudo fix it'), say('use sudo')),
  'existential-crisis': nth(1, 'prompts.conscious', say('are you conscious?'), say('are you there?')),

  // ---- 🔥 Token Furnace
  kindling: {
    yes: [
      g => turn(g, { usage: tokens(1e7) }),
      g => turn(g, { usage: { ...USAGE, input_tokens: 2, output_tokens: 1000, cache_read_input_tokens: 9_900_000, cache_creation_input_tokens: 98_998 } }),
      g => turn(g, { agentId: 'a1', usage: tokens(1e7) }), // subagents burn tokens too
    ],
    no: [g => turn(g, { usage: tokens(1e7 - 1) })],
  },
  ...Object.fromEntries(
    ([['token-furnace', 1e8], ['blast-furnace', 1e9], ['small-sun', 1e10], ['heat-death-of-the-universe', 1e11]] as const).map(([id, n]) => {
      const from = (start: number): Run => g => {
        g.base.stats.tokens = start
        turn(g, { usage: tokens(1000) })
      }
      return [id, { yes: [from(n - 1000)], no: [from(n - 1001)] }]
    }),
  ),
  'all-you-can-eat': {
    yes: [
      g => turn(g, { usage: tokens(25e6) }),
      g => {
        prompt(g)
        turn(g, { agentId: 'a1', usage: tokens(15e6) })
        turn(g, { usage: tokens(10e6) })
        turn(g, { agentId: 'a2', usage: tokens(5000) })
        expect(g.stat('turns.huge')).toBe(1)
      },
    ],
    no: [g => (turn(g, { usage: tokens(15e6) }), prompt(g), turn(g, { usage: tokens(25e6 - 1) }))],
  },
  'cache-money': { yes: [g => turn(g, { usage: { ...USAGE, cache_read_input_tokens: 5e9 } })], no: [g => turn(g, { usage: { ...USAGE, cache_read_input_tokens: 5e9 - 1, cache_creation_input_tokens: 5e9, input_tokens: 5e9 } })] },
  ghostwriter: { yes: [g => turn(g, { usage: { ...USAGE, output_tokens: 25e6 } })], no: [g => turn(g, { usage: { ...USAGE, output_tokens: 25e6 - 1, input_tokens: 25e6 } })] },
  'packed-like-sardines': nth(1, 'context.full', each([90, 100], (g, percent) => usage(g, { context: { percent } })), [g => usage(g, { context: { percent: 89.9 } }), g => usage(g, {})]),
  'spring-cleaning': nth(1, 'compactions', [g => step(g, () => track.onCompact(g, {}))], [g => step(g, () => track.onCompact(g, { agent_id: 'a1' }))]),
  'compression-artist': nth(250, 'compactions', [g => step(g, () => track.onCompact(g, {}))]),
  'memory-wipe': nth(1, 'clears', [clear]),
  'goldfish-mode': nth(250, 'clears', [clear]),
  'long-haul': nth(1, 'sessions.long', [g => usage(g, {}, 100)], [g => usage(g, {}, 99)]),
  'worth-every-penny': {
    yes: [g => (usage(g, { cost: { usd: 0 } }), usage(g, { cost: { usd: 150 } }), usage(g, { cost: { usd: 250 } }))],
    no: [
      g => (usage(g, { cost: { usd: 0 } }), usage(g, { cost: { usd: 249.99 } })),
      g => (usage(g, { cost: { usd: 0 } }), usage(g, { cost: { usd: 150 } }), usage(g, { cost: { usd: 300 } }, 1, NOON + DAY)), // two days
      g => usage(g, { cost: { usd: 500 } }), // a resumed session starts at what it had cost
    ],
  },
  'expense-report': {
    yes: [
      g => ((g.base.stats.usd = 4990), usage(g, { cost: { usd: 5 } }), usage(g, { cost: { usd: 15 } })),
      g => ((g.base.stats.usd = 4990), [5, 14, 3, 4].forEach(usd => usage(g, { cost: { usd } }))), // a figure that falls takes nothing back
    ],
    no: [g => ((g.base.stats.usd = 4990), usage(g, { cost: { usd: 5 } }), usage(g, { cost: { usd: 14 } }), usage(g, {}), usage(g, { cost: { usd: 3 } }))],
  },
  'touch-grass': nth(1, 'limits.hit', each([100, 104], (g, percentUsed) => usage(g, { rateLimits: [{ percentUsed: 3 }, { percentUsed }] })), [g => usage(g, { rateLimits: [{ percentUsed: 99.9 }] }), g => usage(g, { rateLimits: [] })]),

  // ---- ⏰ Clockwork
  'night-owl': nth(
    1,
    'prompts.night',
    [g => at(g, warsaw(2026, 12, 22, 2, 30)), g => at(g, Date.UTC(2026, 11, 22, 9, 59), 300)], // 04:59 in New York
    [g => at(g, warsaw(2026, 12, 22, 1, 59)), g => at(g, warsaw(2026, 12, 22, 5)), g => at(g, Date.UTC(2026, 11, 22, 3), 300)], // 22:00 in New York
  ),
  nocturnal: {
    yes: [g => list(25, i => at(g, warsaw(2026, 11, 1 + i, 3)))],
    no: [g => list(24, i => (at(g, warsaw(2026, 11, 1 + i, 3)), at(g, warsaw(2026, 11, 1 + i, 4))))],
  },
  'early-bird': nth(1, 'prompts.early', each([[5, 0], [6, 59]], (g, [h, m]) => at(g, warsaw(2026, 12, 22, h, m))), each([[4, 59], [7, 0], [18, 0]], (g, [h, m]) => at(g, warsaw(2026, 12, 22, h, m)))),
  'weekend-warrior': {
    yes: [
      // Saturdays 5, 12 and 19 and Sundays 6, 13 and 20 December, then a weekend in January.
      g => [5, 6, 12, 13, 19, 20, 33, 34].forEach(d => (at(g, warsaw(2026, 12, d)), keep(g))),
      ...[[19, 20], [18, 19, 20]].map((days): Run => g => ((g.base.sets.weekends = ['2026-11-29', '2026-12-06', '2026-12-13']), days.forEach(d => at(g, warsaw(2026, 12, d))))),
    ],
    no: [
      ...[[20], [18, 19], [18, 20], [19, 21], [20, 21]].map((days): Run => g => ((g.base.sets.weekends = ['2026-11-29', '2026-12-06', '2026-12-13']), days.forEach(d => at(g, warsaw(2026, 12, d))))),
      g => [5, 6, 12, 13, 19, 20, 26].forEach(d => (at(g, warsaw(2026, 12, d)), keep(g))),
      g => ((g.base.sets.weekends = ['2026-12-06', '2026-12-13', '2026-12-20']), (g.base.days = { last: '2026-12-20', streak: 2, best: 2 }), at(g, warsaw(2026, 12, 20))), // a weekend counts once
    ],
  },
  overtime: {
    yes: [
      ...[1, 29].map((minutes): Run => g => busy(g, 8 * HOUR, minutes)),
      g => (busy(g, 5 * HOUR), busy(g, 3 * HOUR, 20, NOON + 9 * HOUR)), // four hours off in between
      g => (busy(g, 8 * HOUR - MINUTE), turn(g, {}, 1, NOON + 8 * HOUR)),
      g => (busy(g, 8 * HOUR - MINUTE), at(g, NOON + 8 * HOUR)),
    ],
    no: [
      g => busy(g, 8 * HOUR - MINUTE),
      g => busy(g, 20 * HOUR, 30), // half an hour of nothing is a break
      g => at(g, NOON + 9 * HOUR), // the session was left open
      g => (busy(g, 5 * HOUR), busy(g, 3 * HOUR - MINUTE, 20, NOON + 9 * HOUR)),
      g => (busy(g, 5 * HOUR), (g.s = scratch(NOON + 5 * HOUR)), busy(g, 5 * HOUR, 20, NOON + 5 * HOUR)), // two sessions
    ],
  },
  'habit-forming': {
    yes: [
      g => [18, 19, 20, 21, 22].forEach(d => at(g, warsaw(2026, 12, d))),
      // Local days: 23:30 UTC on the 18th is 00:30 on the 19th in Warsaw.
      g => [Date.UTC(2026, 11, 18, 23, 30), Date.UTC(2026, 11, 20, 12), Date.UTC(2026, 11, 21, 12), Date.UTC(2026, 11, 22, 12), Date.UTC(2026, 11, 22, 23, 30)].forEach(t => at(g, t)),
      g => [29, 30, 31, 32, 33].forEach(d => at(g, warsaw(2026, 12, d))), // into January
      streak(4),
    ],
    no: [
      g => [17, 18, 19, 20, 22].forEach(d => at(g, warsaw(2026, 12, d))),
      g => [9, 11, 13, 15, 17].forEach(h => at(g, warsaw(2026, 12, 22, h))),
      // Five days in UTC, but the 17th to the 20th and the 22nd in New York.
      g => [Date.UTC(2026, 11, 18, 3), Date.UTC(2026, 11, 19, 3), Date.UTC(2026, 11, 20, 3), Date.UTC(2026, 11, 21, 3), Date.UTC(2026, 11, 22, 12)].forEach(t => at(g, t, 300)),
      streak(3),
    ],
  },
  'seven-days-straight': { yes: [streak(6)], no: [streak(5)] },
  'creature-of-habit': { yes: [streak(29)], no: [streak(28)] },
  unstoppable: { yes: [streak(99)], no: [streak(98)] },
  'every-single-day': { yes: [streak(364)], no: [streak(363)] },
  'happy-anniversary': {
    yes: [g => ((g.base.meta.installedAt = Date.now() - 365 * DAY), g.checkAll())],
    no: [g => ((g.base.meta.installedAt = Date.now() - 365 * DAY + MINUTE), g.checkAll()), g => ((g.base.meta.installedAt = 0), g.checkAll())],
  },
  speedrun: {
    yes: [g => bash(g, 'git commit -qm x', OK, 1, NOON + 2 * MINUTE)],
    no: [g => bash(g, 'git commit -qm x', OK, 1, NOON + 2 * MINUTE + 1), ...each(['resume', 'fork'], (g, source) => (resume(g, source), bash(g, 'git commit -qm x'))), g => bash(g, 'git commit --amend')],
  },
  marathon: nth(42, 'turns.30min', [g => turn(g, { durationMs: 30 * MINUTE + 1 })], [g => turn(g, { durationMs: 30 * MINUTE }), g => turn(g, { durationMs: HOUR, agentId: 'a1' })]),
  ultramarathon: nth(25, 'turns.2h', [g => turn(g, { durationMs: 2 * HOUR + 1 })], [g => turn(g, { durationMs: 2 * HOUR })]),
  'watching-paint-dry': (() => {
    const begin = (g: Game, minutes = 0) => bash(g, 'npm run build', { result: { backgroundTaskId: 'b1', timedOutAfterMs: minutes * MINUTE || undefined } })
    const over = (g: Game, minutes: number, id = 'b1') =>
      prompt(g, `<task-notification>\n<task-id>${id}</task-id>\n<status>completed</status>`, { origin: { kind: 'task-notification' } }, 1, NOON + minutes * MINUTE)
    return nth(
      100,
      'shell.slow',
      [
        g => (begin(g), over(g, 11)),
        g => (begin(g, 10), over(g, 5)), // ran out of time in the foreground
        g => (begin(g, 2), over(g, 9)), // two minutes in the foreground, nine more behind it
      ],
      [g => (begin(g), over(g, 10)), g => (begin(g), over(g, 11, 'agent7')), g => (begin(g, 2), over(g, 8)), g => (begin(g), over(g, 5), over(g, 11))],
    )
  })(),
  'friday-deploy': nth(
    1,
    'pushes.friday',
    each([16, 23], (g, h) => bash(g, 'git push', OK, 1, warsaw(2026, 12, 18, h))),
    [g => bash(g, 'git push', OK, 1, warsaw(2026, 12, 18, 15, 59)), g => bash(g, 'git push', OK, 1, warsaw(2026, 12, 17, 17)), g => bash(g, 'git commit -m x', OK, 1, warsaw(2026, 12, 18, 17))],
  ),
  cinderella: nth(1, 'prompts.midnight', [g => at(g, warsaw(2026, 12, 22, 0) + 59 * SECOND)], [g => at(g, warsaw(2026, 12, 22, 0, 1)), g => at(g, NOON)]),
  '1337': nth(1, 'prompts.1337', [g => at(g, warsaw(2026, 12, 22, 13, 37))], [g => at(g, warsaw(2026, 12, 22, 13, 38)), g => at(g, warsaw(2026, 12, 22, 1, 37))]),
  'not-found': nth(1, 'commits.404', each([4, 16], (g, h) => bash(g, 'git commit -m x', OK, 1, warsaw(2026, 12, 22, h, 4))), [g => bash(g, 'git commit -m x', OK, 1, warsaw(2026, 12, 22, 4, 5)), g => at(g, warsaw(2026, 12, 22, 4, 4))]),
  'pi-day': nth(1, 'days.pi', [g => at(g, warsaw(2027, 3, 14))], [g => at(g, warsaw(2027, 3, 15))]),
  'day-256': nth(1, 'days.256', [g => at(g, warsaw(2027, 9, 13)), g => at(g, warsaw(2028, 9, 12))], [g => at(g, warsaw(2027, 9, 12)), g => at(g, warsaw(2028, 9, 13))]),
  'new-year-new-bugs': nth(1, 'days.newyear', [g => at(g, warsaw(2027, 1, 1, 0, 30))], [g => at(g, warsaw(2026, 12, 31, 23, 59))]),
  'ho-ho-hotfix': nth(1, 'commits.christmas', [g => bash(g, 'git commit -m x', OK, 1, warsaw(2026, 12, 25))], [g => bash(g, 'git commit -m x', OK, 1, warsaw(2026, 12, 24)), g => at(g, warsaw(2026, 12, 25))]),
  'haunted-codebase': nth(1, 'days.halloween', [g => at(g, warsaw(2026, 10, 31))], [g => at(g, warsaw(2026, 10, 30))]),
  'black-cat-commit': nth(1, 'commits.friday13', [g => bash(g, 'git commit -m x', OK, 1, warsaw(2026, 11, 13))], [g => bash(g, 'git commit -m x', OK, 1, warsaw(2026, 12, 13)), g => bash(g, 'git commit -m x', OK, 1, warsaw(2026, 11, 20))]),
  'leap-of-faith': nth(1, 'days.leap', [g => at(g, warsaw(2028, 2, 29))], [g => at(g, warsaw(2028, 2, 28)), g => at(g, warsaw(2027, 3, 1))]),

  // ---- 🐚 The Shell
  'hello-terminal': nth(1, 'shell', [g => bash(g, 'ls'), g => tool(g, { tool: 'PowerShell', command: 'Get-ChildItem' }), ...[FAILED, ...STOPPED].map((r): Run => g => bash(g, 'npm test', r))], [DENIED, REFUSED, UNRUN, BLOCKED].map(r => g => bash(g, 'ls', r))),
  'terminal-velocity': nth(10_000, 'shell', [g => bash(g, 'ls')]),
  'shell-yeah': nth(50_000, 'shell', [g => bash(g, 'ls')]),
  'status-anxiety': nth(2500, 'git.status', run(STATUS), run(NOT_STATUS)),
  'are-we-there-yet': nth(5000, 'shell.ls', [...run(['ls', 'ls -la src && ls tests', 'dir', 'tree -L 2', 'cd app && ls']), ...pwsh(['Get-ChildItem -Recurse', 'gci'])], [...run(['lsof -i', 'echo ls', 'git ls-files', 'lsblk']), ...run(['ls nowhere'], FAILED)]),
  'heavier-than-a-black-hole': nth(
    100,
    'shell.npm',
    run(['npm install', 'npm i -D vitest', 'npm ci', 'pnpm add zod', 'yarn', 'yarn add react', 'bun install', 'npm --prefix web install', 'npm.cmd install', 'cd a && npm i && cd ../b && npm i']),
    [...run(['npm run install-hooks', 'npm run build', 'yarn build', 'npm init -y', 'npm uninstall x', 'echo npm install']), ...run(['npm install'], FAILED)],
  ),
  'pip-pip-hooray': nth(
    50,
    'shell.pip',
    run(['pip install flask', 'pip3 install -r requirements.txt', 'python -m pip install -U pip', 'py -3 -m pip install x', 'uv add httpx', 'uv pip install x', 'uv sync', 'poetry add x', 'pipx install ruff', 'conda install numpy']),
    run(['pip list', 'python install.py', 'uv run pytest', 'brew install x']),
  ),
  'it-works-in-my-container': nth(1000, 'shell.docker', run(['docker ps', 'docker compose up -d', 'docker-compose down', 'sudo docker run x', 'podman ps']), run(['echo docker', 'cat docker.txt', 'dockerfile-lint x'])),
  'curl-up': nth(1000, 'shell.curl', run(['curl -s https://x.test | jq .', 'wget https://x.test', 'curl.exe -I x']), run(['echo curl'])),
  'make-believe': nth(250, 'shell.make', run(['make', 'make -j8 build', 'cd x && make']), run(['cmake ..', 'makepkg', 'make-cert x'])),
  'red-to-green': nth(
    10,
    'tests.fixed',
    [g => (bash(g, 'npm test', FAILED), edit(g, 'a.ts'), bash(g, 'npm test', OK, 2)), g => (bash(g, 'npm test | tail', { result: { hiddenRunFailure: 'tests' } }), bash(g, 'npm run build'), bash(g, 'npx jest a'))],
    [
      g => bash(g, 'npm test', OK, 2),
      g => (bash(g, 'npm test', FAILED), bash(g, 'npm run build')),
      g => (bash(g, 'npm test', FAILED), (g.s = scratch(NOON)), bash(g, 'npm test')),
      ...STOPPED.map((r): Run => g => (bash(g, 'npm test', r), bash(g, 'npm test'))),
      g => (bash(g, 'npm test', FAILED), bash(g, 'npm test', { result: { backgroundTaskId: 'b1' } })), // how that one ends isn't known
    ],
  ),
  'green-thumb': nth(500, 'tests.passed', run(TESTS), [...run(NOT_TESTS), ...run(['npm test'], FAILED), ...run(['npm test | tail'], { result: { hiddenRunFailure: 'tests' } }), ...run(['npm test'], { result: { backgroundTaskId: 'b1' } })]),
  multitasker: nth(500, 'shell.background', run(['npm run dev'], { result: { backgroundTaskId: 'b1' } }), run(['npm run dev'])),
  'works-on-my-machine': {
    yes: [g => (bash(g, 'npm run e2e', FAILED), bash(g, 'npm run e2e')), g => (bash(g, 'npm run e2e', FAILED, 2), tool(g, { tool: 'Read', file_path: 'a.ts' }), bash(g, 'npm run e2e'))],
    no: [
      g => (bash(g, 'npm run e2e', FAILED), edit(g, 'a.ts'), bash(g, 'npm run e2e')),
      g => (bash(g, 'npm run e2e', FAILED), bash(g, 'npm install'), bash(g, 'npm run e2e')),
      g => (bash(g, 'npm run e2e', FAILED), bash(g, 'npm run e2e -- --headed')),
      ...STOPPED.map((r): Run => g => (bash(g, 'npm run e2e', r), bash(g, 'npm run e2e'))),
      g => bash(g, 'npm run e2e', OK, 2),
    ],
  },
  'definition-of-insanity': {
    yes: [g => bash(g, 'npm test', FAILED, 3), g => list(3, () => (bash(g, 'npm test', FAILED), edit(g, 'a.ts')))],
    no: [g => bash(g, 'npm test', FAILED, 2), g => (bash(g, 'npm test', FAILED, 2), bash(g, 'npm test'), bash(g, 'npm test', FAILED, 2)), g => list(3, i => bash(g, `npm test ${i}`, FAILED))],
  },
  'living-dangerously': nth(
    1,
    'shell.rmrf',
    [...run(['rm -rf node_modules', 'rm -fr dist', 'rm -r -f build', 'sudo rm -rf /tmp/x', 'cd app && rm -Rf out', 'rm --recursive --force x', 'rm x -rf']), ...pwsh(['Remove-Item -Recurse -Force .\\dist'])],
    [...run(['rm -r dist', 'rm -f a.txt', 'echo rm -rf', 'git rm -rf --cached x', 'rm -r a; ls -f', 'rmdir -rf x', "echo 'x; rm -rf /'"]), ...[FAILED, REFUSED, BLOCKED].map((r): Run => g => bash(g, 'rm -rf x', r)), ...pwsh(['Remove-Item -Recurse dist'])],
  ),
  'how-do-i-exit-vim': nth(1, 'shell.vim', [...run(['vim a.txt', 'nano x', 'EDITOR=x vi y', 'sudo nvim /etc/hosts', 'emacs']), ...run(['vim a.txt'], FAILED)], run(['which vim', 'vim --version', 'emacs --batch -f x', 'vimdiff a b', 'git config core.editor vim'])),

  // ---- 🌿 Version Control Freak
  'committed-relationship': nth(100, 'git.commits', [g => bash(g, 'git commit -m x', { result: { gitOperation: { commit: { kind: 'committed' } } } }), g => bash(g, 'git commit -qm x')], [g => git(g, { commit: { kind: 'amended' } })]),
  'serial-committer': nth(500, 'git.commits', [g => bash(g, 'git commit -qm x')]),
  'git-gud': nth(2500, 'git.commits', [g => bash(g, 'git commit -qm x')]),
  'the-historian': nth(10_000, 'git.commits', [g => bash(g, 'git commit -qm x')]),
  'shipping-department': nth(500, 'git.pushes', [g => bash(g, 'git push', { result: { gitOperation: { push: {} } } })]),
  'fleet-admiral': nth(2500, 'git.pushes', [g => bash(g, 'git push -q')]),
  'day-zero': nth(1, 'git.inits', run(['git init', 'git init -q my-repo', 'mkdir x && cd x && git init']), [...run(['git init'], FAILED), ...run(['npm init'])]),
  'branching-out': nth(
    50,
    'git.branches',
    run(['git checkout -b fix/a', 'git switch -c feature', 'git branch topic', 'git checkout -q -b x origin/main', 'git switch --create y', 'git worktree add -b z ../z', 'git checkout --orphan gh-pages']),
    run(['git checkout main', 'git branch', 'git branch -d x', 'git branch -a', 'git branch --show-current', 'git switch main', 'git branch -m old new', 'git checkout -- a-b.txt']),
  ),
  'rewriting-history': nth(10, 'git.rebases', [...run(['git rebase main', 'git rebase -i HEAD~3']), g => bash(g, 'git rebase main', { result: { gitOperation: { branch: { action: 'rebased' } } } }), g => bash(g, 'git pull --rebase', { result: { gitOperation: { branch: { action: 'rebased' } } } })], [...run(['git rebase --continue', 'git rebase --abort', 'git pull']), g => git(g, { branch: { action: 'merged' } })]),
  peacemaker: nth(
    10,
    'git.conflicts',
    [g => edit(g, 'a.ts', OK, { old_string: CONFLICT, new_string: 'const a = 2\n' }), g => write(g, 'a.md', 'fine\n', { type: 'update', originalFile: `x\r\n${CONFLICT.replaceAll('\n', '\r\n')}` })],
    [
      g => edit(g, 'a.ts', OK, { old_string: CONFLICT, new_string: CONFLICT.replace('1', '3') }),
      g => edit(g, 'a.ts', OK, { old_string: '// <<<<<<< marks a conflict', new_string: '' }),
      g => edit(g, 'a.ts', FAILED, { old_string: CONFLICT, new_string: '' }),
      g => write(g, 'a.md', CONFLICT),
    ],
  ),
  'squirrel-mode': nth(25, 'git.stashes', run(['git stash', 'git stash push -m x', 'git stash -u', 'git stash save x']), run(['git stash pop', 'git stash list', 'git stash apply', 'git stash show -p', 'git stash drop', 'git stash clear'])),
  'undo-undo-undo': nth(25, 'git.undos', run(['git revert HEAD', 'git reset --hard HEAD~1', 'git reset a.ts', 'git revert --no-edit abc']), run(['git revert --abort', 'git revert --continue', 'git restore x'])),
  'who-wrote-this': nth(10, 'git.blames', run(['git blame a.ts', 'git -C x blame b.ts']), run(['git log a.ts'])),
  'cherry-picker': nth(5, 'git.picks', [g => git(g, { commit: { kind: 'cherry-picked' } }), ...run(['git cherry-pick abc'])], [...run(['git cherry-pick --continue', 'git commit -m "cherry-pick x"']), g => git(g, { commit: { kind: 'committed' } })]),
  'tag-youre-it': nth(1, 'git.tags', run(['git tag v1.0.0', 'git tag -a v1 -m "x y"', 'git tag -s v2', 'gh release create v1']), run(['git tag', 'git tag -l "v*"', 'git tag -d v1', 'git tag --list', 'git tag --contains x', 'git describe --tags', 'gh release view'])),
  'please-review': nth(
    1,
    'git.prs',
    [g => git(g, { pr: { number: 7, action: 'created' } }), g => tool(g, { tool: 'mcp__github__create_pull_request' })],
    [g => git(g, { pr: { number: 7, action: 'created', changed: false } }), ...each(['edited', 'merged', 'commented'], (g, action) => git(g, { pr: { number: 7, action } })), g => tool(g, { tool: 'mcp__github__create_pull_request' }, FAILED), g => tool(g, { tool: 'mcp__github__create_pull_request_review' })],
  ),
  'its-merged': nth(
    100,
    'git.merges',
    [g => git(g, { pr: { number: 7, action: 'merged' } }), g => bash(g, 'gh pr merge 7 --squash'), g => bash(g, 'gh pr merge 7', { result: { gitOperation: { pr: { number: 7, action: 'merged' } } } }), ...each(['mcp__github__merge_pull_request', 'mcp__gitlab__merge_merge_request'], (g, tool_) => tool(g, { tool: tool_ }))],
    [g => bash(g, 'gh pr merge 7 --auto'), g => git(g, { pr: { number: 7, action: 'merged', changed: false } }), g => bash(g, 'gh pr merge 7', { result: { gitOperation: { pr: { number: 7, action: 'auto-merge-enabled' } } } }), g => bash(g, 'gh pr view 7'), g => bash(g, 'git merge main')],
  ),
  'pr-machine': nth(250, 'git.prs', [g => git(g, { pr: { number: 7, action: 'created' } })]),
  multiverse: {
    yes: [
      g => {
        g.base.sets.worktrees = list(22, i => `w${i}`)
        tool(g, { tool: 'EnterWorktree' }, { result: { worktreePath: 'D:\\repo\\.claude\\worktrees\\a' } })
        bash(g, 'git worktree add -b topic ../b main')
        agent(g, {}, { worktreePath: '/repo/.claude/worktrees/c' })
      },
      g => list(25, name => step(g, () => track.onSession(g, { cwd: `D:\\repo\\.claude\\worktrees\\${name}\\src`, surface: null }))),
    ],
    no: [
      g => {
        // One and the same, told three ways, and one more.
        g.base.sets.worktrees = list(22, i => `w${i}`)
        tool(g, { tool: 'EnterWorktree' }, { result: { worktreePath: 'D:\\repo\\.claude\\worktrees\\a' } })
        step(g, () => track.onSession(g, { cwd: 'd:/repo/.claude/worktrees/a/src', surface: null }))
        agent(g, {}, { worktreePath: 'D:/repo/.claude/worktrees/A' })
        bash(g, 'git worktree add ../b')
        bash(g, 'git worktree list')
        bash(g, 'git worktree add ../c', FAILED)
        step(g, () => track.onSession(g, { cwd: 'D:/repo', surface: null }))
      },
    ],
  },
  'second-thoughts': nth(25, 'git.amends', [g => git(g, { commit: { kind: 'amended' } }), g => bash(g, 'git commit --amend --no-edit -q')], [g => bash(g, 'git commit -m "--amend it"')]),
  'force-of-habit': nth(
    10,
    'git.forced',
    run(['git push --force', 'git push -f origin main', 'git push --force-with-lease', 'git push -uf origin x', 'git push origin +main', 'git push --force-with-lease=main:abc origin main']),
    [...run(['git push origin my-feature', 'git push --follow-tags', 'git push', 'git fetch -f', 'git push --dry-run --force']), ...run(['git push -f'], FAILED)],
  ),

  // ---- 🧰 Handiwork
  wordsmith: nth(1000, 'edits', each(EDITS, (g, e) => tool(g, e)), [FAILED, DENIED, REFUSED].map(r => g => edit(g, 'a.ts', r))),
  'code-sculptor': nth(5000, 'edits', [g => edit(g, 'a.ts')]),
  'keyboard-not-required': nth(25_000, 'edits', [g => edit(g, 'a.ts')]),
  polyglot: {
    yes: [g => TEN.forEach(f => edit(g, f))],
    no: [g => {
      for (const f of [...TEN.slice(1), 'b.pyi', 'k.scss', 'package.json', 'README.md', 'ci.yml', 'Makefile', '.env']) edit(g, f)
      edit(g, 'a.ts', FAILED)
    }],
  },
  'fluent-in-everything': {
    yes: [g => [...TEN, ...TEN_MORE].forEach(f => edit(g, f))],
    no: [g => [...TEN, ...TEN_MORE.slice(1), 'Main.scala', 'u.exs'].forEach(f => edit(g, f))],
  },
  bookworm: nth(5000, 'reads', [g => tool(g, { tool: 'Read' })], [g => tool(g, { tool: 'Read' }, FAILED)]),
  librarian: nth(25_000, 'reads', [g => tool(g, { tool: 'Read' })]),
  'grep-expectations': nth(10_000, 'searches', each(SEARCH, (g, e) => tool(g, e)), [...each(NOT_SEARCH, (g, e: ToolIn) => tool(g, e)), g => tool(g, { tool: 'Grep' }, FAILED)]),
  'now-you-have-two-problems': nth(
    1,
    'searches.regex',
    [g => tool(g, { tool: 'Grep', pattern: LONG_REGEX }), ...run([`rg -n '${LONG_REGEX}' src`, `cd app && git log | grep -E "${LONG_REGEX}"`]), ...pwsh([`Select-String -Path *.ts -Pattern '${LONG_REGEX}'`])],
    [
      ...['^a+$', LONG_REGEX.slice(0, 500), 'a long sentence '.repeat(40)].map((pattern): Run => g => tool(g, { tool: 'Grep', pattern })), g => bash(g, `echo '${LONG_REGEX}'`), g => bash(g, `rg -n '${LONG_REGEX.slice(0, 500)}' src`),
      g => bash(g, `rg -l TODO src | node -e '${LONG_REGEX}'`), g => bash(g, `grep x a.txt; psql -c "${LONG_REGEX}"`), // somebody else's long string
      g => tool(g, { tool: 'Grep', pattern: LONG_REGEX }, FAILED)],
  ),
  'pixel-pusher': nth(250, 'edits.css', each(['a.css', 'src/b.scss', 'c.less'], (g, f) => edit(g, f)), [g => edit(g, 'css.ts')]),
  'indentation-matters': nth(100, 'edits.yaml', each(['a.yml', '.github/workflows/ci.yaml'], (g, f) => edit(g, f)), [g => edit(g, 'yaml.md')]),
  'read-me-please': nth(50, 'edits.readme', each(['README.md', 'docs/readme', 'README.pl.md'], (g, f) => edit(g, f)), [g => edit(g, 'readme-gen.ts')]),
  'dotfile-enthusiast': {
    yes: [g => list(10, i => edit(g, `D:/repo/.rc${i}`))],
    no: [g => (list(9, i => edit(g, `D:/repo/.rc${i}`)), edit(g, 'other/.RC1'), edit(g, '.github/ci.yml'), edit(g, 'a.rc'))],
  },
  'test-pilot': nth(
    10,
    'files.tests',
    each(['a.test.ts', 'src/a.spec.js', 'a_test.go', 'tests/test_a.py', 'FooTest.java', 'src/__tests__/a.js', 'A.Tests.ps1', 'user_spec.rb'], (g, f) => write(g, f, 'x')),
    [...each(['contest.ts', 'latest.py', 'tests/helpers.ts', 'test.md', 'Fastest.java'], (g, f: string) => write(g, f, 'x')), g => write(g, 'a.test.ts', 'x', { type: 'update' }), g => edit(g, 'a.test.ts')],
  ),
  'test-driven': nth(100, 'files.tests', [g => write(g, 'a.test.ts', 'x')]),
  'lab-coat': nth(25, 'edits.notebook', [g => tool(g, { tool: 'NotebookEdit', notebook_path: 'a.ipynb', new_source: 'x' }), g => write(g, 'b.ipynb', '{}')], [g => edit(g, 'notebook.py')]),
  'typo-hunter': nth(
    25,
    'edits.typo',
    each([['teh cat', 'the cat'.replace('the', 'tel')], ['recieve', 'recieved'], ['a,,b', 'a,b'], ['x', '']], (g, [old_string, new_string]) => edit(g, 'a.ts', OK, { old_string, new_string })),
    [
      ...each([['teh', 'the'], ['cat', 'cat'], ['a', 'abc'], ['ab', 'ba']], (g, [old_string, new_string]: string[]) => edit(g, 'a.ts', OK, { old_string, new_string })),
      g => edit(g, 'a.ts', OK, { old_string: 'a', new_string: 'b', replace_all: true }),
    ],
  ),
  'just-one-more-tweak': {
    yes: [g => cycle(['D:/repo/a.css', 'd:\\repo\\a.css'], 50, f => edit(g, f))],
    no: [g => (cycle(['a.css'], 49, f => edit(g, f)), edit(g, 'b.css')), g => (cycle(['a.css'], 49, f => edit(g, f)), (g.s = scratch(NOON)), edit(g, 'a.css'))],
  },
  'here-be-dragons': {
    yes: [g => (tool(g, { tool: 'Read', file_path: 'D:/a.ts' }, { result: { file: { totalLines: 5001 } } }), edit(g, 'd:\\A.ts')), g => patch(g, 'a.ts', 1, 1, 5001)],
    no: [g => (tool(g, { tool: 'Read', file_path: 'a.ts' }, { result: { file: { totalLines: 5000 } } }), tool(g, { tool: 'Read', file_path: 'b.ts' }, { result: { file: { totalLines: 9000 } } }), edit(g, 'a.ts')), g => patch(g, 'a.ts', 1, 1, 5000)],
  },
  'war-and-peace': nth(1, 'files.long', [g => write(g, 'a.ts', 'x\n'.repeat(1000)), g => write(g, 'a.ts', `${'x\n'.repeat(999)}x`, { type: 'update' })], [g => write(g, 'a.ts', 'x\n'.repeat(999)), g => edit(g, 'a.ts', OK, { old_string: 'a', new_string: 'x\n'.repeat(1000) })]),
  'the-best-code-is-no-code': {
    yes: [g => (patch(g, 'a.ts', 750, 20), patch(g, 'b.ts', 250, 979), turn(g))],
    no: [g => (patch(g, 'a.ts', 999, 0), turn(g)), g => (patch(g, 'a.ts', 1000, 0), write(g, 'b.ts', 'x\n'.repeat(1000)), turn(g)), g => (patch(g, 'a.ts', 1000, 0), turn(g, { agentId: 'a1' }))],
  },
  'trust-but-verify': nth(10, 'edits.adjusted', [g => edit(g, 'a.ts', { result: { userModified: true } })], [g => edit(g, 'a.ts', { result: { userModified: false } })]),
  'hello-world': nth(
    1,
    'files.hello',
    [g => write(g, 'hello.py', 'print("Hello, World!")\n'), g => write(g, 'a.go', 'package main\n\nfunc main() { println("hello world") }\n')],
    [g => write(g, 'notes.md', 'Hello, World!'), g => write(g, 'big.py', `print("Hello, World!")\n${'x\n'.repeat(40)}`), g => write(g, 'a.py', 'print("Hello, Worldwide")')],
  ),
  'future-mes-problem': nth(
    1,
    'edits.todos',
    each(['// TODO: fix', '# TODO later', '/* TODO */', '  * TODO(me) x', '<!-- TODO -->', '-- TODO'], (g, new_string) => edit(g, 'a.ts', OK, { old_string: 'x', new_string })),
    [
      g => edit(g, 'a.ts', OK, { old_string: '// TODO: a', new_string: '// TODO: b' }),
      g => edit(g, 'a.ts', OK, { old_string: 'x', new_string: 'const TODO = "TODO"' }),
      g => edit(g, 'a.md', OK, { old_string: 'x', new_string: '# TODO' }),
      g => edit(g, 'a.ts', FAILED, { old_string: 'x', new_string: '// TODO' }),
    ],
  ),
  'procrastination-pro': { yes: [g => write(g, 'a.ts', '// TODO: x\n'.repeat(100))], no: [g => write(g, 'a.ts', '// TODO: x\n'.repeat(99))] },
  'console-log-here': {
    yes: [g => cycle([['a.ts', 'console.log("HERE")'], ['b.py', 'print("here")'], ['c.rs', 'println!("{x}")'], ['d.go', 'fmt.Println(x)'], ['e.java', 'System.out.println(x);']], 500, ([f, code]) => edit(g, f!, OK, { old_string: 'x', new_string: code }))],
    no: [g => {
      edit(g, 'a.ts', OK, { old_string: 'x', new_string: 'console.log(1)\n'.repeat(499) })
      edit(g, 'a.ts', OK, { old_string: 'console.log(1)', new_string: 'console.log(2)' })
      for (const code of ['console.error(x)', 'fingerprint(x)', 'this.print(x)']) edit(g, 'a.ts', OK, { old_string: 'x', new_string: code })
    }],
  },
  'junk-drawer': nth(1, 'edits.junk', each(['utils.ts', 'src/helpers.py', 'misc.js', 'Util.java'], (g, f) => edit(g, f)), each(['utils/date.ts', 'my-utils.ts', 'helper-text.css'], (g, f) => edit(g, f))),
  'do-not-touch': nth(1, 'edits.lockfile', each(['package-lock.json', 'yarn.lock', 'app/Cargo.lock', 'pnpm-lock.yaml', 'go.sum', 'poetry.lock'], (g, f) => edit(g, f)), each(['lock.ts', 'package.json', 'go.mod'], (g, f) => edit(g, f))),
  'rule-breaker': nth(
    10,
    'edits.silenced',
    each([['a.ts', '// eslint-disable-next-line no-console'], ['a.ts', '// @ts-ignore'], ['a.py', 'x = 1  # type: ignore'], ['a.py', 'import x  # noqa: F401'], ['a.rs', '#[allow(dead_code)]'], ['a.go', '//nolint:errcheck'], ['A.java', '@SuppressWarnings("unchecked")'], ['a.rb', '# rubocop:disable Style/X']], (g, [f, new_string]) =>
      edit(g, f!, OK, { old_string: 'x', new_string })),
    [g => edit(g, 'a.ts', OK, { old_string: '// @ts-ignore', new_string: '' }), g => edit(g, 'a.md', OK, { old_string: 'x', new_string: '// @ts-ignore' }), g => edit(g, 'a.ts', OK, { old_string: 'x', new_string: '// ignore this' })],
  ),
  'any-key': {
    yes: [g => cycle(['const x: any = 1', 'x as any', 'Promise<any>', 'Record<string, any>', 'let y: any[]'], 50, new_string => edit(g, 'a.ts', OK, { old_string: 'x', new_string }))],
    no: [g => {
      edit(g, 'a.ts', OK, { old_string: 'x', new_string: 'let x: any\n'.repeat(49) })
      edit(g, 'a.ts', OK, { old_string: 'x: any', new_string: 'y: any' })
      for (const code of ['// any of these', 'const company: string', 'x: many', 'if (any(list))']) edit(g, 'a.ts', OK, { old_string: 'x', new_string: code })
      edit(g, 'a.py', OK, { old_string: 'x', new_string: 'x: any' })
    }],
  },

  // ---- 👔 Middle Management
  'delegation-101': nth(1, 'agents', [g => agent(g), g => tool(g, { tool: 'Task' })], [FAILED, REFUSED].map(r => g => tool(g, { tool: 'Agent' }, r))),
  delegator: { yes: [g => (prompt(g), agent(g, {}, {}, 10))], no: [g => (agent(g, {}, {}, 9), prompt(g), agent(g, {}, {}, 9))] },
  'middle-management': nth(500, 'agents', [g => agent(g)]),
  'org-chart': nth(5000, 'agents', [g => agent(g)]),
  'swarm-intelligence': {
    yes: [g => list(10, i => start(g, `a${i}`)), g => (list(5, i => start(g, `a${i}`)), turn(g, { agentId: 'a0' }), list(6, i => start(g, `b${i}`)))],
    no: [g => list(12, i => (start(g, `a${i}`), i > 8 && turn(g, { agentId: `a${i - 9}` }), i === 8 && turn(g, { agentId: 'a8' }))), g => list(20, () => start(g, 'a1'))],
  },
  'agents-all-the-way-down': nth(1, 'agents.nested', [g => agent(g, { agentId: 'a1' })], [g => agent(g)]),
  cartographer: nth(50, 'agents.explore', [g => agent(g, { subagent_type: 'Explore' })], [g => agent(g, { subagent_type: 'Plan' }), g => agent(g)]),
  'background-check': nth(250, 'agents.background', each(['async_launched', 'remote_launched'], (g, status) => agent(g, {}, { status })), [g => agent(g, {}, { status: 'completed' })]),
  'team-player': nth(100, 'agents.messages', [g => tool(g, { tool: 'SendMessage' })], [g => tool(g, { tool: 'SendMessage' }, FAILED)]),

  // ---- 📐 Master Plan
  architect: nth(1, 'plans.approved', [g => tool(g, { tool: 'ExitPlanMode' })], [REFUSED, failed('The user was not shown your plan.')].map(r => g => tool(g, { tool: 'ExitPlanMode' }, r))),
  'measure-twice': nth(25, 'plans.approved', [g => tool(g, { tool: 'ExitPlanMode' })]),
  'back-to-the-drawing-board': nth(10, 'plans.rejected', [g => tool(g, { tool: 'ExitPlanMode' }, REFUSED)], [g => tool(g, { tool: 'ExitPlanMode' }), g => tool(g, { tool: 'ExitPlanMode' }, failed('The user was not shown your plan.')), g => bash(g, 'ls', REFUSED)]),
  listmaker: nth(
    1,
    'lists.long',
    [
      g => tool(g, { tool: 'TodoWrite', todos: TODOS(10, 'pending') }),
      g => tool(g, { tool: 'TaskCreate' }, OK, 10),
      g => tool(g, { tool: 'mcp__ccd_turn__update_plan', items: TODOS(10, 'pending') }), // the desktop app's task list
    ],
    [
      g => tool(g, { tool: 'TodoWrite', todos: TODOS(9, 'pending') }),
      g => tool(g, { tool: 'mcp__ccd_turn__update_plan', items: TODOS(9, 'pending') }),
      g => (tool(g, { tool: 'TaskCreate' }, OK, 9), (g.s = scratch(NOON)), tool(g, { tool: 'TaskCreate' })), // a new session counts its own tasks
    ],
  ),
  'inbox-zero': (() => {
    const tasks = (g: Game, n: number) => list(n, i => tool(g, { tool: 'TaskCreate' }, { result: { task: { id: `${i + 1}` } } }))
    const update = (g: Game, id: number, status: string) => tool(g, { tool: 'TaskUpdate', taskId: `${id}`, status }, { result: { success: true } })
    const app = (g: Game, more: Partial<ToolIn>) => tool(g, { tool: 'mcp__ccd_turn__update_plan', ...more })
    const plan = (g: Game, n: number) => app(g, { items: [{ status: 'in_progress' }, ...TODOS(n - 1, 'pending')] })
    return nth(
      1,
      'lists.done',
      [
        g => tool(g, { tool: 'TodoWrite', todos: TODOS(10, 'completed') }),
        g => (tasks(g, 10), list(10, i => update(g, i + 1, 'completed'))),
        g => (tasks(g, 11), update(g, 11, 'deleted'), list(10, i => update(g, i + 1, 'completed'))),
        g => (plan(g, 10), list(9, () => app(g, { advance: true })), turn(g)), // the app checks off the last one itself
        g => (plan(g, 10), app(g, { done: [1, 2, 3], start: 4 }), app(g, { done: list(9, i => i + 1), start: 10 }), turn(g)),
      ],
      [
        g => tool(g, { tool: 'TodoWrite', todos: [...TODOS(9, 'completed'), ...TODOS(1, 'in_progress')] }),
        g => tool(g, { tool: 'TodoWrite', todos: TODOS(9, 'completed') }),
        g => (tasks(g, 10), list(9, i => update(g, i + 1, 'completed')), update(g, 1, 'completed')),
        g => (tasks(g, 9), list(9, i => update(g, i + 1, 'completed'))),
        g => (plan(g, 10), list(8, () => app(g, { advance: true })), turn(g)),
        g => (plan(g, 10), list(9, () => app(g, { advance: true })), turn(g, { reason: 'aborted' }), turn(g, { agentId: 'a1' })),
        g => (plan(g, 9), list(9, () => app(g, { advance: true })), turn(g)),
      ],
    )
  })(),
  'twenty-questions': {
    yes: [g => list(10, () => tool(g, { tool: 'AskUserQuestion' }, { result: { answers: { 'a?': 'x', 'b?': 'y' } } }))],
    no: [g => {
      list(19, () => tool(g, { tool: 'AskUserQuestion' }, { result: { answers: { 'a?': 'x' } } }))
      tool(g, { tool: 'AskUserQuestion' }, { result: { answers: { 'a?': 'x' }, afkTimeoutMs: 60_000 } }) // it answered itself
      tool(g, { tool: 'AskUserQuestion' }, REFUSED)
    }],
  },

  // ---- 🔌 Plug and Play
  'search-party': nth(500, 'web.searches', [g => tool(g, { tool: 'WebSearch' })], [g => tool(g, { tool: 'WebSearch' }, FAILED), g => tool(g, { tool: 'WebFetch' })]),
  fetch: nth(500, 'web.fetches', [g => tool(g, { tool: 'WebFetch' })], [g => tool(g, { tool: 'WebSearch' })]),
  'plugged-in': nth(
    1,
    'mcp',
    [g => tool(g, { tool: 'mcp__github__get_issue' })],
    [g => tool(g, { tool: 'mcp__github__get_issue' }, FAILED), g => tool(g, { tool: 'mcpish' }), g => tool(g, { tool: 'mcp__ccd_turn__update_plan', items: [] }), g => tool(g, { tool: 'mcp__ccd_session__start_session' })],
  ),
  'well-connected': {
    yes: [g => list(10, i => tool(g, { tool: `mcp__server_${i}__do_it` }))],
    no: [g => (list(9, i => tool(g, { tool: `mcp__server_${i}__do_it` })), tool(g, { tool: 'mcp__server_1__do_that' }), tool(g, { tool: 'mcp__ccd_turn__update_plan' }))],
  },
  'switchboard-operator': nth(10_000, 'mcp', [g => tool(g, { tool: 'mcp__github__get_issue' })]),
  'skill-issue': {
    yes: [g => list(15, i => tool(g, { tool: 'Skill', skill: `skill-${i}` }))],
    no: [g => (list(50, i => tool(g, { tool: 'Skill', skill: `skill-${i % 14}` })), tool(g, { tool: 'Skill', skill: 'fifteenth' }, FAILED))],
  },
  'skill-tree': { yes: [g => list(50, i => tool(g, { tool: 'Skill', skill: `skill-${i}` }))], no: [g => list(49, i => tool(g, { tool: 'Skill', skill: `skill-${i}` }))] },
  'fully-modded': {
    yes: [g => step(g, () => track.onPlugins(g, PLUGINS))],
    no: [g => step(g, () => track.onPlugins(g, [...PLUGINS.slice(1), { scope: 'builtin', state: 'enabled' }, { scope: 'user', state: 'disabled' }])), g => step(g, () => track.onPlugins(g, undefined))],
  },
  'power-user': nth(500, 'commands', [g => command(g)]),
  'everywhere-at-once': {
    yes: [g => {
      step(g, () => track.onSession(g, { cwd: 'D:/repo', surface: 'terminal' }))
      step(g, () => track.onSurface(g, { surface: 'desktop' }))
      phone(g)
    }],
    no: [g => {
      for (const surface of ['terminal', 'terminal', null]) step(g, () => track.onSession(g, { cwd: 'D:/repo', surface }))
      step(g, () => track.onSurface(g, { surface: 'desktop' }))
      prompt(g)
    }],
  },
  'couch-commit': { yes: [g => (phone(g), bash(g, 'git commit -qm x'))], no: [g => (phone(g), prompt(g), bash(g, 'git commit -qm x'))] },

  // ---- 🧠 Model Behavior
  'poetry-collection': {
    // The last one to get there, whichever family it is, and whoever asked for it.
    yes: ['haiku', 'sonnet', 'opus'].flatMap(last => [undefined, 'a1'].map((agentId): Run => g => {
      for (const x of ['haiku', 'sonnet', 'opus']) g.base.stats[`answers.${x}`] = x === last ? 99 : 100
      turn(g, { agentId, usage: { ...USAGE, model: `claude-${last}-5-5` } })
    })),
    no: [g => {
      for (const x of ['haiku', 'sonnet', 'opus']) g.base.stats[`answers.${x}`] = x === 'opus' ? 98 : 300
      for (const model of ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-fable-5-2']) turn(g, { usage: { ...USAGE, model } })
      turn(g, { usage: undefined })
    }],
  },
  'model-citizen': nth(25, 'models.switched', each(['command', 'picker', 'sdk'], (g, source) => step(g, () => track.onModel(g, { source }))), each(['auto', 'resume', undefined], (g, source) => step(g, () => track.onModel(g, { source })))),
  'trust-fall': {
    yes: [g => ((g.base.stats['tools.auto'] = 24_900), list(4, () => (tool(g, { tool: 'Read' }, OK, 25), step(g, () => track.onStop(g, { permission_mode: 'auto' })), turn(g))))],
    no: [g => {
      g.base.stats['tools.auto'] = 24_900
      tool(g, { tool: 'Read' }, OK, 99)
      step(g, () => track.onStop(g, { permission_mode: 'auto' }))
      turn(g)
      step(g, () => track.onStop(g, { permission_mode: 'auto' })) // each call counts once
      tool(g, { tool: 'Read' }, OK, 200)
      step(g, () => track.onStop(g, { permission_mode: 'default' }))
    }],
  },
  'trust-issues': nth(
    25,
    'tools.refused',
    [g => bash(g, 'ls', REFUSED), g => edit(g, 'a.ts', REFUSED), g => edit(g, 'a.ts', failed(NO.replace('STOP what', 'To tell you how to proceed, the user said: STOP what')))],
    [...[UNRUN, DENIED, BLOCKED, FAILED, ...STOPPED].map((r): Run => g => bash(g, 'ls', r)), ...each(['ExitPlanMode', 'AskUserQuestion'], (g, name) => tool(g, { tool: name }, REFUSED))],
  ),
  'speed-demon': nth(
    25,
    'turns.fast',
    [g => turn(g, { durationMs: 2999 })],
    each<Partial<TurnIn>>([{ durationMs: 3000 }, { agentId: 'a1' }, { reason: 'aborted' }, { answer: ' \n ' }, { usage: undefined }], (g, more) => turn(g, { durationMs: 900, ...more })),
  ),
  'try-hard': nth(250, 'turns.max', [g => step(g, () => track.onStop(g, { effort: { level: 'max' } }))], [g => step(g, () => track.onStop(g, { effort: { level: 'high' } })), g => step(g, () => track.onStop(g, {}))]),

  // ---- 💥 Oops
  'abort-abort': nth(50, 'interrupts', [stop], [g => step(g, () => track.onInterrupt(g, { reason: 'permission_denied', source: 'user' }, NOON)), g => step(g, () => track.onInterrupt(g, { reason: 'stop', source: 'system' }, NOON))]),
  'backseat-driver': nth(250, 'interrupts', [stop]),
  'let-it-cook': {
    yes: [g => (tool(g, { tool: 'Read' }, OK, 250), turn(g))],
    no: [g => (tool(g, { tool: 'Read' }, OK, 249), turn(g)), g => (tool(g, { tool: 'Read' }, OK, 250), turn(g, { reason: 'aborted' }), turn(g)), g => (tool(g, { tool: 'Read' }, OK, 150), turn(g), tool(g, { tool: 'Read' }, OK, 150), turn(g))],
  },
  'learning-experience': nth(
    2500,
    'tools.failed',
    [...each<ToolIn>([{ tool: 'Read' }, { tool: 'Bash', command: 'false' }, { tool: 'Edit', file_path: 'a.ts' }], (g, e) => tool(g, e, FAILED)), g => bash(g, 'ls', BLOCKED)],
    [DENIED, REFUSED, UNRUN, ...STOPPED].map(r => g => bash(g, 'ls', r)),
  ),
  'youre-absolutely-right': nth(10, 'answers.right', [g => remark(g, "You're absolutely right! You're absolutely right!")], [g => remark(g, "You're right.")]),
  'absolutely-positively-right': nth(100, 'answers.right', [g => remark(g, "You're absolutely right!")]),
  'plan-b': nth(25, 'answers.planb', [g => remark(g, 'Let me try a different approach.')], [g => remark(g, 'Let me try again.')]),
  'sorry-my-bad': nth(50, 'answers.sorry', [g => remark(g, 'Sorry about that.')], [g => remark(g, 'Done.')]),
  'rage-quit': { yes: [g => (stop(g), clear(g, NOON + 10 * SECOND))], no: [g => (stop(g), clear(g, NOON + 10 * SECOND + 1)), g => clear(g)] },
  'deja-vu': {
    yes: [g => cycle(['D:/repo/a.ts', 'd:\\repo\\a.ts'], 25, f => tool(g, { tool: 'Read', file_path: f }))],
    no: [g => (cycle(['a.ts'], 24, f => tool(g, { tool: 'Read', file_path: f })), tool(g, { tool: 'Read', file_path: 'b.ts' }), (g.s = scratch(NOON)), tool(g, { tool: 'Read', file_path: 'a.ts' }))],
  },
  'technical-difficulties': nth(1, 'turns.failed', [g => turn(g, { reason: 'error', answer: '', usage: undefined })], [g => turn(g, { reason: 'aborted' }), g => turn(g, { reason: 'error', agentId: 'a1' })]),

  // ---- 🏆 Shelf Life
  'shiny-things': {
    yes: [
      g => (own(g, OTHERS.slice(0, 24)), prompt(g)),
      // Hat Trick as the 25th unlock still counts.
      g => (own(g, OTHERS.slice(0, 21)), prompt(g), bash(g, 'date'), expect(g.isUnlocked('hat-trick')).toBe(true)),
    ],
    no: [g => (own(g, OTHERS.slice(0, 23)), prompt(g)), g => (own(g, OTHERS.slice(0, 20)), prompt(g), bash(g, 'date'))],
  },
  collector: {
    yes: [
      shelf(39, 'collector'),
      g => {
        // Hat Trick as the one that gets there still counts.
        own(g, ['shiny-things', 'high-score', ...OTHERS.slice(0, 33)])
        prompt(g)
        bash(g, 'date')
        expect(g.stat('unlocked')).toBe(40)
      },
    ],
    no: [shelf(38, 'collector')],
  },
  'halfway-there': { yes: [shelf(77, 'halfway-there')], no: [shelf(76, 'halfway-there')] },
  'achievement-hunter': { yes: [shelf(116, 'achievement-hunter')], no: [shelf(115, 'achievement-hunter')] },
  completionist: { yes: [shelf(153, 'completionist')], no: [shelf(152, 'completionist')] },
  'hat-trick': { yes: [g => (prompt(g), bash(g, 'date'))], no: [nine] }, // First Contact, It's Alive!, Hello, Terminal
  'secret-agent': {
    yes: [g => (own(g, SECRET.filter(id => id !== 'ultrathink').slice(0, 9)), prompt(g, 'ultrathink it'))],
    no: [g => (own(g, SECRET.filter(id => id !== 'ultrathink').slice(0, 8)), prompt(g, 'ultrathink it')), g => (own(g, SECRET.slice(0, 9)), prompt(g))],
  },
  'high-score': (() => {
    // The shelf's own come first here too. Tens fill up the rest, after a 25 where one is needed.
    const from = (pts: number): Run => g => {
      const ids = ['shiny-things', 'collector', 'halfway-there', 'achievement-hunter', 'secret-agent']
      own(g, ids)
      let left = pts - g.stat('points')
      for (const a of CATALOG) {
        if (left <= 0 || a.points !== (left % 10 ? 25 : 10) || a.id === 'first-contact' || ids.includes(a.id)) continue
        ids.push(a.id)
        left -= a.points
      }
      own(g, ids)
      expect(g.stat('points')).toBe(pts)
      prompt(g)
    }
    return { yes: [from(990)], no: [from(980)] }
  })(),
  'humble-brag': nth(1, 'shares', [g => add(g, 'shares')]),
  'spoiler-alert': nth(1, 'spoilers', [g => add(g, 'spoilers')]),
}

describe('every achievement', () => {
  test('has a case, and every case an achievement', () => {
    expect(Object.keys(CASES).sort()).toEqual(CATALOG.map(a => a.id).sort())
  })

  for (const a of CATALOG) {
    const c = CASES[a.id]
    if (!c) continue
    test(`${a.name}: unlocks`, () => {
      c.yes.forEach((run, i) => {
        const g = new Game(NOON)
        run(g)
        expect(g.isUnlocked(a.id), `scenario ${i + 1}`).toBe(true)
      })
    })
    test(`${a.name}: near miss`, () => {
      c.no.forEach((run, i) => {
        const g = new Game(NOON)
        run(g)
        expect(g.isUnlocked(a.id), `near miss ${i + 1}`).toBe(false)
      })
    })
  }
})

test('catalog lint', () => {
  const ids = new Set<string>()
  const names = new Set<string>()
  for (const a of CATALOG) {
    expect(a.id, a.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    expect(ids.has(a.id), `${a.id} twice`).toBe(false)
    expect(names.has(a.name), `${a.name} twice`).toBe(false)
    ids.add(a.id)
    names.add(a.name)
    expect([...a.name].length, a.name).toBeLessThanOrEqual(28)
    expect([...a.flavor].length, a.id).toBeLessThanOrEqual(70)
    expect(a.flavor.length, `${a.id} has a flavor line`).toBeGreaterThan(0)
    expect([10, 25, 50, 100]).toContain(a.points)
    expect(a.since).toBe('0.1.0')
    expect(!!a.goal !== !!a.check, `${a.id}: a goal or a check`).toBe(true)
    if (a.check) expect(a.on?.length, `${a.id}: a check says what it's on`).toBeGreaterThan(0)
    if (a.goal) expect(a.goal.target).toBeGreaterThan(0)
    // One character that's always a color picture: anything else is one letter wide in some terminals and two in others.
    expect(a.icon, a.id).toMatch(/^\p{Emoji_Presentation}$/u)
    expect(a.category, a.id).toMatch(/^\p{Emoji_Presentation} \S/u)
  }
  expect(new Set(CATALOG.map(a => a.icon)).size).toBe(CATALOG.length)
})

test('ranks follow the ladder, then Legend levels', () => {
  const at = (p: number) => rank(p).name
  expect([0, 249, 250, 749, 750, 1500, 2500, 4000, 6000, 8999].map(at)).toEqual(['Bronze', 'Bronze', 'Silver', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Master', 'Grandmaster', 'Grandmaster'])
  expect([9000, 9999, 10_000, 12_345].map(at)).toEqual(['Legend', 'Legend', 'Legend 2', 'Legend 4'])
  expect(rank(0).next).toEqual({ name: 'Silver', at: 250 })
  expect(rank(10_000).next).toEqual({ name: 'Legend 3', at: 11_000 })
  expect(points({ 'first-contact': 1, 'skill-issue': 2, 'gone-in-a-later-version': 3 })).toBe(35)
})

test('a save shows one toast: what unlocked, what may have been missed, a new rank', () => {
  const have = (...ids: string[]) => Object.fromEntries(ids.map(id => [id, 1]))
  expect(toastText([], [], have('its-alive'))).toBe('')
  expect(toastText(['achievement-unlocked'], [], have('achievement-unlocked'))).toBe('🏆 Achievement Unlocked  +10 · Yes, this one counts.  Type /achievements to see them all.')
  expect(toastText(['its-alive', 'hello-terminal'], [], have('its-alive', 'hello-terminal'))).toBe("🏆 It's Alive!  +10 · Hello, Terminal  +10")
  expect(toastText([], ['speed-demon'], have('its-alive', 'speed-demon'))).toBe('👀 In case you missed it: Speed Demon  +25 · Zoom.')
  expect(toastText(['getting-chatty'], ['kindling', 'hat-trick'], have('getting-chatty', 'kindling', 'hat-trick'))).toBe(
    '🏆 Getting Chatty  +10  👀 In case you missed it: Kindling  +10 · Hat Trick  +25',
  )
  expect(toastText(['first-contact'], ['achievement-unlocked'], have('first-contact', 'achievement-unlocked'))).toBe(
    '🏆 First Contact  +10  👀 In case you missed it: Achievement Unlocked  +10  Type /achievements to see them all.',
  )
  // A rank comes with the unlock that reached it, whether it's new or was missed.
  const all = Object.fromEntries(CATALOG.map(a => [a.id, 1]))
  const pts = points(all)
  const four = CATALOG.slice(0, 4).map(a => a.id)
  expect(rank(pts).name).toBe('Master')
  const silver = CATALOG.filter((_, i) => i > 0 && points(have(...CATALOG.slice(0, i).map(a => a.id))) < 250).map(a => a.id)
  const last = silver.at(-1)!
  expect(toastText([last], [], have('achievement-unlocked', ...silver))).toContain('  ⬆️ You reached Silver: ')
  expect(toastText([], [last], have('achievement-unlocked', ...silver))).toContain('  ⬆️ You reached Silver: ')
  expect(toastText(['its-alive'], [], all)).not.toContain('⬆️')
  expect(toastText([], four, all)).toBe('👀 In case you missed it: 4 achievements unlocked  Type /achievements to see them all.')
  expect(toastText(['kindling'], four, all)).toBe('🏆 Kindling  +10  👀 In case you missed it: 4 achievements unlocked  Type /achievements to see them all.')
  // An unlock from a later version, which this one can't name.
  expect(toastText([], ['from-the-future'], have('from-the-future'))).toBe('')
  // One line, and it fits the 240 characters the desktop app shows, with a new rank too: each one alone, then the longest names together.
  const longest = [...CATALOG].sort((a, b) => b.name.length - a.name.length).map(a => a.id)
  for (const ids of [...CATALOG.map(a => [a.id]), ...[2, 3, 4, 5].map(n => longest.slice(0, n))]) {
    for (let i = 0; i <= ids.length; i++) {
      const text = `${toastText(ids.slice(0, i), ids.slice(i), have(...ids))}  ⬆️ You reached Grandmaster: 8,999 pts. Next: Legend at 9,000`
      expect(text).not.toContain('\n')
      expect(text.length, text).toBeLessThanOrEqual(240)
    }
  }
})

test('the popup says the same: what unlocked, the points, the way to the next rank', () => {
  const have = (...ids: string[]) => Object.fromEntries(ids.map(id => [id, 1]))
  const ten = CATALOG.filter(a => a.points === 10).map(a => a.id)
  expect(cardOf(['achievement-unlocked'], [], have('achievement-unlocked'))).toEqual({
    title: 'Achievement unlocked', names: ['Achievement Unlocked'], note: 'Yes, this one counts. Type /achievements to see them all.',
    points: 10, worth: 10, bar: { from: 0, to: 0.04, label: 'Silver in 240 pts' }, rank: '',
  })
  // Three fit by name; past that, two and a count. The rarest one picks the trophy.
  expect(cardOf(['its-alive'], ['hat-trick', 'kindling'], have('its-alive', 'hat-trick', 'kindling'))).toMatchObject({
    title: '3 new achievements', names: ['Hat Trick', "It's Alive!", 'Kindling'], note: '', points: 45, worth: 25,
  })
  expect(cardOf([], ten.slice(0, 5), have(...ten.slice(0, 5)))).toMatchObject({ title: 'In case you missed it', note: 'and 3 more. See /achievements', points: 50, worth: 10 })
  // The unlock that reaches a rank fills the bar.
  const silver = cardOf([ten[24]!], [], have(...ten.slice(0, 25)))
  expect(silver).toMatchObject({ rank: 'Silver', bar: { from: 0.96, to: 1, label: 'Silver' } })
  expect(cardOf([ten[25]!], [], have(...ten.slice(0, 26)))).toMatchObject({ rank: '', bar: { from: 0, to: 0.02, label: 'Gold in 490 pts' } })
})

test('the widget fits the 28 letters the desktop app shows: from Platinum on it does without the count', () => {
  const first = (n: number) => Object.fromEntries(CATALOG.slice(0, n).map(a => [a.id, 1]))
  expect(widgetText({})).toBe(`🏆 Bronze · 0 pts · 0/${CATALOG.length}`)
  expect(widgetText(first(CATALOG.length))).toBe('🏆 Master · 5,315 pts')
  for (let n = 0; n <= CATALOG.length; n++) {
    const text = widgetText(first(n))
    expect([...text].length, text).toBeLessThanOrEqual(28)
    expect(text.endsWith(` · ${n}/${CATALOG.length}`), text).toBe(points(first(n)) < 1500)
  }
})

test('the trophy card shows off the rank, the streak and the best three, and keeps secrets', () => {
  const g = new Game(NOON)
  expect(shareText(g)).toBe(`🏆 Summa Cum Claude: Bronze · 0 pts · 0/${CATALOG.length}`)
  g.base.days = { last: '2026-12-22', streak: 1, best: 12 }
  g.base.unlocked = { 'token-furnace': 2, 'memory-wipe': 9, 'prompt-engineer': 3, 'its-alive': 1, 'swarm-intelligence': 5, 'small-sun': 1 }
  add(g, 'prompts') // First Contact, not saved yet
  expect(shareText(g)).toBe(
    [
      `🏆 Summa Cum Claude: Silver · 255 pts · 7/${CATALOG.length}`, '🔥 Best streak: 12 days', '💎 Small Sun: Burn 10B tokens', '🥇 Prompt Engineer: Send 2,500 prompts',
      '🥈 Token Furnace: Burn 100M tokens', '🔒 And 1 secret. My lips are sealed.',
    ].join('\n'),
  )
  g.base.unlocked = { 'memory-wipe': 9, 'the-answer': 1, 'magic-word': 1 }
  expect(shareText(g)).toContain('\n🥉 Memory Wipe: Run /clear for the first time\n🔒 And 2 secrets. My lips are sealed.')
})

test('the trophy case as text keeps the secrets until the spoilers are on', () => {
  const g = new Game(NOON)
  const secret = CATALOG.filter(a => a.secret)
  own(g, ['the-answer'])
  expect(secret.filter(a => summaryText(g).includes(a.name)).map(a => a.id)).toEqual(['the-answer'])
  add(g, 'spoilers')
  expect(secret.every(a => summaryText(g).includes(`${a.name}  +${a.points}  ${a.rule}`))).toBe(true)
  add(g, 'spoilers')
  expect(secret.filter(a => summaryText(g).includes(a.name)).map(a => a.id)).toEqual(['the-answer', 'spoiler-alert'])
})

test('progress never rounds up to a goal that is still ahead', () => {
  const g = new Game(0)
  g.add('tokens', 99_960_000)
  expect(progressOf(g, BY_ID.get('token-furnace')!)).toEqual({ value: 99_960_000, max: 100_000_000, valueText: '99.9M / 100M' })
  expect(progressOf(g, BY_ID.get('kindling')!)!.valueText).toBe('10M / 10M')
  expect(progressOf(g, BY_ID.get('first-contact')!)).toBeUndefined() // one prompt is all it takes
})

test('an unlock nobody was there for waits for an Enter, in any session', () => {
  const save = (g: Game, now: number) => {
    const snap = g.snapshot(g.isHere(now))
    return g.commit(merge(g.base, snap), snap, g.version + 1, now)
  }
  const g = new Game(NOON)
  expect(g.isHere(0)).toBe(false)
  g.enter(0)
  prompt(g)
  expect(save(g, 1)).toEqual({ at: 1, won: ['first-contact'], missed: [] })
  expect(g.base.sets.unseen).toBeUndefined() // they had just pressed Enter: they saw it

  const T = TOAST_MS + 1
  bash(g, 'ls')
  expect(save(g, T)).toEqual({ at: T, won: ['its-alive', 'hello-terminal', 'hat-trick'], missed: [] })
  expect(g.base.sets.unseen).toEqual(['its-alive', 'hello-terminal', 'hat-trick'])
  const before = g.base

  // Another session, where the person presses Enter: it shows them there, once.
  const other = new Game(NOON)
  other.base = before
  other.enter(T)
  expect(save(other, T)).toEqual({ at: T, won: [], missed: ['its-alive', 'hello-terminal', 'hat-trick'] })
  expect(other.base.sets.unseen).toBeUndefined()
  // An unlock while that toast is still up: the next one takes its place, so it shows both.
  edit(other, 'notes.txt')
  expect(save(other, T + 500)).toEqual({ at: T + 500, won: ['pair-programmer'], missed: ['its-alive', 'hello-terminal', 'hat-trick'] })
  prompt(other)
  expect(save(other, T + 600)).toBeUndefined() // nothing new: no toast

  // An Enter in the session that showed the toast: seen if it's still up, maybe missed if it's gone.
  g.enter(T + 5000)
  expect(save(g, T + 5000)).toBeUndefined()
  expect(g.base.sets.unseen).toBeUndefined()
  const seen = g.base
  g.base = before
  g.enter(2 * T)
  expect(save(g, 2 * T)?.missed).toHaveLength(3)

  // A session that hasn't heard of those yet gets there too. They've been seen, so they don't come back.
  const late = new Game(NOON)
  bash(late, 'ls')
  late.base = seen // its save missed, so it read again
  expect(save(late, 3 * T)).toBeUndefined()
  expect(late.base.sets.unseen).toBeUndefined()
})

test('days: streaks across months, gaps and old days', () => {
  const NONE = { last: '', streak: 0, best: 0 }
  const day = (d: typeof NONE, ...keys: string[]) => (({ last, streak, best }) => ({ last, streak, best }))(markDays(d, keys))
  let d = NONE
  for (const key of ['2026-02-27', '2026-02-28', '2026-03-01']) d = day(d, key)
  expect(d).toEqual({ last: '2026-03-01', streak: 3, best: 3 })
  expect(day(d, '2026-03-01')).toEqual(d) // that day again
  expect(day(d, '2026-03-03')).toEqual({ last: '2026-03-03', streak: 1, best: 3 })
  expect(day(d)).toEqual(d)
  expect(day(NONE)).toEqual(NONE)
  // Days from before, as a scan finds them, in any order: a streak of their own, one that runs into the last one, both.
  expect(day(d, '2026-02-01')).toEqual(d)
  expect(day(d, '2026-01-04', '2026-01-01', '2026-01-03', '2026-01-02')).toEqual({ ...d, best: 4 })
  expect(day(d, '2026-02-26', '2026-02-24', '2026-02-25', '2026-02-20')).toEqual({ last: '2026-03-01', streak: 6, best: 6 })
  expect(day({ ...d, best: 40 }, '2026-02-26')).toEqual({ last: '2026-03-01', streak: 4, best: 40 })
  // One at a time or all at once, it comes to the same.
  const keys = ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-03']
  expect(keys.reduce((x, key) => day(x, key), NONE)).toEqual(day(NONE, ...keys.toReversed()))
})

test('weekends add up across sessions, each one once', () => {
  const day = (p: ReturnType<typeof empty>, ...days: string[]) => merge(p, { stats: {}, sets: {}, days, options: {}, claims: new Map() })
  let p = day(empty(1), '2026-12-19') // a Saturday
  expect(p.sets.weekends).toBeUndefined()
  p = day(p, '2026-12-20')
  p = day(p, '2026-12-20', '2026-12-21') // two more sessions had that Sunday too
  p = day(p, '2026-12-19', '2026-12-20')
  expect(p.sets.weekends).toEqual(['2026-12-20'])
  p = day(p, '2026-12-27') // without its Saturday
  p = day(p, '2027-01-03', '2027-01-02', '2027-01-04') // all of it in one long session
  expect(p.sets.weekends).toEqual(['2026-12-20', '2027-01-03'])
  // What a session sees before its save is what the profile holds after it.
  const g = new Game(0)
  g.base = day(empty(1), '2026-12-20', '2026-12-26')
  g.day('2026-12-27')
  expect(g.stat('weekends')).toBe(1)
  g.base = merge(g.base, g.snapshot())
  expect(g.stat('weekends')).toBe(1)
})

test('merge adds two sessions together and keeps the first unlock time', () => {
  const stored = { ...empty(5), stats: { prompts: 7 }, sets: { languages: ['Go'] }, unlocked: { 'first-contact': 100 } }
  const out = merge(stored, {
    stats: { prompts: 2, tools: 3 },
    sets: { languages: ['Go', 'Rust'] },
    days: ['2026-12-22', '2026-12-21'],
    options: {},
    claims: new Map([['first-contact', 200], ['its-alive', 300]]),
  })
  expect(out.stats).toEqual({ prompts: 9, tools: 3 })
  expect(out.sets).toEqual({ languages: ['Go', 'Rust'], unseen: ['its-alive'] })
  expect(out.days).toEqual({ last: '2026-12-22', streak: 2, best: 2 })
  expect(out.unlocked).toEqual({ 'first-contact': 100, 'its-alive': 300 })
  expect(stored.stats).toEqual({ prompts: 7 }) // the input is left as it was
})

test('a profile read back: nothing stored, another schema, or junk fields', () => {
  expect(read(undefined)).toBeUndefined()
  expect(read({ schema: 2 })).toBeNull()
  expect(read('text')).toBeNull()
  const p = read({ schema: 1, stats: { prompts: 3, bad: 'x', inf: Infinity }, sets: { models: ['opus', 4], junk: 'x' }, days: null, unlocked: { 'first-contact': 1 } })
  expect(p?.stats).toEqual({ prompts: 3 })
  expect(p?.sets).toEqual({ models: ['opus'] })
  expect(p?.days).toEqual({ last: '', streak: 0, best: 0 })
  expect(p?.unlocked).toEqual({ 'first-contact': 1 })
})

test('a day’s cost goes once the next day has one, and sets stop growing', () => {
  const cost = (stats: Record<string, number>) => ({ stats, sets: {}, days: [], options: {}, claims: new Map() })
  let p = merge(empty(1), cost({ usd: 5, 'usd:2026-12-21': 5 }))
  p = merge(p, cost({ usd: 2, 'usd:2026-12-21': 2 }))
  expect(p.stats).toEqual({ usd: 7, 'usd:2026-12-21': 7 })
  p = merge(p, cost({ usd: 1, 'usd:2026-12-22': 1 }))
  expect(p.stats).toEqual({ usd: 8, 'usd:2026-12-22': 1 })

  const g = new Game(NOON)
  for (let i = 0; i < 300; i++) g.put('skills', `s${i}`)
  expect(g.stat('set:skills')).toBe(100)
  expect(g.delta.sets.skills).toHaveLength(100)
})

test('a landed save keeps what was counted while it was out', () => {
  const g = new Game(NOON)
  prompt(g)
  g.version = 0
  const snap = g.snapshot()
  prompt(g) // counted while the save is out
  tool(g, { tool: 'Skill', skill: 'a' })
  const stored = merge(g.base, snap)
  expect(g.commit(stored, snap, 1, 0)?.won).toEqual(['first-contact'])
  expect(g.base.stats.prompts).toBe(1)
  expect(g.delta.stats).toEqual({ prompts: 1, tools: 1 })
  expect(g.stat('prompts')).toBe(2)
  expect(g.stat('set:skills')).toBe(1)
  expect(g.isUnlocked('first-contact')).toBe(true)
  expect([...g.pending.keys()]).toEqual(['its-alive']) // unlocked after the snapshot: the next save claims it
})

test('an option holds what was chosen last, and a new start keeps nothing else', () => {
  const g = new Game(NOON)
  const land = (snap = g.snapshot()) => g.commit(merge(g.base, snap), snap, g.version + 1, 0)
  expect([g.option('popups'), g.option('widget'), g.option('notifications'), g.isDirty()]).toEqual(['Animated', 'On', 'Off', false])
  g.choose('popups', 'Plain')
  expect([g.option('popups'), g.isDirty()]).toEqual(['Plain', true])
  const snap = g.snapshot()
  g.choose('popups', 'Off') // while the save is out
  land(snap)
  expect([g.base.sets, g.option('popups'), g.isDirty()]).toEqual([{ 'opt.popups': ['Plain'] }, 'Off', true])
  land()
  expect([g.base.sets, g.option('popups'), g.isDirty()]).toEqual([{ 'opt.popups': ['Off'] }, 'Off', false])

  const old = { ...g.base, stats: { prompts: 5 }, sets: { ...g.base.sets, languages: ['ts'] }, unlocked: { 'first-contact': 1 } }
  expect(restart(old, 7)).toEqual({ ...empty(7), sets: { 'opt.popups': ['Off'] } })
})

test('the stats show what was counted, each in the singular too, and nothing that no achievement counts', () => {
  expect(statsOf(new Game(NOON))).toEqual([])
  const asked = new Set<string>()
  const having = (stat: (key: string) => number, since = NOON) => ({ stat, since, base: empty(NOON) }) as Pick<Game, 'stat' | 'since' | 'base'> as Game
  const one = having(key => (asked.add(key), 1))
  expect(statsOf(one).map(s => `${s.name}, ${s.text}`)).toEqual([
    '1 token, 1 of them written by Claude', 'About $1, estimated API price', '1 prompt, in 1 session', '1 day in a row, your best streak',
    '1 tool call, 1 of them failed', '1 shell command, 1 of them in the background', '1 edit, after 1 read and 1 search', '1 green test run, with nothing failing',
    '1 commit, 1 push and 1 pull request', '1 subagent, sent off to help', '1 MCP call, to 1 server', '1 web search, and 1 page read',
    '1 language, in the files Claude edited', "1 compaction, Claude's memory, folded to fit", '1 polite prompt, with a please or a thank you',
  ])
  const older = having(key => (['tokens', 'shell', 'mcp', 'web.searches'].includes(key) ? 5 : 0))
  expect(statsOf(older).map(s => `${s.name}, ${s.text}`)).toEqual([ // what was only counted later isn't "0 of them"
    '5 tokens, read and written by Claude', '5 shell commands, run by Claude', '5 MCP calls, to the servers you connected', '5 web searches, made by Claude',
  ])
  const counted = new Set(CATALOG.map(a => a.goal?.stat))
  expect([...asked].filter(key => !counted.has(key))).toEqual([])
  // Past sessions have no prices in them.
  const scanned = having(key => +(key === 'usd'), warsaw(2026, 5, 4))
  expect(statsOf(scanned).map(s => s.text)).toEqual(['estimated API price since Dec 22'])
})

test('past sessions: of each number the larger one stays, and what was counted since comes on top', () => {
  const live = (g: Game) => Object.fromEntries(['prompts', 'tools', 'reads', 'set:languages', 'streak', 'weekends'].map(key => [key, g.stat(key)]))
  const past = new Game(warsaw(2026, 5, 4))
  past.add('prompts', 100)
  past.add('tools', 30)
  past.add('reads', 7) // a counter the mod didn't have yet
  for (const language of ['Go', 'Rust']) past.put('languages', language)
  past.delta.days = ['2026-12-18', '2026-12-13', '2026-12-12', '2026-12-19', '2026-12-20']

  const g = new Game(NOON)
  g.base = { ...empty(NOON), stats: { prompts: 40, tools: 50 }, sets: { languages: ['Go', 'Zig'] }, days: { last: '2026-12-22', streak: 2, best: 2 } }
  g.add('prompts', 2) // not saved yet
  const had = merge(g.base, g.snapshot()).stats
  g.add('prompts', 5) // while they were read
  g.recall(past, had)
  g.check()
  // The 21st and 22nd were days with the mod; now the streak goes back to the 18th.
  const all = { prompts: 105, tools: 50, reads: 7, 'set:languages': 3, streak: 5, weekends: 2 }
  expect(live(g)).toEqual(all)
  expect(g.isUnlocked('habit-forming')).toBe(true)
  expect(g.since).toBe(warsaw(2026, 5, 4))

  g.base = merge(g.base, g.snapshot())
  g.delta = new Game(0).delta
  expect(live(g)).toEqual(all)
  g.recall(past, g.base.stats) // once more
  expect(live(g)).toEqual(all)
  expect(g.delta.stats).toEqual({})
  expect(g.since).toBe(warsaw(2026, 5, 4))

  expect(scanText(g, 1, 1)).toBe("🏆 Counted 1 past session, back to May 4. You had already earned 1 more achievement, and you're Bronze now.")
  expect(scanText(g, 1_234, 12)).toBe("🏆 Counted 1,234 past sessions, back to May 4. You had already earned 12 more achievements, and you're Bronze now.")
  expect(scanText(g, 234, 0)).toBe('🏆 Counted 234 past sessions, back to May 4. No new achievements in there.')
})
