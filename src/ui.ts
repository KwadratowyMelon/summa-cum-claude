// What the person reads: the popup and the plain toast that stands in for it, the widget under the prompt, their
// numbers, their options, and the trophy case as text, for where trophies.tsx can't draw it.

import { type Achievement, BY_ID, CATALOG, points, rank } from './catalog'
import type { Card } from './popup'
import type { Game, Options } from './profile'

export const fmt = (n: number) => Math.floor(n).toLocaleString('en-US')
/** `9.9M`, never rounded up: 9.96M of 10M isn't there yet. */
const big = (n: number) => (n >= 1e6 ? Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1, roundingMode: 'trunc' }).format(n) : fmt(n))

/** `Dec 21`, or `Dec 21, 2026` once that's another year. */
export const day = (at: number) => {
  const date = new Date(at)
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })
}

export const count = (unlocked: Readonly<Record<string, number>>) => CATALOG.filter(a => a.id in unlocked).length

const many = (n: number, one: string) => `${fmt(n)} ${one}${n === 1 ? '' : 's'}`

/** The cup each achievement comes with, where a picture of one can't be drawn. */
export const MEDAL = { 10: '🥉', 25: '🥈', 50: '🥇', 100: '💎' }

/** `🏆 Gold · 820 pts · 34/201` */
export function statusText(unlocked: Readonly<Record<string, number>>): string {
  const pts = points(unlocked)
  return `🏆 ${rank(pts).name} · ${fmt(pts)} pts · ${count(unlocked)}/${CATALOG.length}`
}

/** What the widget says. The desktop app cuts it after about 28 letters, so from Platinum on it does without the count. */
export function widgetText(unlocked: Readonly<Record<string, number>>): string {
  const text = statusText(unlocked)
  return [...text].length > 28 ? text.slice(0, text.lastIndexOf(' · ')) : text
}

