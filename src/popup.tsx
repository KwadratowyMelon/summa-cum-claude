// The popup: a card that springs up from behind the prompt with a bang. It runs on the surface itself, frame
// by frame, in the desktop app and in a terminal's full-window layout; register.ts hands it what to say, and
// hears 'up' once it shows and 'done' once it's gone. Nothing here runs while no popup is up.

import type { ClientModule, RenderElement } from 'claude-code'

export type Card = {
  title: string
  names: string[]
  /** Small print under the names: one unlock's flavor, or how many more there are, or ''. */
  note: string
  points: number
  /** What the rarest one is worth, which picks the trophy's metal. */
  worth: number
  /** The way to the next rank, 0 to 1, before and after. */
  bar: { from: number; to: number; label: string }
  /** The rank just reached, or ''. */
  rank: string
}

const FRAME = 33 // ms
const BANG = 200 // the card is halfway up: flash, ring, confetti
const RANK = 1500 // the bar is full: once more for a new rank
const OUT = 260 // the way back down
const WIDTH = 54
const SMALL = 39 // a terminal gives 40 columns and 8 rows; Windows 10 wipes a border in the window's last column

const CARD = '#1f1e1c'
const TRACK = '#3b3935'
// light, middle, dark
export const METAL: Record<number, readonly [string, string, string]> = {
  10: ['#ffcfa3', '#e08b4c', '#a4541f'],
  25: ['#f4f8ff', '#b4c8ea', '#6a86b8'],
  50: ['#fff2ad', '#ffc62e', '#cc8400'],
  100: ['#e4fbff', '#6adcff', '#2b88d9'],
}
const PARTY = ['#ff6b6b', '#ffc62e', '#5fd68b', '#5cc8ff', '#b79bff', '#ff8fc7']
// Two rows of these to a row of text, so each is about square. White, light, middle, dark.
export const CUP = [
  '..lmmmmmmd..',
  'mmlwmmmmmddd',
  'm.lwmmmmmd.d',
  'm.lwmmmmmd.d',
  '.mlmmmmmmdd.',
  '...lmmmmd...',
  '....lmmd....',
  '.....md.....',
  '....lmmd....',
  '...llmmdd...',
]
const SMALL_CUP = [
  '.lmmmmd.',
  'mlwmmmdd',
  'm.wmmd.d',
  '.mlmmdd.',
  '...md...',
  '...md...',
  '..lmmd..',
  '.llmmdd.',
]

const ramp = (t: number, from: number, to: number) => Math.max(0, Math.min(1, (t - from) / (to - from)))
const settle = (x: number) => 1 - (1 - x) ** 3
const spring = (x: number) => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2 // a little too far, then back
const random = (seed: number) => Math.abs(Math.sin(seed * 127.1 + 11.7) * 43758.5453) % 1
/** How many rows a text takes, broken at spaces. */
const rowsOf = (text: string, width: number) => {
  let rows = 1
  let used = 0
  for (const { length } of text.split(' ')) {
    if (used && used + 1 + length > width) {
      rows++
      used = 0
    }
    used += (used ? 1 : 0) + length
  }
  return rows
}
const mix = (a: string, b: string, k: number) =>
  '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')

