# Changelog

## 0.1.3 (2026-12-28)

- `/achievements` as the very first thing in a new session waits for your saved trophies. It could show a beginner's numbers before.
- `/achievements reset` stops your first scan too, if that's still running in another session. It could leave numbers that were too low.
- A session that's still open keeps what a newer version of the mod has saved, from this version on.

## 0.1.2 (2026-12-26)

- A slash command counts as it starts, not once it's over. If its panel stays open, as with `/help`, a plain toast comes up on top of it.
- The README says what a system notification holds, and which files `/achievements scan` reads.
- Tidied up inside for Claude's plugin directory.

## 0.1.1 (2026-12-26)

- Quiet in cloud sessions. Those start from nothing every time, so trophies wouldn't last there.

## 0.1.0 (2026-12-26)

The first version. It needs Claude Code 2.1.337 or newer.

- 201 achievements in 13 categories, 47 of them secret.
- Points, and ranks from Bronze to Legend.
- A popup for every unlock, animated, plain or off.
- Your rank under the prompt box. A click opens the trophy case.
- The trophy case, `/achievements`: a page for each category, your stats and the options. Dark, or in Claude's own colors.
- `/achievements scan` counts your past sessions, once you say yes.
- `/achievements share` makes a trophy card to paste anywhere.
- Your "please", "why" and "it still doesn't work" count in about 30 languages.
