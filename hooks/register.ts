import type { EngineInterface, Register, RenderSurface } from 'claude-code'

import type { Card } from '../src/popup'
import { empty, Game, merge, type Options, PROFILE, read, restart, TOAST_MS } from '../src/profile'
import { countPast, type Disk, offset, type SessionFile, sessionFiles } from '../src/scan'
import * as track from '../src/track'
import { OPTIONS_TAB, type Shelf, STATS_TAB, TABS, trophies } from '../src/trophies'
import { cardOf, count, fmt, optionsText, scanText, shareText, statsText, summaryText, toastText, widgetText } from '../src/ui'
import { REMARKS } from '../src/words'

// Never in the way:
// - Every hook passes its event on unchanged, and its .catch does the same.
// - Per event the mod only counts in memory: no call into Claude Code, Date.now() for the time.
// - Store reads and writes, popups and the widget's updates run only after the hook has handed its
//   result back, so nothing waits on them. One write per main turn, plus one per unlock and one when
//   its popup is shown again; one read per prompt you send. No timers but a popup's own.
// - Past sessions are read only after a yes to /achievements scan, piece by piece, so events come in between.

// For the plugin directory's check, which has to follow this file by reading it: `$` is only ever called as
// `$.noun.method(…)` or handed whole to a function declared here, and the hooks on `command.run` and
// `classic.SessionStart` return `next(e)` itself.

/** The trophy case's pane. Every mod's panes share one set of names. */
const PANE = 'achievements'

// A reload starts these over and runs session.start again, which reads the profile anew.
let g = new Game(Date.now())
let saving: Promise<unknown> = Promise.resolve()
/** What the widget under the prompt says; '' until the profile has been read, and while it's switched off. */
let shown = ''
/** The widget is a button here (a terminal, the desktop app), so the plain status entry would say it twice. */
let hasButton = false
/** The trophy case has been drawn since the last save, so the next one draws it again. */
let isCaseOpen = false
/** What it shows, from the overview on each time it's opened. */
let shelf: Shelf = { tab: 0 }
/** Past sessions are being counted. */
let isScanning = false
/** In a cloud session, which starts from nothing every time: trophies wouldn't last, so nothing counts and nothing shows. */
let isCloud = false

/** The popup on its way up or on screen. `isUp` once the surface has said that it plays it. */
let popup: { key: string; card: Card; until: number; isUp: boolean } | undefined
/** Whether there's room here to draw popups; undefined until something says so. */
let hasStage: boolean | undefined
/** How long a surface has to play one before the plain toast steps in: the app may still be opening the session. */
const STAGE_MS = 3000

/** Runs `work` once the hook has returned: the promise is queued now, and nothing awaits it. */
function later(work: () => Promise<unknown>): void {
  void Promise.resolve().then(work).catch(() => {})
}

/** Does `job` once everything else that reads or writes the store is through, also if that failed. */
function inLine<T>(job: () => Promise<T>): Promise<T> {
  const done = saving.then(job)
  saving = done.catch(() => {})
  return done
}

/**
 * One save at a time, in order. A save that fails (the store's lock wait ran out)
 * has written nothing and leaves the counts in memory, so the next save takes them.
 */
function save($: EngineInterface, claimsOnly = false): Promise<unknown> {
  return inLine(() => flush($, claimsOnly)).catch(() => {})
}

/**
 * Marks the person's own Enter, in a terminal or in the desktop app, and says whether this was one. The app's
 * own messages and `claude -p` come as `sdk`: nobody is there to see a toast. Nor after /exit.
 */
function enter(e: { origin: { kind: string }; command?: unknown }): boolean {
  if (e.origin.kind !== 'composer') return false
  const isLeaving = e.command === 'exit'
  g.enter(isLeaving ? -Infinity : Date.now())
  return !isLeaving
}

/** Claims what the event just unlocked, after the hook has returned; after an Enter, also shows what they may have missed. */
function claim($: EngineInterface, isEnter = false): void {
  if (g.check() || isEnter) later(() => save($, true))
}

/** After a save or another choice: brings the widget and an open trophy case up to date. */
function redraw($: EngineInterface): void {
  const text = g.option('widget') === 'Off' ? '' : widgetText(g.base.unlocked)
  const isNew = text !== shown
  shown = text
  if (isNew && !hasButton) $.ui.status(text || undefined)
  if (isNew || isCaseOpen) $.ui.invalidate('ui.render')
  isCaseOpen = false // until it's asked for again, which a closed one isn't
}

