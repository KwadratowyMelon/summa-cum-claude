// Every achievement, as data. Ids are frozen at release; names, rules and flavor may be polished.
// ACHIEVEMENTS.md shows the same list, with where each one is seen; track.ts does the counting.

export type View = {
  /** A counter from the profile, or a value worked out from it: `set:<name>` (a set's size), `streak`, `points` and more (profile.ts). */
  stat: (key: string) => number
  /** Unlocks this session made since its last prompt. */
  turnUnlocks: number
}

export type Achievement = {
  id: string
  /** One character that every system draws as a color picture. */
  icon: string
  name: string
  rule: string
  flavor: string
  category: string
  points: 10 | 25 | 50 | 100
  secret?: true
  since: string
  /** Unlocked once `stat` reaches `target`; also what a progress bar shows. */
  goal?: { stat: string; target: number }
  /** What takes more than one number. */
  check?: (v: View) => boolean
  /** The counters that can unlock it, where that isn't just the goal's own. */
  on?: string[]
}

const WELCOME = '👋 Welcome Aboard'
const TALK = '💬 Talk to Me'
const TOKENS = '🔥 Token Furnace'
const CLOCK = '⏰ Clockwork'
const SHELL = '🐚 The Shell'
const GIT = '🌿 Version Control Freak'
const HANDS = '🧰 Handiwork'
const AGENTS = '👔 Middle Management'
const PLAN = '📐 Master Plan'
const PLUG = '🔌 Plug and Play'
const MODEL = '🧠 Model Behavior'
const OOPS = '💥 Oops'
const SHELF = '🏆 Shelf Life'

export const FAMILIES = ['haiku', 'sonnet', 'opus']

const goal = (stat: string, target: number) => ({ goal: { stat, target } })
/** A share of the achievements that aren't secret; all of them leaves out the one that asks for it. */
const share = (part: number) => ({ goal: { stat: 'unlocked.open', get target() { return Math.min(Math.ceil(part * OPEN), OPEN - 1) } }, on: ['unlocked'] })
const S = '0.1.0'

