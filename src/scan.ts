// Past sessions → the counts they would have made live. Reads the session files that Claude Code keeps, a piece at a
// time, and plays what's in them to track.ts. Only once the person has said yes (/achievements scan). Text is matched
// and thrown away here too.

import type { FsEntry } from 'claude-code'

import { Game } from './profile'
import * as track from './track'
import { REMARKS } from './words'

/** What it reads the files with. */
export type Disk = {
  list(folder: string): Promise<readonly FsEntry[]>
  read(path: string, piece: { offset: number; length: number }): Promise<string>
}
export type SessionFile = { path: string; size: number; mtimeMs: number }

// The semicolons show the plugin directory's check where these two end.
const TOKENS = ['input_tokens', 'output_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens'] as const;
type Usage = Partial<Record<(typeof TOKENS)[number], number>>;
type Block = { type: string; text?: string; id?: string; name?: string; input?: object; tool_use_id?: string; content?: unknown; is_error?: boolean }

/** A line of a session file, as far as it's read here. */
type Row = {
  type: string
  subtype?: string
  uuid?: string
  timestamp: string
  cwd?: string
  entrypoint?: string
  isSidechain?: boolean
  agentId?: string
  message?: { id?: string; model?: string; usage?: Usage; stop_reason?: string | null; content?: string | Block[] }
  toolUseResult?: unknown
  /** What a command printed, or its name. */
  content?: string
  attachment?: { type: string; prompt?: string | Block[]; origin?: { kind: string }; isMeta?: boolean }
  origin?: { kind: string }
  isMeta?: boolean
  isCompactSummary?: boolean
  isVisibleInTranscriptOnly?: boolean
  permissionMode?: string
  clientPlatform?: string
  effort?: string
  isApiErrorMessage?: boolean
  apiError?: string
  // Added here: when it was, epoch ms; whether somebody has something new for Claude (a prompt, a command, a notice) and
  // sent it while Claude was at work; in a subagent's file, whether its turn ends here.
  at: number
  isStart: boolean
  isMidTurn?: boolean
  isLast?: boolean
}

// ---- the files ------------------------------------------------------------------------------

/** What's in a folder; nothing where there is none, or none for us to read. */
function list(disk: Disk, folder: string): Promise<readonly FsEntry[]> {
  return disk.list(folder).catch(() => [])
}

/** The sessions of a project's folder, or, looking all the way down, what subagents left under a session's. */
async function filesIn(disk: Disk, folder: string, isDeep = false): Promise<SessionFile[]> {
  const found: SessionFile[] = []
  for (const { name, kind, size, mtimeMs } of await list(disk, folder)) {
    const path = `${folder}/${name}`
    if (kind === 'file' && name.endsWith('.jsonl') && (!isDeep || name.startsWith('agent-'))) found.push({ path, size, mtimeMs })
    if (kind === 'dir' && isDeep) found.push(...(await filesIn(disk, path, true)))
  }
  return found
}

/** Every session that Claude Code still has a file of, the oldest first. They lie in a folder per project, this one's among them. */
export async function sessionFiles(disk: Disk, transcriptPath: string): Promise<{ folder: string; files: SessionFile[] }> {
  const folder = /^(.+[\\/]projects)[\\/][^\\/]+[\\/][^\\/]+$/.exec(transcriptPath)?.[1]
  if (!folder) return { folder: '', files: [] } // this session leaves none here
  const files: SessionFile[] = []
  for (const { name, kind } of await list(disk, folder)) if (kind === 'dir') files.push(...(await filesIn(disk, `${folder}/${name}`)))
  return { folder, files: files.sort((a, b) => a.mtimeMs - b.mtimeMs) }
}

/** How much is read at once. While a piece is worked through the mod does nothing else, so it's about 10 ms' worth. */
const PIECE = 1 << 20

/** What you and Claude said and did, commands, compactions, turns that are over, and what you sent while Claude was at work. */
const WANTED = /"type":"(?:user|assistant|queued_command)"|"subtype":"(?:compact_boundary|local_command|stop_hook_summary)"/

const blocksOf = ({ message }: Row): Block[] => (typeof message?.content === 'string' ? [{ type: 'text', text: message.content }] : message?.content ?? [])

function parse(line: string): Row[] {
  if (!WANTED.test(line)) return []
  try {
    let row = JSON.parse(line) as Row
    const at = Date.parse(row.timestamp)
    const sent = row.attachment?.type === 'queued_command' ? row.attachment : undefined
    if (sent) row = { ...row, type: 'user', message: { content: sent.prompt }, origin: sent.origin, isMeta: sent.isMeta, isMidTurn: true }
    if (!at || !/^(?:user|assistant|system)$/.test(row.type)) return []
    return [{ ...row, at, isStart: row.type === 'user' && !blocksOf(row).some(b => b.type === 'tool_result') }]
  } catch {
    return [] // half a line, or nothing this version knows
  }
}

