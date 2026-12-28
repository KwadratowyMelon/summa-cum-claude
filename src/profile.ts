// The profile: what the store keeps, how two sessions' counts merge, and what this session has
// counted since its last save. Pure: register.ts does the store calls.

import { BY_ID, BY_STAT, CATALOG, FAMILIES, points, type Achievement, type View } from './catalog'
import { scratch, type Scratch, type Tally } from './track'

export const PROFILE = 'profile'
export const VERSION = '0.1.3'
/** How long a toast stays up. Also how long after an Enter the person is taken to be there, so they see the next one. */
export const TOAST_MS = 10_000

export type Days = { last: string; streak: number; best: number }

export type Profile = {
  schema: 1
  stats: Record<string, number>
  sets: Record<string, string[]>
  days: Days
  unlocked: Record<string, number> // id → when, epoch ms
  meta: { installedAt: number; version: string }
}

/** What the person can choose in the trophy case. Saved as spelled here, so a choice is never reworded. */
export type Options = { popups: 'Animated' | 'Plain' | 'Off'; widget: 'On' | 'Off'; notifications: 'On' | 'Off'; theme: 'Dark' | 'Match Claude' }
const DEFAULTS: Options = { popups: 'Animated', widget: 'On', notifications: 'Off', theme: 'Dark' }
/** Each is saved as a set of one, which a session still on an older version leaves alone. */
const OPTION = 'opt.'

/** What a session counted that the store doesn't have yet, and what was chosen there. */
export type Delta = { stats: Record<string, number>; sets: Record<string, string[]>; days: string[]; options: Partial<Options> }
/** A save's copy of the delta and of the unlocks it claims. `isHere`: the person is there to see its toast. */
export type Snapshot = Delta & { claims: Map<string, number>; isHere?: boolean }

export function empty(now: number): Profile {
  return { schema: 1, stats: {}, sets: {}, days: { last: '', streak: 0, best: 0 }, unlocked: {}, meta: { installedAt: now, version: VERSION } }
}

/** A new start: nothing stays but the options. */
export function restart(p: Profile, now: number): Profile {
  return { ...empty(now), sets: Object.fromEntries(Object.entries(p.sets).filter(([k]) => k.startsWith(OPTION))) }
}

const record = (x: unknown): Record<string, unknown> => (x !== null && typeof x === 'object' ? (x as Record<string, unknown>) : {})
const numbers = (x: unknown) => Object.fromEntries(Object.entries(record(x)).filter(([, v]) => typeof v === 'number' && Number.isFinite(v))) as Record<string, number>
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)

/** A stored value as a profile: undefined when nothing is stored, null when it's no profile this version reads. */
export function read(value: unknown): Profile | null | undefined {
  if (value === undefined) return undefined
  const v = record(value)
  if (v.schema !== 1) return null
  const days = record(v.days)
  const meta = record(v.meta)
  const sets: Record<string, string[]> = {}
  for (const [k, list] of Object.entries(record(v.sets))) if (Array.isArray(list)) sets[k] = list.filter(x => typeof x === 'string')
  return {
    ...v, // what a later version added stays as it is, or this session's next save would wipe it
    schema: 1,
    stats: numbers(v.stats),
    sets,
    days: { last: typeof days.last === 'string' ? days.last : '', streak: num(days.streak), best: num(days.best) },
    unlocked: numbers(v.unlocked),
    meta: { installedAt: num(meta.installedAt), version: typeof meta.version === 'string' ? meta.version : '' },
  }
}

/** The day `n` days after `key` (YYYY-MM-DD). */
const dayAfter = (key: string, n = 1) => new Date(Date.parse(key) + n * 86_400_000).toISOString().slice(0, 10)

/**
 * `keys` (YYYY-MM-DD, local) were active days, be it today or long before the first one marked. Also gives the Sundays
 * of the weekends that had both days active.
 */
export function markDays(d: Days, keys: readonly string[]): Days & { sundays: string[] } {
  const run = Array.from({ length: d.streak }, (_, i) => dayAfter(d.last, -i))
  let { best } = d
  let last = ''
  let streak = 0
  const sundays: string[] = []
  for (const key of [...new Set([...run, ...keys])].sort()) {
    streak = last && key === dayAfter(last) ? streak + 1 : 1
    best = Math.max(best, streak)
    if (streak > 1 && new Date(key).getUTCDay() === 0) sundays.push(key)
    last = key
  }
  return { last, streak, best, sundays }
}

/** The unlocks a snapshot claims that no session has claimed before. */
const firsts = (p: Profile, s: Snapshot) => [...s.claims.keys()].filter(id => !(id in p.unlocked))

/**
 * The stored profile with a snapshot added: stats summed, sets joined, options set, days marked, unclaimed unlocks claimed.
 * The set `unseen` keeps the unlocks whose toast may have been missed, until the person is there to see them.
 */
