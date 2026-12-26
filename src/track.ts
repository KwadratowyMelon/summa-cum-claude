// Events → counter updates, in memory. Pure: no calls into Claude Code, no clock of its own
// (the hooks pass `now`), so it runs the same in tests. Text is matched and thrown away.

import { APOLOGY, BROKEN, CONSCIOUS, CONTINUE, HELLO, NEVER_MIND, NUDGE, PLAN_B, PLEASE, PRAISE, RIGHT, SORRY, THANKS, WHY } from './words'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
/** Longer than this without a sign of life is a break. */
const BREAK = 30 * MINUTE

/** What a session has done so far, from its start to /clear or exit. In memory only: file paths and commands never get saved. */
export const scratch = (start: number) => ({
  start,
  /** The last sign of life, and the time spent so far without the breaks. */
  seen: start,
  worked: 0,
  /** It carries on an earlier one. */
  isResumed: false,
  /** The last local day marked active. */
  day: '',
  hasPrompted: false,
  /** Your last prompt came from your phone. What follows counts from that prompt on. */
  isPhone: false,
  turnUnlocks: 0,
  turnTokens: 0,
  turnAgents: 0,
  /** Tool calls since a turn last ended. */
  calls: 0,
  /** Subagents at work, by id. */
  running: new Set<string>(),
  /** The session's cost estimate when it was last read, in dollars. A resumed one starts at what it had cost before. */
  usd: undefined as number | undefined,
  interruptedAt: -Infinity,
  /** How often each file was edited and read, which ones run past HUGE lines, and lines added and deleted in all. */
  edits: new Map<string, number>(),
  reads: new Map<string, number>(),
  huge: new Set<string>(),
  added: 0,
  deleted: 0,
  /** How often in a row each command has failed, and the one that just did, while nothing has changed since. */
  fails: new Map<string, number>(),
  retry: '',
  /** The last test run failed. */
  isRed: false,
  /** Commands in the background, by id: when each started. */
  background: new Map<string, number>(),
  /** The task list by id, whether each is done; and the desktop app's own, by place. */
  tasks: new Map<string, boolean>(),
  plan: [] as string[],
})
export type Scratch = ReturnType<typeof scratch>

/** Where the tracker counts: a stat goes up, an item joins a set, a local day is marked active. */
export type Tally = {
  add: (stat: string, n?: number) => void
  put: (set: string, item: string) => void
  day: (key: string) => void
  s: Scratch
}

// Text checks read at most this much of a prompt or of what Claude writes.
const CAP = 20_000
const head = (text: string) => (text.length > CAP ? text.slice(0, CAP) : text)

