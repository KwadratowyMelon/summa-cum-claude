// The hooks through the engine's test kit: what reaches the store, the popup, the toast, the widget and
// the trophy case, and that every event passes through unchanged.

import type { FsEntry, NotifyOptions, On, SessionInfo, SessionUsage, ToolCallResult } from 'claude-code'
import { expect, mock, type Mounted, test } from 'claude-code/testing'

import { BY_ID, CATALOG, points } from '../src/catalog'
import { empty, type Profile, restart } from '../src/profile'
import { layout, OPTIONS_TAB, STATS_TAB, TABS } from '../src/trophies'

type Held = { value: unknown; version: number }
const SESSIONS = 'C:\\Users\\me\\.claude\\projects'
/** The rest of a path in there. The engine spells paths its own way. */
const below = (path: string) => path.replaceAll('\\', '/').split('/.claude/projects')[1]!.slice(1)

/** The engine beneath the mod: a versioned store in memory, and a record of what was shown. */
function world(on: On, seed?: Partial<Profile>) {
  const store = new Map<string, Held>()
  if (seed) store.set('profile', { value: { ...empty(Date.now()), ...seed }, version: 1 })
  const w = {
    store,
    writes: 0,
    toasts: [] as string[],
    statuses: [] as (string | undefined)[],
    notices: [] as (NotifyOptions & { text: string })[],
    opened: [] as string[],
    closed: [] as string[],
    /** Whether something here can draw a pane; unset, the engine refuses to open one. */
    hasPanes: true as boolean | undefined,
    failWrites: 0,
    /** What the trophy card is copied to. */
    clipboard: undefined as string | undefined,
    hasClipboard: true,
    /** While set, copying waits for it. */
    copying: undefined as Promise<void> | undefined,
    /** How every tool call ends. */
    answer: { result: { stdout: 'ok' } } as ToolCallResult,
    /** What they pick when they're asked something; unset, they close the question. */
    said: undefined as string | undefined,
    asked: [] as string[],
    /** Lines the mod put into the conversation. */
    logs: [] as string[],
    /** The session files Claude Code keeps, by project folder and name. While `reading` is set, they wait for it. */
    files: {} as Record<string, string>,
    reading: undefined as Promise<void> | undefined,
    reads: 0,
    transcriptPath: `${SESSIONS}\\repo\\now.jsonl`,
    plugins: [] as { name: string; scope: string; state: string }[],
    env: {} as Record<string, string>,
    usage: { startedAt: 0, context: { window: 200_000, percent: 12 }, rateLimits: [], cost: { usd: 0 } } as SessionUsage,
    turns: 7,
    /** While set, store writes wait for it. */
    gate: undefined as Promise<void> | undefined,
    /** While set, nobody hears that a store write went through. */
    heard: undefined as Promise<void> | undefined,
    profile: () => store.get('profile')?.value as Profile,
  }
  on('store.get', (_, e) => ({ value: store.get(e.key)?.value, version: store.get(e.key)?.version ?? 0 }))
  on('store.set', async (_, e) => {
    await w.gate
    if (w.failWrites > 0) {
      w.failWrites--
      return { deny: 'Lock file is already being held' }
    }
    w.writes++
    const version = store.get(e.key)?.version ?? 0
    if (e.ifVersion !== undefined && e.ifVersion !== version) return { value: { isSet: false, version } }
    store.set(e.key, { value: JSON.parse(JSON.stringify(e.value)), version: version + 1 })
    await w.heard
    return { value: e.ifVersion === undefined ? undefined : { isSet: true, version: version + 1 } }
  })
  on('ui.toast', (_, e) => {
    w.toasts.push(e.text)
    return { value: undefined }
  })
  on('ui.status', (_, e) => {
    w.statuses.push(e.text)
    return { value: undefined }
  })
  on('ui.notify', (_, e) => {
    w.notices.push(e)
    return { value: { isSent: true, channel: 'client' } }
  })
  on('ui.open', (_, e) => {
    w.opened.push(e.id)
    if (w.hasPanes === undefined) return { deny: 'not now' }
    return { value: w.hasPanes ? { isPlaced: true } : { isPlaced: false, reason: 'nothing here draws one' } }
  })
  on('ui.close', (_, e) => (w.closed.push(e.id), { value: undefined }))
  on('ui.copy', async (_, e) => {
    await w.copying
    if (!w.hasClipboard) return { value: { isCopied: false, reason: 'no-clipboard' } }
    w.clipboard = e.text
    return { value: { isCopied: true } }
  })
  on('ui.log', (_, e) => (w.logs.push(e.text), { value: undefined }))
  on('session.info', () => ({ value: { transcriptPath: w.transcriptPath } as SessionInfo }))
  on('env.get', (_, e) => ({ value: w.env[e.name] }))
  on('fs.list', (_, e) => {
    const entries: FsEntry[] = []
    for (const [path, text] of Object.entries(w.files)) {
      const [folder, name] = path.split('/') as [string, string]
      if (below(e.path) === '') entries.push({ name: folder, kind: 'dir', size: 0, mtimeMs: 0, isLink: false } as FsEntry)
      if (below(e.path) === folder) entries.push({ name, kind: 'file', size: text.length, mtimeMs: 0, isLink: false } as FsEntry)
    }
    return entries.length ? { value: entries } : { deny: 'ENOENT' }
  })
  on('fs.read', async (_, e) => {
    await w.reading
    w.reads++
    return { value: w.files[below(e.path)]! }
  })
  on('session.usage', () => ({ value: w.usage }))
  on('session.turns', () => ({ value: w.turns }))
  on('state.get', (_, e) => ({ value: { value: e.plugin === 'engine' && e.key === 'plugins' ? w.plugins : undefined, version: 1 } }))
  on('command.register', () => ({ value: { command: 'achievements' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  on('session.attach', (_, e) => ({ clientId: e.clientId }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('tool.call', (_, e) => {
    if (e.tool !== 'AskUserQuestion') return w.answer
    w.asked.push(e.questions[0]!.question)
    if (!w.said) return { isError: true, result: "The user doesn't want to proceed with this tool use." }
    return { result: { questions: e.questions, answers: { [e.questions[0]!.question]: w.said } } }
  })
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('command.run', () => ({ text: 'the engine ran it' }))
  return w
}

const START = { cwd: 'D:/repo', surface: 'terminal', isInteractive: true } as const
/** The desktop app's sessions: nobody is known to be there until they press Enter. */
const START_APP = { ...START, surface: null, isInteractive: false } as const
const PROMPT = { wait: false, origin: { kind: 'composer' } } as const
const TURN = {
  durationMs: 9000, isAborted: false, turnId: 't1', reason: 'answer',
  usage: { input_tokens: 10, output_tokens: 20, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, model: 'claude-haiku-5-5' },
} as const
const END = { sessionId: 's1', resume: { id: 's1' } } as const
/** A profile that already has the first unlocks, so only what a test does writes. */
const VETERAN: Partial<Profile> = {
  stats: { sessions: 3, prompts: 5, tools: 20 },
  unlocked: { 'achievement-unlocked': 1, 'first-contact': 1, 'its-alive': 1 },
}
/**
 * The mod reads the real clock, which a test can't set. So a test that counts writes or popups after a prompt starts out
 * with all that a prompt can unlock by its hour or its day alone, and with the ten in all that this comes to.
 */
const ANY_HOUR: Partial<Profile> = {
  ...VETERAN,
  unlocked: {
    ...VETERAN.unlocked,
    ...Object.fromEntries(['night-owl', 'early-bird', 'cinderella', '1337', 'pi-day', 'day-256', 'new-year-new-bugs', 'haunted-codebase', 'leap-of-faith', 'shiny-things'].map(id => [id, 1])),
  },
}

/** How long the app has to play a popup before a plain toast steps in. */
const STAGE_MS = 3000
/** The room each surface gives beside the prompt, and what the popup takes of it. */
const ROOM = {
  terminal: { props: { maxColumns: 40, floatRows: 8, floatColumns: 40 }, size: { columns: 40, rows: 8 } },
  desktop: { props: { maxColumns: 30, floatRows: 14, floatColumns: 128 }, size: { columns: 72, rows: 14 } },
} as const
const site = <S extends keyof typeof ROOM>(surface: S) => ({
  plugin: 'achievements', surface, component: 'BesidePrompt', requestId: 'site:beside-prompt',
  props: { ...ROOM[surface].props, isWorking: false, view: {} },
}) as const

/** The widget under the prompt, and the trophy case it opens. */
const widget = <S extends 'terminal' | 'desktop'>(surface: S) => ({
  plugin: 'achievements', surface, component: 'SessionMode', requestId: 'session-mode', props: { modes: [] },
}) as const
const SEATS = {
  'the window': { placement: 'full', bodyColumns: 190, scroll: { offset: 0, bodyRows: 47 } },
  'a side pane': { placement: 'dock', bodyColumns: 44, scroll: { offset: 0, bodyRows: 40 } },
} as const
const trophies = <S extends 'terminal' | 'desktop' | 'vscode' | 'mobile'>(surface: S, seat: keyof typeof SEATS = 'the window') => ({
  plugin: 'achievements', surface, component: 'Pane', requestId: 'achievements',
  props: { title: 'Achievements', isFocused: true, view: {}, ...SEATS[seat] },
}) as const

/** Presses Next until the overview is back, and answers every card on the way: its achievement's id and what it says. */
async function leafThrough(ui: Pick<Mounted, 'press' | 'find' | 'findAll'>): Promise<{ id: string; text: string }[]> {
  const cards = []
  for (let i = 0; i < 60; i++) {
    await ui.press({ key: 'next' })
    if ((await ui.find({ type: 'Box' }))!.text.includes('Up next')) return cards
    for (const { key, text } of await ui.findAll({ type: 'Box' })) if (key && BY_ID.has(key)) cards.push({ id: key, text })
  }
  throw new Error('the pages never end')
}

// The first test in a file also pays for loading the mod: about 2 s, more when files run side by side.
test('a first session: one toast, the status entry, and a saved profile', { timeoutMs: 30_000 }, async ($, on) => {
  const w = world(on)
  const clock = mock.clock(on)
  await $.session.start(START)
  await clock.settle()

  expect(w.toasts).toEqual(['🏆 Achievement Unlocked  +10 · Yes, this one counts.  Type /achievements to see them all.'])
  expect(w.statuses.at(-1)).toBe(`🏆 Bronze · 10 pts · 1/${CATALOG.length}`)
  expect(w.profile().stats).toEqual({ sessions: 1 })
  expect(Object.keys(w.profile().unlocked)).toEqual(['achievement-unlocked'])
})

test('events pass through unchanged, and a main turn saves once', async ($, on) => {
  const w = world(on, ANY_HOUR)
  const clock = mock.clock(on)
  await $.session.start(START)
  await clock.settle()
  expect(w.writes).toBe(0) // nothing new to claim

  expect(await $.prompt.submit({ ...PROMPT, text: 'please read the files' })).toEqual({ text: 'please read the files' })
  for (let i = 0; i < 20; i++) expect(await $.tool.call({ tool: 'Read', file_path: `D:/repo/a${i}.ts` })).toEqual({ result: { stdout: 'ok' } })
  await clock.settle()
  expect(w.writes).toBe(0) // counted in memory only

  expect(await $.turn.complete({ ...TURN, answer: 'Done.' })).toEqual({ text: 'Done.' })
  await clock.settle()
  expect(w.writes).toBe(1)
  expect(w.profile().stats).toMatchObject({ sessions: 4, prompts: 6, tools: 40, reads: 20, 'prompts.polite': 1, tokens: 30 })
  expect(w.toasts).toEqual([])

  // A subagent's turn doesn't save; its tokens wait for the next main turn.
  await $.turn.complete({ ...TURN, answer: 'sub', agentId: 'a1' })
  await clock.settle()
  expect(w.writes).toBe(1)
})

test('the result comes back while the save still waits', async ($, on) => {
  const w = world(on, ANY_HOUR)
  const clock = mock.clock(on)
  await $.session.start(START)
  await clock.settle()

  let open = () => {}
  w.gate = new Promise(resolve => (open = resolve))
  // Hello, Terminal unlocks here, so its claim goes to the store, which holds it.
  expect(await $.tool.call({ tool: 'Bash', command: 'ls' })).toEqual({ result: { stdout: 'ok' } })
  expect(await $.prompt.submit({ ...PROMPT, text: 'next' })).toEqual({ text: 'next' })
  expect(w.toasts).toEqual([])

  open()
  await clock.settle()
  expect(w.toasts).toHaveLength(1)
  expect(w.toasts[0]).toContain('Hello, Terminal')
})

test('an unlock you may have missed comes back at your next Enter, in any session, once', async ($, on) => {
  const w = world(on, ANY_HOUR)
  const clock = mock.clock(on)
  await $.session.start(START_APP)
  await clock.settle()
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await clock.settle()
  expect(w.toasts).toEqual([]) // the app has a moment to ask for the popup
  await clock.advance(STAGE_MS)
  expect(w.toasts).toEqual(['🏆 Hello, Terminal  +10 · Into the shell we go.'])
  expect(w.profile().sets.unseen).toEqual(['hello-terminal'])

  // Another session unlocks more meanwhile, and reaches Silver.
  const { value, version } = w.store.get('profile') as { value: Profile; version: number }
  const unlocked: Record<string, number> = { ...value.unlocked, kindling: 3 }
  for (const a of CATALOG) if (a.points === 10 && points(unlocked) < 250) unlocked[a.id] ??= 2
  const pts = points(unlocked)
  w.store.set('profile', { value: { ...value, unlocked, sets: { unseen: ['hello-terminal', 'kindling'] } }, version: version + 1 })

  // The app's own messages and scripts are nobody's Enter.
  await $.prompt.submit({ ...PROMPT, origin: { kind: 'sdk' }, text: 'a side session finished' })
  await clock.settle()
  expect(w.toasts).toHaveLength(1)

  // One toast for all of it: Hello, Terminal is still up here, so it stays in.
  const writes = w.writes
  await $.prompt.submit({ ...PROMPT, text: 'next' })
  await clock.settle()
  expect(w.toasts.slice(1)).toEqual([
    `🏆 Hello, Terminal  +10  👀 In case you missed it: Kindling  +10  ⬆️ You reached Silver: ${pts} pts. Next: Gold at 750`,
  ])
  expect(w.statuses.at(-1)).toContain(`Silver · ${pts} pts`)
  expect(w.profile().sets.unseen).toBeUndefined()
  expect(w.writes).toBe(writes + 1)

  await $.prompt.submit({ ...PROMPT, text: 'and again' })
  await clock.settle()
  expect(w.toasts).toHaveLength(2)
  expect(w.writes).toBe(writes + 1) // nothing to show, so nothing to write
})

test('a cloud session, which keeps nothing: no popup, no widget, nothing saved, and /achievements says why', async ($, on) => {
  const w = world(on)
  w.env.CLAUDE_CODE_REMOTE = 'true'
  const clock = mock.clock(on)
  await $.session.start(START)
  expect(await $.prompt.submit({ ...PROMPT, text: 'hi' })).toEqual({ text: 'hi' })
  await $.turn.complete({ ...TURN, answer: 'Hello!' })
  await clock.settle()
  for (const args of ['', 'stats', 'scan', 'reset', 'replay']) {
    const r = await $.command.run({ command: 'achievements', args, origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } })
    expect(r.text).toMatch(/^Cloud sessions start from nothing/)
  }
  await $.session.end({ ...END, reason: 'other' })
  await clock.advance(STAGE_MS)

  expect([w.toasts, w.statuses.filter(Boolean), w.opened, w.asked, w.writes, w.store.size]).toEqual([[], [], [], [], 0, 0])
})

test('/exit leaves what you may have missed for the next session', async ($, on) => {
  const w = world(on, { ...VETERAN, unlocked: { ...VETERAN.unlocked, kindling: 3 }, sets: { unseen: ['kindling'] } })
  const clock = mock.clock(on)
  await $.session.start(START) // they typed `claude`, so it shows
  await clock.settle()
  expect(w.toasts).toEqual(['👀 In case you missed it: Kindling  +10 · A cozy little fire.'])
  expect(w.profile().sets.unseen).toBeUndefined()

  // Right after, /exit is itself an unlock, but the screen closes on its toast.
  await $.command.run({ command: 'exit', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } })
  await $.session.end({ ...END, reason: 'other' })
  expect(w.profile().sets.unseen).toEqual(['command-performance'])
})

test('a save that lost a race merges what the other session saved', async ($, on) => {
  const w = world(on, ANY_HOUR)
  const clock = mock.clock(on)
  await $.session.start(START_APP)
  await clock.settle()

  // Another session saves in between: 2 more prompts, and an unlock.
  const other = w.profile()
  w.store.set('profile', { value: { ...other, stats: { ...other.stats, prompts: 7 }, unlocked: { ...other.unlocked, 'hello-terminal': 9 } }, version: 2 })

  await $.prompt.submit({ ...PROMPT, origin: { kind: 'bridge' }, text: 'one more' }) // from the phone: no Enter here, so no read before the save
  await $.turn.complete({ ...TURN, answer: 'Done.' })
  await clock.settle()
  expect(w.writes).toBe(2) // the miss, then the merge
  expect(w.store.get('profile')?.version).toBe(3)
  expect(w.profile().stats).toMatchObject({ sessions: 4, prompts: 8 })
  expect(w.profile().unlocked['hello-terminal']).toBe(9)
})

test('a field that a later version added outlives a save by this one, but not a reset', async ($, on) => {
  const w = world(on, { ...ANY_HOUR, sets: { 'opt.widget': ['Off'] } })
  const clock = mock.clock(on)
  await $.session.start(START_APP)
  await clock.settle()

  // Another session, on that version already, saves in between.
  const other = w.profile()
  const quests = { daily: ['ship it', 4], done: null }
  w.store.set('profile', { value: { ...other, quests, stats: { ...other.stats, junk: 'x' } }, version: 2 })

  await $.prompt.submit({ ...PROMPT, text: 'one more' })
  await $.turn.complete({ ...TURN, answer: 'Done.' })
  await clock.settle()
  expect(w.profile()).toMatchObject({ quests, stats: { prompts: 6 } })
  expect(w.profile().stats).not.toHaveProperty('junk') // what this version knows is still cleaned

  w.said = 'Delete everything'
  await $.command.run(achievements('reset'))
  await clock.settle()
  expect(w.profile()).not.toHaveProperty('quests')
  expect(w.profile().sets).toEqual({ 'opt.widget': ['Off'] })
})

test('a failed save writes nothing and the next one takes its counts', async ($, on) => {
  const w = world(on, ANY_HOUR)
  const clock = mock.clock(on)
  await $.session.start(START)
  await clock.settle()

  w.failWrites = 1
  await $.prompt.submit({ ...PROMPT, text: 'one' })
  await $.turn.complete({ ...TURN, answer: 'Done.' })
  await clock.settle()
  expect(w.profile().stats.prompts).toBe(5)

  await $.prompt.submit({ ...PROMPT, text: 'two' })
  await $.turn.complete({ ...TURN, answer: 'Done.' })
  await clock.settle()
  expect(w.profile().stats).toMatchObject({ sessions: 4, prompts: 7 })
})

for (const surface of ['terminal', 'desktop'] as const) {
  test(`${surface}: a click on the widget opens the trophy case`, async ($, on) => {
    const w = world(on, VETERAN)
    const clock = mock.clock(on)
    const ui = await $.ui.mount(widget(surface))
    expect(await ui.find({ type: 'Button' })).toBeUndefined() // the profile isn't read yet
    await $.session.start(START)
    await clock.settle()
    expect((await ui.find({ type: 'Button' }))!.text).toBe(`🏆 Bronze · 30 pts · 3/${CATALOG.length}`)
    expect(await ui.keepsBeneath()).toBe(true)

    await ui.press({ key: 'achievements' })
    expect(w.opened).toEqual(['achievements'])
    await clock.settle()
    expect((await ui.find({ type: 'Button' }))!.text).toBe(`🏆 Bronze · 40 pts · 4/${CATALOG.length}`) // Trophy Room

    await $.tool.call({ tool: 'Edit', file_path: 'D:/repo/a.ts', old_string: 'a', new_string: 'const a = 1' })
    await clock.settle()
    expect((await ui.find({ type: 'Button' }))!.text).toBe(`🏆 Bronze · 50 pts · 5/${CATALOG.length}`)
    expect(w.statuses).toEqual([]) // never said twice
  })
}

test('the plain status entry gives way once something draws the widget', async ($, on) => {
  const w = world(on, VETERAN)
  const clock = mock.clock(on)
  await $.session.start(START)
  await clock.settle()
  const text = `🏆 Bronze · 30 pts · 3/${CATALOG.length}`
  expect(w.statuses).toEqual([text])

  const ui = await $.ui.mount(widget('desktop'))
  await clock.settle()
  expect((await ui.find({ type: 'Button' }))!.text).toBe(text)
  expect(w.statuses).toEqual([text, undefined])
})

for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
  for (const seat of ['the window', 'a side pane'] as const) {
    test(`${surface}, ${seat}: the trophy case has a card for every achievement, tells no secret, and stays up to date`, async ($, on) => {
      world(on, { ...VETERAN, unlocked: { 'achievement-unlocked': 1, 'its-alive': Date.UTC(2020, 5, 15, 12), 'first-contact': 2 } })
      const clock = mock.clock(on)
      await $.session.start(START_APP)
      await clock.settle()
      const ui = await $.ui.mount(trophies(surface, seat))
      const text = async () => (await ui.find({ type: 'Box' }))!.text
      const overview = await text()
      for (const part of ['Bronze · 30 pts', `3 of ${CATALOG.length} unlocked · Silver in 220 pts`, 'Latest unlocks', 'It moves. It reads. It greps.', 'Jun 15, 2020', 'Up next', '3 / 25']) expect(overview).toContain(part)
      expect(overview).not.toContain('Secret')

      const cards = await leafThrough(ui)
      expect(cards.map(c => c.id)).toEqual(CATALOG.map(a => a.id)) // each one once, in the catalog's order
      for (const { id, text } of cards) {
        const { name, secret } = BY_ID.get(id)!
        expect([id, text.includes(name), text.includes("You'll know it when it happens.")]).toEqual([id, !secret, !!secret])
        expect(text).not.toContain('`')
      }
      // The engine refuses any other share of a width, but not in a test.
      for (const { props } of await ui.findAll({ type: 'Box' })) if (typeof props.width === 'string') expect(props.width).toMatch(/^\d+%$/)

      await ui.press({ key: `tab${TABS.indexOf('🧰 Handiwork')}` })
      expect(await text()).toContain('0 / 5,000')
      await $.tool.call({ tool: 'Read', file_path: 'D:/repo/a.ts' })
      await $.turn.complete({ ...TURN, answer: 'Read.' })
      await clock.settle()
      expect(await text()).toContain('1 / 5,000')

      await ui.redraw({ ...trophies(surface).props, placement: 'widget' })
      expect(await text()).toBe("🏆 Bronze · 30 ptsLatest: It's Alive!")
      await ui.unmount()
    })
  }
}

test('the window has room for its cards at every size', () => {
  for (const isTerminal of [true, false]) {
    for (let bodyColumns = 20; bodyColumns < 420; bodyColumns += 9) {
      for (let bodyRows = 5; bodyRows < 120; bodyRows += 4) {
        const size = layout({ surface: isTerminal ? 'terminal' : 'desktop', props: { placement: 'full', bodyColumns, scroll: { bodyRows } } })
        const at = [isTerminal, bodyColumns, bodyRows]
        expect([...at, size.width <= bodyColumns, size.across * (size.card.width + 1) - 1 + size.scrollbar <= size.columns]).toEqual([...at, true, true])
        if (!size.isWindow) continue
        // The overview needs a row for what's new and one for what's next.
        expect([...at, size.height <= bodyRows, size.fits >= 2 * size.across, size.fits % size.across]).toEqual([...at, true, true, 0])
        if (isTerminal) expect([...at, ...[size.width, size.height, size.margin, size.columns, size.card.width].map(Number.isInteger)]).toEqual([...at, true, true, true, true, true])
      }
    }
  }
  const { width, height } = layout({ surface: 'desktop', props: { placement: 'full', bodyColumns: 200, scroll: { bodyRows: 50 } } })
  expect({ width, height }).toEqual({ width: 120, height: 40 })
  // VS Code and phones size their buttons themselves, so nothing there is sure to fit.
  for (const surface of ['vscode', 'mobile']) expect(layout({ surface, props: { placement: 'full', bodyColumns: 200, scroll: { bodyRows: 50 } } }).isWindow).toBe(false)
})

test('the trophy case opens at the overview, goes through the categories both ways, and ✕ closes it', async ($, on) => {
  const w = world(on, { ...VETERAN, unlocked: { ...VETERAN.unlocked, 'trophy-room': 1 } })
  const clock = mock.clock(on)
  await $.session.start(START)
  await clock.settle()
  const ui = await $.ui.mount(trophies('desktop'))
  const title = async () => (await ui.findAll({ type: 'Text' })).map(t => t.text).filter(t => t === 'Latest unlocks' || TABS.includes(t)).slice(TABS.length).join(', ')
  for (const [key, shown] of [
    ['tab2', '💬 Talk to Me'], ['next', '🔥 Token Furnace'], ['back', '💬 Talk to Me'],
    ['back', '👋 Welcome Aboard'], ['back', 'Latest unlocks'], ['back', OPTIONS_TAB], ['next', 'Latest unlocks'],
  ] as const) {
    await ui.press({ key })
    expect([key, await title()]).toEqual([key, shown])
  }
  const chip = await $.ui.mount(widget('desktop'))
  await chip.press({ key: 'achievements' }) // nothing to unlock here, so nothing else has it drawn anew
  expect(await title()).toBe('Latest unlocks')
  await ui.press({ key: 'close' })
  expect(w.closed).toEqual(['achievements'])
})

test('a category shows all its cards at once, and a terminal scrolls them inside the window', async ($, on) => {
  world(on, VETERAN)
  const clock = mock.clock(on)
  await $.session.start(START)
  await clock.settle()
  const own = CATALOG.filter(a => a.category === '🧰 Handiwork')
  expect(own.length).toBeGreaterThan(20)
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount(trophies(surface))
    const cards = async () => (await ui.findAll({ type: 'Box' })).filter(b => b.key && BY_ID.has(b.key)).map(b => b.key)
    await ui.press({ key: 'tab0' })
    expect((await cards()).length).toBeLessThanOrEqual(layout(trophies(surface)).fits) // the overview is all in view
    await ui.press({ key: `tab${TABS.indexOf('🧰 Handiwork')}` })
    expect(await cards()).toEqual(own.map(a => a.id))
    if (surface === 'terminal') {
      // What scrolls is the cards and nothing else, alone in a column that gives it its width.
      const boxes = await ui.findAll({ type: 'Box' })
      const [scrolling, ...more] = boxes.filter(b => b.props.overflowY === 'scroll')
      expect(more).toEqual([])
      expect(scrolling!.text).toMatch(/^🧰 Handiwork.*Wordsmith/)
      expect(scrolling!.text).not.toContain('Options')
      const around = boxes[boxes.indexOf(scrolling!) - 1]!
      expect([around.text === scrolling!.text, around.props.width]).toEqual([true, layout(trophies(surface)).columns])
    }
    await ui.unmount()
  }
})

test("the trophy case is dark whatever Claude's theme, or in Claude's colors when they choose so", async ($, on) => {
  const w = world(on, VETERAN)
  const clock = mock.clock(on)
  await $.session.start(START)
  await clock.settle()
  for (const [surface, seat] of [['terminal', 'the window'], ['desktop', 'the window'], ['desktop', 'a side pane'], ['vscode', 'a side pane'], ['mobile', 'a side pane']] as const) {
    const ui = await $.ui.mount(trophies(surface, seat))
    /** Every color on show. Text without one has the theme's, unless it's part of a text that has. */
    const colors = async () => {
      const boxes = (await ui.findAll({ type: 'Box' })).flatMap(({ props: p }) => [p.backgroundColor, p.borderStyle && (p.borderColor ?? 'none')]).filter(c => c !== undefined)
      return [...new Set([...boxes, ...(await ui.findAll({ type: 'Text' })).filter(t => !t.props.mono).map(t => t.props.color ?? 'none')])].map(String)
    }
    for (const tab of [0, 1, TABS.indexOf(STATS_TAB), TABS.indexOf(OPTIONS_TAB)]) {
      await ui.press({ key: `tab${tab}` })
      expect([surface, seat, tab, (await colors()).filter(c => !/^#[0-9a-f]{6,8}$/.test(c))]).toEqual([surface, seat, tab, []])
    }
    await ui.press({ key: 'themeMatch Claude' })
    expect([surface, ...(await colors())]).toEqual(expect.arrayContaining([surface, 'none', ...(surface === 'terminal' ? ['subtle', 'userMessageBackground'] : ['promptBorder', 'userMessageBackgroundHover'])]))
    expect(await colors()).not.toContain('#f2efe9')
    await clock.settle()
    expect(w.profile().sets['opt.theme']).toEqual(['Match Claude'])
    await ui.press({ key: 'themeDark' })
    await clock.settle()
    expect(w.profile().sets['opt.theme']).toEqual(['Dark'])
    await ui.unmount()
  }
})

test('/achievements opens the trophy case, or prints it where nothing can draw one, and counts as a command', async ($, on) => {
  const w = world(on, VETERAN)
  const clock = mock.clock(on)
  await $.session.start(START)
  await clock.settle()

  const run = () => $.command.run({ command: 'achievements', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } })
  expect(await run()).toEqual({ text: `🏆 Bronze · 50 pts · 5/${CATALOG.length} · next: Silver at 250`, isTextDisplayOnly: true }) // Command Performance and Trophy Room
  expect(w.opened).toEqual(['achievements'])

  for (const hasPanes of [undefined, false]) {
    w.hasPanes = hasPanes
    const r = await run()
    expect(r.isTextDisplayOnly).toBe(true)
    expect(r.text).toContain('✅ First Contact')
    expect(r.text).toContain('⬜ Getting Chatty  +10  Send 100 prompts  (5 / 100)')
    expect(r.text).toContain('🔒 Secret · 10 pts')
    expect(r.text).not.toContain('Living Dangerously')
  }
  await clock.settle()
  expect(w.toasts.join('\n')).toContain('Command Performance')

  // Any other command reaches the engine untouched.
  const other = await $.command.run({ command: 'model', args: 'haiku', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } })
  expect(other).toEqual({ text: 'the engine ran it' })
})

const achievements = (args: string) => ({ command: 'achievements', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } }) as const

test('the trophy card goes to the clipboard, from its button and from /achievements share, or is printed', async ($, on) => {
  const w = world(on, VETERAN)
  const clock = mock.clock(on)
  await $.session.start(START)
  await clock.settle()
  const ui = await $.ui.mount(trophies('desktop'))
  const card = (first: string) => `🏆 Summa Cum Claude: ${first}/${CATALOG.length}\n🥉 `

  let copied = () => {}
  w.copying = new Promise(done => (copied = done)) // a terminal's clipboard tool takes its time
  const press = ui.press({ key: 'share' })
  await clock.settle()
  expect(w.toasts).toEqual([])
  copied()
  await press
  expect(w.clipboard).toContain(card('Bronze · 40 pts · 4')) // Humble Brag is on it already
  await clock.settle()
  expect((await ui.find({ key: 'share' }))!.text).toBe('Copied. Paste it anywhere.')
  expect(w.toasts).toEqual(['🏆 Humble Brag  +10 · Not that anyone asked.'])
  await ui.press({ key: 'next' })
  expect((await ui.find({ key: 'share' }))!.text).toBe('Copy trophy card')

  w.clipboard = undefined
  const r = await $.command.run(achievements('share'))
  expect(r.text).toBe(`Copied, so paste it anywhere:\n\n${w.clipboard}`)
  expect(w.clipboard).toContain(card('Bronze · 50 pts · 5') + 'Command Performance')

  w.hasClipboard = false
  const printed = await $.command.run(achievements(' Share '))
  expect(printed.text).toBe(w.clipboard!)
  await ui.press({ key: 'share' })
  expect((await ui.find({ key: 'share' }))!.text).toBe('No clipboard here')
  expect(w.toasts.at(-1)).toBe('No clipboard here. /achievements share prints it instead.')
})

test('the spoilers switch shows what every secret takes, from its button and from the command, and stays on', async ($, on) => {
  const w = world(on, VETERAN)
  const clock = mock.clock(on)
  await $.session.start(START)
  await clock.settle()
  const ui = await $.ui.mount(trophies('terminal'))
  const names = async () => (await leafThrough(ui)).filter(c => c.text.includes(BY_ID.get(c.id)!.name)).length
  const open = CATALOG.filter(a => !a.secret).length
  expect(await names()).toBe(open)

  await ui.press({ key: 'secrets' })
  await clock.settle()
  expect(await names()).toBe(CATALOG.length)
  expect((await ui.find({ key: 'secrets' }))!.text).toBe('Hide secrets')
  expect(w.profile().stats.spoilers).toBe(1) // it's the profile's, so the next session shows them too
  expect(w.profile().unlocked).toHaveProperty('spoiler-alert')

  expect((await $.command.run(achievements('spoilers'))).text).toBe('The secrets are secret again.')
  await clock.settle()
  expect(await names()).toBe(open + 1) // Spoiler Alert is a secret no more
  expect((await $.command.run(achievements('spoilers'))).text).toBe('The trophy case now tells you what every secret takes.')
})

test('popups can be plain or off, from the next unlock on, and replay shows one all the same', async ($, on) => {
  const w = world(on, ANY_HOUR)
  const clock = mock.clock(on)
  const popup = await $.ui.mount(site('desktop'))
  await $.session.start(START)
  await clock.settle()
  const page = await $.ui.mount(trophies('desktop'))
  await page.press({ key: `tab${TABS.indexOf(OPTIONS_TAB)}` })
  const chosen = async () => (await page.findAll({ type: 'Button' })).map(b => b.text).filter(t => t.startsWith('✓'))
  expect(await chosen()).toEqual(['✓ Animated', '✓ On', '✓ Off', '✓ Dark'])

  await page.press({ key: 'popupsPlain' })
  expect(await chosen()).toEqual(['✓ Plain', '✓ On', '✓ Off', '✓ Dark'])
  await clock.settle()
  expect(w.profile().sets['opt.popups']).toEqual(['Plain'])
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await clock.settle()
  expect(w.toasts).toEqual(['🏆 Hello, Terminal  +10 · Into the shell we go.'])
  expect(await popup.find({ type: 'Client' })).toBeUndefined()

  await page.press({ key: 'popupsOff' })
  await $.tool.call({ tool: 'Edit', file_path: 'D:/repo/a.ts', old_string: 'a', new_string: 'const a = 1' })
  await clock.advance(60_000)
  expect(w.profile().unlocked).toHaveProperty('pair-programmer')
  expect(w.profile().sets['opt.popups']).toEqual(['Off'])
  expect(w.toasts).toHaveLength(1)
  expect(await popup.find({ type: 'Client' })).toBeUndefined()

  await $.command.run(achievements('replay'))
  await clock.settle()
  expect((await popup.find({ type: 'Client' }))!.props.props).toMatchObject({ names: ['Pair Programmer'] })
  await page.press({ key: 'popupsPlain' })
  expect(await popup.find({ type: 'Client' })).toBeUndefined() // the one on screen goes too
})

test('the widget can be switched off and on again, as a button and as a plain status entry', async ($, on) => {
  const w = world(on, VETERAN)
  const clock = mock.clock(on)
  await $.session.start(START)
  await clock.settle()
  const text = `🏆 Bronze · 30 pts · 3/${CATALOG.length}`
  const page = await $.ui.mount(trophies('vscode'))
  await page.press({ key: `tab${TABS.indexOf(OPTIONS_TAB)}` })
  w.failWrites = 1 // a choice counts at once, saved or not
  await page.press({ key: 'widgetOff' })
  await clock.settle()
  expect(w.statuses).toEqual([text, undefined])

  const ui = await $.ui.mount(widget('desktop'))
  expect(await ui.find({ type: 'Button' })).toBeUndefined()
  expect(await ui.keepsBeneath()).toBe(true)
  await page.press({ key: 'widgetOn' })
  expect((await ui.find({ type: 'Button' }))!.text).toBe(text)
  await clock.settle()
  expect(w.profile().sets['opt.widget']).toEqual(['On'])
  expect(w.statuses).toEqual([text, undefined])
})

for (const isOn of [true, false]) {
  test(`notifications ${isOn ? 'on: one for a new rank or a 100-point unlock, and no other' : 'off, as they start: none'}`, async ($, on) => {
    // Ten points short of Silver, and one prompt short of The Claude Whisperer.
    const unlocked: Record<string, number> = { ...ANY_HOUR.unlocked, 'getting-chatty': 1, 'regular-customer': 1, 'prompt-engineer': 1 }
    const ahead = ['the-claude-whisperer', 'hello-terminal', 'pair-programmer']
    for (const a of CATALOG) if (a.points === 10 && points(unlocked) < 240 && !ahead.includes(a.id)) unlocked[a.id] ??= 1
    expect([240, 245]).toContain(points(unlocked))
    const w = world(on, { unlocked, stats: { sessions: 3, prompts: 9_999, tools: 20 }, sets: isOn ? { 'opt.notifications': ['On'] } : {} })
    const clock = mock.clock(on)
    await $.session.start(START_APP)
    await clock.settle()
    const texts = () => w.notices.map(n => n.text.split(' · ')[0])

    await $.tool.call({ tool: 'Bash', command: 'ls' })
    await clock.settle()
    expect(texts()).toEqual(isOn ? ['🏆 Hello, Terminal  +10'] : [])
    await $.tool.call({ tool: 'Edit', file_path: 'D:/repo/a.ts', old_string: 'a', new_string: 'const a = 1' }) // worth 10
    await clock.settle()
    await $.prompt.submit({ ...PROMPT, text: 'number ten thousand' })
    await clock.settle()
    expect(texts()).toEqual(isOn ? ['🏆 Hello, Terminal  +10', '🏆 The Claude Whisperer  +100'] : [])
    for (const n of w.notices) expect(n).toMatchObject({ key: 'unlock', untilBack: true }) // the app shows it only while the session is out of sight
    if (isOn) expect(w.notices[0]!.text).toContain('⬆️ You reached Silver')
  })
}

test('/achievements stats and options open their page, or print it where nothing can draw one', async ($, on) => {
  const w = world(on, {
    ...VETERAN,
    stats: { sessions: 41, prompts: 1_234, tokens: 987_690_000, 'tokens.output': 5_430_000, tools: 4_567, 'tools.failed': 89, 'git.commits': 1, 'git.pushes': 1, 'git.prs': 3, usd: 12.9 },
    sets: { servers: ['a', 'b'], 'opt.widget': ['Off'] },
    days: { last: '2025-12-20', streak: 1, best: 3 },
    meta: { installedAt: new Date(2025, 11, 17, 12).getTime(), version: '' },
  })
  const clock = mock.clock(on)
  await $.session.start(START_APP)
  await clock.settle()
  expect(w.statuses).toEqual([]) // the widget is off, so it never came up
  const ui = await $.ui.mount(trophies('desktop'))
  const titles = async () => (await ui.findAll({ type: 'Text' })).map(t => t.text)

  expect((await $.command.run(achievements('stats'))).text).toMatch(/^🏆 \S+ · [\d,]+ pts · \d+\/\d+ · next: \S+ at [\d,]+$/)
  expect(await titles()).toEqual(expect.arrayContaining([`${STATS_TAB} since Dec 17, 2025`, HINT]))
  const said = (await ui.findAll({ type: 'Box' })).filter(b => b.key === 'tokens')
  expect(said.map(b => b.text)).toEqual(['987.6M tokens5.4M of them written by ClaudeWar and Peace, 1,266 times over.'])
  await $.command.run(achievements(' Options'))
  expect((await titles()).filter(t => t === OPTIONS_TAB)).toHaveLength(2) // in the list, and over the page
  expect((await ui.findAll({ type: 'Button' })).find(b => b.props.autoFocus)!.text).toBe('✓ Animated')

  w.hasPanes = false
  expect((await $.command.run(achievements('stats'))).text).toBe([
    '📊 Since Dec 17, 2025, on this computer:',
    '  🔥 987.6M tokens, 5.4M of them written by Claude',
    '  💸 About $12, estimated API price',
    '  💬 1,234 prompts, in 42 sessions',
    '  📅 3 days in a row, your best streak',
    '  🔨 4,567 tool calls, 89 of them failed',
    '  📦 1 commit, 1 push and 3 pull requests',
    HINT,
  ].join('\n'))
  expect((await $.command.run(achievements('options'))).text).toBe('Popups: Animated · Widget: Off · Notifications: Off · Theme: Dark')
})

test('/achievements reset asks first, then deletes everything but the options', async ($, on) => {
  const w = world(on, { ...ANY_HOUR, sets: { languages: ['ts'], 'opt.widget': ['Off'] } })
  const clock = mock.clock(on)
  await $.session.start(START)
  await $.prompt.submit({ ...PROMPT, text: 'not saved yet' })
  await clock.settle()
  const before = w.profile()

  for (w.said of [undefined, 'Keep them']) {
    expect((await $.command.run(achievements('reset'))).text).toBe('Nothing was deleted.')
    await clock.settle()
    expect(w.profile().unlocked).toMatchObject(before.unlocked)
  }
  w.said = 'Delete everything'
  w.failWrites = 1
  expect((await $.command.run(achievements('reset'))).text).toBe('That did not work just now. Please try again in a moment.')
  expect(w.profile().unlocked).toMatchObject(before.unlocked)

  expect((await $.command.run(achievements('reset'))).text).toBe('All gone. A fresh start, back at Bronze.')
  await clock.settle()
  expect(w.profile().stats).toEqual({ sessions: 1 })
  expect(w.profile().sets).toEqual({ 'opt.widget': ['Off'] })
  expect(w.profile().unlocked).toHaveProperty('achievement-unlocked')
  expect(w.profile().unlocked).not.toHaveProperty('first-contact')

  const ui = await $.ui.mount(trophies('terminal'))
  await ui.press({ key: `tab${TABS.indexOf(STATS_TAB)}` })
  expect((await ui.findAll({ type: 'Text' })).map(t => t.text)).toContain('Nothing to count yet. Go on, ask Claude something.')
})

/** A past session's file: from December 1, 2025 on, a day at noon with a prompt, a file read and an answer, `days` times. */
const pastSession = (days: number, name = 'a') =>
  Array.from({ length: days }, (_, i) => {
    const id = `${name}${i}`
    const row = (minute: number, type: string, message: object) => JSON.stringify({ uuid: `${id}-${minute}`, type, timestamp: new Date(2025, 11, 1 + i, 12, minute).toISOString(), message })
    const answer = { model: 'claude-haiku-5-5', usage: { input_tokens: 100, output_tokens: 20 } }
    return [
      row(0, 'user', { content: `Day ${i}` }),
      row(1, 'assistant', { ...answer, id: `${id}-1`, stop_reason: 'tool_use', content: [{ type: 'tool_use', id, name: 'Read', input: { file_path: 'x' } }] }),
      row(2, 'user', { content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }] }),
      row(3, 'assistant', { ...answer, id: `${id}-3`, stop_reason: 'end_turn', content: [{ type: 'text', text: 'Done.' }] }),
    ].join('\n')
  }).join('\n')