export function merge(p: Profile, s: Snapshot): Profile {
  const stats = { ...p.stats }
  for (const k in s.stats) stats[k] = (stats[k] ?? 0) + s.stats[k]!
  // What a day cost matters only that day: the newest one stays.
  for (const k of Object.keys(stats).filter(k => k.startsWith('usd:')).sort().slice(0, -1)) delete stats[k]
  const sets = { ...p.sets }
  for (const k in s.sets) sets[k] = [...new Set([...(sets[k] ?? []), ...s.sets[k]!])]
  for (const [k, choice] of Object.entries(s.options)) sets[OPTION + k] = [choice]
  const won = firsts(p, s)
  if (s.isHere) delete sets.unseen
  else if (won.length) sets.unseen = [...(sets.unseen ?? []), ...won]
  const { sundays, ...days } = markDays(p.days, s.days)
  if (sundays.length) sets.weekends = [...new Set([...(sets.weekends ?? []), ...sundays])]
  const unlocked = { ...p.unlocked }
  for (const id of won) unlocked[id] = s.claims.get(id)!
  return { ...p, stats, sets, days, unlocked, meta: { ...p.meta, version: VERSION } }
}

const NONE: readonly Achievement[] = []
/** A set stops growing here, well past what any achievement asks for, so the profile stays small. */
const SET_MAX = 100

/** A toast: when it came up, the unlocks it announced, and older ones it showed again. */
export type Toast = { at: number; won: string[]; missed: string[] }
const NO_TOAST: Toast = { at: -Infinity, won: [], missed: [] }

/** One session's game: the profile as last read or written, plus what it counted since. */
export class Game implements Tally, View {
  base: Profile
  /** The store version `base` stands at; -1 until the profile has been read. */
  version = -1
  delta: Delta = { stats: {}, sets: {}, days: [], options: {} }
  /** Unlocked here, not yet claimed in the store. */
  pending = new Map<string, number>()
  s: Scratch
  private changed = new Set<string>()
  /** When the person last pressed Enter in this session. */
  private enterAt = -Infinity
  private toast = NO_TOAST

  constructor(now: number) {
    this.base = empty(now)
    this.s = scratch(now)
  }

  add(stat: string, n = 1): void {
    if (!n) return
    this.delta.stats[stat] = (this.delta.stats[stat] ?? 0) + n
    this.changed.add(stat)
  }

  put(set: string, item: string): void {
    if (this.has(set, item) || this.stat('set:' + set) >= SET_MAX) return
    ;(this.delta.sets[set] ??= []).push(item)
    this.changed.add('set:' + set)
  }

  day(key: string): void {
    if (key === this.s.day) return
    this.s.day = key
    if (!this.delta.days.includes(key)) this.delta.days.push(key)
    this.changed.add('streak')
  }

  /** What's unlocked and when, the ones not saved yet included. */
  get unlocked(): Record<string, number> {
    return { ...Object.fromEntries(this.pending), ...this.base.unlocked }
  }

  stat(key: string): number {
    if (key.startsWith('set:')) {
      const stored = this.base.sets[key.slice(4)] ?? []
      let n = stored.length
      for (const x of this.delta.sets[key.slice(4)] ?? []) if (!stored.includes(x)) n++
      return n
    }
    switch (key) {
      case 'streak':
        return this.days().best
      case 'weekends':
        return new Set([...(this.base.sets.weekends ?? []), ...this.days().sundays]).size
      case 'answers.least':
        return Math.min(...FAMILIES.map(x => this.stat(`answers.${x}`)))
      case 'age': {
        const from = this.base.meta.installedAt
        return from ? Math.floor((Date.now() - from) / 86_400_000) : 0
      }
      case 'usd.day':
        return Math.max(0, ...Object.keys({ ...this.base.stats, ...this.delta.stats }).filter(k => k.startsWith('usd:')).map(k => this.stat(k)))
      case 'points':
        return points(this.unlocked)
      case 'unlocked':
        return Object.keys(this.unlocked).length
      case 'unlocked.open':
      case 'unlocked.secret':
        return Object.keys(this.unlocked).filter(id => BY_ID.has(id) && !BY_ID.get(id)!.secret === (key === 'unlocked.open')).length
    }
    return (this.base.stats[key] ?? 0) + (this.delta.stats[key] ?? 0)
  }

  private has(set: string, item: string): boolean {
    return !!(this.base.sets[set]?.includes(item) || this.delta.sets[set]?.includes(item))
  }

  /** The person pressed Enter in this session. */
  enter(now: number): void {
    this.enterAt = now
  }

  isHere(now: number): boolean {
    return now - this.enterAt < TOAST_MS
  }

  get turnUnlocks(): number {
    return this.s.turnUnlocks
  }