/** The trophy card, to paste to friends: your rank, your streak and your three best. What's secret stays secret. */
export function shareText(g: Game): string {
  const { unlocked } = g
  const done = CATALOG.filter(a => a.id in unlocked)
  const best = done.filter(a => !a.secret).sort((a, b) => b.points - a.points || unlocked[b.id]! - unlocked[a.id]!).slice(0, 3)
  const streak = g.stat('streak')
  const hidden = done.filter(a => a.secret).length // a name that the plugin directory's check doesn't take for a password
  return [
    statusText(unlocked).replace('🏆', '🏆 Summa Cum Claude:'),
    streak > 1 && `🔥 Best streak: ${fmt(streak)} days`,
    ...best.map(a => `${MEDAL[a.points]} ${a.name}: ${a.rule.replaceAll('`', '')}`),
    hidden > 0 && `🔒 And ${hidden} secret${hidden > 1 ? 's' : ''}. My lips are sealed.`,
  ].filter(Boolean).join('\n')
}

/**
 * A toast's one line (a newline draws as �): what unlocked, what the person may have missed, a new rank. One
 * unlock comes with its flavor, two or three by name, more as counts: it fits the 240 characters the desktop app shows.
 */
export function toastText(won: readonly string[], missed: readonly string[], unlocked: Readonly<Record<string, number>>): string {
  const all = [...won, ...missed]
  const names = (ids: readonly string[]) => {
    const list = ids.flatMap(id => BY_ID.get(id) ?? [])
    if (all.length > 3 && list.length > 1) return `${list.length} achievements unlocked`
    return list.map(a => `${a.name}  +${a.points}${all.length === 1 ? ` · ${a.flavor}` : ''}`).join(' · ')
  }
  const before = { ...unlocked }
  for (const id of all) delete before[id]
  const pts = points(unlocked)
  const r = rank(pts)
  const fresh = names(won)
  const again = names(missed)
  return [
    fresh && `🏆 ${fresh}`,
    again && `👀 In case you missed it: ${again}`,
    r.name !== rank(points(before)).name && `⬆️ You reached ${r.name}: ${fmt(pts)} pts. Next: ${r.next.name} at ${fmt(r.next.at)}`,
    (all.length > 3 || all.includes('achievement-unlocked')) && 'Type /achievements to see them all.',
  ].filter(Boolean).join('  ')
}

/** The same news as toastText, for the card that popup.tsx draws: the rarest first, then the newest. */
export function cardOf(won: readonly string[], missed: readonly string[], unlocked: Readonly<Record<string, number>>): Card {
  const list = [...[...won].reverse(), ...missed].flatMap(id => BY_ID.get(id) ?? []).sort((a, b) => b.points - a.points)
  const before = { ...unlocked }
  for (const a of list) delete before[a.id]
  const from = points(before)
  const to = points(unlocked)
  const old = rank(from)
  const now = rank(to)
  const isNew = now.name !== old.name
  const way = (pts: number) => (pts - old.at) / (old.next.at - old.at)
  const more = list.length > 3 ? `and ${list.length - 2} more. See /achievements` : ''
  const flavor = list.length === 1 ? list[0]!.flavor + (list[0]!.id === 'achievement-unlocked' ? ' Type /achievements to see them all.' : '') : ''
  return {
    title: !won.length ? 'In case you missed it' : list.length === 1 ? 'Achievement unlocked' : `${list.length} new achievements`,
    names: list.slice(0, more ? 2 : 3).map(a => a.name),
    note: more || flavor,
    points: to - from,
    worth: list[0]!.points,
    bar: { from: way(from), to: isNew ? 1 : way(to), label: isNew ? now.name : `${now.next.name} in ${fmt(now.next.at - to)} pts` },
    rank: isNew ? now.name : '',
  }
}

/** How far a counter has come, `6.2M / 10M`; undefined for what takes just one. */
export function progressOf(g: Game, a: Achievement) {
  if (!a.goal || a.goal.target <= 1) return undefined
  const value = Math.min(g.stat(a.goal.stat), a.goal.target)
  return { value, max: a.goal.target, valueText: `${big(value)} / ${big(a.goal.target)}` }
}

/** The trophy case as text: rank, then every achievement by category, with progress on counters. */
export function summaryText(g: Game): string {
  const { unlocked } = g
  const pts = points(unlocked)
  const r = rank(pts)
  const out = [`${statusText(unlocked)} · next: ${r.next.name} at ${fmt(r.next.at)}`]
  let category = ''
  for (const a of CATALOG) {
    if (a.category !== category) out.push('', (category = a.category))
    const isDone = a.id in unlocked
    if (!isDone && a.secret && !g.showsSecrets) {
      out.push(`  🔒 Secret · ${a.points} pts`)
      continue
    }
    const progress = isDone ? undefined : progressOf(g, a)
    out.push(`  ${isDone ? '✅' : '⬜'} ${a.name}  +${a.points}  ${a.rule}${progress ? `  (${progress.valueText})` : ''}`)
  }
  return out.join('\n')
}

/** The numbers so far: what was counted, more on it, and a word about it. What's still at zero isn't there. */
export function statsOf(g: Game) {
  const n = (stat: string, one: string, many = `${one}s`) => `${big(g.stat(stat))} ${g.stat(stat) === 1 ? one : many}`
  /** A profile can be older than a counter. Then it isn't "0 of them written by Claude", but what's true anyway. */
  const known = (stat: string, yes: string, otherwise: string) => (g.stat(stat) > 0 ? yes : otherwise)
  /** Session files don't say what a session cost, so a scan adds no dollars. */
  const priced = g.since < g.base.meta.installedAt ? ` since ${day(g.base.meta.installedAt)}` : ''
  const novels = Math.floor(g.stat('tokens') / 780_000) // War and Peace: 587,000 words, at four tokens for three
  const stats: [stat: string, icon: string, name: string, text: string, flavor: string][] = [
    ['tokens', '🔥', n('tokens', 'token'), known('tokens.output', `${big(g.stat('tokens.output'))} of them written by Claude`, 'read and written by Claude'), novels > 1 ? `War and Peace, ${fmt(novels)} times over.` : 'Still busy with War and Peace.'],
    ['usd', '💸', `About $${fmt(g.stat('usd'))}`, `estimated API price${priced}`, "Don't worry, it's not an invoice."],
    ['prompts', '💬', n('prompts', 'prompt'), `in ${n('sessions', 'session')}`, 'Every one of them a classic.'],
    ['streak', '📅', `${n('streak', 'day')} in a row`, 'your best streak', 'The calendar is taking notes.'],
    ['tools', '🔨', n('tools', 'tool call'), `${big(g.stat('tools.failed'))} of them failed`, 'Not one has asked for a raise.'],
    ['shell', '🐚', n('shell', 'shell command'), known('shell.background', `${big(g.stat('shell.background'))} of them in the background`, 'run by Claude'), 'You typed none of these.'],
    ['edits', '📝', n('edits', 'edit'), `after ${n('reads', 'read')} and ${n('searches', 'search', 'searches')}`, 'Measure twice, cut once.'],
    ['tests.passed', '🟢', n('tests.passed', 'green test run'), 'with nothing failing', 'Take a picture while it lasts.'],
    ['git.commits', '📦', n('git.commits', 'commit'), `${n('git.pushes', 'push', 'pushes')} and ${n('git.prs', 'pull request')}`, 'git blame will say it was you.'],
    ['agents', '🤖', n('agents', 'subagent'), 'sent off to help', 'None of them got a lunch break.'],
    ['mcp', '🔌', n('mcp', 'MCP call'), known('set:servers', `to ${n('set:servers', 'server')}`, 'to the servers you connected'), 'Say hi to the neighbors.'],
    ['web.searches', '🌐', n('web.searches', 'web search', 'web searches'), known('web.fetches', `and ${n('web.fetches', 'page')} read`, 'made by Claude'), 'No cookies were accepted.'],
    ['set:languages', '🌍', n('set:languages', 'language'), 'in the files Claude edited', 'Fluent in every one. Mostly.'],
    ['compactions', '🧳', n('compactions', 'compaction'), "Claude's memory, folded to fit", 'Now, where were we?'],
    ['prompts.polite', '🙏', n('prompts.polite', 'polite prompt'), 'with a please or a thank you', 'Noted, and appreciated.'],
  ]
  return stats.filter(([stat]) => g.stat(stat) > 0).map(([key, icon, name, text, flavor]) => ({ key, icon, name, text, flavor }))
}

/** Stands beside the numbers until they have done it. */
export const scanHint = (g: Game) => (g.stat('scans') ? '' : 'Past sessions count too: `/achievements scan`')

/** The numbers as text, for where no window can show them. */
export const statsText = (g: Game) =>
  [`📊 Since ${day(g.since)}, on this computer:`, ...statsOf(g).map(s => `  ${s.icon} ${s.name}, ${s.text}`), scanHint(g).replaceAll('`', '')].filter(Boolean).join('\n')

/** What came of counting past sessions, `won` of the unlocks among them. */
export const scanText = (g: Game, sessions: number, won: number) =>
  `🏆 Counted ${many(sessions, 'past session')}, back to ${day(g.since)}. ` +
  (won ? `You had already earned ${many(won, 'more achievement')}, and you're ${rank(points(g.unlocked)).name} now.` : 'No new achievements in there.')

export const OPTIONS: { key: keyof Options; name: string; note: string; choices: readonly Options[keyof Options][] }[] = [
  { key: 'popups', name: 'Popups', note: 'What you see when you unlock something.', choices: ['Animated', 'Plain', 'Off'] },
  { key: 'widget', name: 'Widget', note: 'Your rank under the prompt. A click on it opens this window.', choices: ['On', 'Off'] },
  { key: 'notifications', name: 'Notifications', note: 'From your system, for a new rank or a 100-point unlock.', choices: ['On', 'Off'] },
  { key: 'theme', name: 'Theme', note: 'The colors of this window.', choices: ['Dark', 'Match Claude'] },
]

/** `Popups: Animated · Widget: On · Notifications: Off · Theme: Dark` */
export const optionsText = (g: Game) => OPTIONS.map(o => `${o.name}: ${g.option(o.key)}`).join(' · ')