const COUNTING = 'Counting. That can take a minute, so go on working: a line here will say when it is done.'
const NOT_NOW = 'Counting your past sessions did not work just now. Please try again in a moment.'
const HINT = 'Past sessions count too: /achievements scan'

test('/achievements scan asks first, then counts past sessions, once however often it runs', async ($, on) => {
  const w = world(on, { ...ANY_HOUR, unlocked: { ...ANY_HOUR.unlocked, 'hat-trick': 1, 'command-performance': 1 } })
  w.files = { 'repo/a.jsonl': pastSession(8), 'other/b.jsonl': pastSession(3, 'b') }
  const clock = mock.clock(on)
  await $.session.start(START)
  await clock.settle()
  const ui = await $.ui.mount(trophies('desktop'))
  const times = async (text: string) => (await ui.findAll({ type: 'Text' })).filter(t => t.text === text).length
  for (const [tab, n] of [[0, 1], [1, 0], [TABS.indexOf(STATS_TAB), 1]] as const) {
    await ui.press({ key: `tab${tab}` })
    expect(await times(HINT)).toBe(n)
  }

  for (w.said of [undefined, 'Not now']) expect((await $.command.run(achievements('scan'))).text).toBe('Nothing was read.')
  await $.turn.complete({ ...TURN, answer: 'Done.' })
  await clock.settle()
  expect(w.asked).toEqual(Array(2).fill('Your past sessions can count too: 2 in C:/Users/me/.claude/projects. This keeps numbers and dates only, never any text. Read them now?'))
  expect(w.reads).toBe(0)
  expect(w.logs).toEqual([])
  const before = w.profile()
  expect(before.stats).toMatchObject({ sessions: 4, prompts: 5, tokens: 30 })

  w.said = 'Read them'
  w.toasts.length = 0
  expect((await $.command.run(achievements(' Scan'))).text).toBe(COUNTING)
  await clock.settle()
  expect(w.logs).toEqual(["🏆 Counted 2 past sessions, back to Dec 1, 2025. You had already earned 2 more achievements, and you're Bronze now."])
  expect(w.toasts).toEqual(['🏆 Habit Forming  +10 · Seven Days Straight  +25'])
  // Of each number the larger one: the files have 11 prompts, but the mod saw 4 sessions and more than 11 tool calls.
  const after = w.profile()
  const { tools, questions, commands } = before.stats
  expect(after.stats).toEqual({ // the test kit gives the mod's own question an id like any other, so here it counts
    ...before.stats, tools: tools! + 1, questions: questions! + 1, commands: commands! + 1,
    prompts: 11, reads: 11, tokens: 22 * 120, 'tokens.output': 440, 'answers.haiku': 11, scans: 1,
  })
  expect(after.days).toEqual({ last: '2025-12-08', streak: 8, best: 8 })
  expect(after.sets).toMatchObject({ weekends: ['2025-12-07'], since: [String(new Date(2025, 11, 1, 12).getTime())] })
  expect(after.unlocked).toMatchObject(before.unlocked)
  expect(await times(`${STATS_TAB} since Dec 1, 2025`)).toBe(1)
  expect(await times(HINT)).toBe(0)

  expect((await $.command.run(achievements('scan'))).text).toBe(COUNTING)
  await clock.settle()
  expect(w.logs.at(-1)).toBe('🏆 Counted 2 past sessions, back to Dec 1, 2025. No new achievements in there.')
  expect(w.toasts).toHaveLength(1)
  expect(w.profile()).toEqual({ ...after, stats: { ...after.stats, tools: tools! + 2, questions: questions! + 2, commands: commands! + 2, scans: 2 } })
})