export const CATALOG: readonly Achievement[] = [
  { id: 'achievement-unlocked', icon: '🎉', name: 'Achievement Unlocked', rule: 'Install Summa Cum Claude', flavor: 'Yes, this one counts.', category: WELCOME, points: 10, since: S, ...goal('sessions', 1) },
  { id: 'first-contact', icon: '👽', name: 'First Contact', rule: 'Send your first prompt', flavor: 'Take me to your codebase.', category: WELCOME, points: 10, since: S, ...goal('prompts', 1) },
  { id: 'its-alive', icon: '⚡', name: "It's Alive!", rule: 'Claude runs its first tool for you', flavor: 'It moves. It reads. It greps.', category: WELCOME, points: 10, since: S, ...goal('tools', 1) },
  { id: 'pair-programmer', icon: '🍐', name: 'Pair Programmer', rule: 'Claude edits a file for the first time', flavor: 'Two heads, one keyboard.', category: WELCOME, points: 10, since: S, ...goal('edits', 1) },
  { id: 'commitment', icon: '💍', name: 'Commitment', rule: 'Claude makes your first git commit', flavor: "It's official now.", category: WELCOME, points: 10, since: S, ...goal('git.commits', 1) },
  { id: 'ship-it', icon: '🚢', name: 'Ship It', rule: 'Claude pushes to a remote for the first time', flavor: 'Out into the world it goes.', category: WELCOME, points: 10, since: S, ...goal('git.pushes', 1) },
  { id: 'command-performance', icon: '🎭', name: 'Command Performance', rule: 'Run your first slash command', flavor: 'Encore!', category: WELCOME, points: 10, since: S, ...goal('commands', 1) },
  { id: 'welcome-back', icon: '🔖', name: 'Welcome Back', rule: 'Resume an earlier session', flavor: 'Now, where were we?', category: WELCOME, points: 10, since: S, ...goal('resumes', 1) },
  { id: 'dear-claude', icon: '💌', name: 'Dear Claude', rule: 'Edit a CLAUDE.md file', flavor: 'Writing letters to your future pair.', category: WELCOME, points: 10, since: S, ...goal('edits.claudemd', 1) },
  { id: 'trophy-room', icon: '🏆', name: 'Trophy Room', rule: 'Open the trophy case', flavor: 'Admiring the shelf already?', category: WELCOME, points: 10, since: S, ...goal('trophies', 1) },
  { id: 'read-the-manual', icon: '📖', name: 'Read the Manual', rule: 'Run `/help`', flavor: 'Nobody does this. You did.', category: WELCOME, points: 10, secret: true, since: S, ...goal('commands.help', 1) },

  { id: 'getting-chatty', icon: '💬', name: 'Getting Chatty', rule: 'Send 100 prompts', flavor: 'Look at us, talking.', category: TALK, points: 10, since: S, ...goal('prompts', 100) },
  { id: 'regular-customer', icon: '🍺', name: 'Regular Customer', rule: 'Send 500 prompts', flavor: 'The usual?', category: TALK, points: 25, since: S, ...goal('prompts', 500) },
  { id: 'prompt-engineer', icon: '👷', name: 'Prompt Engineer', rule: 'Send 2,500 prompts', flavor: 'Add it to your résumé.', category: TALK, points: 50, since: S, ...goal('prompts', 2_500) },
  { id: 'the-claude-whisperer', icon: '🤫', name: 'The Claude Whisperer', rule: 'Send 10,000 prompts', flavor: 'It finishes your sentences now.', category: TALK, points: 100, since: S, ...goal('prompts', 10_000) },
  { id: 'pen-pals-for-life', icon: '💘', name: 'Pen Pals for Life', rule: 'Send 50,000 prompts', flavor: 'Matching tattoos?', category: TALK, points: 100, since: S, ...goal('prompts', 50_000) },
  { id: 'please-and-thank-you', icon: '🙏', name: 'Please & Thank You', rule: '250 prompts that say please or thanks', flavor: "When the robots take over, you're on the nice list.", category: TALK, points: 25, since: S, ...goal('prompts.polite', 250) },
  { id: 'gratitude-journal', icon: '📔', name: 'Gratitude Journal', rule: 'Thank Claude 500 times', flavor: "It can't feel it. It still matters.", category: TALK, points: 50, since: S, ...goal('prompts.thanks', 500) },
  { id: 'good-bot', icon: '🤖', name: 'Good Bot', rule: 'Say "good job", "well done" or "good bot" 25 times', flavor: 'Claude would wag its tail, if it had one.', category: TALK, points: 10, since: S, ...goal('prompts.praise', 25) },
  { id: 'no-need-to-apologize', icon: '🙇', name: 'No Need to Apologize', rule: 'Apologize to Claude 10 times', flavor: "Really, it's fine. It's software.", category: TALK, points: 10, since: S, ...goal('prompts.sorry', 10) },
  { id: 'person-of-few-words', icon: '😶', name: 'Person of Few Words', rule: '50 prompts of three characters or fewer', flavor: 'k.', category: TALK, points: 25, since: S, ...goal('prompts.tiny', 50) },
  { id: 'novelist', icon: '📕', name: 'Novelist', rule: 'Send a prompt longer than 20,000 characters', flavor: 'Chapter One: The Bug.', category: TALK, points: 25, since: S, ...goal('prompts.long', 1) },
  { id: 'stack-trace-sommelier', icon: '🍷', name: 'Stack Trace Sommelier', rule: 'Paste 25 stack traces', flavor: 'Notes of null pointer, with a hint of async.', category: TALK, points: 25, since: S, ...goal('prompts.traces', 25) },
  { id: 'toddler-mode', icon: '👶', name: 'Toddler Mode', rule: 'Ask "why" 100 times', flavor: 'But why though?', category: TALK, points: 25, since: S, ...goal('prompts.why', 100) },
  { id: 'and-then-what', icon: '🍿', name: 'And Then What?', rule: 'Say "continue", "go on" or "keep going" 100 times', flavor: "Don't stop now.", category: TALK, points: 25, since: S, ...goal('prompts.continue', 100) },
  { id: 'its-still-broken', icon: '💔', name: "It's Still Broken", rule: "Tell Claude it still doesn't work, 25 times", flavor: "Fifth time's the charm.", category: TALK, points: 25, since: S, ...goal('prompts.broken', 25) },
  { id: 'never-mind-figured-it-out', icon: '🦆', name: 'Never Mind, Figured It Out', rule: 'Say "nvm" or "never mind" 10 times', flavor: 'Rubber duck debugging, premium edition.', category: TALK, points: 10, since: S, ...goal('prompts.nevermind', 10) },
  { id: 'inquiring-mind', icon: '🤔', name: 'Inquiring Mind', rule: '1,000 prompts that end in a question mark', flavor: 'Questions are cheaper than bugs.', category: TALK, points: 50, since: S, ...goal('prompts.questions', 1_000) },
  { id: 'emoji-fluent', icon: '😜', name: 'Emoji Fluent', rule: '50 prompts with an emoji', flavor: '🫡', category: TALK, points: 10, since: S, ...goal('prompts.emoji', 50) },
  { id: 'picture-this', icon: '📷', name: 'Picture This', rule: 'Attach 10 images', flavor: 'Worth a thousand tokens.', category: TALK, points: 10, since: S, ...goal('images', 10) },
  { id: 'show-dont-tell', icon: '🎬', name: "Show, Don't Tell", rule: 'Attach 100 images', flavor: 'Screenshots: the universal bug report.', category: TALK, points: 25, since: S, ...goal('images', 100) },
  { id: 'ultrathink', icon: '🧠', name: 'Ultrathink', rule: 'Ask Claude to "ultrathink"', flavor: 'Big brain time.', category: TALK, points: 10, secret: true, since: S, ...goal('prompts.ultrathink', 1) },
  { id: 'indoor-voice-please', icon: '📢', name: 'INDOOR VOICE, PLEASE', rule: 'Send a prompt in ALL CAPS (20+ letters)', flavor: 'WE CAN HEAR YOU.', category: TALK, points: 10, secret: true, since: S, ...goal('prompts.caps', 1) },
  { id: 'small-talk', icon: '⛅', name: 'Small Talk', rule: 'Open a session with just "hi" or "hello"', flavor: 'Hi! What are we building?', category: TALK, points: 10, secret: true, since: S, ...goal('prompts.hello', 1) },
  { id: 'the-answer', icon: '🎱', name: 'The Answer', rule: 'Send "42" as a whole prompt', flavor: 'Now you just need the question.', category: TALK, points: 10, secret: true, since: S, ...goal('prompts.42', 1) },
  { id: 'magic-word', icon: '🧙', name: 'Magic Word', rule: 'Start a prompt with "sudo"', flavor: 'Okay.', category: TALK, points: 10, secret: true, since: S, ...goal('prompts.sudo', 1) },
  { id: 'existential-crisis', icon: '😱', name: 'Existential Crisis', rule: "Ask Claude if it's conscious or sentient", flavor: "Let's not get into that before coffee.", category: TALK, points: 10, secret: true, since: S, ...goal('prompts.conscious', 1) },

  { id: 'kindling', icon: '🍂', name: 'Kindling', rule: 'Burn 10M tokens', flavor: 'A cozy little fire.', category: TOKENS, points: 10, since: S, ...goal('tokens', 10_000_000) },
  { id: 'token-furnace', icon: '🔥', name: 'Token Furnace', rule: 'Burn 100M tokens', flavor: 'Keep feeding it.', category: TOKENS, points: 25, since: S, ...goal('tokens', 100_000_000) },
  { id: 'blast-furnace', icon: '🏭', name: 'Blast Furnace', rule: 'Burn 1B tokens', flavor: 'Somewhere, a data center is sweating.', category: TOKENS, points: 50, since: S, ...goal('tokens', 1_000_000_000) },
  { id: 'small-sun', icon: '🌞', name: 'Small Sun', rule: 'Burn 10B tokens', flavor: 'Astronomers have questions.', category: TOKENS, points: 100, since: S, ...goal('tokens', 10_000_000_000) },
  { id: 'heat-death-of-the-universe', icon: '🌌', name: 'Heat Death of the Universe', rule: 'Burn 100B tokens', flavor: 'Entropy thanks you for your service.', category: TOKENS, points: 100, secret: true, since: S, ...goal('tokens', 100_000_000_000) },
  { id: 'all-you-can-eat', icon: '🍕', name: 'All You Can Eat', rule: 'Burn 25M+ tokens in a single turn', flavor: 'Seconds? Thirds?', category: TOKENS, points: 25, since: S, ...goal('turns.huge', 1) },
  { id: 'cache-money', icon: '💰', name: 'Cache Money', rule: 'Read 5B tokens from the prompt cache', flavor: 'Reading it twice, paying less.', category: TOKENS, points: 50, since: S, ...goal('tokens.cached', 5_000_000_000) },
  { id: 'ghostwriter', icon: '👻', name: 'Ghostwriter', rule: 'Claude writes 25M output tokens for you', flavor: 'Your ghostwriter needs a vacation.', category: TOKENS, points: 25, since: S, ...goal('tokens.output', 25_000_000) },
  { id: 'packed-like-sardines', icon: '🐟', name: 'Packed Like Sardines', rule: 'Fill the context window past 90%', flavor: 'Room for one more?', category: TOKENS, points: 10, since: S, ...goal('context.full', 1) },
  { id: 'spring-cleaning', icon: '🧹', name: 'Spring Cleaning', rule: 'Compact a conversation for the first time', flavor: 'Out with the old context.', category: TOKENS, points: 10, since: S, ...goal('compactions', 1) },
  { id: 'compression-artist', icon: '🤐', name: 'Compression Artist', rule: 'Compact 250 times', flavor: 'Zip it. Literally.', category: TOKENS, points: 25, since: S, ...goal('compactions', 250) },
  { id: 'memory-wipe', icon: '🧽', name: 'Memory Wipe', rule: 'Run `/clear` for the first time', flavor: 'What were we talking about?', category: TOKENS, points: 10, since: S, ...goal('clears', 1) },
  { id: 'goldfish-mode', icon: '🐠', name: 'Goldfish Mode', rule: 'Run `/clear` 250 times', flavor: 'A fresh start, every three seconds.', category: TOKENS, points: 25, since: S, ...goal('clears', 250) },
  { id: 'long-haul', icon: '🚛', name: 'Long Haul', rule: '100 turns in one conversation', flavor: 'This conversation has a mortgage now.', category: TOKENS, points: 25, since: S, ...goal('sessions.long', 1) },
  { id: 'worth-every-penny', icon: '💸', name: 'Worth Every Penny', rule: 'Use an estimated $250 of API value in one day', flavor: "Estimated. Don't show finance.", category: TOKENS, points: 50, secret: true, since: S, ...goal('usd.day', 250), on: ['usd'] },
  { id: 'expense-report', icon: '🧾', name: 'Expense Report', rule: 'Use an estimated $5,000 of API value in total', flavor: 'Totally a business expense.', category: TOKENS, points: 50, secret: true, since: S, ...goal('usd', 5_000) },
  { id: 'touch-grass', icon: '🌱', name: 'Touch Grass', rule: 'Hit 100% of a usage limit', flavor: 'The servers insist.', category: TOKENS, points: 25, secret: true, since: S, ...goal('limits.hit', 1) },

  { id: 'night-owl', icon: '🦉', name: 'Night Owl', rule: 'Send a prompt between 2 and 5 a.m.', flavor: 'Sleep is a feature request.', category: CLOCK, points: 10, since: S, ...goal('prompts.night', 1) },
  { id: 'nocturnal', icon: '🦇', name: 'Nocturnal', rule: 'Be a Night Owl on 25 different nights', flavor: 'The bugs come out at night.', category: CLOCK, points: 25, since: S, ...goal('set:nights', 25) },
  { id: 'early-bird', icon: '🐦', name: 'Early Bird', rule: 'Send a prompt between 5 and 7 a.m.', flavor: 'Caught the worm. It was a bug.', category: CLOCK, points: 10, since: S, ...goal('prompts.early', 1) },
  { id: 'weekend-warrior', icon: '🤺', name: 'Weekend Warrior', rule: 'Use Claude Code on both days of 4 weekends', flavor: 'Weekends are just unscheduled sprints.', category: CLOCK, points: 25, since: S, ...goal('weekends', 4), on: ['streak'] },
  { id: 'overtime', icon: '🌃', name: 'Overtime', rule: 'Work 8+ hours in one session, breaks not counted', flavor: 'Time and a half, at least.', category: CLOCK, points: 25, since: S, ...goal('sessions.overtime', 1) },
  { id: 'habit-forming', icon: '☕', name: 'Habit Forming', rule: 'Use Claude Code 5 days in a row', flavor: 'Same time tomorrow?', category: CLOCK, points: 10, since: S, ...goal('streak', 5) },
  { id: 'seven-days-straight', icon: '📅', name: 'Seven Days Straight', rule: '7-day streak', flavor: 'A whole week. Look at you.', category: CLOCK, points: 25, since: S, ...goal('streak', 7) },
  { id: 'creature-of-habit', icon: '🐹', name: 'Creature of Habit', rule: '30-day streak', flavor: 'Routine is a superpower.', category: CLOCK, points: 50, since: S, ...goal('streak', 30) },
  { id: 'unstoppable', icon: '🚂', name: 'Unstoppable', rule: '100-day streak', flavor: 'Please drink some water.', category: CLOCK, points: 100, since: S, ...goal('streak', 100) },
  { id: 'every-single-day', icon: '📆', name: 'Every Single Day', rule: '365-day streak', flavor: 'We should talk about your work-life balance.', category: CLOCK, points: 100, secret: true, since: S, ...goal('streak', 365) },
  { id: 'happy-anniversary', icon: '🥂', name: 'Happy Anniversary', rule: 'Keep Summa Cum Claude for a year', flavor: 'We should get dinner.', category: CLOCK, points: 50, since: S, ...goal('age', 365) },
  { id: 'speedrun', icon: '🏁', name: 'Speedrun', rule: 'Commit within 2 minutes of starting a session', flavor: 'Any% glitchless.', category: CLOCK, points: 10, since: S, ...goal('commits.fast', 1) },
  { id: 'marathon', icon: '🏃', name: 'Marathon', rule: '42 turns longer than 30 minutes', flavor: 'Pace yourself, Claude.', category: CLOCK, points: 25, since: S, ...goal('turns.30min', 42) },
  { id: 'ultramarathon', icon: '👟', name: 'Ultramarathon', rule: '25 turns longer than 2 hours', flavor: 'Bring snacks next time.', category: CLOCK, points: 50, since: S, ...goal('turns.2h', 25) },
  { id: 'watching-paint-dry', icon: '🎨', name: 'Watching Paint Dry', rule: '100 commands that each run over 10 minutes', flavor: 'Riveting.', category: CLOCK, points: 10, since: S, ...goal('shell.slow', 100) },
  { id: 'friday-deploy', icon: '🎰', name: 'Friday Deploy', rule: 'Push on a Friday after 4 p.m.', flavor: 'Bold. Very bold.', category: CLOCK, points: 25, secret: true, since: S, ...goal('pushes.friday', 1) },
  { id: 'cinderella', icon: '👠', name: 'Cinderella', rule: 'Send a prompt at exactly midnight', flavor: 'Your code turns back into a pumpkin.', category: CLOCK, points: 10, secret: true, since: S, ...goal('prompts.midnight', 1) },
  { id: '1337', icon: '😎', name: '1337', rule: 'Send a prompt at 13:37', flavor: 'Elite timing.', category: CLOCK, points: 10, secret: true, since: S, ...goal('prompts.1337', 1) },
  { id: 'not-found', icon: '🤷', name: 'Not Found', rule: 'Commit at 4:04', flavor: 'Achievement not found. Just kidding.', category: CLOCK, points: 10, secret: true, since: S, ...goal('commits.404', 1) },
  { id: 'pi-day', icon: '🥧', name: 'Pi Day', rule: 'Use Claude Code on March 14', flavor: '3.14159 reasons to celebrate.', category: CLOCK, points: 10, secret: true, since: S, ...goal('days.pi', 1) },
  { id: 'day-256', icon: '💾', name: 'Day 256', rule: 'Use Claude Code on the 256th day of the year', flavor: "0xFF + 1. Happy Programmer's Day.", category: CLOCK, points: 10, secret: true, since: S, ...goal('days.256', 1) },
  { id: 'new-year-new-bugs', icon: '🎆', name: 'New Year, New Bugs', rule: 'Send a prompt on January 1', flavor: 'Resolution: fewer bugs. Day one: bugs.', category: CLOCK, points: 10, secret: true, since: S, ...goal('days.newyear', 1) },
  { id: 'ho-ho-hotfix', icon: '🎅', name: 'Ho Ho Hotfix', rule: 'Commit on December 25', flavor: 'Even Santa has an on-call rotation.', category: CLOCK, points: 10, secret: true, since: S, ...goal('commits.christmas', 1) },
  { id: 'haunted-codebase', icon: '🎃', name: 'Haunted Codebase', rule: 'Use Claude Code on October 31', flavor: 'Something is lurking in the legacy folder.', category: CLOCK, points: 10, secret: true, since: S, ...goal('days.halloween', 1) },
  { id: 'black-cat-commit', icon: '🐈', name: 'Black Cat Commit', rule: 'Commit on a Friday the 13th', flavor: 'What could possibly go wrong?', category: CLOCK, points: 10, secret: true, since: S, ...goal('commits.friday13', 1) },
  { id: 'leap-of-faith', icon: '🐸', name: 'Leap of Faith', rule: 'Use Claude Code on February 29', flavor: 'See you in four years.', category: CLOCK, points: 25, secret: true, since: S, ...goal('days.leap', 1) },

  { id: 'hello-terminal', icon: '🐚', name: 'Hello, Terminal', rule: 'Claude runs its first shell command', flavor: 'Into the shell we go.', category: SHELL, points: 10, since: S, ...goal('shell', 1) },
  { id: 'terminal-velocity', icon: '🚀', name: 'Terminal Velocity', rule: '10,000 shell commands', flavor: 'Picking up speed.', category: SHELL, points: 25, since: S, ...goal('shell', 10_000) },
  { id: 'shell-yeah', icon: '🤘', name: 'Shell Yeah', rule: '50,000 shell commands', flavor: 'The terminal is home now.', category: SHELL, points: 100, since: S, ...goal('shell', 50_000) },
  { id: 'status-anxiety', icon: '😰', name: 'Status Anxiety', rule: 'Run `git status` 2,500 times', flavor: 'Still clean. Still clean. Still clean.', category: SHELL, points: 25, since: S, ...goal('git.status', 2_500) },
  { id: 'are-we-there-yet', icon: '🚗', name: 'Are We There Yet?', rule: 'List a directory 5,000 times', flavor: 'Same files as last time.', category: SHELL, points: 25, since: S, ...goal('shell.ls', 5_000) },
  { id: 'heavier-than-a-black-hole', icon: '🐘', name: 'Heavier Than a Black Hole', rule: '100 JavaScript package installs', flavor: 'node_modules has its own gravity now.', category: SHELL, points: 25, since: S, ...goal('shell.npm', 100) },
  { id: 'pip-pip-hooray', icon: '💂', name: 'Pip Pip Hooray', rule: '50 Python package installs', flavor: 'Cheerio, dependencies.', category: SHELL, points: 25, since: S, ...goal('shell.pip', 50) },
  { id: 'it-works-in-my-container', icon: '🐳', name: 'It Works in My Container', rule: '1,000 docker commands', flavor: 'Then ship the whole machine.', category: SHELL, points: 25, since: S, ...goal('shell.docker', 1_000) },
  { id: 'curl-up', icon: '🦔', name: 'Curl Up', rule: '1,000 curl or wget calls', flavor: 'Cozy little requests.', category: SHELL, points: 25, since: S, ...goal('shell.curl', 1_000) },
  { id: 'make-believe', icon: '🦄', name: 'Make Believe', rule: 'Run `make` 250 times', flavor: 'Still undefeated since 1976.', category: SHELL, points: 10, since: S, ...goal('shell.make', 250) },
  { id: 'red-to-green', icon: '🚦', name: 'Red to Green', rule: 'Tests fail, then pass, in the same session, 10 times', flavor: 'The most satisfying color change.', category: SHELL, points: 25, since: S, ...goal('tests.fixed', 10) },
  { id: 'green-thumb', icon: '🌻', name: 'Green Thumb', rule: '500 passing test runs', flavor: 'Your tests are thriving.', category: SHELL, points: 50, since: S, ...goal('tests.passed', 500) },
  { id: 'multitasker', icon: '🤹', name: 'Multitasker', rule: 'Run 500 commands in the background', flavor: 'Juggling, but with processes.', category: SHELL, points: 25, since: S, ...goal('shell.background', 500) },
  { id: 'works-on-my-machine', icon: '💻', name: 'Works on My Machine', rule: 'A failed command passes on retry, with nothing changed', flavor: 'Flaky? Never heard of it.', category: SHELL, points: 25, secret: true, since: S, ...goal('shell.flaky', 1) },
  { id: 'definition-of-insanity', icon: '🤪', name: 'Definition of Insanity', rule: 'The same command fails 3 times in a row', flavor: "Fourth time's the charm.", category: SHELL, points: 10, secret: true, since: S, ...goal('shell.stubborn', 1) },
  { id: 'living-dangerously', icon: '💣', name: 'Living Dangerously', rule: 'Claude runs `rm -rf`', flavor: 'It was just node_modules. Right? RIGHT?', category: SHELL, points: 10, secret: true, since: S, ...goal('shell.rmrf', 1) },
  { id: 'how-do-i-exit-vim', icon: '🚪', name: 'How Do I Exit Vim?', rule: 'Claude tries to open vim, nano or emacs', flavor: 'Nobody knows. Nobody has ever known.', category: SHELL, points: 10, secret: true, since: S, ...goal('shell.vim', 1) },

  { id: 'committed-relationship', icon: '💑', name: 'Committed Relationship', rule: '100 commits', flavor: "It's getting serious.", category: GIT, points: 10, since: S, ...goal('git.commits', 100) },
  { id: 'serial-committer', icon: '🥣', name: 'Serial Committer', rule: '500 commits', flavor: 'Small steps. Many, many small steps.', category: GIT, points: 25, since: S, ...goal('git.commits', 500) },
  { id: 'git-gud', icon: '🎮', name: 'Git Gud', rule: '2,500 commits', flavor: 'You did. You got gud.', category: GIT, points: 100, since: S, ...goal('git.commits', 2_500) },
  { id: 'the-historian', icon: '📜', name: 'The Historian', rule: '10,000 commits', flavor: 'Your git log needs its own library.', category: GIT, points: 100, since: S, ...goal('git.commits', 10_000) },
  { id: 'shipping-department', icon: '📦', name: 'Shipping Department', rule: '500 pushes', flavor: 'Another one out the door.', category: GIT, points: 25, since: S, ...goal('git.pushes', 500) },
  { id: 'fleet-admiral', icon: '⚓', name: 'Fleet Admiral', rule: '2,500 pushes', flavor: 'The fleet sails at dawn.', category: GIT, points: 100, since: S, ...goal('git.pushes', 2_500) },
  { id: 'day-zero', icon: '🥚', name: 'Day Zero', rule: 'Start a new repository with `git init`', flavor: 'Every great project starts empty.', category: GIT, points: 10, since: S, ...goal('git.inits', 1) },
  { id: 'branching-out', icon: '🌳', name: 'Branching Out', rule: 'Create 50 branches', flavor: 'Trying new things. Good for you.', category: GIT, points: 25, since: S, ...goal('git.branches', 50) },
  { id: 'rewriting-history', icon: '🏺', name: 'Rewriting History', rule: 'Rebase 10 times', flavor: 'The past is just a draft.', category: GIT, points: 25, since: S, ...goal('git.rebases', 10) },
  { id: 'peacemaker', icon: '🤝', name: 'Peacemaker', rule: 'Resolve 10 merge conflicts', flavor: '<<<<<<< no more.', category: GIT, points: 25, since: S, ...goal('git.conflicts', 10) },
  { id: 'squirrel-mode', icon: '🌰', name: 'Squirrel Mode', rule: '`git stash` 25 times', flavor: 'Saving some for winter.', category: GIT, points: 10, since: S, ...goal('git.stashes', 25) },
  { id: 'undo-undo-undo', icon: '⏪', name: 'Undo, Undo, Undo', rule: '25 reverts or resets', flavor: 'Ctrl+Z, but for grown-ups.', category: GIT, points: 25, since: S, ...goal('git.undos', 25) },
  { id: 'who-wrote-this', icon: '👉', name: 'Who Wrote This?!', rule: '`git blame` 10 times', flavor: "(It was you. It's always you.)", category: GIT, points: 10, since: S, ...goal('git.blames', 10) },
  { id: 'cherry-picker', icon: '🍒', name: 'Cherry Picker', rule: 'Cherry-pick 5 commits', flavor: 'Only the ripest commits.', category: GIT, points: 10, since: S, ...goal('git.picks', 5) },
  { id: 'tag-youre-it', icon: '📛', name: "Tag, You're It", rule: 'Create a release tag', flavor: 'Version one-point-oh-no.', category: GIT, points: 10, since: S, ...goal('git.tags', 1) },
  { id: 'please-review', icon: '👀', name: 'Please Review', rule: 'Open your first pull request', flavor: 'Be gentle.', category: GIT, points: 10, since: S, ...goal('git.prs', 1) },
  { id: 'its-merged', icon: '🎊', name: "It's Merged!", rule: 'Merge 100 pull requests', flavor: 'Ship it, for real this time.', category: GIT, points: 25, since: S, ...goal('git.merges', 100) },
  { id: 'pr-machine', icon: '🦖', name: 'PR Machine', rule: 'Open 250 pull requests', flavor: 'Reviewers fear you.', category: GIT, points: 50, since: S, ...goal('git.prs', 250) },
  { id: 'multiverse', icon: '🌀', name: 'Multiverse', rule: 'Work in 25 git worktrees', flavor: 'In another timeline, this one passed CI.', category: GIT, points: 25, since: S, ...goal('set:worktrees', 25) },
  { id: 'second-thoughts', icon: '💭', name: 'Second Thoughts', rule: 'Amend 25 commits', flavor: 'Nobody saw that typo. Nobody.', category: GIT, points: 10, secret: true, since: S, ...goal('git.amends', 25) },
  { id: 'force-of-habit', icon: '💪', name: 'Force of Habit', rule: 'Force-push 10 times', flavor: 'Your teammates have entered the chat.', category: GIT, points: 10, secret: true, since: S, ...goal('git.forced', 10) },

  { id: 'wordsmith', icon: '🔨', name: 'Wordsmith', rule: 'Claude makes 1,000 edits', flavor: 'Every word counts.', category: HANDS, points: 10, since: S, ...goal('edits', 1_000) },
  { id: 'code-sculptor', icon: '🗿', name: 'Code Sculptor', rule: '5,000 edits', flavor: 'Chipping away at the marble.', category: HANDS, points: 25, since: S, ...goal('edits', 5_000) },
  { id: 'keyboard-not-required', icon: '🎹', name: 'Keyboard Not Required', rule: '25,000 edits', flavor: 'Your keyboard misses you.', category: HANDS, points: 100, since: S, ...goal('edits', 25_000) },
  { id: 'polyglot', icon: '🦜', name: 'Polyglot', rule: 'Edit files in 10 languages', flavor: 'Hola, bonjour, console.log.', category: HANDS, points: 25, since: S, ...goal('set:languages', 10) },
  { id: 'fluent-in-everything', icon: '🌍', name: 'Fluent in Everything', rule: 'Edit files in 20 languages', flavor: 'Show-off.', category: HANDS, points: 50, since: S, ...goal('set:languages', 20) },
  { id: 'bookworm', icon: '🐛', name: 'Bookworm', rule: 'Claude reads 5,000 files', flavor: 'Claude has now read more of your code than you have.', category: HANDS, points: 25, since: S, ...goal('reads', 5_000) },
  { id: 'librarian', icon: '📚', name: 'Librarian', rule: 'Claude reads 25,000 files', flavor: 'Shh. Indexing.', category: HANDS, points: 100, since: S, ...goal('reads', 25_000) },
  { id: 'grep-expectations', icon: '🔎', name: 'Grep Expectations', rule: '10,000 searches', flavor: 'Searching for meaning. And semicolons.', category: HANDS, points: 25, since: S, ...goal('searches', 10_000) },
  { id: 'now-you-have-two-problems', icon: '🧶', name: 'Now You Have Two Problems', rule: 'Search with a regex longer than 500 characters', flavor: "It works. Don't touch it.", category: HANDS, points: 25, secret: true, since: S, ...goal('searches.regex', 1) },
  { id: 'pixel-pusher', icon: '💅', name: 'Pixel Pusher', rule: '250 CSS edits', flavor: 'One pixel left. No, right.', category: HANDS, points: 10, since: S, ...goal('edits.css', 250) },
  { id: 'indentation-matters', icon: '📏', name: 'Indentation Matters', rule: '100 YAML edits', flavor: 'Two spaces. Never three. Never tabs.', category: HANDS, points: 10, since: S, ...goal('edits.yaml', 100) },
  { id: 'read-me-please', icon: '📰', name: 'Read Me, Please', rule: 'Edit a README 50 times', flavor: 'Someone, someday, might read it.', category: HANDS, points: 10, since: S, ...goal('edits.readme', 50) },
  { id: 'dotfile-enthusiast', icon: '🔧', name: 'Dotfile Enthusiast', rule: 'Edit 10 different dotfiles', flavor: 'Your config is a lifestyle.', category: HANDS, points: 10, since: S, ...goal('set:dotfiles', 10) },
  { id: 'test-pilot', icon: '🛫', name: 'Test Pilot', rule: 'Claude creates 10 test files', flavor: 'Taking off, carefully.', category: HANDS, points: 10, since: S, ...goal('files.tests', 10) },
  { id: 'test-driven', icon: '🧪', name: 'Test Driven', rule: 'Claude creates 100 test files', flavor: 'Red, green, refactor, repeat.', category: HANDS, points: 50, since: S, ...goal('files.tests', 100) },
  { id: 'lab-coat', icon: '🥼', name: 'Lab Coat', rule: '25 edits in Jupyter notebooks', flavor: 'Cell 47 depends on cell 12. Good luck.', category: HANDS, points: 10, since: S, ...goal('edits.notebook', 25) },
  { id: 'typo-hunter', icon: '🏹', name: 'Typo Hunter', rule: '25 edits that change a single character', flavor: 'One. Single. Character.', category: HANDS, points: 10, since: S, ...goal('edits.typo', 25) },
  { id: 'just-one-more-tweak', icon: '🔩', name: 'Just One More Tweak', rule: 'Edit the same file 50 times in one session', flavor: "It's almost perfect. Almost.", category: HANDS, points: 25, since: S, ...goal('files.tweaked', 1) },
  { id: 'here-be-dragons', icon: '🐉', name: 'Here Be Dragons', rule: 'Edit a file over 5,000 lines long', flavor: 'Nobody has opened this since 2014.', category: HANDS, points: 25, since: S, ...goal('edits.huge', 1) },
  { id: 'war-and-peace', icon: '🧻', name: 'War and Peace', rule: 'Claude writes a 1,000+ line file in one go', flavor: 'Did we need all of it? Probably not.', category: HANDS, points: 25, since: S, ...goal('files.long', 1) },
  { id: 'the-best-code-is-no-code', icon: '🧘', name: 'The Best Code Is No Code', rule: 'Delete more lines than you add in a session (1,000+ deleted)', flavor: 'Deletion is a feature.', category: HANDS, points: 25, since: S, ...goal('sessions.trimmed', 1) },
  { id: 'trust-but-verify', icon: '🔬', name: 'Trust, But Verify', rule: "Adjust 10 of Claude's proposed edits before accepting them", flavor: 'Close. Let me just...', category: HANDS, points: 10, since: S, ...goal('edits.adjusted', 10) },
  { id: 'hello-world', icon: '🌎', name: 'Hello, World!', rule: 'Claude writes a Hello World program', flavor: 'Every legend starts here.', category: HANDS, points: 10, secret: true, since: S, ...goal('files.hello', 1) },
  { id: 'future-mes-problem', icon: '🔮', name: "Future Me's Problem", rule: 'Claude writes a TODO comment', flavor: 'Future you will love this.', category: HANDS, points: 10, secret: true, since: S, ...goal('edits.todos', 1) },
  { id: 'procrastination-pro', icon: '🐌', name: 'Procrastination Pro', rule: 'Claude writes 100 TODO comments', flavor: 'Tomorrow. Definitely tomorrow.', category: HANDS, points: 25, secret: true, since: S, ...goal('edits.todos', 100) },
  { id: 'console-log-here', icon: '📍', name: 'console.log("HERE")', rule: 'Claude adds 500 debug print statements', flavor: 'The debugger is right there. Just saying.', category: HANDS, points: 10, secret: true, since: S, ...goal('edits.prints', 500) },
  { id: 'junk-drawer', icon: '🧦', name: 'Junk Drawer', rule: 'Edit a file named utils, helpers or misc', flavor: 'Everything ends up here eventually.', category: HANDS, points: 10, secret: true, since: S, ...goal('edits.junk', 1) },
  { id: 'do-not-touch', icon: '⛔', name: 'Do Not Touch', rule: 'Claude edits a lockfile by hand', flavor: 'It said do not touch.', category: HANDS, points: 10, secret: true, since: S, ...goal('edits.lockfile', 1) },
  { id: 'rule-breaker', icon: '🙈', name: 'Rule Breaker', rule: 'Claude silences a linter or type checker 10 times', flavor: 'The linter will remember this.', category: HANDS, points: 10, secret: true, since: S, ...goal('edits.silenced', 10) },
  { id: 'any-key', icon: '🔑', name: 'Any Key', rule: 'Claude writes the TypeScript type `any` 50 times', flavor: 'TypeScript, but make it JavaScript.', category: HANDS, points: 25, secret: true, since: S, ...goal('edits.any', 50) },

  { id: 'delegation-101', icon: '💼', name: 'Delegation 101', rule: 'Claude starts its first subagent', flavor: "Look who's a manager now.", category: AGENTS, points: 10, since: S, ...goal('agents', 1) },
  { id: 'delegator', icon: '🐙', name: 'Delegator', rule: '10 subagents in one turn', flavor: 'Many hands make light work.', category: AGENTS, points: 25, since: S, ...goal('turns.delegated', 1) },
  { id: 'middle-management', icon: '👔', name: 'Middle Management', rule: '500 subagents', flavor: 'You now attend meetings about meetings.', category: AGENTS, points: 50, since: S, ...goal('agents', 500) },
  { id: 'org-chart', icon: '📊', name: 'Org Chart', rule: '5,000 subagents', flavor: 'HR would like a word.', category: AGENTS, points: 100, since: S, ...goal('agents', 5_000) },
  { id: 'swarm-intelligence', icon: '🐝', name: 'Swarm Intelligence', rule: '10 subagents running at once', flavor: 'The hive mind approves.', category: AGENTS, points: 50, secret: true, since: S, ...goal('agents.swarm', 1) },
  { id: 'agents-all-the-way-down', icon: '🐢', name: 'Agents All the Way Down', rule: 'A subagent starts its own subagent', flavor: "Who's managing whom?", category: AGENTS, points: 25, secret: true, since: S, ...goal('agents.nested', 1) },
  { id: 'cartographer', icon: '🧭', name: 'Cartographer', rule: '50 Explore subagents', flavor: 'Here be no dragons. Probably.', category: AGENTS, points: 10, since: S, ...goal('agents.explore', 50) },
  { id: 'background-check', icon: '👮', name: 'Background Check', rule: '250 subagents in the background', flavor: 'Clean record.', category: AGENTS, points: 25, since: S, ...goal('agents.background', 250) },
  { id: 'team-player', icon: '⚽', name: 'Team Player', rule: 'Claude messages other agents 100 times', flavor: 'Communication is key.', category: AGENTS, points: 25, since: S, ...goal('agents.messages', 100) },

  { id: 'architect', icon: '📐', name: 'Architect', rule: 'Approve a plan in plan mode', flavor: 'Measure twice, code once.', category: PLAN, points: 10, since: S, ...goal('plans.approved', 1) },
  { id: 'measure-twice', icon: '🧐', name: 'Measure Twice', rule: 'Approve 25 plans', flavor: 'Cut once. Ship once.', category: PLAN, points: 25, since: S, ...goal('plans.approved', 25) },
  { id: 'back-to-the-drawing-board', icon: '📝', name: 'Back to the Drawing Board', rule: 'Send 10 plans back for changes', flavor: 'The second draft is always better.', category: PLAN, points: 25, since: S, ...goal('plans.rejected', 10) },
  { id: 'listmaker', icon: '📋', name: 'Listmaker', rule: 'Claude makes a task list with 10+ items', flavor: 'Step 11: celebrate.', category: PLAN, points: 10, since: S, ...goal('lists.long', 1) },
  { id: 'inbox-zero', icon: '📭', name: 'Inbox Zero', rule: 'Finish every task on a 10+ item list', flavor: 'Nothing left. Suspicious.', category: PLAN, points: 25, since: S, ...goal('lists.done', 1) },
  { id: 'twenty-questions', icon: '❓', name: 'Twenty Questions', rule: 'Answer 20 questions Claude asked you', flavor: 'Is it bigger than a breadbox?', category: PLAN, points: 10, since: S, ...goal('questions', 20) },

  { id: 'search-party', icon: '🔦', name: 'Search Party', rule: '500 web searches', flavor: 'Everyone, fan out!', category: PLUG, points: 25, since: S, ...goal('web.searches', 500) },
  { id: 'fetch', icon: '🐕', name: 'Fetch!', rule: 'Fetch 500 web pages', flavor: "Good fetcher. Who's a good fetcher?", category: PLUG, points: 25, since: S, ...goal('web.fetches', 500) },
  { id: 'plugged-in', icon: '🔌', name: 'Plugged In', rule: 'Claude calls its first MCP tool', flavor: "Now we're connected.", category: PLUG, points: 10, since: S, ...goal('mcp', 1) },
  { id: 'well-connected', icon: '🔗', name: 'Well Connected', rule: 'Use tools from 10 different MCP servers', flavor: 'You know a guy for everything.', category: PLUG, points: 25, since: S, ...goal('set:servers', 10) },
  { id: 'switchboard-operator', icon: '📞', name: 'Switchboard Operator', rule: '10,000 MCP tool calls', flavor: 'Please hold.', category: PLUG, points: 50, since: S, ...goal('mcp', 10_000) },
  { id: 'skill-issue', icon: '🎓', name: 'Skill Issue', rule: 'Use 15 different skills', flavor: 'Not anymore.', category: PLUG, points: 25, since: S, ...goal('set:skills', 15) },
  { id: 'skill-tree', icon: '🌲', name: 'Skill Tree', rule: 'Use 50 different skills', flavor: 'Respec available at level 30.', category: PLUG, points: 50, since: S, ...goal('set:skills', 50) },
  { id: 'fully-modded', icon: '🧩', name: 'Fully Modded', rule: 'Have 10 plugins enabled', flavor: 'Vanilla is overrated.', category: PLUG, points: 10, since: S, ...goal('plugins.ten', 1) },
  { id: 'power-user', icon: '🔋', name: 'Power User', rule: 'Run 500 slash commands', flavor: 'Slash, slash, slash.', category: PLUG, points: 25, since: S, ...goal('commands', 500) },
  { id: 'everywhere-at-once', icon: '📡', name: 'Everywhere at Once', rule: 'Use Claude Code on 3 surfaces (terminal, desktop app, IDE, phone)', flavor: 'Pick a window. Any window.', category: PLUG, points: 25, since: S, ...goal('set:surfaces', 3) },
  { id: 'couch-commit', icon: '📱', name: 'Couch Commit', rule: 'Commit while working from your phone', flavor: 'Productivity, horizontally.', category: PLUG, points: 25, secret: true, since: S, ...goal('commits.phone', 1) },

  { id: 'poetry-collection', icon: '🌸', name: 'Poetry Collection', rule: 'Get 100 answers each from Haiku, Sonnet and Opus', flavor: 'Three poems, one codebase.', category: MODEL, points: 25, since: S, ...goal('answers.least', 100), on: FAMILIES.map(x => `answers.${x}`) },
  { id: 'model-citizen', icon: '👗', name: 'Model Citizen', rule: 'Switch models 25 times', flavor: 'Shopping around, are we?', category: MODEL, points: 10, since: S, ...goal('models.switched', 25) },
  { id: 'trust-fall', icon: '🤗', name: 'Trust Fall', rule: '25,000 tool calls in auto mode', flavor: 'Claude caught you. This time.', category: MODEL, points: 25, since: S, ...goal('tools.auto', 25_000) },
  { id: 'trust-issues', icon: '🙅', name: 'Trust Issues', rule: 'Deny 25 permission requests', flavor: 'Not on my watch.', category: MODEL, points: 10, since: S, ...goal('tools.refused', 25) },
  { id: 'speed-demon', icon: '😈', name: 'Speed Demon', rule: 'Get 25 full answers in under 3 seconds each', flavor: 'Zoom.', category: MODEL, points: 25, since: S, ...goal('turns.fast', 25) },
  { id: 'try-hard', icon: '😤', name: 'Try Hard', rule: '250 turns at max effort', flavor: "It's not overkill if it works.", category: MODEL, points: 10, secret: true, since: S, ...goal('turns.max', 250) },

  { id: 'abort-abort', icon: '🚨', name: 'Abort! Abort!', rule: 'Interrupt Claude 50 times', flavor: 'Wait wait wait wait.', category: OOPS, points: 10, since: S, ...goal('interrupts', 50) },
  { id: 'backseat-driver', icon: '🚕', name: 'Backseat Driver', rule: 'Interrupt Claude 250 times', flavor: 'Let it cook.', category: OOPS, points: 25, since: S, ...goal('interrupts', 250) },
  { id: 'let-it-cook', icon: '🍳', name: 'Let It Cook', rule: 'A turn of 250+ tool calls that you never interrupt', flavor: "Chef's kiss.", category: OOPS, points: 25, since: S, ...goal('turns.cooked', 1) },
  { id: 'learning-experience', icon: '🎒', name: 'Learning Experience', rule: '2,500 failed tool calls', flavor: 'Failure is just success in beta.', category: OOPS, points: 25, since: S, ...goal('tools.failed', 2_500) },
  { id: 'youre-absolutely-right', icon: '💯', name: "You're Absolutely Right!", rule: 'Claude tells you so 10 times', flavor: 'Agreeable to a fault.', category: OOPS, points: 10, since: S, ...goal('answers.right', 10) },
  { id: 'absolutely-positively-right', icon: '👏', name: 'Absolutely, Positively Right', rule: 'Claude tells you so 100 times', flavor: 'Okay, now you might actually be right.', category: OOPS, points: 25, secret: true, since: S, ...goal('answers.right', 100) },
  { id: 'plan-b', icon: '🔀', name: 'Plan B', rule: "Claude says it'll try a different approach, 25 times", flavor: 'Plans C through Z are on standby.', category: OOPS, points: 10, since: S, ...goal('answers.planb', 25) },
  { id: 'sorry-my-bad', icon: '💐', name: 'Sorry, My Bad', rule: 'Claude apologizes 50 times', flavor: 'Apology accepted. Again.', category: OOPS, points: 25, since: S, ...goal('answers.sorry', 50) },
  { id: 'rage-quit', icon: '😡', name: 'Rage Quit', rule: 'Run `/clear` within 10 seconds of interrupting Claude', flavor: "We've all been there.", category: OOPS, points: 10, secret: true, since: S, ...goal('clears.rage', 1) },
  { id: 'deja-vu', icon: '🔁', name: 'Déjà Vu', rule: 'Claude reads the same file 25 times in one session', flavor: "Didn't we just read this?", category: OOPS, points: 10, secret: true, since: S, ...goal('files.reread', 1) },
  { id: 'technical-difficulties', icon: '📺', name: 'Technical Difficulties', rule: 'A turn ends with an API error', flavor: 'Have some water. Try again.', category: OOPS, points: 10, secret: true, since: S, ...goal('turns.failed', 1) },

  { id: 'shiny-things', icon: '✨', name: 'Shiny Things', rule: 'Unlock 25 achievements', flavor: 'Ooh, shiny.', category: SHELF, points: 10, since: S, ...goal('unlocked', 25) },
  { id: 'collector', icon: '🦋', name: 'Collector', rule: 'Unlock 25% of the achievements', flavor: 'The shelf is filling up.', category: SHELF, points: 25, since: S, ...share(0.25) },
  { id: 'halfway-there', icon: '🗻', name: 'Halfway There', rule: 'Unlock 50% of the achievements', flavor: "It's all downhill from here. Wait, no.", category: SHELF, points: 50, since: S, ...share(0.5) },
  { id: 'achievement-hunter', icon: '🎯', name: 'Achievement Hunter', rule: 'Unlock 75% of the achievements', flavor: "You've done this before.", category: SHELF, points: 100, since: S, ...share(0.75) },
  { id: 'completionist', icon: '👑', name: 'Completionist', rule: 'Unlock every non-secret achievement', flavor: 'Now go outside.', category: SHELF, points: 100, since: S, ...share(1) },
  { id: 'hat-trick', icon: '🎩', name: 'Hat Trick', rule: 'Unlock 3 achievements in one turn', flavor: "Now you're showing off.", category: SHELF, points: 25, since: S, on: ['unlocked'], check: v => v.turnUnlocks >= 3 },
  { id: 'secret-agent', icon: '🍸', name: 'Secret Agent', rule: 'Unlock 10 secret achievements', flavor: 'Nobody told you about these.', category: SHELF, points: 50, since: S, ...goal('unlocked.secret', 10), on: ['unlocked'] },
  { id: 'high-score', icon: '👾', name: 'High Score', rule: 'Earn 1,000 points', flavor: 'Insert coin to continue.', category: SHELF, points: 25, since: S, ...goal('points', 1_000), on: ['unlocked'] },
  { id: 'humble-brag', icon: '😏', name: 'Humble Brag', rule: 'Share your trophy card', flavor: 'Not that anyone asked.', category: SHELF, points: 10, since: S, ...goal('shares', 1) },
  { id: 'spoiler-alert', icon: '🙊', name: 'Spoiler Alert', rule: 'Turn on secret spoilers', flavor: "You couldn't wait, could you?", category: SHELF, points: 10, secret: true, since: S, ...goal('spoilers', 1) },
]

