# Summa Cum Claude

Achievements for Claude Code. Ship a commit, burn a billion tokens, get told you're absolutely right one time too many, and a trophy pops up.

![A terminal: Claude says "You're absolutely right!", and a card slides in: Achievement unlocked, You're Absolutely Right!, 10 points, and a new rank, Silver](assets/popup.gif)

There are 201 of them, 47 secret. They earn you points, points earn you ranks, and a trophy case keeps it all. The first ones come within minutes. The big ones take months.

Everything is counted on your computer and stays there. Claude has no idea you're keeping score.

> Needs **Claude Code 2.1.337** or newer. In a terminal, `claude --version` tells you what you have and `claude update` gets you the latest. The desktop app and VS Code bring their own copy, so there it's enough to keep the app or the extension up to date.
>
> This is an unofficial fan project, not affiliated with Anthropic.

## Install

**From your shell:**

```
claude plugin install achievements --marketplace KwadratowyMelon/summa-cum-claude
```

**In a terminal session:**

```
/plugin install achievements --marketplace KwadratowyMelon/summa-cum-claude
```

**In the desktop app** (Code tab):

1. Click **+** next to the prompt box, then **Add plugins**. If it says **Plugins** there, go on to **Browse plugins**.
2. Choose **Add marketplace** and enter `KwadratowyMelon/summa-cum-claude`.
3. Pick **Achievements** and install it for your user account.

**In VS Code:** type `/plugins`, add `KwadratowyMelon/summa-cum-claude` on the **Marketplaces** tab, then install **Achievements** on the **Plugins** tab.

Once is enough: the terminal, the desktop app and VS Code share it. A session that was already open picks it up after `/reload-plugins`.

**Been using Claude Code for a while?** Type `/achievements scan`, say yes, and your past sessions count too.

## Try it

Each of these earns you 10 points the first time:

- **Say hi.** Any first prompt will do. That's 👽 First Contact.
- **Tell Claude "commit this".** Its first commit for you is 💍 Commitment.
- **Type `/achievements`.** The trophy case opens, and looking at it is worth 🏆 Trophy Room.
- **Type `/achievements share`.** You get a trophy card to paste anywhere, and 😏 Humble Brag for it.

## What you get

- **A popup** when you earn something. It stays for ten seconds, never takes your keyboard, and a click sends it away.
- **Your rank under the prompt box.** A click on it opens the trophy case.
- **The trophy case**, with all you have, what's next and how close you are. `/achievements` opens it too.

![The trophy case: rank and points at the top, a tab for each category, the latest unlocks, and four achievements that are close](assets/trophy-case.png)

The popup is a card in the desktop app and in a terminal's full-window layout (`/tui fullscreen`). Anywhere else it's a single line.

## Some of the achievements

| Achievement | How to get it | Points |
|---|---|--:|
| 👽 **First Contact** | Send your first prompt. *Take me to your codebase.* | 10 |
| 💯 **You're Absolutely Right!** | Claude tells you so 10 times. *Agreeable to a fault.* | 10 |
| 🦉 **Night Owl** | Send a prompt between 2 and 5 a.m. *Sleep is a feature request.* | 10 |
| 🐟 **Packed Like Sardines** | Fill the context window past 90%. *Room for one more?* | 10 |
| 🏹 **Typo Hunter** | 25 edits that change a single character. *One. Single. Character.* | 10 |
| 👉 **Who Wrote This?!** | `git blame` 10 times. *(It was you. It's always you.)* | 10 |
| 📋 **Listmaker** | Claude makes a task list with 10+ items. *Step 11: celebrate.* | 10 |
| 🙅 **Trust Issues** | Deny 25 permission requests. *Not on my watch.* | 10 |
| 💔 **It's Still Broken** | Tell Claude it still doesn't work, 25 times. *Fifth time's the charm.* | 25 |
| 👶 **Toddler Mode** | Ask "why" 100 times. *But why though?* | 25 |
| 🎓 **Skill Issue** | Use 15 different skills. *Not anymore.* | 25 |
| 😰 **Status Anxiety** | Run `git status` 2,500 times. *Still clean. Still clean. Still clean.* | 25 |
| 🧘 **The Best Code Is No Code** | Delete more lines than you add in a session (1,000+ deleted). *Deletion is a feature.* | 25 |
| 🏭 **Blast Furnace** | Burn 1B tokens. *Somewhere, a data center is sweating.* | 50 |
| 👔 **Middle Management** | 500 subagents. *You now attend meetings about meetings.* | 50 |
| 🚂 **Unstoppable** | 100-day streak. *Please drink some water.* | 100 |
| 🎮 **Git Gud** | 2,500 commits. *You did. You got gud.* | 100 |
| 👑 **Completionist** | Unlock every non-secret achievement. *Now go outside.* | 100 |

All 201 are in [ACHIEVEMENTS.md](https://github.com/KwadratowyMelon/summa-cum-claude/blob/main/ACHIEVEMENTS.md). **Spoilers:** that list gives away the secret ones too.

## Ranks

| Rank | Points |
|---|--:|
| Bronze | 0 |
| Silver | 250 |
| Gold | 750 |
| Platinum | 1,500 |
| Diamond | 2,500 |
| Master | 4,000 |
| Grandmaster | 6,000 |
| Legend | 9,000 |
| Legend 2, 3, 4… | every 1,000 after that |

You never lose a rank. Today's achievements are worth 5,315 points together, so the last ranks wait for the ones still to come.

## Commands and options

| Command | What it does |
|---|---|
| `/achievements` | Opens the trophy case |
| `/achievements stats` | Your numbers: prompts, tokens, commits, streaks and more |
| `/achievements options` | The options below |
| `/achievements share` | A trophy card to paste anywhere |
| `/achievements replay` | Your latest unlock, once more |
| `/achievements spoilers` | Shows what the secret ones take, or hides it again |
| `/achievements scan` | Counts your past sessions |
| `/achievements reset` | Deletes everything and starts over. It asks first |

| Option | Choices | Default |
|---|---|---|
| Popups | Animated, Plain or Off | Animated |
| Widget (your rank under the prompt box) | On or Off | On |
| Notifications (for a new rank or a 100-point achievement) | On or Off | Off |
| Theme (the trophy case's colors) | Dark or Match Claude | Dark |

## Privacy

**Nothing leaves your computer.** The mod doesn't use the network, starts no programs and asks no model anything.

- **What it sees:** what Claude Code tells it as you work, which is your prompts and slash commands, Claude's answers, and the tools Claude uses with their results. It checks them in memory, counts, and forgets them. All of it goes on unchanged.
- **What it keeps:** numbers and dates, plus short lists such as the programming languages you've edited. To tell your skills, MCP servers, worktrees and dotfiles apart, it keeps a short hash of each, not the name. It never keeps prompts, answers, commands, code or paths. It's one file in `~/.claude/plugins/store`.
- **Past sessions:** it reads Claude Code's session files in `~/.claude/projects` only if you type `/achievements scan` and say yes. The same goes for them: numbers and dates only.
- **Notifications:** off until you switch them on. Then Claude Code shows one on your system for a new rank or a 100-point achievement (`$.ui.notify`). It names the achievement, its points and your rank, and nothing from your prompts, your files or Claude's answers. If you have set up `Notification` hooks, they get it too.
- **How long:** until you run `/achievements reset`. If you stop using the mod, Claude Code deletes the file after about 30 days.
- **See for yourself:** the code is in `hooks` and `src`, and `claude plugin validate .` in a copy of this repository lists every call it makes to Claude Code.

## Questions

**Does it slow Claude Code down?**
No. Claude never waits for it. It counts in memory and saves about once a turn, on the side.

**Does it cost tokens?**
No. It adds nothing to what Claude reads.

**Nothing pops up. What now?**
Type `/achievements options` and see if popups are on, then `/achievements replay` for your latest one. If Claude Code doesn't know these commands, type `/reload-plugins` or start a new session. Still unknown? `claude --version` has to say 2.1.337 or newer, and `/plugin` tells you on its **Errors** tab what went wrong.

**Where does it work?**
In a terminal, in the desktop app's Code tab and in VS Code. The desktop app's WSL and SSH sessions don't load plugins from your computer. Cloud sessions start from nothing every time, so trophies wouldn't last there and the mod keeps quiet.
So far it has been tried on Windows, in a terminal and the desktop app, and in a terminal on Linux. macOS and VS Code should be no different. If something looks off there, please say so.

**I don't write to Claude in English.**
Your "please", your "why" and your "it still doesn't work" count in about 30 languages. The achievements themselves are in English for now.

**Do my trophies follow me to another computer?**
Not yet. Each computer keeps its own.

**How do I update it?**
`claude plugin update achievements@summa-cum-claude`. Or let it happen by itself: `/plugin`, **Marketplaces** tab, `summa-cum-claude`, turn on auto-update. Your trophies stay either way. [What's new](CHANGELOG.md)

**How do I remove it?**
`claude plugin uninstall achievements`. Your trophies wait in their file for about 30 days in case you come back. To delete them right away, run `/achievements reset` first.

## Ideas and bugs

[Open an issue](https://github.com/KwadratowyMelon/summa-cum-claude/issues). A good idea for an achievement has a name you'd want to screenshot.

Found a security problem? Please [report it privately](https://github.com/KwadratowyMelon/summa-cum-claude/security/advisories/new).

To try a change, `claude --plugin-dir .` runs the mod from this folder and `claude plugin test .` runs its tests.

## License

[MIT](LICENSE)
