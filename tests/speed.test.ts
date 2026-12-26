// What the mod's own code costs per event. A quiet machine needs a quarter of each budget or less;
// the rest is room for a busy one.

import { expect, test } from 'claude-code/testing'

import { Game } from '../src/profile'
import { onPrompt, onRemark, onTool, onTurn } from '../src/track'
import { REMARKS } from '../src/words'

type Call = [Parameters<typeof onTool>[1], Parameters<typeof onTool>[2]]

const OK = { result: {} }
const LONG = 'npm run build -- ' + 'x'.repeat(10_000) // past the 4,000-character cap
const CODE = 'export const load = async (id: string) => {\n  const user = await db.find(id)\n  return user ?? null\n}\n'
const DIFF = { structuredPatch: [{ newStart: 40, newLines: 24, lines: Array(24).fill('+  const user = await db.find(id)') }] }
const CALLS: Call[] = [
  [{ tool: 'Read', file_path: 'D:/repo/src/app.ts' }, OK],
  [{ tool: 'Bash', command: 'git status' }, OK],
  [{ tool: 'Bash', command: 'cd app && npm test -- --watch=false' }, { isError: true, result: 'Error: Exit code 1\nfailed' }],
  [{ tool: 'Edit', file_path: 'D:/repo/src/app.ts', old_string: CODE, new_string: CODE.repeat(5) }, { result: DIFF }],
  [{ tool: 'Write', file_path: 'D:/repo/src/load.ts', content: CODE.repeat(20) }, { result: { type: 'create', structuredPatch: [] } }],
  [{ tool: 'Write', file_path: 'D:/repo/notes/plan.md', content: CODE }, OK],
  [{ tool: 'Grep', pattern: 'load' }, OK],
  [{ tool: 'Glob' }, OK],
  [{ tool: 'Bash', command: `git commit -m "$(cat <<'EOF'\nFix the build\n\nIt's done; ship it.\nEOF\n)"` }, { result: { gitOperation: { commit: { kind: 'committed' } } } }],
  [{ tool: 'Bash', command: 'git add -A && git commit -q -m "fix" && git push -q origin main 2>&1 | tail -3' }, OK],
  [{ tool: 'Bash', command: LONG }, OK],
  [{ tool: 'mcp__github__get_issue' }, OK],
  [{ tool: 'Skill', skill: 'review' }, OK],
  [{ tool: 'Read' }, { deny: 'refused' }],
]

const BUDGET_MS = 1000 // for all 10,000: 0.1 ms a call

/** How long `run` takes. A busy machine can hold up any one run, so while that's over the limit it runs again, for ten times the limit at most. */
function time(limit: number, run: () => void): number {
  let best = Infinity
  for (let spent = 0; best >= limit && spent < 10 * limit; ) {
    const t0 = performance.now()
    run()
    const ms = performance.now() - t0
    best = Math.min(best, ms)
    spent += ms
  }
  return best
}

/** The first of these texts that `run` needs `limit` milliseconds or more for. */
function slow(limit: number, texts: string[], run: (text: string) => void): string | undefined {
  for (const text of texts) {
    const ms = time(limit, () => run(text))
    if (ms >= limit) return `${ms.toFixed(1)} ms on ${JSON.stringify(text.slice(0, 40))}`
  }
}

test('10,000 tool calls through the tracker stay within budget', () => {
  const g = new Game(0)
  g.s.fails.set('x', 1)
  let ran = 0
  const ms = time(BUDGET_MS, () => {
    for (let i = 0; i < 10_000; i++) {
      const [e, r] = CALLS[i % CALLS.length]!
      onTool(g, e, r, i, 0)
      g.check()
      if (r.deny === undefined) ran++
    }
  })
  expect(ms, `${ms.toFixed(1)} ms for 10,000 calls`).toBeLessThan(BUDGET_MS)
  expect(g.stat('tools')).toBe(ran)
})

test('no command makes the patterns run away', () => {
  const g = new Game(0)
  const parts = [
    '\n', ' ', ';', 'x', ' --a', ' --a=b', ' -c', ' -c x=y', ';a=b', ';a="', " a='", 'A=b ', '; if', ';! ', 'git ', ';git -C "', 'rm -a ', '\\', '"\\', '$a=', '$a = ', ';$a =\n', '<<A\n', "<<'A' x\n", "@'\n", '{}', '${', '`',
    ' test', ' -t test', ' run', 'npx -y ', ' check', ' -b', ' --force', 'a=1 ', 'rg ', "rg '", 'grep -e "',
  ]
  const starts = ['rg', 'grep x "', 'git', 'npm', 'npm run', 'git push', 'git checkout', 'git commit', 'rm', 'npx', 'cat <<X\n', "@'\n"]
  const commands = starts.flatMap(start => parts.map(part => `${start}${part.repeat(4000)}`.slice(0, 4000)))
  expect(slow(100, commands, command => onTool(g, { tool: 'Bash', command }, OK, 0, 0))).toBeUndefined()
})

test('no edit makes the patterns run away', () => {
  const g = new Game(0)
  const parts = ['\n', ' ', '\t', '//', '/* ', '# ', ' *', '<<<<<<< ', '%', ': ', 'as ', '-', '(', 'print', '@Suppress', 'x']
  expect(slow(50, parts.map(part => part.repeat(200_000).slice(0, 200_000)), new_string => {
    onTool(g, { tool: 'Edit', file_path: 'a.ts', old_string: 'x', new_string }, OK, 0, 0)
  })).toBeUndefined()
})

test('no prompt and no answer makes the word lists run away', () => {
  const g = new Game(0)
  const parts = ['\n', ' ', '\t', 'ok ', 'ok, ', 'are you ', 'hi ', '¿', '?', "'", '    at ', '#1 ', 'still ', 'let me ', 'let me a b ', 'I need to ', '再', 'なぜ', 'ş', '🫡', '\u200d']
  expect(slow(500, parts.map(part => part.repeat(20_000).slice(0, 20_000)), text => {
    onPrompt(g, { text, origin: { kind: 'composer' } }, 0, 0)
    if (REMARKS.test(text)) onRemark(g, text)
  })).toBeUndefined()
})

test('a prompt and an answer at the 20 kB cap with nothing to find stay within budget', () => {
  const g = new Game(0)
  const text = 'lorem ipsum dolor sit amet '.repeat(2000) // 54 kB, of which a prompt's first 20 are read
  const answer = text.slice(0, 20_000)
  const ms = time(500, () => {
    for (let i = 0; i < 100; i++) {
      onPrompt(g, { text, origin: { kind: 'composer' } }, 0, 0)
      if (REMARKS.test(answer)) onRemark(g, answer) // session.append asks the first part of every message
      onTurn(g, { reason: 'answer', durationMs: 9000, answer }, 0)
      g.check()
    }
  })
  expect(ms, `${ms.toFixed(1)} ms for 100 of each`).toBeLessThan(500)
  expect(g.stat('prompts.polite')).toBe(0)
})