test('what happens while past sessions are read counts on top, here and in other sessions', async ($, on) => {
  const w = world(on, { ...ANY_HOUR, stats: { prompts: 5, tools: 20 } })
  w.files = { 'repo/a.jsonl': pastSession(30) }
  w.said = 'Read them'
  let go!: () => void
  w.reading = new Promise(resolve => (go = resolve))
  const clock = mock.clock(on)
  await $.session.start(START)
  await clock.settle()
  const other = (more: Record<string, number>) => { // another session saves, and this one doesn't know yet
    const { value, version } = w.store.get('profile') as { value: Profile; version: number }
    w.store.set('profile', { value: { ...value, stats: { ...value.stats, ...more } }, version: version + 1 })
  }
  other({ prompts: 11, searches: 40 })
  await $.command.run(achievements('scan'))
  await clock.settle()

  expect((await $.command.run(achievements('scan'))).text).toBe('Still counting. A line here will say when it is done.')
  await $.prompt.submit({ ...PROMPT, text: 'go on' })
  await $.tool.call({ tool: 'Read', file_path: 'D:/repo/a.ts' })
  await $.turn.complete({ ...TURN, answer: 'Done.' })
  await clock.settle()
  expect(w.profile().stats).toMatchObject({ prompts: 12, reads: 1 })
  other({ prompts: 19 }) // seven more
  // They're read to the end just as a save has landed and this session hasn't heard: its counts must not go in twice.
  let hear!: () => void
  w.heard = new Promise(resolve => (hear = resolve))
  await $.prompt.submit({ ...PROMPT, text: 'and this' })
  await $.turn.complete({ ...TURN, answer: 'Done.' })
  await clock.settle()
  go()
  await clock.settle()
  expect(w.logs).toEqual([])
  hear()
  await clock.settle()
  expect(w.logs).toHaveLength(1)
  expect(w.profile().stats).toMatchObject({ prompts: 30 + 1 + 7 + 1, reads: 30 + 1, tools: 30 + 1, tokens: 60 * 120 + 2 * 30, 'answers.haiku': 30 + 2, searches: 40, scans: 1 })
})