const OPEN = CATALOG.filter(a => !a.secret).length

export const BY_ID = new Map(CATALOG.map(a => [a.id, a]))

/** Achievements by the stat that can unlock them, so an event checks only its own. */
export const BY_STAT = new Map<string, Achievement[]>()
for (const a of CATALOG) {
  for (const key of a.on ?? [a.goal!.stat]) {
    BY_STAT.set(key, [...(BY_STAT.get(key) ?? []), a])
  }
}

// Absolute thresholds, set now for the whole ladder; Legend then counts up by 1,000.
const RANKS: readonly (readonly [string, number])[] = [
  ['Bronze', 0], ['Silver', 250], ['Gold', 750], ['Platinum', 1500],
  ['Diamond', 2500], ['Master', 4000], ['Grandmaster', 6000], ['Legend', 9000],
]
const LEGEND = 9000

export type Rank = { name: string; at: number; next: { name: string; at: number } }

export function rank(points: number): Rank {
  if (points >= LEGEND) {
    const level = Math.floor((points - LEGEND) / 1000) + 1
    const name = (n: number) => (n === 1 ? 'Legend' : `Legend ${n}`)
    return { name: name(level), at: LEGEND + (level - 1) * 1000, next: { name: name(level + 1), at: LEGEND + level * 1000 } }
  }
  let i = 0
  while (points >= RANKS[i + 1]![1]) i++
  const [name, at] = RANKS[i]!
  const [nextName, nextAt] = RANKS[i + 1]!
  return { name, at, next: { name: nextName, at: nextAt } }
}

export function points(unlocked: Readonly<Record<string, number>>): number {
  let sum = 0
  for (const id in unlocked) sum += BY_ID.get(id)?.points ?? 0
  return sum
}