  /** The trophy case says what the secret ones take. Each switch counts, so an odd number means yes. */
  get showsSecrets(): boolean {
    return this.stat('spoilers') % 2 === 1
  }

  option<K extends keyof Options>(key: K): Options[K] {
    return this.delta.options[key] ?? (this.base.sets[OPTION + key]?.[0] as Options[K] | undefined) ?? DEFAULTS[key]
  }

  choose<K extends keyof Options>(key: K, choice: Options[K]): void {
    this.delta.options[key] = choice
  }

  private days() {
    return markDays(this.base.days, this.delta.days)
  }

  /** Where the counting starts, epoch ms: with the mod, or with the oldest session that `/achievements scan` found. */
  get since(): number {
    return Math.min(this.base.meta.installedAt, ...[...(this.base.sets.since ?? []), ...(this.delta.sets.since ?? [])].map(Number))
  }

  /**
   * Adds what past sessions counted (scan.ts). The mod was there for some of them already, so of each number the larger one
   * stays: nothing counts twice, however often they're read. `had` is what stood here as the reading began.
   */
  recall(past: Game, had: Readonly<Record<string, number>>): void {
    const { stats, sets, days } = past.delta
    for (const stat in stats) this.add(stat, Math.max(0, stats[stat]! - (had[stat] ?? 0)))
    for (const set in sets) for (const item of sets[set]!) this.put(set, item)
    this.put('since', String(past.base.meta.installedAt))
    this.delta.days = [...new Set([...this.delta.days, ...days])]
    this.changed.add('streak')
  }

  isUnlocked(id: string): boolean {
    return id in this.base.unlocked || this.pending.has(id)
  }

  /** Checks only what the stats changed since the last check can unlock. True when something new unlocked. */
  check(): boolean {
    let found = false
    // Each key leaves the set as it's visited, so an unlock queues 'unlocked' again even while it's
    // being checked (Hat Trick as the 10th unlock still gives Shiny Things); a Set visits what's added.
    for (const key of this.changed) {
      this.changed.delete(key)
      for (const a of BY_STAT.get(key) ?? NONE) found = this.unlock(a) || found
    }
    return found
  }

  /** Checks everything: after a read that brought in other sessions' counts. */
  checkAll(): boolean {
    let found = false
    for (const a of CATALOG) found = this.unlock(a) || found
    return this.check() || found
  }

  private unlock(a: Achievement): boolean {
    if (this.isUnlocked(a.id) || !(a.goal ? this.stat(a.goal.stat) >= a.goal.target : a.check?.(this))) return false
    this.pending.set(a.id, Date.now())
    this.s.turnUnlocks++
    this.changed.add('unlocked')
    return true
  }

  isDirty(): boolean {
    const { stats, sets, days, options } = this.delta
    return this.pending.size > 0 || days.length > 0 || [stats, sets, options].some(x => Object.keys(x).length > 0)
  }

  snapshot(isHere = false): Snapshot {
    const sets: Record<string, string[]> = {}
    for (const k in this.delta.sets) sets[k] = [...this.delta.sets[k]!]
    return { stats: { ...this.delta.stats }, sets, days: [...this.delta.days], options: { ...this.delta.options }, claims: new Map(this.pending), isHere }
  }

  /**
   * A save landed: the store now holds `stored`, made from `base` and `s`. The snapshot leaves the delta
   * (what was counted meanwhile stays). Returns the toast to show, if any: the unlocks this save claimed
   * first and, with the person here, those from any session they may have missed. The desktop app shows only
   * a mod's latest toast, so one that's still up carries over into the next.
   */
  commit(stored: Profile, s: Snapshot, version: number, now: number): Toast | undefined {
    const up = now - this.toast.at < TOAST_MS ? this.toast : NO_TOAST
    const won = firsts(this.base, s)
    const missed = s.isHere ? (this.base.sets.unseen ?? []).filter(id => !up.won.includes(id)) : []
    for (const k in s.stats) {
      const left = (this.delta.stats[k] ?? 0) - s.stats[k]!
      if (left) this.delta.stats[k] = left
      else delete this.delta.stats[k]
    }
    for (const k in s.sets) {
      const left = (this.delta.sets[k] ?? []).filter(x => !s.sets[k]!.includes(x))
      if (left.length) this.delta.sets[k] = left
      else delete this.delta.sets[k]
    }
    this.delta.days = this.delta.days.filter(d => !s.days.includes(d))
    this.delta.options = Object.fromEntries(Object.entries(this.delta.options).filter(([k, choice]) => choice !== s.options[k as keyof Options]))
    for (const id of s.claims.keys()) this.pending.delete(id)
    this.base = stored
    this.version = version
    if (!won.length && !missed.length) return undefined
    return (this.toast = { at: now, won: [...up.won, ...won], missed: [...up.missed, ...missed] })
  }
}