test('a scan adds nothing once its starting point is gone, and the next one is right', async ($, on) => {
  const w = world(on, { ...ANY_HOUR, stats: { prompts: 5 } })
  w.files = { 'repo/a.jsonl': pastSession(8) }
  const clock = mock.clock(on)
  await $.session.start(START)
  await clock.settle()
  const scanWhile = async (meanwhile: () => unknown) => {
    let go!: () => void
    w.reading = new Promise(resolve => (go = resolve))
    w.said = 'Read them'
    await $.command.run(achievements('scan'))
    await clock.settle()
    await meanwhile()
    go()
    await clock.settle()
    return w.logs.at(-1)
  }
  // They started all over.
  expect(await scanWhile(async () => {
    w.said = 'Delete everything'
    expect((await $.command.run(achievements('reset'))).text).toMatch(/^All gone/)
  })).toBe(NOT_NOW)
  expect(w.profile().stats).toEqual({ sessions: 1 })
  // Another session has counted them.
  const put = (value: unknown) => w.store.set('profile', { value, version: w.store.get('profile')!.version + 1 })
  expect(await scanWhile(() => put({ ...w.profile(), stats: { ...w.profile().stats, prompts: 8, scans: 1 } }))).toBe(NOT_NOW)
  expect(w.profile().stats).toMatchObject({ prompts: 8, scans: 1 })
  expect(w.profile().stats.reads).toBeUndefined()
  // A newer version keeps its own kind of profile.
  const kept = w.profile()
  expect(await scanWhile(() => put({ schema: 99 }))).toBe(NOT_NOW)
  expect(w.profile()).toEqual({ schema: 99 })
  w.reads = 0
  expect(await scanWhile(() => {})).toBe(NOT_NOW)
  expect(w.reads).toBe(0) // it says so without reading them first
  put(kept)
  // The save at its end fails once, so the next one has it all, still counted once.
  expect(await scanWhile(() => (w.failWrites = 1))).toMatch(/^🏆 Counted 1 past session, back to Dec 1, 2025\. You had already earned \d+ more achievements, and you're Bronze now\.$/)
  expect(w.profile().stats.reads).toBeUndefined()
  await $.turn.complete({ ...TURN, answer: 'Done.' })
  await clock.settle()
  expect(w.profile().stats).toMatchObject({ prompts: 8, reads: 8, scans: 2 })
  expect(w.profile().unlocked).toHaveProperty('seven-days-straight')
})

test('a reset in another session during the first scan: this one adds nothing and says to try again', async ($, on) => {
  const w = world(on, ANY_HOUR)
  w.files = { 'repo/a.jsonl': pastSession(3) }
  w.said = 'Read them'
  const clock = mock.clock(on)
  await $.session.start(START)
  await clock.settle()

  let read = () => {}
  w.reading = new Promise(done => (read = done))
  await $.command.run(achievements('scan'))
  await clock.settle()
  const { value, version } = w.store.get('profile') as { value: Profile; version: number }
  const fresh = restart(value, 1)
  w.store.set('profile', { value: fresh, version: version + 1 })
  read()
  await clock.settle()
  expect(w.logs).toEqual([NOT_NOW])
  expect(w.profile().stats).toEqual(fresh.stats)
})

test('/achievements as the first thing in a new session waits for the saved profile', async ($, on) => {
  world(on, { ...VETERAN, days: { last: '2025-12-20', streak: 1, best: 45 } })
  mock.clock(on)
  await $.session.start(START)
  expect((await $.command.run(achievements('share'))).text).toContain('Best streak: 45 days')
})

test('/achievements scan where there is nothing to read: it says so and asks nothing', async ($, on) => {
  const w = world(on, ANY_HOUR)
  w.said = 'Read them'
  const clock = mock.clock(on)
  await $.session.start(START)
  await clock.settle()
  expect((await $.command.run(achievements('scan'))).text).toBe('There are no past sessions here to count.')
  w.files = { 'repo/a.jsonl': pastSession(1) }
  w.transcriptPath = '' // a session that keeps none
  expect((await $.command.run(achievements('scan'))).text).toBe('There are no past sessions here to count.')
  expect(w.asked).toEqual([])
})

test('a reset in another session: this one adds only what it had not saved yet', async ($, on) => {
  const w = world(on, ANY_HOUR)
  const clock = mock.clock(on)
  await $.session.start(START_APP)
  await clock.settle()
  await $.prompt.submit({ ...PROMPT, text: 'one more' })
  await clock.settle()
  const { value, version } = w.store.get('profile') as { value: Profile; version: number }
  w.store.set('profile', { value: restart(value, Date.now()), version: version + 1 })
  await $.turn.complete({ ...TURN, answer: 'Done.' })
  await clock.settle()
  expect(w.profile().stats).toMatchObject({ prompts: 1, tokens: 30 })
  expect(w.profile().stats.tools).toBeUndefined()
  expect(w.profile().unlocked).toHaveProperty('first-contact')
  expect(w.profile().unlocked).not.toHaveProperty('its-alive')
})

test('everything else the mod counts reaches the profile, and passes through unchanged', async ($, on) => {
  const w = world(on, VETERAN)
  w.plugins = [...[...'abcdefghij'].map(name => ({ name, scope: 'user', state: 'enabled' })), { name: 'k', scope: 'builtin', state: 'enabled' }]
  const clock = mock.clock(on)
  const passed: string[] = []
  on('classic.Stop', (_, e) => (passed.push(e.hook_event_name), {}))
  on('classic.PostModelSwitch', (_, e) => (passed.push(e.hook_event_name), {}))
  on('classic.SubagentStart', (_, e) => (passed.push(e.hook_event_name), {}))
  on('classic.SessionStart', (_, e) => (passed.push(e.hook_event_name), {}))
  await $.classic.SessionStart({ source: 'resume' })
  await $.session.start({ ...START_APP, cwd: 'D:/repo/.claude/worktrees/a' })
  await clock.settle()
  expect(await $.session.attach({ surface: 'desktop', clientId: 'c1' })).toEqual({ clientId: 'c1' })

  // The session was resumed at $40: only what comes on top counts.
  w.usage = { startedAt: 0, context: { window: 200_000, percent: 95 }, rateLimits: [{ kind: 'five_hour', percentUsed: 101 }], cost: { usd: 40 } }
  await $.prompt.submit({ ...PROMPT, text: 'go' })
  await clock.settle()
  w.usage = { ...w.usage, cost: { usd: 41.5 } }
  w.turns = 100

  const say = (text: string, more = {}) => {
    const e: Parameters<typeof $.session.append>[0] = { message: { type: 'assistant', role: 'assistant', content: [{ type: 'text', text }] }, door: 'response', origin: { kind: 'model', model: 'claude-haiku-5-5' }, uuid: `u${text.length}`, ...more }
    return $.session.append(e).then(r => expect(r).toEqual({ message: e.message, uuid: e.uuid }))
  }
  await say("You're absolutely right! Sorry about that.")
  await say("You're absolutely right!", { agentId: 'a1' }) // said to Claude, not to you
  await say('Done.')
  for (let i = 0; i < 10; i++) await $.classic.SubagentStart({ agent_id: `a${i}`, agent_type: 'Explore' })
  await $.tool.call({ tool: 'Read', file_path: 'D:/repo/a.ts' })
  await $.classic.PostModelSwitch({ from_model: 'a', to_model: 'b', requested_model: 'b', source: 'picker', context_tokens: 0, prompt_cache_warm: false, cache_ttl: '5m', estimated_cache_write_usd: 0, pricing: 'catalog' })
  await $.classic.Stop({ stop_hook_active: false, permission_mode: 'auto', effort: { level: 'max' } })
  await $.turn.complete({ ...TURN, answer: 'Done.' })
  await clock.settle()

  expect(w.profile().stats).toMatchObject({
    resumes: 1, 'plugins.ten': 1, 'answers.haiku': 1, 'answers.right': 1, 'answers.sorry': 1, 'agents.swarm': 1, 'models.switched': 1, 'tools.auto': 1, 'turns.max': 1, 'context.full': 1, 'limits.hit': 1, 'sessions.long': 1, usd: 1.5,
  })
  expect(w.profile().sets).toMatchObject({ surfaces: ['desktop'] })
  expect(w.profile().sets.worktrees).toHaveLength(1)
  expect(passed).toEqual(['SessionStart', ...Array(10).fill('SubagentStart'), 'PostModelSwitch', 'Stop'])
})

test('a session ends at /clear: what it had going does not carry over', async ($, on) => {
  const w = world(on, VETERAN)
  const clock = mock.clock(on)
  await $.session.start(START)
  await clock.settle()
  const tests = { tool: 'Bash', command: 'npm test' } as const
  w.answer = { isError: true, result: 'Error: Exit code 1\nfailed' }
  await $.tool.call(tests)
  await $.session.end({ ...END, reason: 'clear' })
  await clock.settle()
  expect(w.profile().stats).toMatchObject({ clears: 1, 'tools.failed': 1 })
  w.answer = { result: { stdout: 'ok' } }
  await $.tool.call(tests)
  await $.turn.complete({ ...TURN, answer: 'Done.' })
  await clock.settle()
  expect(w.profile().stats).toMatchObject({ 'tests.passed': 1 })
  expect(w.profile().stats['tests.fixed']).toBeUndefined()
  expect(w.profile().stats['shell.flaky']).toBeUndefined()
})

test('the session saves on exit; /clear counts Memory Wipe', async ($, on) => {
  const w = world(on, VETERAN)
  const clock = mock.clock(on)
  await $.session.start(START)
  await clock.settle()

  await $.prompt.submit({ ...PROMPT, text: 'hi' })
  await $.session.end({ ...END, reason: 'clear' })
  await clock.settle()
  expect(w.toasts.join('\n')).toContain('Memory Wipe')
  expect(w.profile().stats).toMatchObject({ prompts: 6, clears: 1 })

  await $.prompt.submit({ ...PROMPT, text: 'hi again' })
  await $.session.end({ ...END, reason: 'other' }) // the save is done when the hook returns
  expect(w.profile().stats.prompts).toBe(7)
})

for (const surface of ['terminal', 'desktop'] as const) {
  test(`${surface}: an unlock pops up, every frame of it draws, and it leaves by itself`, { timeoutMs: 30_000 }, async ($, on) => {
    const w = world(on)
    const clock = mock.clock(on)
    const ui = await $.ui.mount(site(surface))
    expect(await ui.find({ type: 'Client' })).toBeUndefined()
    await $.session.start(START)
    await clock.settle()
    const popup = { in: (await ui.find({ type: 'Client' }))!.key! }
    await ui.resize({ ...ROOM[surface].size, ...popup })

    let most = 0
    let redraws = 0
    let last = ''
    for (let t = 0; t < 9500; t += 33) {
      await ui.advance(33)
      const tree = JSON.stringify(await ui.drawn(popup))
      most = Math.max(most, tree.length)
      if (tree !== last) redraws++
      last = tree
    }
    for (const text of ['ACHIEVEMENT UNLOCKED', '+10', 'Achievement Unlocked', 'Yes, this one counts.', 'Silver in 240 pts']) expect(last).toContain(text)
    expect(most).toBeLessThan(50_000) // the app takes 100,000 characters a frame
    expect(redraws).toBeLessThan(100) // about 3 seconds of motion, then it rests

    // A new unlock takes its place, with the one before still in it.
    await $.tool.call({ tool: 'Bash', command: 'ls' })
    await clock.settle()
    const next = (await ui.find({ type: 'Client' }))!
    expect(next.key).not.toBe(popup.in)
    expect(next.props.props).toMatchObject({ title: '4 new achievements', names: ['Hat Trick', 'Hello, Terminal'], note: 'and 2 more. See /achievements', points: 55 })
    await ui.resize({ ...ROOM[surface].size, in: next.key! })

    await ui.advance(10_500)
    expect(await ui.find({ type: 'Client' })).toBeUndefined()
    await clock.advance(60_000)
    expect(w.toasts).toEqual([])
  })
}

test('a popup holds still for whoever asked for less motion, and a click sends it away', async ($, on) => {
  world(on)
  const clock = mock.clock(on)
  const ui = await $.ui.mount(site('desktop'))
  await ui.setMotionReduced(true)
  await $.session.start(START)
  await clock.settle()
  const popup = { in: (await ui.find({ type: 'Client' }))!.key! }
  await ui.resize({ ...ROOM.desktop.size, ...popup })
  const first = await ui.drawn(popup)
  expect(JSON.stringify(first)).toContain('Silver in 240 pts')
  await ui.advance(400)
  expect(await ui.drawn(popup)).toEqual(first)

  await ui.pointer({ type: 'down', x: 40, y: 10, button: 'left', ...popup })
  await ui.advance(400)
  expect(await ui.find({ type: 'Client' })).toBeUndefined()
})

test('a popup that no surface gets to draw becomes a plain toast', async ($, on) => {
  const w = world(on)
  const clock = mock.clock(on)
  const ui = await $.ui.mount(site('desktop')) // asks for it, but never lays it out
  await $.session.start(START)
  await clock.settle()
  expect(await ui.find({ type: 'Client' })).toBeDefined()
  await ui.advance(STAGE_MS)
  await clock.advance(STAGE_MS)
  expect(w.toasts).toHaveLength(1)
  expect(await ui.find({ type: 'Client' })).toBeUndefined()

  // Too narrow for one: the toast comes at once.
  await ui.redraw({ ...site('desktop').props, floatColumns: 30 })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await clock.settle()
  expect(w.toasts).toHaveLength(2)
})

test('/achievements replay plays the latest unlock again and saves nothing', async ($, on) => {
  const w = world(on, { ...VETERAN, unlocked: { ...VETERAN.unlocked, 'command-performance': 1, kindling: 3 } })
  const clock = mock.clock(on)
  const ui = await $.ui.mount(site('terminal'))
  await $.session.start(START)
  await clock.settle()
  const r = await $.command.run({ command: 'achievements', args: ' replay', origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } })
  expect(r).toEqual({ text: 'Your latest unlock, once more.', isTextDisplayOnly: true })
  await clock.settle()
  expect((await ui.find({ type: 'Client' }))!.props.props).toMatchObject({ names: ['Kindling'], note: 'A cozy little fire.', points: 10, isTerminal: true })
  expect(w.writes).toBe(0)
})