/** Opens the trophy case with the whole screen to itself. False where nothing can draw it, as under `claude -p`. */
function openTrophies($: EngineInterface, tab = 0): Promise<boolean> {
  g.add('trophies')
  claim($)
  shelf = { tab }
  $.ui.invalidate('ui.render') // or it opens as it was when it closed
  return $.ui.open({ id: PANE, title: 'Achievements', focus: true, closeOnEscape: true, placement: 'full' }).then(r => r.isPlaced, () => false)
}

/** Shows or hides what the secret achievements take. */
function toggleSecrets($: EngineInterface): void {
  g.add('spoilers')
  g.check()
  $.ui.invalidate('ui.render')
  later(() => save($))
}

function choose($: EngineInterface, key: keyof Options, choice: Options[keyof Options]): void {
  g.choose(key, choice)
  if (key === 'popups' && choice !== 'Animated') popup = undefined // not even the one on its way
  redraw($)
  later(() => save($))
}

/** Copies the trophy card. False where nothing took it. */
async function share($: EngineInterface, surface?: RenderSurface): Promise<boolean> {
  g.add('shares')
  g.check()
  const isCopied = await $.ui.copy({ text: shareText(g), surface }).then(r => r.isCopied, () => false)
  // Only now, so that a popup comes after the word that it's copied: a plain toast that waits its turn is lost to a newer one.
  later(() => save($, true))
  return isCopied
}

/**
 * Shows what unlocked: the popup above the prompt, where there's room for one (the desktop app, a terminal's
 * full-window layout) and they didn't choose plain ones, and otherwise a plain toast.
 */
function announce($: EngineInterface, won: readonly string[], missed: readonly string[], look = g.option('popups')): void {
  const text = toastText(won, missed, g.base.unlocked)
  if (!text || look === 'Off') return
  const now = Date.now()
  const mine = { key: `p${now}`, card: cardOf(won, missed, g.base.unlocked), until: now + STAGE_MS + TOAST_MS, isUp: false }
  const toast = () => $.ui.toast(text, { timeoutMs: TOAST_MS })
  if (hasStage === false || look === 'Plain') return toast()
  popup = mine
  $.ui.invalidate('ui.render')
  $.clock.after(STAGE_MS, () => {
    if (popup !== mine || mine.isUp) return
    popup = undefined
    hasStage = false
    $.ui.invalidate('ui.render')
    toast()
  })
}

/** For whoever switched them on: a notification from the system on a new rank or a 100-point unlock. Its text is made of names and
 * lines from the catalog, points and ranks, and nothing else. The app holds it back while the session is on screen. */
function notify($: EngineInterface, won: readonly string[]): void {
  if (!won.length || g.option('notifications') === 'Off') return
  const { rank, worth } = cardOf(won, [], g.base.unlocked)
  if (rank || worth >= 100) later(() => $.ui.notify(toastText(won, [], g.base.unlocked), { key: 'unlock', untilBack: true }))
}

/** Deletes it all but the options. Other open sessions find that out at their next save, and add only what they haven't saved yet. */
function reset($: EngineInterface): Promise<unknown> {
  return inLine(async () => {
    await $.store.set(PROFILE, restart(g.base, Date.now()))
    g = new Game(Date.now())
    g.enter(Date.now()) // they just said yes
    g.add('sessions') // this one goes on, as the first
    await flush($, true).catch(() => {}) // the next save makes up for it
  })
}

/** The session files, as scan.ts reads them. */
function disk($: EngineInterface): Disk {
  return { list: folder => $.fs.list(folder), read: (path, piece) => $.fs.read(path, piece) }
}

/** Asks whether to read past sessions, and after a yes counts them while everything else goes on. */
async function scan($: EngineInterface): Promise<string> {
  if (isScanning) return 'Still counting. A line here will say when it is done.'
  const { folder, files } = await sessionFiles(disk($), (await $.session.info()).transcriptPath)
  if (!files.length) return 'There are no past sessions here to count.'
  const yes = 'Read them'
  const said = await $.ui.ask(`Your past sessions can count too: ${fmt(files.length)} in ${folder.replaceAll('\\', '/')}. This keeps numbers and dates only, never any text. Read them now?`, { header: 'Achievements', options: [yes, 'Not now'] }).catch(() => '')
  if (said !== yes) return 'Nothing was read.'
  g.enter(Date.now())
  isScanning = true
  later(async () => {
    const news = await recall($, files).catch(() => 'Counting your past sessions did not work just now. Please try again in a moment.')
    isScanning = false
    $.ui.log(news)
  })
  return 'Counting. That can take a minute, so go on working: a line here will say when it is done.'
}