/** A file's rows. Between two pieces everything else gets its turn. */
async function* pieces(disk: Disk, { path, size }: SessionFile): AsyncGenerator<Row[]> {
  let rest = ''
  for (let offset = 0; offset < size; offset += PIECE) {
    const piece = await disk.read(path, { offset, length: PIECE }).catch(() => '') // gone by now, or not for us to read
    const lines = (rest + piece).split('\n') // a cut through a letter spoils that letter, never the line around it
    rest = lines.pop()!
    yield lines.flatMap(parse)
  }
  yield parse(rest)
}

/** The rows of a session's subagents by time, each one's last row marked. */
async function agentRows(disk: Disk, session: SessionFile): Promise<Row[]> {
  const all: Row[] = []
  for (const file of await filesIn(disk, `${session.path.slice(0, -'.jsonl'.length)}/subagents`, true)) {
    const rows: Row[] = []
    for await (const piece of pieces(disk, file)) rows.push(...piece)
    rows.forEach((row, i) => {
      row.at = Math.max(row.at, rows[i - 1]?.at ?? 0) // some are written down late
      row.isLast = rows[i + 1]?.isStart ?? true
    })
    all.push(...rows)
  }
  return all.sort((a, b) => a.at - b.at)
}

// ---- what's in them -------------------------------------------------------------------------

const textOf = (blocks: Block[]) => blocks.flatMap(b => (b.type === 'text' ? b.text ?? '' : [])).join('\n')

const SURFACES: Record<string, string> = { cli: 'terminal', 'claude-desktop': 'desktop', 'claude-vscode': 'vscode' }
/** Notes to Claude that come with a prompt. */
const REMINDERS = /<system-reminder>[^]*?<\/system-reminder>\s*/g
const COMMAND = /^\s*(?:<command-(?:message|args)>[^]*?)?<command-name>\/?([^<]+)</
/** What a command of theirs printed, and what they ran with `!`. */
const PRINTED = /^\s*<(?:local-command|bash)-/

/** A session that did nothing for this long is over. */
const DAY = 24 * 60 * 60_000

/** Minutes from the local time to UTC, as `Date` counts them. */
export const offset = (now: number) => new Date(now).getTimezoneOffset()