const Popup: ClientModule<Card & { ms: number; isTerminal: boolean }, number> = (c, surface) => {
  const { Box, Text } = surface.elements
  const rest = c.rank ? 4600 : 3200 // from here on nothing moves, so nothing is drawn, until the way out
  if (surface.state === undefined) {
    let t = 0
    surface.setState(0)
    surface.onPointer(e => {
      if (e.type === 'down') t = Math.max(t, c.ms - OUT) // a click sends it away
    })
    const stop = surface.every(FRAME, () => {
      if (!surface.columns) return // not laid out yet
      if (t === 0) surface.post('up')
      t += FRAME
      if (t < rest || t > c.ms - OUT) surface.setState(t)
      if (t > c.ms) {
        stop()
        surface.post('done')
      }
    })
  }
  const now = surface.state ?? 0
  if (now > c.ms || surface.columns < 40 || surface.rows < 8) return <Box />
  const t = surface.isMotionReduced ? rest : now // at rest from the start: no confetti, no flash

  const [light, middle, dark] = METAL[c.worth] ?? METAL[10]!
  const cup = c.isTerminal ? SMALL_CUP : CUP
  const w = c.isTerminal ? SMALL : Math.min(WIDTH, surface.columns)
  const gap = c.isTerminal ? 1 : 2
  const room = w - 4 - cup[0]!.length - gap
  const noteRows = c.note ? Math.min(rowsOf(c.note, room), surface.rows - 4 - c.names.length) : 0
  const leading = c.isTerminal ? 0 : 0.25 // between the lines
  const tall = 2 + Math.max(cup.length / 2, 2 + c.names.length + noteRows + leading * (1 + c.names.length + (c.note ? 1 : 0)))
  const left = Math.max(0, surface.columns - w - (c.isTerminal ? 1 : 3))
  const rise = surface.rows - (c.isTerminal ? 0 : 0.5) - tall * (spring(ramp(t, 0, 420)) - 1.2 * ramp(t, c.ms - OUT, c.ms) ** 2)
  const top = c.isTerminal ? Math.max(0, Math.round(rise)) : rise // whole cells only
  const isRanked = c.rank !== '' && t > RANK
  const flash = Math.max(t < BANG ? 1 : 1 - ramp(t, BANG, BANG + 320), isRanked ? 1 - ramp(t, RANK, RANK + 400) : 0)
  const paint = mix(CARD, light, flash * 0.85)

  // Confetti: air drag makes it burst at first and then sink slowly, turning as it goes. In a terminal the card
  // leaves little room around it, so there the bits also fall across it, behind the words.
  const bits: RenderElement[] = []
  const bitsOnCard: RenderElement[] = []
  const burst = (at: number, count: number, seed: number) => {
    const s = (t - at) / 1000
    if (s <= 0 || s > 3) return
    const drag = (1 - Math.exp(-4.5 * s)) / 4.5
    for (let i = seed; i < seed + count; i++) {
      const angle = (random(i) - 0.5) * 2.7
      const speed = 14 + random(i + 0.3) * 34
      const x = left + w * (0.3 + random(i + 0.6) * 0.4) + Math.sin(angle) * speed * 3.4 * drag + Math.sin(s * 5 + i) * 0.7 * Math.min(1, s)
      const y = surface.rows - tall - Math.cos(angle) * speed * drag + 6.5 * (s - drag)
      if (y < 0 || y > surface.rows - 1) continue
      const color = i % 9 < 4 ? [light, middle][i % 2]! : PARTY[i % 6]!
      const turn = Math.abs(Math.cos(s * (5 + random(i + 0.2) * 9) + i))
      if (!c.isTerminal) {
        bits.push(<Box position="absolute" left={x} top={y} width={0.25 + turn * 0.95} height={0.5} backgroundColor={color} />)
        continue
      }
      const col = Math.round(x) - left - 1
      const row = Math.round(y) - top - 1
      const glyph = turn > 0.5 ? '■' : '▪'
      if (row < -1) bits.push(<Box position="absolute" left={col + left + 1} top={row + top + 1}><Text color={color}>{glyph}</Text></Box>)
      else if (row >= 0 && row < tall - 2 && col >= 0 && col < w - 2)
        bitsOnCard.push(<Box position="absolute" left={col} top={row}><Text color={color} backgroundColor={paint}>{glyph}</Text></Box>)
    }
  }
  burst(BANG, 48, 0)
  if (isRanked) burst(RANK, 60, 500)

  // A ring that runs outward and a glow behind the card: see-through colors, which a terminal doesn't have.
  const halo: RenderElement[] = []
  if (!c.isTerminal) {
    const see = (a: number) => middle + Math.round(a * 255).toString(16).padStart(2, '0')
    const around = (by: number, border: number, fill: number) => (
      <Box position="absolute" left={left - by * 2} top={top - by} width={w + by * 4} height={tall + by * 2} borderStyle="round" borderColor={see(border)} backgroundColor={see(fill)} />
    )
    for (const at of isRanked ? [BANG, RANK] : [BANG]) {
      const ring = ramp(t, at, at + 450)
      if (ring > 0 && ring < 1) halo.push(around(settle(ring) * 3.5, 1 - ring, 0))
    }
    const glow = ramp(t, BANG, BANG + 200) * (0.65 + 0.35 * Math.sin(t / 260))
    halo.push(around(0.75, 0, 0.1 * glow), around(0.35, 0, 0.2 * glow))
  }

  const ink: Record<string, string> = { w: '#ffffff', l: light, m: middle, d: dark, '.': paint }
  const hop = -1.1 * Math.abs(Math.sin(ramp(t, BANG, 1000) * Math.PI * 2)) * (1 - ramp(t, BANG, 1000))
  const trophy = c.isTerminal
    ? cup.flatMap((row, y) => y % 2 ? [] : [(
        <Text>
          {[...row].map((upper, x) => <Text color={ink[upper]!} backgroundColor={ink[cup[y + 1]![x]!]!}>▀</Text>)}
        </Text>
      )])
    : cup.flatMap((row, y) =>
        [...row.matchAll(/([wlmd])\1*/g)].map(run => (
          <Box position="absolute" left={run.index} top={hop + y / 2} width={run[0].length} height={0.5} backgroundColor={ink[run[1]!]!} />
        )),
      )

  // A shine that sweeps across, behind the words.
  const step = c.isTerminal ? 1 : 0.5
  const shine = ramp(t, 950, 1550)
  const sweep = shine === 0 || shine === 1 ? [] : Array.from({ length: Math.ceil(tall / step) }, (_, i) => (
    <Box position="absolute" left={Math.round(shine * (w + 20) - 12 - i * step * 1.6)} top={i * step} width={7} height={step} backgroundColor={mix(paint, light, 0.22)} />
  ))

  const label = isRanked ? `You reached ${c.rank}!` : c.bar.label
  const track = Math.max(0, room - 2 - Math.max(c.bar.label.length, c.rank ? c.rank.length + 13 : 0))
  const had = track * c.bar.from
  const has = track * (c.bar.from + (c.bar.to - c.bar.from) * settle(ramp(t, 800, RANK)))
  const [hadCells, hasCells] = [Math.round(had), Math.round(has)]
  const typed = (text: string, from: number) => text.slice(0, Math.ceil(text.length * ramp(t, from, from + 260))) || ' '

  return (
    <Box width={surface.columns} height={surface.rows} overflow="hidden">
      {halo}
      {bits}
      <Box position="absolute" left={left} top={top} width={w} height={tall} overflow="hidden" borderStyle="round" borderColor={mix(middle, light, flash)} backgroundColor={paint} paddingX={1} paddingY={0} alignItems="center">
        {sweep}
        {bitsOnCard}
        <Box flexDirection="column" width={cup[0]!.length} height={cup.length / 2} flexShrink={0}>{trophy}</Box>
        <Box flexDirection="column" rowGap={leading} marginLeft={gap} width={room}>
          <Box justifyContent="space-between">
            <Text color={middle} weight="bold">{c.title.toUpperCase()}</Text>
            <Text color={light} weight="bold">{`+${Math.round(c.points * settle(ramp(t, 350, 1100)))}`}</Text>
          </Box>
          {c.names.map((name, i) => <Text color="#ffffff" weight="bold" wrap="truncate-end">{typed(name, 330 + i * 120)}</Text>)}
          {c.note ? <Text color="#b8b3a8" maxLines={noteRows}>{typed(c.note, 520)}</Text> : null}
          <Box alignItems="center" justifyContent="space-between">
            {c.isTerminal ? (
              <Text color={isRanked ? light : middle}>
                {'━'.repeat(hadCells)}<Text color={light}>{'━'.repeat(hasCells - hadCells)}</Text><Text color={TRACK}>{'━'.repeat(track - hasCells)}</Text>
              </Text>
            ) : (
              <Box width={track} height={0.5} backgroundColor={TRACK}>
                <Box width={had} height={0.5} backgroundColor={isRanked ? light : middle} />
                <Box width={has - had} height={0.5} backgroundColor={light} />
              </Box>
            )}
            <Text color={isRanked ? light : '#8f8a80'}>{label}</Text>
          </Box>
        </Box>
      </Box>
    </Box>
  )
}
export default Popup