/** Counts past sessions and adds what the mod wasn't there for. Says what came of it, or rejects and has changed nothing. */
async function recall($: EngineInterface, files: readonly SessionFile[]): Promise<string> {
  const again = Error('try again')
  const { mine, had, until } = await inLine(async () => {
    if (!(await refresh($))) throw again
    // What another session did in the last few seconds may not be saved yet, so that isn't past.
    return { mine: g, had: merge(g.base, g.snapshot()), until: Date.now() - 5000 }
  })
  const past = await countPast(disk($), files, until)
  return inLine(async () => {
    // Started all over meanwhile, or another session has counted them: `had` no longer holds.
    if (!(await refresh($)) || g !== mine || g.base.meta.installedAt !== had.meta.installedAt || g.stat('scans') !== (had.stats.scans ?? 0)) throw again
    const before = count(g.unlocked)
    g.recall(past, had.stats)
    g.add('scans')
    g.check()
    await flush($, false).catch(() => {}) // the next save makes up for it
    return scanText(g, files.length, count(g.unlocked) - before)
  })
}

async function load($: EngineInterface): Promise<void> {
  const held = await $.store.get(PROFILE, { isVersioned: true })
  let p = read(held.value)
  if (p === null) {
    // A profile this version can't read is set aside, never thrown away.
    await $.store.set(`${PROFILE}.unread.${Date.now()}`, held.value)
    p = undefined
  }
  g.base = p ?? empty(Date.now())
  g.version = held.version
  g.checkAll()
  redraw($)
}

/** Takes what other sessions saved since. False when there's no profile this version reads: leave it be until the next load. */
async function refresh($: EngineInterface): Promise<boolean> {
  const held = await $.store.get(PROFILE, { isVersioned: true })
  if (held.version === g.version) return true
  const p = read(held.value)
  if (!p) return false
  g.base = p
  g.version = held.version
  g.checkAll() // thresholds that sessions crossed together
  return true
}

/**
 * Compare-and-swap: writes the stored profile plus this session's counts, only while the store
 * still holds the version read; on a miss, reads what other sessions saved and merges again.
 */
async function flush($: EngineInterface, claimsOnly: boolean): Promise<void> {
  if (isCloud) return
  if (g.version < 0) await load($)
  const isHere = g.isHere(Date.now())
  if (isHere && !(await refresh($))) return // another session's unlock may be waiting to be seen
  const isIdle = claimsOnly ? g.pending.size === 0 : !g.isDirty()
  if (isIdle && !(isHere && g.base.sets.unseen)) return
  for (let tries = 0; tries < 3; tries++) {
    const snap = g.snapshot(isHere)
    const stored = merge(g.base, snap)
    const done = await $.store.set(PROFILE, stored, { ifVersion: g.version })
    if (done.isSet) {
      const won = Object.keys(stored.unlocked).filter(id => !(id in g.base.unlocked))
      const toast = g.commit(stored, snap, done.version, Date.now())
      if (toast) announce($, toast.won, toast.missed)
      notify($, won)
      redraw($)
      return
    }
    if (!(await refresh($))) return
  }
  // ponytail: three misses in a row leave the counts for the next save; back off if that is ever seen.
}

