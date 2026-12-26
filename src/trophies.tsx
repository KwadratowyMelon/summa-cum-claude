// The trophy case: a window with your rank, the categories with a card for every achievement, your numbers, and the
// options. register.ts opens it from the widget under the prompt or with /achievements. Drawn from what the game holds
// in memory, and only while it's open.

import type { ButtonProps, ElementConstructor, ElementTable, SvgProps } from 'claude-code'

import { type Achievement, CATALOG, points, rank } from './catalog'
import { CUP, METAL } from './popup'
import type { Game, Options } from './profile'
import { count, day, fmt, OPTIONS, progressOf, scanHint, statsOf } from './ui'

type Inks = readonly [light: string, main: string, dark: string]
const YELLOW = '#ffc62e'
/** The window's colors: dark on any theme, as the popup is. */
const DARK = { back: '#1f1e1c', card: '#2f2e2a', line: '#4a4843', text: '#f2efe9', dim: '#a9a499' }
const RANKS: Record<string, Inks> = {
  Bronze: METAL[10]!,
  Silver: METAL[25]!,
  Gold: METAL[50]!,
  Platinum: ['#effffb', '#93dccb', '#4a9c8c'],
  Diamond: METAL[100]!,
  Master: ['#ead9ff', '#b07bff', '#6a3cc0'],
  Grandmaster: ['#ffd5d0', '#ff6257', '#ad2320'],
}
const LEGEND: Inks = ['#fff0b8', '#ff9a3d', '#d6336c']

/** The popup's trophy as a picture, in the colors of a rank. */
const cup = ([l, m, d]: Inks) => {
  const path = (letter: string) => CUP.flatMap((line, y) => [...line.matchAll(RegExp(`${letter}+`, 'g'))].map(x => `M${x.index} ${y}h${x[0].length}v1H${x.index}z`)).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 10" shape-rendering="crispEdges">${Object.entries({ w: '#fff', l, m, d }).map(([letter, ink]) => `<path fill="${ink}" d="${path(letter)}"/>`).join('')}</svg>`
}