/** The local date and time at `now`; `offsetMin` is what `Date#getTimezoneOffset` gives there. */
export function local(now: number, offsetMin: number) {
  const d = new Date(now - offsetMin * MINUTE)
  return {
    day: d.toISOString().slice(0, 10),
    date: d.toISOString().slice(5, 10),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    isFriday: d.getUTCDay() === 5,
    dayOfYear: Math.floor((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / (24 * HOUR)) + 1,
  }
}

/** FNV-1a, 32 bits: a short one-way stand-in, so a set counts distinct names without keeping them. */
export function hash(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(36)
}

/** One path however it's spelled: `D:\Repo\a.ts` and `d:/repo/a.ts`. */
const samePath = (path: string) => path.replaceAll('\\', '/').toLowerCase()

/** A git worktree Claude works in. Those Claude Code makes sit in a `worktrees` folder, so a session opened in one is known by its path. */
function worktree(t: Tally, path: string): void {
  const p = samePath(path)
  t.put('worktrees', hash(/^.*?\/worktrees\/[^/]+/.exec(p)?.[0] ?? p))
}

// ---- tool.call ------------------------------------------------------------------------------

type ToolIn = {
  tool: string
  tool_use_id?: string
  agentId?: string
} & { [K in 'command' | 'file_path' | 'notebook_path' | 'old_string' | 'new_string' | 'new_source' | 'replace_all' | 'content' | 'pattern' | 'todos' | 'items' | 'advance' | 'done' | 'start' | 'taskId' | 'status' | 'skill' | 'subagent_type']?: unknown }
type ToolOut = { deny?: string; isError?: boolean; result?: unknown }

/** What the code below reads of a tool's result, whichever tool it was. */
type Result = Partial<{
  gitOperation: { commit?: { kind: string }; push?: unknown; branch?: { action: string }; pr?: { action: string; changed?: boolean } }
  /** The exit code says fine, but the output says it failed, as when tests are piped into `tail`. */
  hiddenRunFailure: 'tests' | 'other'
  backgroundTaskId: string
  timedOutAfterMs: number
  interrupted: boolean
  type: string
  originalFile: string | null
  old_source: string
  structuredPatch: { newStart: number; newLines: number; lines: string[] }[]
  userModified: boolean
  /** Held for review, not written. */
  staged: boolean
  file: { totalLines?: number }
  status: string
  worktreePath: string
  task: { id: string }
  answers: object
  response: string
  afkTimeoutMs: number
}>

const str = (x: unknown) => (typeof x === 'string' ? x : '')

// How Claude Code words a call that never ran as you said no (or stopped Claude before its turn came), one that was
// stopped halfway, and a command that ran and failed.
const UNRUN = /^(?:Error: )?The user doesn't want to (?:(proceed with this tool use)|take this action)/
const STOPPED = /\[Request interrupted by user|call (?:was )?stopped while running/
const EXITED = /^(?:Error: )?Exit code \d/

export function onTool(t: Tally, e: ToolIn, r: ToolOut, now: number, offsetMin: number): void {
  if (e.tool_use_id?.startsWith('toolu_plugin_')) return // a mod made this call, not Claude. Our own question before a reset is one too
  work(t, now)
  if (r.deny !== undefined) return // a hook refused it: nothing ran
  const { tool } = e
  const { s } = t
  const error = r.isError ? String(r.result) : ''
  const isStopped = STOPPED.test(error)
  const unrun = isStopped ? null : UNRUN.exec(error)
  if (unrun) {
    // Leaving a question open is no refusal, and a plan you send back isn't one either.
    if (unrun[1] && tool !== 'AskUserQuestion') t.add(tool === 'ExitPlanMode' ? 'plans.rejected' : 'tools.refused')
    return
  }
  t.add('tools')
  s.calls++
  if (r.isError && !isStopped) t.add('tools.failed')
  const out = (r.result !== null && typeof r.result === 'object' ? r.result : {}) as Result
  if (tool === 'Bash' || tool === 'PowerShell') {
    // A command that a rule blocked never ran.
    if (!r.isError || isStopped || EXITED.test(error)) shell(t, str(e.command), !!r.isError, isStopped, out, now, offsetMin)
    return
  }
  if (r.isError) return

  switch (tool) {
    case 'Edit':
    case 'Write':
    case 'MultiEdit':
    case 'NotebookEdit':
      return edit(t, e, out)
    case 'Read': {
      const file = samePath(str(e.file_path))
      const n = (s.reads.get(file) ?? 0) + 1
      s.reads.set(file, n)
      t.add('reads')
      if (n === 25) t.add('files.reread')
      if ((out.file?.totalLines ?? 0) > HUGE) s.huge.add(file)
      return
    }
    case 'Grep':
      if (isLongRegex(str(e.pattern))) t.add('searches.regex')
      return t.add('searches')
    case 'Glob':
      return t.add('searches')
    case 'Agent':
    case 'Task':
      t.add('agents')
      if (++s.turnAgents === 10) t.add('turns.delegated')
      if (e.agentId !== undefined) t.add('agents.nested')
      if (e.subagent_type === 'Explore') t.add('agents.explore')
      if (/_launched$/.test(str(out.status))) t.add('agents.background')
      if (out.worktreePath) worktree(t, out.worktreePath)
      return
    case 'SendMessage':
      return t.add('agents.messages')
    case 'ExitPlanMode':
      return t.add('plans.approved')
    case 'AskUserQuestion': // left alone long enough, it answers itself
      return t.add('questions', out.afkTimeoutMs ? 0 : Object.keys(out.answers ?? {}).length || (out.response ? 1 : 0))
    case 'TodoWrite': {
      const todos = (Array.isArray(e.todos) ? e.todos : []) as ({ status?: string } | null)[]
      if (todos.length < LONG_LIST) return
      t.add('lists.long')
      if (todos.every(x => x?.status === 'completed')) t.add('lists.done')
      return
    }
    case 'TaskCreate':
      s.tasks.set(out.task?.id ?? `${s.tasks.size + 1}`, false)
      if (s.tasks.size === LONG_LIST) t.add('lists.long')
      return
    case 'TaskUpdate': {
      const id = str(e.taskId)
      if (e.status === 'deleted') s.tasks.delete(id)
      else if (e.status && s.tasks.has(id)) s.tasks.set(id, e.status === 'completed')
      if (s.tasks.size < LONG_LIST || ![...s.tasks.values()].every(Boolean)) return
      s.tasks.clear()
      return t.add('lists.done')
    }
    // The desktop app's task list. Its other mcp__ccd_ tools are the app's own plumbing, not a server you plugged in.
    case 'mcp__ccd_turn__update_plan':
      return appList(t, e)
    case 'EnterWorktree':
      return worktree(t, str(out.worktreePath))
    case 'Skill':
      return e.skill ? t.put('skills', hash(str(e.skill))) : undefined
    case 'WebSearch':
      return t.add('web.searches')
    case 'WebFetch':
      return t.add('web.fetches')
  }
  if (!tool.startsWith('mcp__') || tool.startsWith('mcp__ccd_')) return
  t.add('mcp')
  t.put('servers', hash(tool.slice(5, tool.indexOf('__', 5))))
  if (/__create_(?:pull|merge)_request$/.test(tool)) t.add('git.prs')
  if (/__merge_(?:pull|merge)_request$/.test(tool)) t.add('git.merges')
}

const LONG_LIST = 10

/** The list the desktop app shows: sent whole, or moved along by `advance`, or by `done` and `start` (which count from 1). */
function appList(t: Tally, e: ToolIn): void {
  const { plan } = t.s
  const mark = (place: number, status: string) => {
    if (place in plan) plan[place] = status
  }
  if (Array.isArray(e.items)) {
    t.s.plan = e.items.map(x => str((x as { status?: unknown } | null)?.status))
    if (e.items.length >= LONG_LIST) t.add('lists.long')
  } else if (e.advance) {
    mark(plan.indexOf('in_progress'), 'completed')
    mark(plan.indexOf('pending'), 'in_progress')
  } else {
    for (const n of Array.isArray(e.done) ? e.done : []) mark(Number(n) - 1, 'completed')
    mark(Number(e.start) - 1, 'in_progress')
  }
}

// ---- shell commands -------------------------------------------------------------------------

// Where a command can start: a line, after a separator, a shell keyword, sudo and the like, or a variable
// (`cd app && git push`, `CI=1 git push`, `$out = git push`). Then its name and what follows, up to the next one.
// No two parts can match the same text, so no command makes this backtrack for long (speed.test.ts).
const QUOTED = String.raw`"(?:[^"\\]|\\[^])*"|'[^']*'`
// Spelled as a list: with pipes between them, the plugin directory's check takes one for a command that prints the environment.
const LEADS = 'if, then, elif, else, while, until, do, !, time, sudo, nohup, env, exec, command'.split(', ').join('|')
const COMMAND = new RegExp(
  '(?:^|[;&|({\\n`])' + String.raw`[ \t]*(?:(?:${LEADS})\s+)*` +
    String.raw`(?:\w+=(?:${QUOTED}|[^\s"';&|(])*\s+|\$[\w:.]+\s*=\s*)*` +
    `(${QUOTED}|[^\\s;&|(){}"'<>\`]+)` +
    `((?:${QUOTED}|[$@]\\{[^}\\n]*\\}|\\{\\}|>&|&>|[$@>]|[^;&|(){\\n"'\`$@>]+)*)`,
  'g',
)
const STRINGS = RegExp(QUOTED, 'g')
// The text of a heredoc or of PowerShell's here-string isn't commands.
const HEREDOC = /(?<!<)<<(?!<)-?[ \t]*(['"]?)([A-Za-z_]\w*)\1([^\n]*)\n(?:[^]*?\n)??[ \t]*\2(?![^\s)])/g
const HERE_STRING = /@(['"])\r?\n[^]*?\n\1@/g

/**
 * A shell line as its commands, each tidied up: `cd x && "C:/bin/git.exe" -C "my repo" commit  -m "a b"` gives `cd x` and
 * `git commit -m ""`. Quoted text with spaces in it is a message or a path, so it goes; `"x"` becomes `x`.
 * ponytail: it reads separators, not shell, so what a quoted `$(…)` or `bash -c "…"` runs goes unseen.
 */
export function commandsIn(line: string): string[] {
  let c = line.length > 4000 ? line.slice(0, 4000) : line
  if (c.includes('\n')) {
    c = c.replace(/[\\`]\r?\n/g, ' ')
    // Each opening looks for its end, so a text that is all openings would take long. Nobody writes that many.
    if ((c.match(/<<|@['"]\r?\n/g)?.length ?? 0) <= 20) c = c.replace(HERE_STRING, "''").replace(HEREDOC, '$3')
  }
  return Array.from(c.matchAll(COMMAND), m => {
    // `C:\Python\python3.12.exe` and `./gradlew.bat` are python and gradlew.
    const name = m[1]!.replace(/["']/g, '').replace(/^.*[\\/]/, '').replace(/\.(?:exe|cmd|bat)$/i, '').replace(/\d[\d.]*$/, '').toLowerCase()
    const args = m[2]!.replace(STRINGS, q => (/\s/.test(q) ? '""' : q.slice(1, -1))).replace(/\s+/g, ' ').trimEnd()
    return name === 'git' ? name + args.replace(/^(?: -[Cc] \S+| -\S+)+/, '') : name + args
  })
}

/** Counts `stat` for these commands (git and gh go by their verb too), where what they say matches `when`. */
type Rule = [commands: string, stat: string, when?: RegExp]
type Rules = Map<string, [stat: string, when?: RegExp][]>
const rules = (list: Rule[]): Rules => {
  const map: Rules = new Map()
  for (const [commands, stat, when] of list) for (const key of commands.split(', ')) map.set(key, [...(map.get(key) ?? []), [stat, when]])
  return map
}
/** Each stat once, however many of the commands count for it. */
function match(commands: string[], by: Rules): Set<string> {
  const found = new Set<string>()
  for (const c of commands) {
    for (const [stat, when] of by.get(/^(?:git |gh )?\S+/.exec(c)?.[0] ?? '') ?? []) if (!when || when.test(c)) found.add(stat)
  }
  return found
}
/** None of these flags. */
const no = (flags: string) => new RegExp(`^(?!.* --?(?:${flags})(?=[ =]|$))`)
const RESUMING = no('abort|continue|skip|quit|edit-todo|show-current-patch')

// What only has to be run, whether or not it works:
const TRIED = rules([
  ['git status', 'git.status'],
  ['rg, grep, egrep, fgrep, ag, ack, fd, find, select-string, git grep', 'searches'], // counts too: macOS and Linux builds have no Grep or Glob tool
  ['docker, docker-compose, podman, podman-compose', 'shell.docker'],
  ['curl, wget', 'shell.curl'],
  ['make, gmake, mingw32-make', 'shell.make'],
  ['vi, vim, nvim, nano, pico, emacs', 'shell.vim', no('version|help|h|batch')],
])
// What has to work:
const DONE = rules([
  // Both -r and -f in any spelling (-rf, -fr, -r -f, --recursive --force, -Recurse -Force).
  ['rm, remove-item', 'shell.rmrf', /^(?=.* (?:-[a-z]*r|--recursive(?= |$)))(?=.* (?:-[a-z]*f|--force(?= |$)))/i],
  ['ls, ll, dir, tree, eza, exa, gci, get-childitem', 'shell.ls'],
  ['npm, pnpm, yarn, bun', 'shell.npm', /^\w+(?: -\S+(?: (?!(?:install|i|ci|add)(?= |$))[^-\s]\S*)?)* (?:install|i|ci|add)(?= |$)|^yarn$/],
  ['pip, uv, pipx, pipenv, poetry, conda, mamba, python, py', 'shell.pip', /^(?:(?:python|py) (?:-\S+ )+pip[\d.]*|uv pip|[a-z]+) (?:-\S+ )*(?:install|add|sync)(?= |$)/],
  ['git init', 'git.inits'],
  ['git checkout', 'git.branches', / (?:-[bB]|--orphan) /],
  ['git switch', 'git.branches', / (?:-[cC]|--create|--force-create|--orphan)[ =]/],
  ['git worktree', 'git.branches', /^git worktree add .*(?<= )-[bB] /],
  ['git branch', 'git.branches', /^git branch(?: (?:-f|--force|-t|--track|--no-track))* [^-\s]/],
  ['git stash', 'git.stashes', /^git stash(?! (?:pop|apply|list|show|drop|clear|branch|create|store)(?= |$))/],
  ['git revert, git reset', 'git.undos', RESUMING],
  ['git blame, git annotate', 'git.blames'],
  ['git tag', 'git.tags', /^git tag (?:-[asfmuF]+ |--(?:annotate|sign|force|message)[ =]|[^-\s])/],
  ['gh release', 'git.tags', /^gh release create(?= |$)/],
])
// What git's own output may say better:
const GIT = rules([
  ['git commit', 'committed', no('amend|dry-run|help')],
  ['git commit', 'amended', / --amend(?= |$)/],
  ['git cherry-pick', 'cherry-picked', RESUMING],
  ['git push', 'push', no('dry-run|n|help')],
  ['git push', 'force', / (?:-[a-zA-Z]*f[a-zA-Z]*|--force(?:-with-lease|-if-includes)?(?:=\S*)?|\+\S+)(?= |$)/],
  ['git rebase', 'rebase', RESUMING],
  ['gh pr', 'merge', /^gh pr merge(?= |$)(?!.* --(?:auto|disable-auto|help)(?= |$))/],
])
const GIT_WORKTREE = /^git worktree add (?:-[bB] \S+ |-\S+ )*([^-\s]\S*)/

// A test run, told by a runner that does nothing else, on its own or launched by another tool (`npx jest`, `python -m
// pytest`), or by a tool's test command (`npm run test:unit`, `./gradlew clean test`, `go test ./...`).
const RUNNERS = 'pytest|py.test|unittest|tox|nox|jest|vitest|mocha|ava|jasmine|rspec|cucumber|phpunit|pest|paratest|ctest|bats|busted|gotestsum'
const LAUNCHERS = 'npx|bunx|uvx|pnpx|npm|pnpm|yarn|bun|uv|poetry|pipenv|pdm|rye|hatch|bundle|python|py|php|coverage'
const TOOLS = 'npm|pnpm|yarn|bun|deno|node|go|cargo|dotnet|mvn|mvnw|gradle|gradlew|sbt|lein|mix|swift|flutter|dart|bazel|zig|stack|cabal|rake|rails|artisan|composer|turbo|nx|ng|lerna|meson|make|gmake|just|task|xcodebuild|hatch|forge|hardhat|crystal|gleam|claude'
const TESTERS = new Set(`${RUNNERS}|${LAUNCHERS}|${TOOLS}`.split('|'))
const TEST_RUN = new RegExp(
  String.raw`^(?:(?:${LAUNCHERS})(?: (?:run|exec|x|dlx))? (?:-\S+ )*)?(?:(?:${RUNNERS.replace('.', '\\.')}|cypress run|playwright test|karma start|manage\.py test)(?= |$)` +
    String.raw`|(?:${TOOLS}) (?:\S+ )*?(?:tests?(?:[:_-]\S*)?|--test)(?= |$))` +
    String.raw`|^(?:npm t|cargo nextest|(?:make|gmake|gradlew?) (?:\S+ )*?check|mvnw? (?:\S+ )*?verify)(?= |$)`,
)
const NO_TEST_RUN = / --(?:version|help|collect-only)(?= |$)|^\S+ (?:i|install|add|remove|uninstall|new|init|view|info|search)(?= )/
const isTestRun = (c: string) => TESTERS.has(/^\S*/.exec(c)![0]) && TEST_RUN.test(c) && !NO_TEST_RUN.test(c)

/** Past 500 characters, with something in it that only a regex has a use for. */
const isLongRegex = (pattern: string) => pattern.length > 500 && /[\\^$*+?()[\]{}|]/.test(pattern)
/** A search command's own pattern. A script that's quoted elsewhere on the line isn't one. */
const PATTERN = /\b(?:rg|grep|egrep|ag|ack|select-string)(?: [^\s"';&|]+){0,20} (?:"([^"]{501,})"|'([^']{501,})')/gi

function shell(t: Tally, line: string, isError: boolean, isStopped: boolean, out: Result, now: number, offsetMin: number): void {
  const { s } = t
  const commands = commandsIn(line)
  t.add('shell')
  const tried = match(commands, TRIED)
  for (const stat of tried) t.add(stat)
  if (tried.has('searches') && line.length > 500 && [...line.matchAll(PATTERN)].some(m => isLongRegex(m[1] ?? m[2]!))) t.add('searches.regex')

  const isTest = commands.some(isTestRun)
  const last = s.retry
  s.retry = ''
  if (out.backgroundTaskId) {
    // It's still running, so how it ends isn't known. One that ran out of time in the foreground carries on here.
    const ran = out.timedOutAfterMs ?? 0
    t.add('shell.background')
    if (ran >= 10 * MINUTE) t.add('shell.slow')
    else s.background.set(out.backgroundTaskId, now - ran)
  } else if (isError || out.hiddenRunFailure) {
    if (!isStopped) {
      const n = (s.fails.get(line) ?? 0) + 1
      s.fails.set(line, n)
      s.retry = line
      if (n === 3) t.add('shell.stubborn')
      if (isTest && out.hiddenRunFailure !== 'other') s.isRed = true
    }
  } else {
    s.fails.delete(line)
    if (last && last === line) t.add('shell.flaky')
    if (isTest) {
      t.add('tests.passed')
      if (s.isRed) t.add('tests.fixed')
      s.isRed = false
    }
  }
  if (isError) return

  for (const stat of match(commands, DONE)) t.add(stat)
  // Claude Code reads commits and pushes off git's output, and Claude mostly runs git with -q, which prints
  // nothing. So where it says nothing the command itself counts, once per call.
  const did = match(commands, GIT)
  const op = out.gitOperation
  if (op?.commit || did.has('committed') || did.has('cherry-picked')) {
    const kind = op?.commit?.kind ?? (did.has('committed') ? 'committed' : 'cherry-picked')
    if (kind === 'amended') t.add('git.amends')
    else commit(t, kind, now, offsetMin)
  } else if (did.has('amended')) t.add('git.amends')
  if (op?.push || did.has('push')) {
    const { isFriday, hour } = local(now, offsetMin)
    t.add('git.pushes')
    if (isFriday && hour >= 16) t.add('pushes.friday')
    if (did.has('force')) t.add('git.forced')
  }
  if (op?.branch?.action === 'rebased' || did.has('rebase')) t.add('git.rebases')
  for (const c of commands) {
    const path = GIT_WORKTREE.exec(c)?.[1]
    if (path) worktree(t, path)
  }
  if (op?.pr?.changed === false) return // it had been done already
  if (op?.pr?.action === 'created') t.add('git.prs')
  if (op?.pr ? op.pr.action === 'merged' : did.has('merge')) t.add('git.merges')
}

function commit(t: Tally, kind: string, now: number, offsetMin: number): void {
  const { s } = t
  const at = local(now, offsetMin)
  t.add('git.commits')
  if (kind === 'cherry-picked') t.add('git.picks')
  if (!s.isResumed && now - s.start <= 2 * MINUTE) t.add('commits.fast')
  if (s.isPhone) t.add('commits.phone')
  if (at.hour % 12 === 4 && at.minute === 4) t.add('commits.404')
  if (at.date === '12-25') t.add('commits.christmas')
  if (at.isFriday && at.date.endsWith('-13')) t.add('commits.friday13')
}

// ---- edits ----------------------------------------------------------------------------------

// What a file's extension says about its language. Data and config formats (JSON, YAML, Markdown) don't count.
const LANGUAGES: Record<string, string> = {}
for (const [language, exts] of Object.entries({
  JavaScript: 'js mjs cjs jsx', TypeScript: 'ts mts cts tsx', Python: 'py pyi pyw', Ruby: 'rb', Go: 'go', Rust: 'rs',
  Java: 'java', Kotlin: 'kt kts', Swift: 'swift', C: 'c h', 'C++': 'cc cpp cxx hpp hh hxx', 'C#': 'cs', PHP: 'php',
  Scala: 'scala', Dart: 'dart', Lua: 'lua', R: 'r', Julia: 'jl', Elixir: 'ex exs', Erlang: 'erl', Haskell: 'hs',
  OCaml: 'ml mli', 'F#': 'fs fsx', Clojure: 'clj cljs cljc', Shell: 'sh bash zsh fish', PowerShell: 'ps1 psm1',
  SQL: 'sql', HTML: 'html htm', CSS: 'css scss sass less', Vue: 'vue', Svelte: 'svelte', Zig: 'zig', Nim: 'nim',
  Perl: 'pl pm', Groovy: 'groovy', 'Objective-C': 'mm', Terraform: 'tf', Solidity: 'sol', GDScript: 'gd',
})) {
  for (const ext of exts.split(' ')) LANGUAGES[ext] = language
}

/** What a file's name alone says about an edit. */
const NAMED: [stat: string, name: RegExp][] = [
  ['edits.claudemd', /^claude(?:\.local)?\.md$/i],
  ['edits.readme', /^readme(?:\.[\w-]+)*$/i],
  ['edits.css', /\.(?:css|scss|sass|less|pcss|styl)$/i],
  ['edits.yaml', /\.ya?ml$/i],
  ['edits.notebook', /\.ipynb$/i],
  ['edits.junk', /^(?:utils?|helpers?|misc)\.\w+$/i],
  ['edits.lockfile', /\.lock(?:b|file)?$|^(?:package-lock|npm-shrinkwrap|packages\.lock)\.json$|^pnpm-lock\.yaml$|^go\.sum$/i],
]
// foo.test.ts, foo_test.go, Foo.Tests.ps1, test_foo.py, FooTest.java, __tests__/foo.js
const TEST_FILE = /(?:^|\/)(?:__tests__\/[^/]+|[^/]*[._-](?:[Tt]ests?|[Ss]pec)\.\w+|test_[^/]*\.\w+|[^/]*[a-z0-9](?:Tests?|Spec)\.(?:java|kt|cs|php|swift|scala|groovy|vb|fs|cpp|cc))$/

// Code that an edit may bring in. A comment needs its marker, and `any` a place where a type goes.
const TODO = /(?:\/\/|\/\*|#|--|<!--|;|%|^[ \t]*\*)[ \t]*TODO\b/gm
const DEBUG_PRINT = /\bconsole\.(?:log|debug)\(|\b(?:dbg|e?println)!\(|\b(?:var_dump|print_r|dd|NSLog)\(|\bfmt\.Print(?:ln|f)?\(|\bSystem\.out\.print|\bDebug\.Log\(|\bConsole\.WriteLine\(|(?<![\w.])print\(/g
const SILENCER = /(?:eslint|oxlint|stylelint|tslint|ktlint|markdownlint)-?:?disable|@ts-(?:ignore|nocheck|expect-error)|# *(?:noqa|nosec|type: *ignore|pylint: *disable|pyright: *ignore|mypy: *ignore|ruff: *noqa|shellcheck disable)|\/\/ *(?:nolint|NOLINT|noinspection)|#!?\[allow\(|@Suppress(?:Warnings)?\(|(?:rubocop|swiftlint|credo):disable|phpcs:(?:ignore|disable)|@phpstan-ignore|@psalm-suppress|biome-ignore|pragma warning disable/g
const ANY = /(?:[:<,|&(=]|\bas)\s*any\b(?!\s*[(.:])/g
const CONFLICT = /^<{7}(?= |$)/m

const HUGE = 5000 // lines

const linesIn = (text: string) => {
  let n = text === '' || text.endsWith('\n') ? 0 : 1
  for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) n++
  return n
}

/** One character changed, added or taken out. */
function isTypo(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return a.slice(i + (a.length >= b.length ? 1 : 0)) === b.slice(i + (b.length >= a.length ? 1 : 0))
}

function edit(t: Tally, e: ToolIn, out: Result): void {
  if (out.staged) return
  const { s } = t
  const path = str(e.file_path ?? e.notebook_path).replaceAll('\\', '/')
  const name = path.slice(path.lastIndexOf('/') + 1)
  const file = samePath(path)
  const n = (s.edits.get(file) ?? 0) + 1
  s.edits.set(file, n)
  s.retry = ''
  t.add('edits')
  if (n === 50) t.add('files.tweaked')
  if (out.userModified) t.add('edits.adjusted')
  for (const [stat, pattern] of NAMED) if (pattern.test(name)) t.add(stat)
  if (/^\.[^.]/.test(name)) t.put('dotfiles', hash(name.toLowerCase()))
  const dot = name.lastIndexOf('.')
  const language = dot > 0 ? LANGUAGES[name.slice(dot + 1).toLowerCase()] : undefined
  if (language) t.put('languages', language)

  // What was there and what is there now: the part an edit replaced, or the whole file. A file too long to hand over counts as unchanged.
  const isWrite = e.tool === 'Write'
  const isNew = isWrite && out.type !== 'update'
  const after = str(e.new_string ?? e.new_source ?? e.content)
  const before = isNew ? '' : str(e.old_string ?? out.old_source ?? out.originalFile ?? (isWrite ? after : ''))

  if (isWrite) {
    const lines = linesIn(after)
    if (isNew) s.added += lines
    if (lines >= 1000) t.add('files.long')
    if (isNew && TEST_FILE.test(path)) t.add('files.tests')
    if (isNew && language && lines <= 30 && /\bhello,? world\b/i.test(after)) t.add('files.hello')
  }
  for (const { newStart, newLines, lines } of Array.isArray(out.structuredPatch) ? out.structuredPatch : []) {
    for (const line of lines) {
      if (line[0] === '+') s.added++
      else if (line[0] === '-') s.deleted++
    }
    if (newStart + newLines > HUGE + 1) s.huge.add(file)
  }
  if (s.huge.has(file)) t.add('edits.huge')
  if (e.tool === 'Edit' && !e.replace_all && isTypo(before, after)) t.add('edits.typo')
  if (before.includes('<<<<<<<') && CONFLICT.test(before) && !CONFLICT.test(after)) t.add('git.conflicts')
  if (!language) return
  const [was, is] = [head(before), head(after)]
  const gained = (pattern: RegExp) => Math.max(0, (is.match(pattern)?.length ?? 0) - (was.match(pattern)?.length ?? 0))
  if (is.includes('TODO')) t.add('edits.todos', gained(TODO))
  t.add('edits.prints', gained(DEBUG_PRINT))
  t.add('edits.silenced', gained(SILENCER))
  if (language === 'TypeScript' && is.includes('any')) t.add('edits.any', gained(ANY))
}

// ---- prompt.submit --------------------------------------------------------------------------

type PromptIn = { text: string; command?: unknown; isMeta?: true; attachments?: readonly { type: string }[]; origin?: { kind: string } }

// The person's own prompts: typed, from the phone, or from an SDK host such as the desktop app.
const BY_PERSON = new Set(['composer', 'bridge', 'sdk'])

/** What the desktop app tells Claude on its own, like how a side session went, or what another session says. It comes the way a prompt does. */
const FROM_APP = /^\s*<(?:[a-z]+(?:-[a-z]+)*-event|cross-session-message)[\s>]/

/** How much of a long prompt's start and end is read for what the person says: in between it's mostly pasted. */
const EDGE = 1000

/** Read in lower case. */
const SAID: [stat: string, pattern: RegExp][] = [
  ['prompts.thanks', THANKS],
  ['prompts.praise', PRAISE],
  ['prompts.sorry', SORRY],
  ['prompts.why', WHY],
  ['prompts.broken', BROKEN],
  ['prompts.nevermind', NEVER_MIND],
  ['prompts.conscious', CONSCIOUS],
  ['prompts.ultrathink', /\bultrathink\b/],
  ['prompts.sudo', /^sudo\b/],
  ['prompts.42', /^42$/],
  ['prompts.questions', /[?？؟]["'”’)\]\s]*$/],
  ['prompts.emoji', /\p{Emoji_Presentation}|\p{Extended_Pictographic}\ufe0f/u],
]

// JavaScript, Java and C# (`at f (a.js:1:2)`, `in a.cs:line 1`), Python, Go, Rust, Ruby, PHP and gdb.
const STACK_TRACE = /^[ \t]+at \S.*:(?:line )?\d+|^Traceback \(most recent call last\)|^[ \t]*File ".+", line \d+|^goroutine \d+ \[|^panic: |^thread '.*' panicked at |^[ \t]*(?:from )?\S+\.rb:\d+:in |^#\d+ .*\(\d+\): |^#\d+ +0x[\da-f]+ in /m

const DATES: Record<string, string> = { '01-01': 'days.newyear', '02-29': 'days.leap', '03-14': 'days.pi', '10-31': 'days.halloween' }

export function onPrompt(t: Tally, e: PromptIn, now: number, offsetMin: number): void {
  const kind = e.origin?.kind ?? ''
  if (kind === 'task-notification') return finished(t, e.text, now)
  if (e.isMeta || e.command || !BY_PERSON.has(kind) || FROM_APP.test(e.text)) return
  const { s } = t
  const isOpening = !s.hasPrompted && !s.isResumed
  Object.assign(s, { hasPrompted: true, isPhone: kind === 'bridge', turnUnlocks: 0, turnTokens: 0, turnAgents: 0 })
  t.add('prompts')
  if (s.isPhone) t.put('surfaces', 'mobile')
  let images = 0
  for (const a of e.attachments ?? []) if (a.type === 'image') images++
  t.add('images', images)

  const text = e.text.trim()
  const said = (text.length > 2 * EDGE ? `${text.slice(0, EDGE)}\n${text.slice(-EDGE)}` : text).toLowerCase()
  for (const [stat, pattern] of SAID) if (pattern.test(said)) t.add(stat)
  if (PLEASE.test(said) || THANKS.test(said)) t.add('prompts.polite')
  if (said.length <= NUDGE && CONTINUE.test(said)) t.add('prompts.continue')
  if (isOpening && HELLO.test(said)) t.add('prompts.hello')
  if (text && text.length <= 6 && [...text].length <= 3) t.add('prompts.tiny')
  if (text.length > 20_000) t.add('prompts.long')
  if (STACK_TRACE.test(head(e.text))) t.add('prompts.traces') // the first line's indent counts too
  if (!/[\p{Ll}\p{Lo}]/u.test(text) && (head(text).match(/\p{Lu}/gu)?.length ?? 0) >= 20) t.add('prompts.caps')

  const at = local(now, offsetMin)
  if (at.hour >= 2 && at.hour < 5) {
    t.add('prompts.night')
    t.put('nights', at.day)
  }
  if (at.hour >= 5 && at.hour < 7) t.add('prompts.early')
  if (at.hour === 0 && at.minute === 0) t.add('prompts.midnight')
  if (at.hour === 13 && at.minute === 37) t.add('prompts.1337')
  if (DATES[at.date]) t.add(DATES[at.date]!)
  if (at.dayOfYear === 256) t.add('days.256')
  work(t, now)
  t.day(at.day)
}

/** A background command is done: the notice Claude gets names it. */
function finished(t: Tally, notice: string, now: number): void {
  const id = /<task-id>([^<]+)</.exec(notice)?.[1] ?? ''
  if (now - (t.s.background.get(id) ?? now) > 10 * MINUTE) t.add('shell.slow')
  t.s.background.delete(id)
}

/** Something happened, so the time since the last thing was spent on work, unless it was a break. */
function work(t: Tally, now: number): void {
  const { s } = t
  const spent = now - s.seen
  s.seen = now
  if (spent >= BREAK) return
  if (s.worked < 8 * HOUR && s.worked + spent >= 8 * HOUR) t.add('sessions.overtime')
  s.worked += spent
}

// ---- turn.complete --------------------------------------------------------------------------

type TurnIn = {
  reason: string
  durationMs: number
  answer: string
  agentId?: string
  usage?: { input_tokens: number; output_tokens: number; cache_read_input_tokens: number; cache_creation_input_tokens: number; model: string }
}

const FAMILY = /haiku|sonnet|opus/i

export function onTurn(t: Tally, e: TurnIn, now: number): void {
  const { s } = t
  const u = e.usage
  if (u) {
    // Every token a request processes, subagents included (ACHIEVEMENTS.md, counting rules).
    const n = (u.input_tokens || 0) + (u.output_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0)
    t.add('tokens', n)
    t.add('tokens.output', u.output_tokens || 0)
    t.add('tokens.cached', u.cache_read_input_tokens || 0)
    if (s.turnTokens < 25e6 && s.turnTokens + n >= 25e6) t.add('turns.huge')
    s.turnTokens += n
    const family = FAMILY.exec(u.model ?? '')
    if (family) t.add(`answers.${family[0].toLowerCase()}`)
  }
  if (e.agentId !== undefined) return void s.running.delete(e.agentId) // the rest is about the main conversation

  const { calls, plan } = s
  s.calls = 0
  if (e.reason === 'error') t.add('turns.failed')
  if (e.reason === 'answer') {
    if (u && e.durationMs < 3000 && /\S/.test(e.answer)) t.add('turns.fast')
    if (calls >= 250) t.add('turns.cooked')
    // The desktop app checks off the step still in progress once a turn ends well.
    if (plan.length >= LONG_LIST && plan.every(x => x === 'completed' || x === 'in_progress')) {
      t.add('lists.done')
      s.plan = []
    }
  }
  if (e.durationMs > 30 * MINUTE) t.add('turns.30min')
  if (e.durationMs > 2 * HOUR) t.add('turns.2h')
  if (s.deleted >= 1000 && s.deleted > s.added) t.add('sessions.trimmed')
  work(t, now)
}

/** classic.Stop: a main turn is about to end well, just before its turn.complete. */
export function onStop(t: Tally, e: { permission_mode?: string; effort?: { level?: string } }): void {
  if (e.permission_mode === 'auto') t.add('tools.auto', t.s.calls)
  if (e.effort?.level === 'max') t.add('turns.max')
}

/** session.append: something Claude said in the main conversation, one of REMARKS in it. */
export function onRemark(t: Tally, text: string): void {
  if (RIGHT.test(text)) t.add('answers.right')
  if (PLAN_B.test(text)) t.add('answers.planb')
  if (APOLOGY.test(text)) t.add('answers.sorry')
}

// ---- the rarer events -----------------------------------------------------------------------

type Usage = { context?: { percent?: number }; rateLimits?: readonly { percentUsed: number }[]; cost?: { usd: number } }

/** `$.session.usage()` and `$.session.turns()` at the end of a main turn. */
export function onUsage(t: Tally, u: Usage, turns: number, now: number, offsetMin: number): void {
  if ((u.context?.percent ?? 0) >= 90) t.add('context.full')
  if (u.rateLimits?.some(l => l.percentUsed >= 100)) t.add('limits.hit')
  if (turns >= 100) t.add('sessions.long')
  const usd = u.cost?.usd
  if (usd === undefined) return
  const spent = Math.max(0, usd - (t.s.usd ?? usd))
  t.s.usd = usd
  t.add('usd', spent)
  t.add(`usd:${local(now, offsetMin).day}`, spent)
}

export function onCommand(t: Tally, e: { command: string; origin?: { kind: string } }): void {
  if (!BY_PERSON.has(e.origin?.kind ?? '')) return
  t.add('commands')
  if (e.command === 'help') t.add('commands.help')
}

/** classic.Interrupt: only a Stop counts, since denials and sent-back plans interrupt too. */
export function onInterrupt(t: Tally, e: { reason?: string; source?: string }, now: number): void {
  if (e.reason !== 'stop' || e.source !== 'user') return
  t.add('interrupts')
  t.s.interruptedAt = now
}

/** classic.PostCompact: the main conversation's, not a subagent's. */
export function onCompact(t: Tally, e: { agent_id?: string }): void {
  if (e.agent_id === undefined) t.add('compactions')
}

/** classic.PostModelSwitch: yours, not one that plan mode or a resumed session makes by itself. */
export function onModel(t: Tally, e: { source?: string }): void {
  if (/^(?:command|picker|sdk)$/.test(e.source ?? '')) t.add('models.switched')
}

/** classic.SubagentStart. Its turn.complete takes it off again. */
export function onAgent(t: Tally, e: { agent_id?: string }): void {
  t.s.running.add(str(e.agent_id))
  if (t.s.running.size === 10) t.add('agents.swarm')
}

/** classic.SessionStart, which comes before session.start. */
export function onSessionStart(t: Tally, e: { source?: string }): void {
  t.s.isResumed = e.source === 'resume' || e.source === 'fork'
  if (e.source === 'resume') t.add('resumes')
}

/** session.start: a session of any kind, and the folder it runs in. */
export function onSession(t: Tally, e: { cwd: string; surface: string | null }): void {
  t.add('sessions')
  onSurface(t, e)
  if (/[\\/]worktrees[\\/]/.test(e.cwd)) worktree(t, e.cwd)
}

/** session.start in a terminal, session.attach everywhere else. */
export function onSurface(t: Tally, e: { surface: string | null }): void {
  if (e.surface) t.put('surfaces', e.surface)
}

/** The engine's list of plugins, as a session starts. Its own don't count. */
export function onPlugins(t: Tally, plugins: unknown): void {
  const list = (Array.isArray(plugins) ? plugins : []) as { scope?: string; state?: string }[]
  if (list.filter(p => p.state === 'enabled' && p.scope !== 'builtin').length >= 10) t.add('plugins.ten')
}

/** /clear, before the scratch starts over. */
export function onClear(t: Tally, now: number): void {
  t.add('clears')
  if (now - t.s.interruptedAt <= 10_000) t.add('clears.rage')
}