/** The main turn is over: one look at usage and length, then the turn's one save. */
async function endTurn($: EngineInterface): Promise<unknown> {
  const [usage, turns] = await Promise.all([$.session.usage().catch(() => ({})), $.session.turns().catch(() => 0)])
  const now = Date.now()
  track.onUsage(g, usage, turns, now, offset(now))
  g.check()
  return save($)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    inLine(async () => (isCloud = (await $.env.get('CLAUDE_CODE_REMOTE')) === 'true')).catch(() => {}) // before the first save
    await $.command.register({ name: 'achievements', description: 'Your trophies: rank, points and what is next', argumentHint: '[stats | options | share | spoilers | replay | scan | reset]', immediate: true })
    const r = await next(e)
    if (e.surface === 'terminal') hasStage ??= false // one with room for popups has asked for its drawing by now
    if (e.isInteractive) g.enter(Date.now()) // they just typed `claude`
    // ponytail: a hot reload runs session.start again, so it counts a session too (dev only, as
    // CLAUDE_CODE_PLUGIN_DIR_WATCH reloads on every save); a flag in $.state would fix it.
    track.onSession(g, e)
    later(async () => {
      track.onPlugins(g, await $.state.get({ plugin: 'engine', key: 'plugins' }).then(r => r.value, () => undefined))
      await save($, true)
    })
    return r
  }).catch(($, e, next) => next(e))

  on('session.end', async ($, e, next) => {
    const r = await next(e)
    const now = Date.now()
    if (e.reason === 'clear') track.onClear(g, now)
    g.s = track.scratch(now)
    if (e.reason === 'clear') {
      g.check()
      later(() => save($))
    } else {
      await save($) // the session's last save, inside the exit's own short bound
    }
    return r
  }).catch(($, e, next) => next(e))

  on('prompt.submit', async ($, e, next) => {
    const isEnter = enter(e)
    const r = await next(e)
    if (r.drop === undefined) {
      const now = Date.now()
      const { s } = g
      track.onPrompt(g, e, now, offset(now))
      claim($, isEnter)
      if (s.usd === undefined) later(async () => void (s.usd = (await $.session.usage()).cost?.usd))
    }
    return r
  }).catch(($, e, next) => next(e))

  on('tool.call', async ($, e, next) => {
    const r = await next(e)
    const now = Date.now()
    track.onTool(g, e, r, now, offset(now))
    claim($)
    return r
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    track.onTurn(g, e, Date.now())
    if (e.agentId === undefined) later(() => endTurn($))
    else claim($)
    return r
  }).catch(($, e, next) => next(e))

  // Counted as it starts. Its popup waits until the command's own panel is closed, or comes after STAGE_MS as a toast on top of it.
  on('command.run', ($, e, next) => {
    const isEnter = enter(e)
    track.onCommand(g, e)
    claim($, isEnter)
    return next(e)
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'achievements' }, async ($, e) => {
    const answer = (text: string) => ({ text, isTextDisplayOnly: true as const })
    if (g.version < 0) await save($, true) // the first thing in a new session, it can be ahead of the profile's first read
    if (isCloud) return answer('Cloud sessions start from nothing every time, so your trophies would not last here. Achievements count on your own computer.')
    const ask = e.args.trim().toLowerCase()
    if (ask === 'share') return answer(`${(await share($)) ? 'Copied, so paste it anywhere:\n\n' : ''}${shareText(g)}`)
    if (ask === 'spoilers') {
      toggleSecrets($)
      return answer(g.showsSecrets ? 'The trophy case now tells you what every secret takes.' : 'The secrets are secret again.')
    }
    const last = Object.entries(g.base.unlocked).sort((a, b) => b[1] - a[1])[0]
    if (ask === 'replay' && last) {
      later(async () => announce($, [last[0]], [], g.option('popups') === 'Plain' ? 'Plain' : 'Animated'))
      return answer('Your latest unlock, once more.')
    }
    if (ask === 'scan') return answer(await scan($))
    if (ask === 'reset') {
      const yes = 'Delete everything'
      const said = await $.ui.ask(`Delete your ${count(g.unlocked)} achievements and all the numbers behind them, for good?`, { header: 'Achievements', options: ['Keep them', yes] }).catch(() => '')
      if (said !== yes) return answer('Nothing was deleted.')
      return answer(await reset($).then(() => 'All gone. A fresh start, back at Bronze.', () => 'That did not work just now. Please try again in a moment.'))
    }
    const page = ask === 'stats' ? { tab: TABS.indexOf(STATS_TAB), text: statsText } : ask === 'options' ? { tab: TABS.indexOf(OPTIONS_TAB), text: optionsText } : { tab: 0, text: summaryText }
    // With the trophy case open beside it, one line is enough.
    return answer((await openTrophies($, page.tab)) ? summaryText(g).split('\n')[0]! : page.text(g))
  }).catch(() => ({
    text: 'Summa Cum Claude could not read your trophies just now.',
    isTextDisplayOnly: true,
  }))

  // The widget under the prompt: a click opens the trophy case. VS Code and phones don't ask for this one, so they keep the status entry.
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    if (!hasButton && shown) later(async () => $.ui.status(undefined))
    hasButton = true
    const rest = await next(e)
    if (!shown) return rest
    const { Box, Button } = $.ui.resolve(e)
    return Box({ gap: 1, children: [rest, Button({ key: PANE, label: shown, plain: true, dimColor: true, onPress: () => openTrophies($) })] })
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Pane' }, ($, e) => {
    isCaseOpen = true
    return trophies($.ui.resolve(e), g, e, shelf, {
      turn: to => () => {
        shelf = to
        $.ui.invalidate('ui.render')
        later(() => $.ui.scroll({ to: 'start', in: PANE }))
      },
      close: () => $.ui.close({ id: PANE }),
      choose: (key, choice) => () => choose($, key, choice),
      secrets: () => toggleSecrets($),
      // Its button says how that went: in a terminal a toast stays out of sight until the window is closed.
      share: async press => {
        const isCopied = await share($, press.surface)
        shelf = { ...shelf, isCopied }
        $.ui.invalidate('ui.render')
        if (!isCopied) $.ui.toast('No clipboard here. /achievements share prints it instead.')
      },
    })
  }).catch(($, e, next) => next(e))

  // Asked again only when the room beside the prompt changes or a turn starts or ends, not on every redraw.
  on('ui.render', { component: 'BesidePrompt' }, ($, e, next) => {
    if (e.surface !== 'terminal' && e.surface !== 'desktop') return next(e)
    const { maxColumns, floatColumns, floatRows } = e.props
    const isTerminal = e.surface === 'terminal'
    hasStage = floatColumns >= 40 && floatRows >= 8 // what a terminal gives, whatever its size
    if (!hasStage || !popup || Date.now() > popup.until) return next(e)
    // In the desktop app it stands in the free room right of the message box as far as there is any.
    const width = Math.min(72, floatColumns)
    const height = Math.min(14, floatRows)
    const { Box } = $.ui.resolve(e)
    return Box({
      children: Box({
        position: 'absolute', anchor: 'above', right: isTerminal ? 0 : -Math.min(maxColumns, 58), width, height,
        children: h('Client', { key: popup.key, module: '../src/popup.tsx', props: { ...popup.card, ms: TOAST_MS, isTerminal }, width, height }),
      }),
    })
  }).catch(($, e, next) => next(e))

  on('ui.message', { module: 'src/popup.tsx' }, ($, e, next) => {
    if (popup?.key === e.element) {
      if (e.data === 'up') popup.isUp = true
      if (e.data === 'done') {
        popup = undefined
        $.ui.invalidate('ui.render')
      }
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  on('classic.Interrupt', async ($, e, next) => {
    const r = await next(e)
    track.onInterrupt(g, e, Date.now())
    claim($)
    return r
  }).catch(($, e, next) => next(e))

  on('classic.PostCompact', async ($, e, next) => {
    const r = await next(e)
    track.onCompact(g, e)
    claim($)
    return r
  }).catch(($, e, next) => next(e))

  on('classic.SessionStart', ($, e, next) => {
    track.onSessionStart(g, e)
    claim($)
    return next(e)
  }).catch(($, e, next) => next(e))

  // The desktop app, an editor or a phone joins the session. A terminal's own comes with session.start.
  on('session.attach', async ($, e, next) => {
    const r = await next(e)
    track.onSurface(g, e)
    claim($)
    return r
  }).catch(($, e, next) => next(e))

  // Asked only about what matches: Claude agreeing, changing its approach or saying sorry.
  on('session.append', { door: 'response', message: { content: { text: REMARKS } } }, async ($, e, next) => {
    const r = await next(e)
    if (e.agentId === undefined) track.onRemark(g, e.message.content.map(block => (block.type === 'text' ? block.text : '')).join('\n'))
    claim($)
    return r
  }).catch(($, e, next) => next(e))

  on('classic.Stop', async ($, e, next) => {
    const r = await next(e)
    track.onStop(g, e) // the turn's own end follows, and checks
    return r
  }).catch(($, e, next) => next(e))

  on('classic.PostModelSwitch', async ($, e, next) => {
    const r = await next(e)
    track.onModel(g, e)
    claim($)
    return r
  }).catch(($, e, next) => next(e))

  on('classic.SubagentStart', async ($, e, next) => {
    const r = await next(e)
    track.onAgent(g, e)
    claim($)
    return r
  }).catch(($, e, next) => next(e))
}