/** A medal with the achievement's own icon on it, grey until it's yours. */
const badge = (icon: string, [light, main, dark]: Inks, isDone: boolean) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44"><linearGradient id="g" x2=".5" y2="1"><stop stop-color="${light}"/><stop offset=".5" stop-color="${main}"/><stop offset="1" stop-color="${dark}"/></linearGradient><g${isDone ? '' : ' opacity=".6" style="filter:grayscale(1)"'}><circle cx="22" cy="22" r="21" fill="url(#g)"/><circle cx="22" cy="22" r="17.5" fill="#0000004d"/><text x="22" y="29.5" font-size="21" text-anchor="middle">${icon}</text></g></svg>`

export const STATS_TAB = '📊 Stats'
export const OPTIONS_TAB = '🔧 Options'
/** The overview, the categories, and what isn't about achievements. */
export const TABS = ['⭐ Overview', ...new Set(CATALOG.map(a => a.category)), STATS_TAB, OPTIONS_TAB]
/** What's on show: which of TABS, and whether the trophy card was just copied from there. */
export type Shelf = { tab: number; isCopied?: boolean }

/** Where a button can hold a drawing. VS Code and phones show its label and nothing else, so nothing there has a size to count on. */
const drawsCards = (surface: string) => surface === 'terminal' || surface === 'desktop'

/**
 * How big everything is, in the letters and lines that Box counts in (outside a terminal a line is 20 pixels). With the
 * whole screen to itself the case is a window, 60% as wide and 80% as high. In a terminal its cards scroll inside it. The
 * desktop app only scrolls a whole pane, so there the window grows with its cards. Anywhere else the case fills its pane.
 */
export function layout({ surface, props: { placement, bodyColumns, scroll: { bodyRows } } }: Site) {
  const isTerminal = surface === 'terminal'
  const CARD = isTerminal ? { min: 40, high: 4, gap: 1 } : { min: 36, high: 4.3, gap: 0.5 }
  const TAB = isTerminal ? { side: 31, chip: 10, high: 1, edge: 1 } : { side: 26, chip: 10, high: 1.3, edge: 0 } // a terminal keeps a column at a button's left
  const isWindow = drawsCards(surface) && placement === 'full' && bodyColumns >= 100 && bodyRows >= 28
  const width = isWindow ? Math.max(90, Math.round(bodyColumns * 0.6)) : bodyColumns
  const height = isWindow ? Math.max(25, Math.round(bodyRows * 0.8)) : Infinity
  const pad = isTerminal ? +(isWindow || placement === 'dock') : placement === 'full' ? 2 : 1.5
  const inner = width - 2 * pad - (isTerminal ? 2 * +isWindow : 0.5) // the border: a letter wide in a terminal, else a pixel
  const scrollbar = isTerminal && isWindow ? 3 : 0
  let room = height - 7 // between the header and the footer
  const hasSide = isWindow && inner >= TAB.side + TAB.edge + 2 + 2 * CARD.min + 1 + scrollbar && room >= TABS.length * TAB.high
  if (!hasSide) room -= Math.ceil(TABS.length / Math.floor(inner / (TAB.chip + TAB.edge))) * TAB.high + 1
  const columns = inner - (hasSide ? TAB.side + TAB.edge + 2 : 0)
  const forCards = columns - scrollbar + 1
  const across = Math.max(1, Math.floor(forCards / (CARD.min + 1)))
  const title = isTerminal ? 1 : 1.5
  const part = isTerminal ? 1 : 10 // of a letter
  return {
    isWindow, width, height, pad, inner, hasSide, columns, scrollbar, across,
    /** Above the window and below it, as padding: outside a terminal that counts in half lines. */
    margin: isTerminal ? Math.floor((bodyRows - height) / 2) : bodyRows - height,
    /** How many cards the overview has room for, under its two titles. */
    fits: across * Math.floor((room - 2 * title) / (CARD.high + CARD.gap)),
    card: { width: Math.floor((forCards / across - 1) * part) / part, height: CARD.high },
    tab: { width: hasSide ? TAB.side : TAB.chip, height: TAB.high },
    /** Between the categories, where they stand in a list. */
    tabGap: isTerminal ? 0 : Math.min(0.8, (2 * (room - TABS.length * TAB.high)) / TABS.length),
  }
}

type Table = Pick<ElementTable, 'Box' | 'Text' | 'Button'> & { Svg?: ElementConstructor<SvgProps> }
type Site = { surface: string; props: { bodyColumns: number; placement: string; scroll: { bodyRows: number } } }
type Press = NonNullable<ButtonProps['onPress']>
/** What a card shows. In its `corner` stand the points, and below the text either how far along it is or the `flavor`, with a date. */
type Face = {
  key: string; icon: string; inks: Inks; isDone: boolean; name: string; corner?: string; text: string
  progress?: ReturnType<typeof progressOf>; flavor?: string; date?: string
}

export function trophies(
  { Box, Text: Plain, Button, Svg }: Table, g: Game, site: Site, shelf: Shelf,
  press: { secrets: Press; share: Press; close: Press; turn: (to: Shelf) => Press; choose: (key: keyof Options, choice: Options[keyof Options]) => Press },
) {
  const { surface, props } = site
  const { unlocked, showsSecrets } = g
  const pts = points(unlocked)
  const r = rank(pts)
  const isMine = (a: Achievement) => a.id in unlocked
  const latest = CATALOG.filter(isMine).sort((a, b) => unlocked[b.id]! - unlocked[a.id]!)

  // The desktop app's minimized pane.
  if (props.placement === 'widget') {
    return (
      <Box flexDirection="column">
        <Plain weight="semibold">🏆 {r.name} · {fmt(pts)} pts</Plain>
        <Plain dimColor>{latest[0] ? `Latest: ${latest[0].name}` : 'Nothing unlocked yet'}</Plain>
      </Box>
    )
  }

  const isTerminal = surface === 'terminal'
  // Pictures only where they're cheap: a terminal has none, and a phone would start a web view for each.
  const Picture = surface === 'desktop' || surface === 'vscode' ? Svg : undefined
  const { tab } = shelf
  const size = layout(site)
  const isDark = g.option('theme') === 'Dark'
  const ink = isDark ? DARK : isTerminal
    ? { back: undefined, card: 'userMessageBackground', line: 'subtle' }
    : { back: 'userMessageBackground', card: 'userMessageBackgroundHover', line: 'promptBorder' }
  /** On a dark window every letter gets a color, or a light theme's would be dark on dark. */
  const Text: typeof Plain = isDark ? ({ color, dimColor, ...rest }) => Plain({ ...rest, color: color ?? DARK[dimColor ? 'dim' : 'text'] }) : Plain

  /** How far along: a line of characters in a terminal, `columns` long, and elsewhere as wide as there's room. */
  const bar = (part: number, columns: number) => {
    const full = Math.floor(part * columns)
    return isTerminal
      ? <Box flexShrink={0}><Text color={YELLOW}>{'━'.repeat(full)}</Text><Text color={ink.line}>{'━'.repeat(columns - full)}</Text></Box>
      // The engine takes whole percentages only.
      : <Box flexGrow={1} height={0.3} backgroundColor={ink.line}><Box width={`${Math.floor(part * 100)}%`} backgroundColor={YELLOW} /></Box>
  }

  /** What stands between backticks is something to type. */
  const typed = (text: string) => text.split('`').map((part, i) => (i % 2 ? <Plain mono>{part}</Plain> : part))

  const face = (a: Achievement): Face => {
    const at = unlocked[a.id]
    const shared = { key: a.id, inks: METAL[a.points]!, corner: `+${a.points}` }
    if (at !== undefined) return { ...shared, icon: a.icon, isDone: true, name: a.name, text: a.rule, flavor: a.flavor, date: day(at) }
    if (a.secret && !showsSecrets) return { ...shared, icon: '🔒', isDone: false, name: 'Secret', text: "You'll know it when it happens." }
    return { ...shared, icon: a.icon, isDone: false, name: a.name, text: a.rule, progress: progressOf(g, a) }
  }
  const card = ({ key, icon, inks, isDone, name, corner, text, progress, flavor, date }: Face) => (
    <Box
      key={key} {...size.card} overflow="hidden" backgroundColor={ink.card}
      {...(isTerminal ? { columnGap: 1 } : { columnGap: 1.5, paddingX: 1.4, paddingY: 0, alignItems: 'center', borderStyle: 'round', borderColor: isDone ? inks[1] : ink.line })}
    >
      {isTerminal && <Box width={1} flexShrink={0} backgroundColor={isDone ? inks[1] : ink.line} />}
      {Picture && <Picture source={badge(icon, inks, isDone)} alt={corner ? (isDone ? 'Unlocked' : 'Locked') : ''} width={44} height={44} />}
      <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0} paddingRight={isTerminal ? 1 : 0}>
        <Box columnGap={1}>
          <Box flexGrow={1} flexShrink={1} minWidth={0}><Text weight="semibold" wrap="truncate-end">{Picture ? '' : `${icon} `}{name}</Text></Box>
          {corner && <Text tabular dimColor={!isDone}>{corner}</Text>}
        </Box>
        <Text size="footnote" maxLines={2}>{typed(text)}</Text>
        {isTerminal && <Box flexGrow={1} />}
        {progress && (
          <Box columnGap={1} alignItems="center">
            {bar(progress.value / progress.max, size.card.width - 4 - progress.valueText.length)}
            <Text size="caption" dimColor tabular>{progress.valueText}</Text>
          </Box>
        )}
        {flavor && (
          <Box columnGap={1} alignItems="flex-end">
            <Box flexGrow={1} flexShrink={1} minWidth={0}><Text size="caption" dimColor italic maxLines={text.length > size.card.width - 3 ? 1 : 2}>{flavor}</Text></Box>
            {date && <Box flexShrink={0}><Text size="caption" dimColor>{date}</Text></Box>}
          </Box>
        )}
      </Box>
    </Box>
  )

  const hasCards = drawsCards(surface)
  /** A button in the window's own colors, `isOn` when it's what was chosen. VS Code and phones draw theirs, from the label. */
  const button = ({ isOn = false, text, ...props }: { key: string; label: string; onPress: Press; hotkey?: string; autoFocus?: true; isOn?: boolean; text?: string }) => (
    <Button {...props} {...(hasCards ? { plain: true } : { variant: isOn ? 'primary' : 'secondary' })}>
      {hasCards && <Box
        key={props.key} height={isTerminal ? 1 : 1.4} paddingX={isTerminal ? 1 : 1.2} alignItems="center" backgroundColor={isOn ? YELLOW : ink.line}
        {...(isTerminal ? {} : { paddingY: 0, borderStyle: 'round', borderColor: isOn ? YELLOW : ink.line, hover: { borderColor: isDark ? DARK.dim : 'subtle' } })}
      >
        <Text color={isOn ? DARK.back : undefined}>{text ?? props.label}</Text>
      </Box>}
    </Button>
  )
  const tabs = TABS.map((name, i) => {
    const own = i ? CATALOG.filter(a => a.category === name) : CATALOG
    const figures = own.length ? `${own.filter(isMine).length}${i || size.hasSide ? `/${own.length}` : ''}` : ''
    const isOn = i === tab
    const icon = name.split(' ')[0]
    return (
      <Button
        key={`tab${i}`} label={figures ? `${hasCards ? name : icon} ${figures}` : name} onPress={press.turn({ tab: i })}
        {...(hasCards ? { plain: true } : { variant: isOn ? 'primary' : 'secondary' })}
      >
        {hasCards && <Box
          key={`tab${i}`} width={size.tab.width} height={size.tab.height} paddingX={1} columnGap={1} alignItems="center"
          backgroundColor={isOn ? ink.line : undefined} hover={{ backgroundColor: ink.line }} {...(isOn && !isTerminal ? { borderStyle: 'round', borderColor: ink.line } : {})}
        >
          <Box flexGrow={1}><Text weight={isOn ? 'semibold' : 'regular'}>{size.hasSide ? name : icon}</Text></Box>
          <Text dimColor={!isOn} tabular>{figures}</Text>
        </Box>}
      </Button>
    )
  })

  // Up next is what's furthest along. What takes just one comes after whatever is over a tenth of the way.
  const part = (a: Achievement) => (a.goal && a.goal.target > 1 ? g.stat(a.goal.stat) / a.goal.target : 0.1)
  const next = CATALOG.filter(a => !isMine(a) && !a.secret).sort((a, b) => part(b) - part(a))
  const name = TABS[tab]!
  const all = name === STATS_TAB
    ? statsOf(g).map((stat): Face => ({ ...stat, inks: RANKS[r.name] ?? LEGEND, isDone: true }))
    : CATALOG.filter(a => a.category === name).map(face)
  const news = size.isWindow ? size.across : 3
  const shelves: [title: string, list: Face[]][] = tab
    ? [[name === STATS_TAB ? `${name} since ${day(g.since)}` : name, all]]
    : [['Latest unlocks', latest.slice(0, news).map(face)], ['Up next', next.slice(0, Math.min(size.fits, 15) - news).map(face)]]

  const turn = (by: 1 | -1) => press.turn({ tab: (tab + by + TABS.length) % TABS.length })
  const hotkey = (key: string) => (surface === 'desktop' ? undefined : key) // the app draws it as a box of its own, which a light theme makes dark on dark
  const pager = (
    <Box columnGap={+!isTerminal}>
      {button({ key: 'back', label: 'Back', hotkey: hotkey('<'), onPress: turn(-1) })}
      {button({ key: 'next', label: 'Next', hotkey: hotkey('>'), onPress: turn(1) })}
    </Box>
  )
  const actions = (
    <Box columnGap={+!isTerminal} rowGap={1} flexWrap="wrap">
      {button({ key: 'secrets', label: showsSecrets ? 'Hide secrets' : 'Show secrets', onPress: press.secrets })}
      {button({ key: 'share', label: shelf.isCopied === undefined ? 'Copy trophy card' : shelf.isCopied ? 'Copied. Paste it anywhere.' : 'No clipboard here', onPress: press.share })}
    </Box>
  )

  const isNarrow = size.width < 70
  const note = <Text dimColor>{count(unlocked)} of {CATALOG.length} unlocked · {r.next.name} in {fmt(r.next.at - pts)} pts</Text>
  const head = (
    <Box columnGap={2} alignItems="center">
      {Picture && <Picture source={cup(RANKS[r.name] ?? LEGEND)} alt="" width={48} height={40} />}
      <Box flexDirection="column" flexGrow={1}>
        <Box justifyContent="space-between" alignItems="center">
          <Text size="heading" weight="bold">{Picture ? '' : '🏆 '}{r.name} · {fmt(pts)} pts</Text>
          {!isNarrow && note}
        </Box>
        <Box>{bar((pts - r.at) / (r.next.at - r.at), size.inner - (size.isWindow ? 6 : 0))}</Box>
        {isNarrow && note}
      </Box>
      {size.isWindow && button({ key: 'close', label: 'Close', text: '✕', onPress: press.close })}
    </Box>
  )
  const cards = shelves.filter(([, list]) => list.length || tab).map(([title, list], i) => (
    <Box flexDirection="column" rowGap={isTerminal ? 0 : 1}>
      <Box flexWrap="wrap" justifyContent="space-between" columnGap={2}>
        <Text weight="semibold">{title}</Text>
        {!i && (!tab || name === STATS_TAB) && <Text dimColor>{typed(scanHint(g))}</Text>}
      </Box>
      {list.length
        ? <Box flexWrap="wrap" columnGap={1} rowGap={1}>{list.map(card)}</Box>
        : <Text dimColor>Nothing to count yet. Go on, ask Claude something.</Text>}
    </Box>
  ))
  const options = [
    <Text weight="semibold">{OPTIONS_TAB}</Text>,
    OPTIONS.map(({ key, name, note, choices }) => (
      <Box
        key={key} flexWrap="wrap" justifyContent="space-between" alignItems="center" columnGap={2} backgroundColor={ink.card}
        {...(isTerminal ? { paddingX: 1 } : { rowGap: 0.5, paddingX: 1.4, paddingY: 0.6, borderStyle: 'round', borderColor: ink.line })}
      >
        <Box flexDirection="column">
          <Text weight="semibold">{name}</Text>
          <Text size="footnote" dimColor>{note}</Text>
        </Box>
        <Box columnGap={+!isTerminal} rowGap={1} flexWrap="wrap">
          {choices.map(choice => {
            const isOn = g.option(key) === choice
            // The keyboard starts on the first one chosen, or it would be behind every category.
            return button({ key: key + choice, label: isOn ? `✓ ${choice}` : choice, isOn, autoFocus: isOn || undefined, onPress: press.choose(key, choice) })
          })}
        </Box>
      </Box>
    )),
    <Text size="footnote" dimColor>{typed('To start all over, type `/achievements reset`. It asks first.')}</Text>,
  ]
  const body = (
    <Box flexDirection="column" rowGap={1} {...(size.isWindow ? { overflowY: 'scroll', paddingRight: size.scrollbar } : {})}>
      {name === OPTIONS_TAB ? options : cards}
    </Box>
  )
  const chips = <Box flexWrap="wrap" {...(hasCards ? {} : { columnGap: 1, rowGap: 1 })}>{tabs}</Box>

  if (!size.isWindow) {
    return (
      <Box
        flexDirection="column" rowGap={isTerminal ? 1 : 2} paddingX={size.pad} paddingY={isTerminal ? 0 : size.pad}
        {...(isDark ? { minHeight: props.scroll.bodyRows, backgroundColor: ink.back, ...(isTerminal ? {} : { borderStyle: 'round', borderColor: ink.line }) } : {})}
      >
        {head}
        {actions}
        {chips}
        {body}
        {pager}
      </Box>
    )
  }
  return (
    <Box paddingY={size.margin} justifyContent="center" backgroundColor={isTerminal ? undefined : '#00000022'}>
      <Box
        width={size.width} minHeight={size.height} flexDirection="column" borderStyle="round" borderColor={ink.line} backgroundColor={ink.back} paddingX={size.pad}
        {...(isTerminal ? { rowGap: 1 } : { rowGap: 1.6, paddingY: 1.6 })}
      >
        {head}
        {!size.hasSide && chips}
        <Box columnGap={2} flexGrow={1}>
          {size.hasSide && <Box flexDirection="column" flexShrink={0} rowGap={size.tabGap}>{tabs}</Box>}
          {/* What scrolls has a column to itself: beside anything it would be as wide as the window. */}
          <Box flexDirection="column" width={size.columns}>{body}</Box>
        </Box>
        <Box justifyContent="space-between" alignItems="center">
          {pager}
          {actions}
        </Box>
      </Box>
    </Box>
  )
}
