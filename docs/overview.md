# Overview tab

What the session is doing, at a glance, in one column. Every section opens with the same small capitalised heading,
with an arrow only where it folds.

![The Overview tab: a commit to confirm, what Claude is doing now, changed files, checks and an agent, This week with a tip, the codebase guide and the steps](images/overview.png)

*A preview drawn from the desktop pane; the app's own spacing differs slightly.*

## From top to bottom

A simpler Overview: since 0.8 it opens on **Now** (one sentence, then changed files, checks, agents and the pull request), then **This week**
(see [below](#this-week-and-ask-claude)), the codebase guide, **Steps** (a plain checklist, the current one in bold, once a task has
started), **Approach** (the last three decisions as sentences) and **Ask Claude**. Everything described below sits behind **More**, folded by default.

- **Ticket**, under the first sentence, once you tick one in the [Tickets tab](tickets.md): the ticket being worked
  on (and how many more), linking to that tab.
- **Needs you**: the attention card, for a question Claude is waiting on or a commit Cockpit proposes (Commit, Skip).
- **Autopilot**, once one has started and until you clear it (×): its cycle, the milestones ticked, what the judges said is missing, the spend and the time, with ■ Stop and ▶ Resume.
  See [Autopilot](autopilot.md).
- **The current flow**: a progress ring, the task, the goal while one stands (`/goal`), the cost and, once a turn ends, how long it took (while it runs, the
  header's badge counts it), then the
  step chips with the flow they follow; pressing the flow's name opens the flow picker. See [Flows](flows.md).
- **Checks**, red while something fails: the current flow's last failed or refused tool call, and the testers'
  latest count with the first failing case.
- **Agents**, as a neural view: the task in the middle; above it every agent at work on it, Claude's and Cockpit's,
  joined by a line a signal runs along while it works, its ring filling with its own task list; below it, faint, the
  runs remembered from similar earlier tasks, each joined to the agent of its kind at work now; a tester joined to the
  agent whose work it tests. Hovering a node says what it is doing or found. In a terminal each agent is a tracker
  (a bar, done of all, the task it is on) and each memory a line. Its heading counts what finished this flow and
  what is remembered, with **Open Agents ›**. See [Agents](agents.md).
- **Changed files**: the first five, each with its kind beside it and its +/−, and Open Git.
- **Earlier flows**: the three newest (pressing one opens its details), the session's total on the heading. A flow's
  details offer **↶ Undo this turn**, which asks first (Undo / Keep), then puts back the files that turn changed,
  whatever changed them: Edit and Write, a shell command, a script, a subagent. See [Undoing a turn](#undoing-a-turn).
- **Context**: the percentage used, the bar, **Compact** (keeps a summary, as `/compact`) and **Clear** (starts the
  conversation afresh, as `/clear`, after you confirm); the tokens by kind are folded.
- **Decisions**: one line each, the question and what came of it; the judges' mode and rules are folded. See
  [Judges](judges.md).
- **Earlier sessions**, folded: the last flows of earlier sessions, read from `.cockpit/history.json`.

## This week and Ask Claude

**This week** is what your last 7 days of work with Claude in this repository say, read from the finished tasks in
`.cockpit/history.json` and this session's; tasks a plugin or a notification sent are left out. It sits right under
what Claude is doing now, and shows only when it has a tip, since a count alone asks nothing of you. Under its heading,
the week in one line (`7 tasks with Claude · 1h 29m · +245 −69`) that wraps on a narrow pane, never cut; then at most
two tips (one under 40 columns), each with the number behind it and what to do:

- **untested changes**: Cockpit saw no passing test run, and no test run at all, after half or more of at least three
  changes (`Cockpit saw no passing test run after 3 of the last 4 changes`), with **Ask Claude to run the tests ›**
  (one turn: Claude runs the suite on its own and changes nothing) and **Hide** (`/cockpit tips on` brings it back).
  What counts as a change and as a test run is in [How the untested tip reads your work](#how-the-untested-tip-reads-your-work);
- **stopped tasks**: two or more of the last ten were stopped part way, with **Ask Claude what they left ›**; a stop
  followed within 5 minutes by your next task was a rephrase: it is not a stop, and the two asks are one task;
- **many-turn tasks**: two or more tasks needed 3 turns or more; the one that needed most is named, with
  the advice to start the next big ask in plan mode.

Work Claude did after an agent's notice (a task that opens with a lowercase tag such as `<task-notification>`) and
Cockpit's own asks (a skill button, a tip's button) are no tasks of yours, so they are not counted or named. The
notice's work still counts its lines and changes; the notes Cockpit's own asks write are no changes. A task's time is its turns' working time,
not the break between them.

![The Overview between tasks: This week with the untested tip and its button, and the stopped tip with its button](images/week.png)

A tip's button is one press while you are free; while Claude works or something waits on you it is words only, as a
press would start a turn. Steps show once a task has started; before any, the Overview has no five grey dots.

The history is a file you can edit: an entry that is not a task, a number that is not one (or an absurd one), or a
task with line breaks or control characters is skipped, clamped or cleaned, never drawn as `NaN` or broken text. A
file that is not a history at all is kept aside as `history.broken-<time>.json`, and its backup takes its place.

**Ask Claude:** is one line with the [skills](skills.md) that fit the moment: Ship check and Handoff when files are
changed; Status before any task (and Standup once there is work in the history); Standup and Insight after work with
a clean tree. It hides while Claude works or something waits on you. All six (Status, Insight, Standup, Ship check,
Handoff, Wrap up) are the first row under **More**, which takes the quick line's place while open. A press sends Claude a short prompt that names the skill (`Use the cockpit:status skill: where
does my work stand?`) and starts a turn.

## How the untested tip reads your work

- **A change** is a task whose edit tools changed a file a test could cover, in the repository, the main loop's or a
  subagent's. None of these are: docs, pictures and licences (`README.md`, `docs/guide.md`); stylesheets, pages and
  translations (`.css`, `.html`, `locales/`); dot folders (`.cockpit`, `.github`); lock files, snapshots and
  `VERSION`; `node_modules`, `dist`, `vendor` and `third_party` anywhere, and `build`, `target` and `coverage` at the
  top; files outside the repository; refused or failed edits; anything a shell command wrote; Cockpit's own asks.
- **A test run** is decided by what runs, not by the word: a runner (`pytest`, `jest`, `playwright`…), a tool's test
  command (`npm test`, `go test`, `make check`, `./gradlew build`, `mvn install`…), a runner by its path or a test
  script (`./test.sh`). `mkdir tests`, `npm install -D jest`, `jest --watch`, `tox -e lint`, `mvn test -DskipTests`,
  `npm test --if-present` and a heredoc that holds a test command are not.
- **A pass** is a run whose exit is its own: not piped on (`npm test | tail`), not after `||`, not followed by
  `|| true`, not in the background, and not in another folder or tree (`cd ../other`, `npm --prefix /x`,
  `git stash`; `cd` into the repository by its full path is fine). It covers every change before it, this session and the next; a run of part of the suite (`path::name`,
  `-k`, `-t`, `-Dtest=`, `-pl`, a test file, a name right after `jest` or `cargo test`) covers only its own task.
- **A run Cockpit cannot read** (piped on, in the background) passed as far as you know: its changes are left out of
  the count, and named only when the tip shows for others (`; 2 more had tests run piped or in the background`).
- If the button's turn ends with the tip still there, the pane says why until your next prompt: the tests failed,
  Cockpit took the run for part of the suite, its exit was not its own, or no test run was seen. While the current
  task's tests have passed, the tip waits, so it never argues with Checks. Records from before 0.18 are left out.

## Codebase guide

A row near the top asks Claude to explain the project in a document you can then change. **Explain this codebase**
(or `/cockpit explain`) hands Claude one prompt to write `docs/CODEBASE.md` (`CODEBASE.md` at the root when there is
no `docs/` folder): what the project is for, its layout, how data flows through it, the design decisions and approach,
how to build, test and run it, and where to start for common changes. The prompt carries what Cockpit already knows
(the feature map from the codebase memory, the README's first lines, the most changed files) so Claude reads less.
Once the file exists the row shows its path and when it was written, a **Refresh** button (Claude updates it in
place and keeps your edits) and a box, "Ask Claude to change the guide…", whose text goes to Claude as
`Edit docs/CODEBASE.md: <what you typed>`. Open only names the path: the host has no call to open a file.

## Around the prompt and in the chat

- **Above the prompt**: Progress and Context bars; click either to open the Overview.
- **Spinner**: `✻ Editing login.ts … 1:23`. The desktop app keeps its own row and shows Cockpit's words in it.
- **Under the prompt** (terminal only): `[cockpit] ⎇ branch ↑ahead @account +add −del tests $cost mode`.
- **In the chat**: your prompts as `›` rows, Claude's replies with a `●`, and tool activity as cards (file edits,
  searches, judge votes, subagents, commits) that open the pane on the matching tab when clicked. A file card names the
  file by its folder and name; a subagent's card shows its tool calls and time while it runs, then what its tests found
  (`✓ 3/3 passed`, `✗ 1 failed · 2/3`). Each turn ends with a line saying what it came to:
  `✻ Done · ready to commit  ·  3 files +40 −12  ·  tests 3/3  ·  $0.21 … 0:10`.
- **The activity line** says what Claude is doing, and which of the task's steps it is on (`Implement 3/5`).
- **The band** names the agents at work (`⧉ 2 agents`) and the autopilot's cycle and spend, and offers **Compact** once
  the context is 80% full.

## Focus, colours and live figures

- **Focus** is on by default, and your choice is kept across sessions and updates. While it is on, the chat shows
  only your prompts, Claude's replies, the activity line and each turn's closing line; tool cards are hidden (errors
  still show), the band shrinks to one line, and the pane opens only when you ask with `/cockpit`. Switch it with **◉ Focus**
  on the band or `/cockpit focus [on|off]`.
- **Colours**: the **Auto** theme (the default) follows your terminal's background: Black on a dark one, White on a
  light one. Cockpit reads it at the start and every 15 s: `COLORFGBG` where the terminal sets it (iTerm and others),
  else your Mac's appearance right now, which a profile like Terminal's Basic follows. So when macOS switches to dark
  in the evening, the pane and the band switch with the terminal, though Claude Code's own `auto` theme keeps the
  colours it started with (set Claude Code's theme in `/config` to match, if its own text is hard to read). A Terminal
  profile with a fixed background of its own is not read; pick Black or White there. Where neither can be read, Auto
  uses Claude Code's own theme colours with a gold accent. Paper, White, Black, Solarized and Nord can be picked by hand (the theme menu in the
  pane's header, or its mark in a terminal, which steps to the next; or `/cockpit theme <name>`).
- **Live figures**: timers, bars and the context window redraw every second while work runs. While the pane is shown,
  the repository and usage are read again every 15 seconds, so a commit made in a terminal shows up without a turn.
- **Drawing**: where the surface draws SVG (the desktop app, the editor extension, mobile), the ring, the maps and the
  icons are SVG; in a terminal they are drawn with characters.

## Undoing a turn

Before each turn starts (before Claude's first tool call) and after it ends, Cockpit keeps the whole working tree as a
snapshot: a commit under `refs/cockpit/turns/<n>/before` and `after` (`<n>` is the turn's id), built from a temporary index, so your working
tree, your staged changes and your branches are never touched. The newest 50 turns keep theirs.

- **Undo this turn** puts back what that turn changed: files it edited or deleted come back as they were before it,
  files it created are deleted (and folders that leaves empty), a file that became a folder or a folder a file is put
  back. Files the turn did not touch, staged or not, stay as they are.
- It refuses, naming them, when any of the turn's files changed after the turn ended, so later work is never written
  over. Your files just before the undo are kept as `refs/cockpit/turns/<n>/undone`; `git restore
  --source=refs/cockpit/turns/<n>/undone --worktree -- <path>` brings one back.
- Not covered: files your `.gitignore` leaves out (a build folder, `.env`), changes inside submodules, and a
  background agent that finishes after its turn ended (its changes land in the next turn). An undo after the turn was
  committed undoes the files only: the commit stays, and the undo shows as changes to commit.
- Snapshots copy untracked files that are not ignored into git's object store; the refs of older turns are dropped,
  and `git gc` reclaims the space as usual.


[All docs](README.md) · [Project README](../README.md)