test('10,000 tool calls through the hooks: no save per call, one claim per unlock at most', { timeoutMs: 60_000 }, async ($, on) => {
  const w = world(on, VETERAN)
  const clock = mock.clock(on)
  await $.session.start(START)
  await clock.settle()

  const calls = [
    { tool: 'Read', file_path: 'D:/repo/src/a.ts' }, { tool: 'Bash', command: 'git status' }, { tool: 'Edit', file_path: 'D:/repo/src/a.ts', old_string: 'a', new_string: 'b' },
    { tool: 'Grep', pattern: 'x' }, { tool: 'Bash', command: 'cd app && npm test' }, { tool: 'Glob', pattern: '*.ts' },
  ] as const
  const t0 = performance.now()
  for (let i = 0; i < 10_000; i++) await $.tool.call(calls[i % calls.length]!)
  const ms = performance.now() - t0
  await clock.settle()
  const claims = w.writes
  await $.turn.complete({ ...TURN, answer: 'Done.' })
  await clock.settle()

  const p = w.profile()
  const unlocks = Object.keys(p.unlocked).length - 3
  expect(p.stats.tools).toBe(20 + 10_000)
  expect(unlocks).toBeGreaterThan(5)
  expect(claims, `${claims} writes for ${unlocks} unlocks`).toBeLessThanOrEqual(unlocks)
  expect(w.writes).toBe(claims + 1) // and the turn's own save
  expect(w.toasts.length).toBeLessThanOrEqual(unlocks)
  // Most of this is the kit's own dispatch (about 0.3 ms a call); the tracker's share is a few µs
  // (speed.test.ts). It catches a hook that waits on something.
  expect(ms / 10_000, `${(ms / 10_000).toFixed(3)} ms per call`).toBeLessThan(2)
})
