# Achievement catalog

**201 achievements** in 13 categories, 47 of them secret, worth 5,315 points in all (89 × 10 · 77 × 25 · 20 × 50 · 15 × 100). The goals are set so that the list lasts for months and years.

## Legend

- **Points:** 10 for the first days and weeks, 25 for months of use, 50 and 100 for the long haul. The scale can grow later (250, 500, …) with nothing renamed.
- **Ranks:** your total points set your rank, from Bronze up to Legend. The [README](README.md#ranks) has the whole ladder.
- **🔒 Secret:** the trophy case says only "Secret" and the points until it's unlocked, or until you press Show secrets.
- **Source:** where the mod sees it.
  - `prompt`: what you send
  - `cmd`: slash commands
  - `tool:X`: a call of tool X
  - `terminal`: a Bash or PowerShell command and its result
  - `git`: the structured git result of a shell call (commit, push, merge, rebase, PR). A quiet run (`-q`) leaves no such result, so there the command itself counts
  - `turn`: the end of a turn (duration, tokens, model)
  - `says`: what Claude writes in the main conversation, checked only where it holds one of a short list of phrases
  - `usage`: context %, cost estimate, usage limits
  - `clock`: your local time
  - `session`: start, end, /clear, compact, resume, surfaces, effort and permission mode
  - `agent`: subagents
  - `classic:X`: a classic hook event
  - `self`: this mod's own state

**Counting rules for every row:**
- "Burn N tokens" counts every token a request processes (input, output, cache writes and cache reads), subagents included. When a turn gets compacted on the way, Claude Code reports only what came after the last compaction, so the rest is missing.
- Answers for Poetry Collection include the ones subagents give.
- `/achievements scan` counts past sessions by the same rules. Session files don't hold prices, how full the context got, which plugins were on, that a session was resumed or that you switched models, so that only counts live.
- Shell counts include both Bash and PowerShell. A row counts a call once, however many commands are chained in it.
- A call you refuse never ran: it counts only for Trust Issues, or for Back to the Drawing Board if it was a plan. One that a permission rule blocks counts as failed, never as a command.
- What Claude does counts only if it worked. The exceptions count either way: shell commands as such, `git status`, searches, docker, curl, `make`, opening an editor.
- An amended commit isn't a new one: it counts for Second Thoughts.
- Prompt-text matches use word lists in about 30 languages (please / proszę / bitte / por favor / s'il vous plaît / ...), in `src/words.ts`.
- They skip slash commands and prompts the system injects, and the text is never stored. Of a prompt over 2,000 characters they read the first and the last 1,000, since the middle is mostly pasted.
- "In one session" means from start to `/clear` or exit. For Overtime, half an hour without a prompt, a tool call or an answer is a break.
- A weekend is a Saturday and the Sunday after it.
- A search's regex is its own pattern: the Grep tool's, or the quoted one after `rg` or `grep` in a command.
- Time-based rows use your local time.
- Percent-based collector rows count non-secret achievements only.

## Naming style (the human touch)

- A name sounds like something a friend says over your shoulder, not a system label: **Grep Expectations**, not "Search Master".
- Puns, dev in-jokes and gaming slang are welcome: **Git Gud**, **Skill Issue**, **Rage Quit**, **Speedrun**.
- Tease the situation or Claude, never the person.
- The rule is plain and exact; the joke lives in the name and the flavor line.
- Names are at most 28 characters, in Title Case. A flavor line is one sentence of at most 70 characters.
- No brands, real people, film or song quotes, lyrics, politics, religion, profanity or gendered words.
- Risky actions (`rm -rf`, force push) are secret 10-point one-offs, never a series to grind.
- The test: would someone screenshot this toast?

---

## 👋 Welcome Aboard

| Achievement | Unlock when | Points | Flavor | Source |
|---|---|---|---|---|
| Achievement Unlocked | Install Summa Cum Claude | 10 | Yes, this one counts. | self |
| First Contact | Send your first prompt | 10 | Take me to your codebase. | prompt |
| It's Alive! | Claude runs its first tool for you | 10 | It moves. It reads. It greps. | tool |
| Pair Programmer | Claude edits a file for the first time | 10 | Two heads, one keyboard. | tool:Edit/Write |
| Commitment | Claude makes your first git commit | 10 | It's official now. | git |
| Ship It | Claude pushes to a remote for the first time | 10 | Out into the world it goes. | git |
| Command Performance | Run your first slash command | 10 | Encore! | cmd |
| Welcome Back | Resume an earlier session | 10 | Now, where were we? | session |
| Dear Claude | Edit a CLAUDE.md file | 10 | Writing letters to your future pair. | tool:Edit/Write |
| Trophy Room | Open the trophy case | 10 | Admiring the shelf already? | self |
| Read the Manual | Run `/help` | 10 🔒 | Nobody does this. You did. | cmd |

## 💬 Talk to Me

| Achievement | Unlock when | Points | Flavor | Source |
|---|---|---|---|---|
| Getting Chatty | Send 100 prompts | 10 | Look at us, talking. | prompt |
| Regular Customer | Send 500 prompts | 25 | The usual? | prompt |
| Prompt Engineer | Send 2,500 prompts | 50 | Add it to your résumé. | prompt |
| The Claude Whisperer | Send 10,000 prompts | 100 | It finishes your sentences now. | prompt |
| Pen Pals for Life | Send 50,000 prompts | 100 | Matching tattoos? | prompt |
| Please & Thank You | 250 prompts that say please or thanks | 25 | When the robots take over, you're on the nice list. | prompt |
| Gratitude Journal | Thank Claude 500 times | 50 | It can't feel it. It still matters. | prompt |
| Good Bot | Say "good job", "well done" or "good bot" 25 times | 10 | Claude would wag its tail, if it had one. | prompt |
| No Need to Apologize | Apologize to Claude 10 times | 10 | Really, it's fine. It's software. | prompt |
| Person of Few Words | 50 prompts of three characters or fewer | 25 | k. | prompt |
| Novelist | Send a prompt longer than 20,000 characters | 25 | Chapter One: The Bug. | prompt |
| Stack Trace Sommelier | Paste 25 stack traces | 25 | Notes of null pointer, with a hint of async. | prompt |
| Toddler Mode | Ask "why" 100 times | 25 | But why though? | prompt |
| And Then What? | Say "continue", "go on" or "keep going" 100 times | 25 | Don't stop now. | prompt |
| It's Still Broken | Tell Claude it still doesn't work, 25 times | 25 | Fifth time's the charm. | prompt |
| Never Mind, Figured It Out | Say "nvm" or "never mind" 10 times | 10 | Rubber duck debugging, premium edition. | prompt |
| Inquiring Mind | 1,000 prompts that end in a question mark | 50 | Questions are cheaper than bugs. | prompt |
| Emoji Fluent | 50 prompts with an emoji | 10 | 🫡 | prompt |
| Picture This | Attach 10 images | 10 | Worth a thousand tokens. | prompt |
| Show, Don't Tell | Attach 100 images | 25 | Screenshots: the universal bug report. | prompt |
| Ultrathink | Ask Claude to "ultrathink" | 10 🔒 | Big brain time. | prompt |
| INDOOR VOICE, PLEASE | Send a prompt in ALL CAPS (20+ letters) | 10 🔒 | WE CAN HEAR YOU. | prompt |
| Small Talk | Open a session with just "hi" or "hello" | 10 🔒 | Hi! What are we building? | prompt |
| The Answer | Send "42" as a whole prompt | 10 🔒 | Now you just need the question. | prompt |
| Magic Word | Start a prompt with "sudo" | 10 🔒 | Okay. | prompt |
| Existential Crisis | Ask Claude if it's conscious or sentient | 10 🔒 | Let's not get into that before coffee. | prompt |

## 🔥 Token Furnace

| Achievement | Unlock when | Points | Flavor | Source |
|---|---|---|---|---|
| Kindling | Burn 10M tokens | 10 | A cozy little fire. | turn |
| Token Furnace | Burn 100M tokens | 25 | Keep feeding it. | turn |
| Blast Furnace | Burn 1B tokens | 50 | Somewhere, a data center is sweating. | turn |
| Small Sun | Burn 10B tokens | 100 | Astronomers have questions. | turn |
| Heat Death of the Universe | Burn 100B tokens | 100 🔒 | Entropy thanks you for your service. | turn |
| All You Can Eat | Burn 25M+ tokens in a single turn | 25 | Seconds? Thirds? | turn |
| Cache Money | Read 5B tokens from the prompt cache | 50 | Reading it twice, paying less. | turn |
| Ghostwriter | Claude writes 25M output tokens for you | 25 | Your ghostwriter needs a vacation. | turn |
| Packed Like Sardines | Fill the context window past 90% | 10 | Room for one more? | usage |
| Spring Cleaning | Compact a conversation for the first time | 10 | Out with the old context. | session |
| Compression Artist | Compact 250 times | 25 | Zip it. Literally. | session |
| Memory Wipe | Run `/clear` for the first time | 10 | What were we talking about? | session |
| Goldfish Mode | Run `/clear` 250 times | 25 | A fresh start, every three seconds. | session |
| Long Haul | 100 turns in one conversation | 25 | This conversation has a mortgage now. | turn |
| Worth Every Penny | Use an estimated $250 of API value in one day | 50 🔒 | Estimated. Don't show finance. | usage |
| Expense Report | Use an estimated $5,000 of API value in total | 50 🔒 | Totally a business expense. | usage |
| Touch Grass | Hit 100% of a usage limit | 25 🔒 | The servers insist. | usage |

## ⏰ Clockwork

| Achievement | Unlock when | Points | Flavor | Source |
|---|---|---|---|---|
| Night Owl | Send a prompt between 2 and 5 a.m. | 10 | Sleep is a feature request. | clock |
| Nocturnal | Be a Night Owl on 25 different nights | 25 | The bugs come out at night. | clock |
| Early Bird | Send a prompt between 5 and 7 a.m. | 10 | Caught the worm. It was a bug. | clock |
| Weekend Warrior | Use Claude Code on both days of 4 weekends | 25 | Weekends are just unscheduled sprints. | clock |
| Overtime | Work 8+ hours in one session, breaks not counted | 25 | Time and a half, at least. | session |
| Habit Forming | Use Claude Code 5 days in a row | 10 | Same time tomorrow? | clock |
| Seven Days Straight | 7-day streak | 25 | A whole week. Look at you. | clock |
| Creature of Habit | 30-day streak | 50 | Routine is a superpower. | clock |
| Unstoppable | 100-day streak | 100 | Please drink some water. | clock |
| Every Single Day | 365-day streak | 100 🔒 | We should talk about your work-life balance. | clock |
| Happy Anniversary | Keep Summa Cum Claude for a year | 50 | We should get dinner. | self |
| Speedrun | Commit within 2 minutes of starting a session | 10 | Any% glitchless. | git, session |
| Marathon | 42 turns longer than 30 minutes | 25 | Pace yourself, Claude. | turn |
| Ultramarathon | 25 turns longer than 2 hours | 50 | Bring snacks next time. | turn |
| Watching Paint Dry | 100 commands that each run over 10 minutes | 10 | Riveting. | terminal |
| Friday Deploy | Push on a Friday after 4 p.m. | 25 🔒 | Bold. Very bold. | git, clock |
| Cinderella | Send a prompt at exactly midnight | 10 🔒 | Your code turns back into a pumpkin. | clock |
| 1337 | Send a prompt at 13:37 | 10 🔒 | Elite timing. | clock |
| Not Found | Commit at 4:04 | 10 🔒 | Achievement not found. Just kidding. | git, clock |
| Pi Day | Use Claude Code on March 14 | 10 🔒 | 3.14159 reasons to celebrate. | clock |
| Day 256 | Use Claude Code on the 256th day of the year | 10 🔒 | 0xFF + 1. Happy Programmer's Day. | clock |
| New Year, New Bugs | Send a prompt on January 1 | 10 🔒 | Resolution: fewer bugs. Day one: bugs. | clock |
| Ho Ho Hotfix | Commit on December 25 | 10 🔒 | Even Santa has an on-call rotation. | git, clock |
| Haunted Codebase | Use Claude Code on October 31 | 10 🔒 | Something is lurking in the legacy folder. | clock |
| Black Cat Commit | Commit on a Friday the 13th | 10 🔒 | What could possibly go wrong? | git, clock |
| Leap of Faith | Use Claude Code on February 29 | 25 🔒 | See you in four years. | clock |

## 🐚 The Shell

| Achievement | Unlock when | Points | Flavor | Source |
|---|---|---|---|---|
| Hello, Terminal | Claude runs its first shell command | 10 | Into the shell we go. | terminal |
| Terminal Velocity | 10,000 shell commands | 25 | Picking up speed. | terminal |
| Shell Yeah | 50,000 shell commands | 100 | The terminal is home now. | terminal |
| Status Anxiety | Run `git status` 2,500 times | 25 | Still clean. Still clean. Still clean. | terminal |
| Are We There Yet? | List a directory 5,000 times | 25 | Same files as last time. | terminal |
| Heavier Than a Black Hole | 100 JavaScript package installs | 25 | node_modules has its own gravity now. | terminal |
| Pip Pip Hooray | 50 Python package installs | 25 | Cheerio, dependencies. | terminal |
| It Works in My Container | 1,000 docker commands | 25 | Then ship the whole machine. | terminal |
| Curl Up | 1,000 curl or wget calls | 25 | Cozy little requests. | terminal |
| Make Believe | Run `make` 250 times | 10 | Still undefeated since 1976. | terminal |
| Red to Green | Tests fail, then pass, in the same session, 10 times | 25 | The most satisfying color change. | terminal |
| Green Thumb | 500 passing test runs | 50 | Your tests are thriving. | terminal |
| Multitasker | Run 500 commands in the background | 25 | Juggling, but with processes. | terminal |
| Works on My Machine | A failed command passes on retry, with nothing changed | 25 🔒 | Flaky? Never heard of it. | terminal |
| Definition of Insanity | The same command fails 3 times in a row | 10 🔒 | Fourth time's the charm. | terminal |
| Living Dangerously | Claude runs `rm -rf` | 10 🔒 | It was just node_modules. Right? RIGHT? | terminal |
| How Do I Exit Vim? | Claude tries to open vim, nano or emacs | 10 🔒 | Nobody knows. Nobody has ever known. | terminal |

## 🌿 Version Control Freak

| Achievement | Unlock when | Points | Flavor | Source |
|---|---|---|---|---|
| Committed Relationship | 100 commits | 10 | It's getting serious. | git |
| Serial Committer | 500 commits | 25 | Small steps. Many, many small steps. | git |
| Git Gud | 2,500 commits | 100 | You did. You got gud. | git |
| The Historian | 10,000 commits | 100 | Your git log needs its own library. | git |
| Shipping Department | 500 pushes | 25 | Another one out the door. | git |
| Fleet Admiral | 2,500 pushes | 100 | The fleet sails at dawn. | git |
| Day Zero | Start a new repository with `git init` | 10 | Every great project starts empty. | terminal |
| Branching Out | Create 50 branches | 25 | Trying new things. Good for you. | terminal |
| Rewriting History | Rebase 10 times | 25 | The past is just a draft. | git |
| Peacemaker | Resolve 10 merge conflicts | 25 | `<<<<<<<` no more. | tool:Edit |
| Squirrel Mode | `git stash` 25 times | 10 | Saving some for winter. | terminal |
| Undo, Undo, Undo | 25 reverts or resets | 25 | Ctrl+Z, but for grown-ups. | terminal |
| Who Wrote This?! | `git blame` 10 times | 10 | (It was you. It's always you.) | terminal |
| Cherry Picker | Cherry-pick 5 commits | 10 | Only the ripest commits. | git |
| Tag, You're It | Create a release tag | 10 | Version one-point-oh-no. | terminal |
| Please Review | Open your first pull request | 10 | Be gentle. | git |
| It's Merged! | Merge 100 pull requests | 25 | Ship it, for real this time. | git |
| PR Machine | Open 250 pull requests | 50 | Reviewers fear you. | git |
| Multiverse | Work in 25 git worktrees | 25 | In another timeline, this one passed CI. | tool:EnterWorktree, terminal, session |
| Second Thoughts | Amend 25 commits | 10 🔒 | Nobody saw that typo. Nobody. | git |
| Force of Habit | Force-push 10 times | 10 🔒 | Your teammates have entered the chat. | terminal |

## 🧰 Handiwork

| Achievement | Unlock when | Points | Flavor | Source |
|---|---|---|---|---|
| Wordsmith | Claude makes 1,000 edits | 10 | Every word counts. | tool:Edit |
| Code Sculptor | 5,000 edits | 25 | Chipping away at the marble. | tool:Edit |
| Keyboard Not Required | 25,000 edits | 100 | Your keyboard misses you. | tool:Edit |
| Polyglot | Edit files in 10 languages | 25 | Hola, bonjour, console.log. | tool:Edit |
| Fluent in Everything | Edit files in 20 languages | 50 | Show-off. | tool:Edit |
| Bookworm | Claude reads 5,000 files | 25 | Claude has now read more of your code than you have. | tool:Read |
| Librarian | Claude reads 25,000 files | 100 | Shh. Indexing. | tool:Read |
| Grep Expectations | 10,000 searches | 25 | Searching for meaning. And semicolons. | tool:Grep/Glob |
| Now You Have Two Problems | Search with a regex longer than 500 characters | 25 🔒 | It works. Don't touch it. | tool:Grep |
| Pixel Pusher | 250 CSS edits | 10 | One pixel left. No, right. | tool:Edit |
| Indentation Matters | 100 YAML edits | 10 | Two spaces. Never three. Never tabs. | tool:Edit |
| Read Me, Please | Edit a README 50 times | 10 | Someone, someday, might read it. | tool:Edit |
| Dotfile Enthusiast | Edit 10 different dotfiles | 10 | Your config is a lifestyle. | tool:Edit |
| Test Pilot | Claude creates 10 test files | 10 | Taking off, carefully. | tool:Write |
| Test Driven | Claude creates 100 test files | 50 | Red, green, refactor, repeat. | tool:Write |
| Lab Coat | 25 edits in Jupyter notebooks | 10 | Cell 47 depends on cell 12. Good luck. | tool:NotebookEdit |
| Typo Hunter | 25 edits that change a single character | 10 | One. Single. Character. | tool:Edit |
| Just One More Tweak | Edit the same file 50 times in one session | 25 | It's almost perfect. Almost. | tool:Edit |
| Here Be Dragons | Edit a file over 5,000 lines long | 25 | Nobody has opened this since 2014. | tool:Edit |
| War and Peace | Claude writes a 1,000+ line file in one go | 25 | Did we need all of it? Probably not. | tool:Write |
| The Best Code Is No Code | Delete more lines than you add in a session (1,000+ deleted) | 25 | Deletion is a feature. | tool:Edit |
| Trust, But Verify | Adjust 10 of Claude's proposed edits before accepting them | 10 | Close. Let me just... | tool:Edit |
| Hello, World! | Claude writes a Hello World program | 10 🔒 | Every legend starts here. | tool:Write |
| Future Me's Problem | Claude writes a TODO comment | 10 🔒 | Future you will love this. | tool:Edit |
| Procrastination Pro | Claude writes 100 TODO comments | 25 🔒 | Tomorrow. Definitely tomorrow. | tool:Edit |
| `console.log("HERE")` | Claude adds 500 debug print statements | 10 🔒 | The debugger is right there. Just saying. | tool:Edit |
| Junk Drawer | Edit a file named utils, helpers or misc | 10 🔒 | Everything ends up here eventually. | tool:Edit |
| Do Not Touch | Claude edits a lockfile by hand | 10 🔒 | It said do not touch. | tool:Edit |
| Rule Breaker | Claude silences a linter or type checker 10 times | 10 🔒 | The linter will remember this. | tool:Edit |
| Any Key | Claude writes the TypeScript type `any` 50 times | 25 🔒 | TypeScript, but make it JavaScript. | tool:Edit |

## 👔 Middle Management

| Achievement | Unlock when | Points | Flavor | Source |
|---|---|---|---|---|
| Delegation 101 | Claude starts its first subagent | 10 | Look who's a manager now. | agent |
| Delegator | 10 subagents in one turn | 25 | Many hands make light work. | agent |
| Middle Management | 500 subagents | 50 | You now attend meetings about meetings. | agent |
| Org Chart | 5,000 subagents | 100 | HR would like a word. | agent |
| Swarm Intelligence | 10 subagents running at once | 50 🔒 | The hive mind approves. | classic:SubagentStart, turn |
| Agents All the Way Down | A subagent starts its own subagent | 25 🔒 | Who's managing whom? | agent |
| Cartographer | 50 Explore subagents | 10 | Here be no dragons. Probably. | agent |
| Background Check | 250 subagents in the background | 25 | Clean record. | agent |
| Team Player | Claude messages other agents 100 times | 25 | Communication is key. | tool:SendMessage |

## 📐 Master Plan

| Achievement | Unlock when | Points | Flavor | Source |
|---|---|---|---|---|
| Architect | Approve a plan in plan mode | 10 | Measure twice, code once. | tool:ExitPlanMode |
| Measure Twice | Approve 25 plans | 25 | Cut once. Ship once. | tool:ExitPlanMode |
| Back to the Drawing Board | Send 10 plans back for changes | 25 | The second draft is always better. | tool:ExitPlanMode |
| Listmaker | Claude makes a task list with 10+ items | 10 | Step 11: celebrate. | tool:TodoWrite/TaskCreate, the desktop app's list |
| Inbox Zero | Finish every task on a 10+ item list | 25 | Nothing left. Suspicious. | tool:TodoWrite/TaskUpdate, the desktop app's list |
| Twenty Questions | Answer 20 questions Claude asked you | 10 | Is it bigger than a breadbox? | tool:AskUserQuestion |

## 🔌 Plug and Play

| Achievement | Unlock when | Points | Flavor | Source |
|---|---|---|---|---|
| Search Party | 500 web searches | 25 | Everyone, fan out! | tool:WebSearch |
| Fetch! | Fetch 500 web pages | 25 | Good fetcher. Who's a good fetcher? | tool:WebFetch |
| Plugged In | Claude calls its first MCP tool | 10 | Now we're connected. | tool:mcp |
| Well Connected | Use tools from 10 different MCP servers | 25 | You know a guy for everything. | tool:mcp |
| Switchboard Operator | 10,000 MCP tool calls | 50 | Please hold. | tool:mcp |
| Skill Issue | Use 15 different skills | 25 | Not anymore. | tool:Skill |
| Skill Tree | Use 50 different skills | 50 | Respec available at level 30. | tool:Skill |
| Fully Modded | Have 10 plugins enabled | 10 | Vanilla is overrated. | session |
| Power User | Run 500 slash commands | 25 | Slash, slash, slash. | cmd |
| Everywhere at Once | Use Claude Code on 3 surfaces (terminal, desktop app, IDE, phone) | 25 | Pick a window. Any window. | session |
| Couch Commit | Commit while working from your phone | 25 🔒 | Productivity, horizontally. | git, session |

## 🧠 Model Behavior

| Achievement | Unlock when | Points | Flavor | Source |
|---|---|---|---|---|
| Poetry Collection | Get 100 answers each from Haiku, Sonnet and Opus | 25 | Three poems, one codebase. | turn |
| Model Citizen | Switch models 25 times | 10 | Shopping around, are we? | classic:PostModelSwitch |
| Trust Fall | 25,000 tool calls in auto mode | 25 | Claude caught you. This time. | session |
| Trust Issues | Deny 25 permission requests | 10 | Not on my watch. | tool |
| Speed Demon | Get 25 full answers in under 3 seconds each | 25 | Zoom. | turn |
| Try Hard | 250 turns at max effort | 10 🔒 | It's not overkill if it works. | session |

## 💥 Oops

| Achievement | Unlock when | Points | Flavor | Source |
|---|---|---|---|---|
| Abort! Abort! | Interrupt Claude 50 times | 10 | Wait wait wait wait. | classic:Interrupt |
| Backseat Driver | Interrupt Claude 250 times | 25 | Let it cook. | classic:Interrupt |
| Let It Cook | A turn of 250+ tool calls that you never interrupt | 25 | Chef's kiss. | turn |
| Learning Experience | 2,500 failed tool calls | 25 | Failure is just success in beta. | tool |
| You're Absolutely Right! | Claude tells you so 10 times | 10 | Agreeable to a fault. | says |
| Absolutely, Positively Right | Claude tells you so 100 times | 25 🔒 | Okay, now you might actually be right. | says |
| Plan B | Claude says it'll try a different approach, 25 times | 10 | Plans C through Z are on standby. | says |
| Sorry, My Bad | Claude apologizes 50 times | 25 | Apology accepted. Again. | says |
| Rage Quit | Run `/clear` within 10 seconds of interrupting Claude | 10 🔒 | We've all been there. | session |
| Déjà Vu | Claude reads the same file 25 times in one session | 10 🔒 | Didn't we just read this? | tool:Read |
| Technical Difficulties | A turn ends with an API error | 10 🔒 | Have some water. Try again. | turn |

## 🏆 Shelf Life

| Achievement | Unlock when | Points | Flavor | Source |
|---|---|---|---|---|
| Shiny Things | Unlock 25 achievements | 10 | Ooh, shiny. | self |
| Collector | Unlock 25% of the achievements | 25 | The shelf is filling up. | self |
| Halfway There | Unlock 50% of the achievements | 50 | It's all downhill from here. Wait, no. | self |
| Achievement Hunter | Unlock 75% of the achievements | 100 | You've done this before. | self |
| Completionist | Unlock every non-secret achievement | 100 | Now go outside. | self |
| Hat Trick | Unlock 3 achievements in one turn | 25 | Now you're showing off. | self |
| Secret Agent | Unlock 10 secret achievements | 50 | Nobody told you about these. | self |
| High Score | Earn 1,000 points | 25 | Insert coin to continue. | self |
| Humble Brag | Share your trophy card | 10 | Not that anyone asked. | self |
| Spoiler Alert | Turn on secret spoilers | 10 🔒 | You couldn't wait, could you? | self |