/** Plays one session's rows, in order, to the tracker. */
function player(past: Game, until: number) {
  const calls = new Map<string, Block>()
  /** What each request used since a turn last ended, by who made it: a subagent, or '' for the main conversation. */
  const bills = new Map<string, Map<string, { usage: Usage; model: string }>>()
  let now = 0
  let isOpen = false
  let mode = ''
  let turns = 0
  /** The turn of the main conversation. Its `reason` is empty until it's over, and stays so where it was cut short. */
  let turn: { start: number; last: number; reason: string; answer: string; effort?: string; isLimited: boolean } | undefined
  /** The numbers as the last finished turn left them. */
  let kept = { ...past.delta.stats }

  function bill(who = '') {
    const requests = bills.get(who)
    if (!requests) return undefined
    bills.delete(who)
    const sum = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, model: '' }
    for (const { usage, model } of requests.values()) {
      for (const key of TOKENS) sum[key] += usage[key] || 0
      sum.model = model
    }
    return sum
  }

  function endTurn(): void {
    const was = turn
    turn = undefined
    if (!was?.last) return // Claude never came to it
    if (was.reason === 'answer') track.onStop(past, { permission_mode: mode, effort: { level: was.effort } })
    track.onTurn(past, { reason: was.reason, durationMs: was.last - was.start, answer: was.answer, usage: bill() }, was.last)
    track.onUsage(past, { rateLimits: was.isLimited ? [{ percentUsed: 100 }] : [] }, ++turns, was.last, offset(was.last))
    kept = { ...past.delta.stats }
  }

  function assistant(row: Row, agentId?: string): void {
    const { id = '', model = '', usage, stop_reason } = row.message!
    const blocks = blocksOf(row)
    for (const b of blocks) if (b.type === 'tool_use') calls.set(b.id!, b)
    if (usage && model !== '<synthetic>') {
      // An answer has a row for each of its blocks, and each says what the whole request used.
      const who = agentId ?? ''
      if (!bills.has(who)) bills.set(who, new Map())
      bills.get(who)!.set(id, { usage, model })
    }
    if (agentId !== undefined) return
    const text = textOf(blocks)
    if (REMARKS.test(text)) track.onRemark(past, text)
    turn ??= { start: now, last: 0, reason: '', answer: '', isLimited: false }
    turn.last = now
    turn.answer = text
    turn.effort = row.effort
    turn.reason = row.isApiErrorMessage ? 'error' : stop_reason === 'end_turn' ? 'answer' : ''
    turn.isLimited ||= row.apiError === 'usage_limit_reached'
  }

  /** What the person sent, or what else has Claude go on. */
  function start(row: Row): void {
    const blocks = blocksOf(row)
    const text = textOf(blocks)
    const zone = offset(now)
    if (text.startsWith('[Request interrupted by user')) {
      if (!text.includes('for tool use')) track.onInterrupt(past, { reason: 'stop', source: 'user' }, now) // that one follows a no
      return endTurn()
    }
    if (PRINTED.test(text)) return
    const isTheirs = !row.isMeta && !row.isCompactSummary && !row.isVisibleInTranscriptOnly && (row.origin?.kind ?? 'human') === 'human'
    const isNotice = text.startsWith('<task-notification>')
    if (!row.isMidTurn && (isTheirs || !turn || turn.reason)) {
      endTurn()
      turn = { start: now, last: 0, reason: '', answer: '', isLimited: false }
    }
    if (row.permissionMode) mode = row.permissionMode
    if (isNotice) return track.onPrompt(past, { text, origin: { kind: 'task-notification' } }, now, zone)
    if (!isTheirs || command(text)) return
    const said = text.replace(REMINDERS, '')
    const images = blocks.filter(b => b.type === 'image')
    if (!said.trim() && !images.length) return
    const kind = /^(?:ios|android)$/.test(row.clientPlatform ?? '') ? 'bridge' : 'composer'
    track.onPrompt(past, { text: said, origin: { kind }, attachments: images }, now, zone)
  }

  function command(text: string): boolean {
    const name = COMMAND.exec(text)?.[1]
    if (!name) return false
    track.onCommand(past, { command: name, origin: { kind: 'composer' } })
    if (name === 'clear') track.onClear(past, now)
    return true
  }

  function play(row: Row, isFork: boolean): void {
    if (!now) past.s = { ...track.scratch(row.at), isResumed: isFork }
    if (row.type !== 'system') now = Math.max(now, row.at) // a compaction can be stamped hours ahead of the rows after it
    const agentId = row.isLast === undefined ? undefined : row.agentId ?? ''
    if (!isOpen) {
      isOpen = true
      track.onSession(past, { cwd: row.cwd ?? '', surface: SURFACES[row.entrypoint ?? ''] ?? null })
    }
    if (agentId !== undefined && !past.s.running.has(agentId)) track.onAgent(past, { agent_id: agentId })
    if (row.type === 'assistant') assistant(row, agentId)
    else if (row.subtype === 'stop_hook_summary') {
      if (turn && agentId === undefined) turn.last = row.at // the hooks that ran at its end belong to it
    } else if (row.type === 'system') {
      if (turn?.reason) endTurn() // what they did next
      if (row.subtype === 'compact_boundary') {
        bills.delete(agentId ?? '') // a live turn doesn't have these any more either
        track.onCompact(past, { agent_id: agentId })
      } else command(row.content ?? '')
    } else if (row.isStart) agentId === undefined && start(row)
    else {
      for (const b of blocksOf(row)) {
        const call = calls.get(b.tool_use_id ?? '')
        if (!call) continue
        calls.delete(call.id!)
        track.onTool(past, { ...call.input, tool: call.name!, tool_use_id: call.id, agentId }, { isError: b.is_error, result: b.is_error ? b.content : row.toolUseResult }, now, offset(now))
      }
    }
    if (row.isLast) track.onTurn(past, { reason: 'answer', durationMs: 0, answer: '', agentId, usage: bill(agentId) }, now)
  }

  return {
    play,
    /**
     * The file ends here. Says whether the session is over too. If not, it may still be open, and has yet to save what came
     * after its last finished turn. So that's left out.
     */
    end(): boolean {
      const isOver = until - now > DAY
      if (isOver || turn?.reason) endTurn()
      if (!isOver) past.delta.stats = kept
      return isOver
    },
  }
}

/** What these sessions would have counted up to `until`, in a game of its own. Whatever can't be read is skipped. */
export async function countPast(disk: Disk, files: readonly SessionFile[], until: number): Promise<Game> {
  const past = new Game(until)
  /** A session that was forked starts with a copy of the other one's rows. */
  const seen = new Set<string>()
  for (const file of files) {
    const { play, end } = player(past, until)
    const agents = await agentRows(disk, file)
    let next = 0
    let isFork = false
    const feed = (row: Row) => {
      if (seen.has(row.uuid ?? '')) isFork = true
      else if (row.at < until) {
        if (row.uuid) seen.add(row.uuid)
        past.base.meta.installedAt = Math.min(past.base.meta.installedAt, row.at)
        try {
          play(row, isFork)
        } catch {} // not what this version knows
      }
    }
    for await (const rows of pieces(disk, file)) {
      for (const row of rows) {
        while (row.type !== 'system' && next < agents.length && agents[next]!.at < row.at) feed(agents[next++]!)
        if (!row.isSidechain) feed(row) // ponytail: old versions wrote what subagents did in here too, and that isn't counted
      }
    }
    if (end()) while (next < agents.length) feed(agents[next++]!)
  }
  return past
}
