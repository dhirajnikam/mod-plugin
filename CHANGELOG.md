# Changelog

All notable changes to Cockpit are written here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.18.0] - 2026-12-09

### Added
- **This week** on the Overview: at most two tips from your last 7 days of work with Claude, right under what Claude
  is doing now, each with its number and what to do: changes after which Cockpit saw no passing test run (**Ask
  Claude to run the tests ›**; a test run that passes clears it; docs and notes are no changes), tasks stopped part way (**Ask Claude what they left ›**), tasks
  that needed many turns. Shown only when there is a tip, with the week's tasks, time and lines under its heading.
  **Hide** turns a tip off for the repository; `/cockpit tips on` brings it back.
  It counts work recorded from 0.18 on, so expect nothing for the first few tasks after updating.
- **Skills**: six skills ship with the plugin, `cockpit:status`, `cockpit:insight`, `cockpit:standup`,
  `cockpit:ship-check`, `cockpit:handoff` and `cockpit:wrapup`. Each reads Cockpit's history and git and answers in a
  short, fixed shape; none commits or pushes, and `wrapup` asks before it parks any code.
- **Ask Claude** on the Overview: the skills that fit the moment on one line (hidden while Claude works or something
  waits on you), and all six under More, one press each.
- The Overview's Steps show once a task has started, and the now line counts steps only then. The previews in
  `docs/images` are cut to their content.

### Changed
- A shell command counts as running tests only by what it runs: a test runner, a tool's test command (`rspec`,
  `make check`, `mvn verify`, `python manage.py test` and the like) or a test script, in any part of a chain. Naming
  "test" no longer does: `grep test`, `mkdir tests`, `npm install -D jest`, `export NODE_ENV=test`, and `npm ci` is an
  install. Steps, the spinner and the Overview all go by it. A run passed only when its exit is its own: piped on,
  after `||` or in the background, it marks no pass, but its changes are left out of the count, and the tip names them only when it shows for others.

### Fixed
- `.cockpit/history.json` is no longer written over by a session that never read it (its start hook skipped by
  another plugin, or a failed read): every save adds to what the file holds. A read that fails writes nothing; a file that is not a history is kept aside as
  `history.broken-<time>.json` and its backup (`history.bak.json`, written after each save) takes its place, with a
  toast. Before, such a session kept only its own tasks and lost every earlier session's.

## [0.17.0] - 2026-12-02

### Removed
- The product owner role (`/cockpit product`, its scout phase, goals set aside and the Agents tab's role switch): the autopilot is now the task alone.
- Full mode's resume across sessions (the lease and `.cockpit/autopilot.json`): a Full run now ends with its session.
- `/cockpit restructure` and the Activity tab's Structure section (Propose a structure). Claude can still be asked to
  propose a layout in a plain prompt.
- Done notices: the "Tell me when work is done" setting and every notice for a finished turn, agent, pipeline,
  autopilot cycle and CI run. Claude Code's own notifications replace them.
- The daily budget and the spend by day: the "Daily budget ($)" setting and its 80% and 100% warnings, the band's
  "$x of $y today", and the Overview's spend bars and costliest sessions. The session's own cost still shows. Each
  session no longer saves its spend in `.cockpit/history.json`; old stored settings and records are ignored.
- The `agents` count of the model and effort pick, which was recorded and never used.

### Fixed
- The Rules tab no longer writes over a change made since it read the file: every write reads the file again first; a JSON file (settings, `.mcp.json`) gets the one change applied again to the fresh content, and `CLAUDE.md` or a `SKILL.md` that changed is left as it is, with a toast.

## [0.16.2] - 2026-12-01

### Fixed
- Focus (and every other setting) no longer switches itself back: with several Claude Code sessions open, a session
  that changed one setting saved all of them as it had read them at its start, putting back a Focus another session
  had just turned on. A session now saves only what it changed.

## [0.16.1] - 2026-12-01

### Fixed
- A subagent's task list is no longer lost when its first plan call comes just as its row is added: Cockpit now
  holds the plan or applies it in one step.

### Changed
- Under the hood, the hooks module is reorganised into deeper modules: the flow lifecycle, an agent registry, the
  judges' and autopilot's decision policy, one commit decision, and one git runner. Nothing you see changes; see
  [docs/architecture.md](docs/architecture.md) and the decisions in [docs/adr/](docs/adr/).
- Every git call now goes through one runner with a timeout, so none can hang a turn: a git command by the Git tab 10 minutes (a push or pull over a slow link), `git init` 30 seconds (it ran without a limit), finding the repository 10 seconds, the project's file list 60 seconds, and a found repository's branch and changes 30 seconds. The runner never throws; a git that cannot start answers as a failed command.

## [0.16.0] - 2026-12-01

### Added
- **Full mode** (`/cockpit mode full`, opt in): the judges decide everything, a split going to the most votes, and
  an autopilot with a budget or time limit runs fully on its own: no pauses for stalls, it pushes, opens and merges
  its pull request, and a run cut off by a session's end resumes when the next session starts. Deletes, deploys,
  settings and credentials still come to you.

### Changed
- A design pass across the tabs: a filled button is kept for each screen's one next step (Tickets' **Connect** is
  now one), while a picked toggle on the desktop is marked ✓ instead of filled; the Overview's Steps and Approach
  take the small-capitals headings every other section has, with room above Checks; the Rules tab says
  "1 line" and names its figures as tokens.

## [0.15.1] - 2026-11-17

### Added
- The Tickets tab names the account Jira says is signed in ("Signed in as …"), read again with every reading, and
  an empty **Mine** says whose tickets it looked for and points at All open. A sign-in changed under a session used
  to leave an unexplained "No open tickets".

## [0.15.0] - 2026-11-17

### Added
- **▶ Start work** in the Tickets tab, the step after ticking a ticket: it hands the ticket to Claude (as data from
  the tracker, with Cockpit's summary and the work it named) and asks for a short plan before anything is changed.
  The tab also says what a tick does.

### Fixed
- A long ticket title no longer runs into its status: the title sits under the key, wraps, and carries an arrow
  showing that it opens the ticket.

## [0.14.0] - 2026-11-17

### Added
- Opening an epic, a story or any ticket in the Tickets tab writes, by itself and once, **a short summary**, the
  **Work on existing features** (each feature it touches, with what has to change there) and what is **New**. An
  epic or story is read with the tickets under it. `/cockpit ticket <KEY>` gives the same in the chat.
- **‹ Projects** beside the project's name goes back to the project list.

### Changed
- A ticket's summary is written when it is first opened, where it took a press of Explain before: one small model
  call per ticket, kept afterwards.

## [0.13.0] - 2026-11-17

### Added
- **Epics, stories, tasks and sub-tasks** in the Tickets tab: each Jira ticket shows its kind and is listed under the
  one it belongs to (a story under its epic, a sub-task under its story), with a heading for a parent the list does
  not hold, and a filter by kind. `/cockpit tickets` lists them the same way, and Claude is told a ticked ticket's
  kind and parent. The list reads up to 50 tickets.

## [0.12.2] - 2026-11-17

### Added
- `/cockpit tickets <jira|notion> [project | none]`: connect and list the projects in the chat, or set this
  repository's project and list its tickets.

### Fixed
- The Tickets tab lists Jira's projects on Atlassian's v1 server too (the claude.ai connector): it asks a server only
  for tools the session lists for it, and no longer stops at "no connected MCP tool listJiraProjects".

## [0.12.1] - 2026-11-17

### Fixed
- The Tickets tab's Connect uses a Jira or Notion server you are already signed in to (the claude.ai connector,
  another plugin's, your own). It used to ask only for Cockpit's own server, and said a sign-in was wanted although
  you had given one. Cockpit's own server joins a session only when no other answers.
- A Jira ticket's link is the one Jira gives with it.

## [0.12.0] - 2026-11-17

### Added
- **Tickets tab**: your Jira or Notion tickets beside the work, read through Atlassian's and Notion's own MCP servers
  with your sign-in. Pick the project this repository is for, see its open tickets, tick the ones you are working on,
  and open one for what it asks for and which features of the codebase memory it touches. A ticked ticket fills the
  Git tab's ticket, shows on the Overview, and is told to Claude every turn. Cockpit only reads a tracker, and its two
  servers stay out of a session until you press Connect. `/cockpit tab tickets` opens it.
- **Several repositories**, now inside a repository too: a session in a repository that holds others (submodules, nested clones)
  gets the Repo picker, itself first, and an edit inside a nested one follows the nearest. A single repository found
  under the session folder is named in the picker.
- When auto mode's safety check gives no verdict on a call (Claude Code then refuses it), Cockpit says so once and,
  for the rest of the session, puts such calls to you in the permission dialog instead.

### Changed
- **No repository yet**: git init asks where first. With no repository, the Git tab lists the session folder and the folders in it, and
  the init button appears only once you choose one; it used to initialise the session folder at one press.
- **↻ Refresh** in the Git tab looks for repositories again, so one cloned, initialised or deleted during the session
  is found without a restart. A repository of the picker that git cannot read is named, with no init offered.

## [0.11.1] - 2026-11-14

### Changed
- The folders under `cockpit/hooks/` no longer import each other in a loop (`agents`, `flows`, `git` and `memory`
  did), and the feature map counts 3 uses that close a loop where it counted 10. `experts.ts`, the experts table every
  feature reads, moved from `agents/` to `core/`; `turn-io.ts`, a turn's start and end, moved from `flows/` to sit
  beside `register.tsx`, and took `trackPlan()` with it. Nothing a person sees or does changes.

## [0.11.0] - 2026-11-14

### Added
- **Restructure**: `/cockpit restructure [what for]` has agents research the web for the stack's practices and Claude
  write a proposed layout to `.cockpit/restructure.md`, for a new project or an old one, with its sources, every move
  and the checks. Nothing moves until you run `/cockpit restructure agree`; Claude then applies the file as you left
  it, one move at a time on a new branch, or says where it disagrees.
- **Structure**: the Activity tab lists what the feature map shows a restructure could fix (loops between features,
  features past twelve files) with a **Propose a structure** button aimed at them.

### Changed
- **Recall per prompt** no longer fires on a passing word: a word in a feature's name, a file's name or an export
  names it; a word only in the sentence of what it does is a hint, and one hint alone recalls nothing. Recent work
  lifts a hinted feature but no longer attaches features to a prompt that names none.
- **Test-first experts**: the builder runs the project's tests before it changes anything, writes the failing test
  for a bug or a change in behaviour, then makes it pass; the autopilot's cycles do the same for each milestone; the
  reviewer reads the task before the diff, so a change that is not what was asked is its first finding.

## [0.10.0] - 2026-11-14

### Added
- **Setup on install**: installing Cockpit asks for its theme, the judges' mode and models, testing agents' work,
  Verify after each turn, notices when work is done and a daily budget. The first session takes those choices and says
  where to change them: each is a row in `/config`, and a change there applies at once. Upgrading keeps the settings
  you saved.
- **Judge models**: `judgeModels` in `/config` seats the judges on `fast` (all Haiku, the default), `mixed` (Haiku and
  Sonnet in turn) or `wide` (Haiku, Sonnet and Opus in turn).

### Changed
- **Faster judging**: the summary the judges read is written while the decision's complexity is scored, not after.
- **Decisions card**: redrawn as a courtroom bench. The judges sit as initials in a box, each lit in its vote's colour
  over ✓, × or –, with the gavel's ruling under it; the roll below lists each judge with its model, its pick and its
  reason. The chat's ⚖ card and the advice above the prompt show the bench on one line.

## [0.9.0] - 2026-11-13

### Added
- **Recall per prompt**: each prompt you send carries the features of the codebase memory its words name, or that were
  worked on lately, with their pages and files, so Claude checks them first. Files changed between turns join the
  memory when you next send a prompt.

### Changed
- **Every feature on a line of its own**: Claude's prompt lists every feature of the codebase memory with its page,
  where a long map cut all but a few (3 of 22 in this repository); the detail is on the pages.

## [0.8.1] - 2026-11-13

### Changed
- **Codebase memory in pages**: `.cockpit/MEMORY.md` is now an index (the codebase in short, one row per feature, the
  folders), and each feature has its own page in `.cockpit/memory/`: its files by folder, each with what it does, what
  it exports and imports, and what imports it. Claude's prompt points to them, so it finds the file to change without
  reading the code.
- **Features keep up by themselves**: a new file joins its feature and a deleted one leaves it as the edit happens, and
  the next session keeps the names without asking a model; only Map again, a new repository, or over a quarter of the
  files new names them again.

### Fixed
- **Files a shell command makes or removes reach the memory**: one made in a new folder (which git status names only as
  the folder) is mapped, and one deleted or renamed away leaves it, at the end of the turn that changed them.

## [0.8.0] - 2026-11-13

### Added
- **Codebase guide**: `/cockpit explain` and an **Explain this codebase** button on the Overview ask Claude to write
  `docs/CODEBASE.md` (what the project is for, layout, data flow, design decisions, how to build and run it); the row then
  offers Refresh and a box to ask Claude to change the guide.
- **Model and effort chosen**: Cockpit chooses the model and effort for the experts and agents it starts, from the kind of agent, the task's words
  and size, and the files touched; each agent's row says what it chose and why (`sonnet · medium — a usual task`).
  **Choose model and effort for me** in the Agents settings turns it off.
- **Several repositories**: the Git tab works from a folder that holds several repositories (`~/work/` with `api/` and `web/`): a Repo picker
  shows each one's branch and changes, every git and gh command follows the chosen one, and an edit in another
  repository switches to it unless you picked by hand.
- **Live pull request**: while a CI check is pending, the Git tab reads it again every 30 s, turns green or red by
  itself, and sends one notice when the run finishes ("CI failed on #12" names the job).
- **Daily budget**: set dollars a day in the Overview's Earlier sessions; the band shows today's spend against it,
  amber from 80% and red from 100%, and crossing each sends one notice that day. It only warns; nothing is stopped.
- **Spend by day**: each session's cost, context tokens, length and turns are kept in `.cockpit/history.json`, and the
  Overview's Earlier sessions shows what the last 14 days cost, a bar for each day, and the five costliest sessions,
  marked as Claude Code's estimates.

### Changed
- **Simpler Overview**: it leads with one plain sentence of what Claude is doing now (`Editing hooks/git/git.ts · step 3 of 5 · 2 agents running · $0.42 today`),
  a few rows (changed files, checks, agents, the pull request), the steps as a plain checklist and the last three decisions as short sentences
  (`Chose X over Y because Z`). The ring, the agents view, earlier flows and sessions, spend, context and the full decisions are behind **More**,
  folded by default; every button is still there. The band above the prompt is one short line (`Step 2 of 5 · Add the limiter`).
- **What you see first**, the same for Activity, Agents, Git and Rules: each tab opens on one plain sentence of its own state (`12 edits in 4 files this session`, `2 agents running · Reviewer found 1 issue`,
  `On feat/x · 3 files changed · PR #7 checks running`, `3 CLAUDE.md files · 2 hooks · 5 skills load before you type, ≈4k tokens`), then only what you act on most
  (the feed's latest events; the Build, Verify and Review buttons and running agents; the repo picker, changed files with Commit and the pull request; what loads each session).
  Everything else is behind one **More** fold per tab, folded by default; no button was removed.
- **Code laid out by feature**: `cockpit/hooks/` has one folder per feature (`core`, `flows`, `git`, `agents`, `judges`, `memory`, `rules`,
  `pane`, `ui`, `chat`) in place of `ops/` and `tabs/`, and the state is declared in one file, `core/core.ts`, which the rest read through.
  See [docs/CODEBASE.md](docs/CODEBASE.md).
- **One table of tabs**: every way of opening a tab (its button, `/cockpit tab`, a link from another tab or the chat) goes through one
  function, so a tab's button now also reads the codebase guide again for Overview and syncs the agents for Agents, as `/cockpit tab` always did.

### Fixed
- The Auto theme follows the terminal: it draws Black on a dark terminal and White on a light one, read from
  `COLORFGBG` or the Mac's appearance every 15 s, instead of Claude Code's theme colours, whose `auto` keeps the
  appearance the session started with and so turned wrong when macOS switched light and dark on its schedule.
- Cockpit's auto-commit never commits Claude Code's agent worktrees (`.claude/worktrees/` is ignored).
- A spend figure Claude Code reports as not a number counts as 0, so it never drops a session from the history.
- A saved setting is used only if it is of its kind, so a hand-edited store cannot, say, turn the judges off.
- The daily budget's warnings are shared by every session, and a raised budget warns afresh.
- The Rules tab no longer says a change was saved when the file could not be written; it says why it was not.
- Edits made with NotebookEdit or MultiEdit count like any other edit: they show as
  activity, move the flow to Implement, update the codebase memory and start auto-verify and auto-commit.
- When a prompt is sent as a turn ends, or the next turn starts before the last one is done, the finished
  turn's flow is the one marked done and counted, not the next one.
- A prompt refused before it runs no longer marks the flow before it as stopped.
- `/cockpit tab` with a word that is no tab answers with the list of tabs instead of "Cockpit pane opened."
- A failure inside Cockpit no longer fails `/cockpit`, the permission check for an agent started
  from the pane, the session's measurement or another plugin's call to Cockpit; one failed reading no longer skips the
  rest of the 15-second refresh.
- A change is typed "test" only when every file is a test file (a tests folder or a `.test.`/`.spec.`
  name), not when a path merely holds the letters, as `src/inspector.ts` does.
- A repository whose base branch is `trunk` is recognised as such, like main, master and develop.
- `gh` can no longer stop to ask a question when a commit opens its pull request.
- Each finished run of a pull request is told once, and answers that a newer read has overtaken no
  longer make Cockpit stop watching a pending run early.
- The Activity tab's file list is read when that tab is open and when a turn ends, not on
  every git refresh.
- An agent is named the same however Cockpit learned of it, so an expert started from New agent shows
  as "Planner", not `cockpit:planner`; the agents map says who started an agent and who provides it in the same
  words as the Agents tab, and a subagent's notebook edits name their file.
- An expert's REPORT and HANDOFF lines are read one way everywhere: the run's row, its notice and
  the agents' recall.
- A hand-off the engine drops is tried once more for agents and autopilot cycles too, as it
  was for the codebase guide.
- A worktree git still lists is not called removed, however git spells its path.
- Each judge's seat and point of view come from one table, so a panel can never seat more judges than
  there are seats.
- Which daily-budget warning stands, when another session warned today too, is decided by one rule.
- The autopilot's pause message gives the number of cycles that passed without a milestone, not a word for it.
- A memory file that is there but cannot be read is listed as unreadable, not as missing.
- The decision mode reads "Auto · judges decide", "Ask me · judges advise" or "Judges off" in
  the header, the line under the prompt, the Overview and `/cockpit mode`; a pull request says "review required" on
  the Overview as on the Git tab, shows a closed or merged one by its state, and no longer says "checks passing" when
  it has no checks; the context figure turns red at 80 % in the band as on the Overview; the band counts a skipped step
  as the Overview does; the band names the autopilot as the Overview does; a test case counts as passed when it passed
  or was fixed, wherever cases are counted; section headings are drawn one way on every tab.

### Removed
- The self-check that ran at every session start; its table of cases is a test now (`cockpit/tests/logic.test.ts`).

## [0.7.0] - 2026-11-08

### Added
- **Told when work is done**: while you are not watching the pane, the main turn, each agent (with *Bring back ready*
  for a worktree agent), each pipeline and each autopilot cycle sends one notice through Claude Code's notification
  channel, saying what finished and how it went. **Tell me when work is done** in the Agents tab's Settings turns it
  off.
- **Agents in their own worktree**: with **In its own worktree** ticked (New agent form, or beside Team), an agent runs
  in a worktree of its own through Claude Code's worktree isolation (each expert, agent you made and a general-purpose
  agent has a `-in-worktree` twin registered with `isolation: 'worktree'`; another plugin's type gets a worktree
  Cockpit makes), so agents working at once never collide.
  Its row shows its branch and what it changed; **Bring back** applies that to your files after you confirm (a clash
  refuses and changes nothing), **Remove worktree** removes it and keeps the branch. `scripts/check_worktrees.py`
  proves the git commands on a real repository, in CI.
- **Undo this turn**, in each of the Overview's Earlier flows: after you confirm, the files that turn changed are put
  back as they were before it, whatever changed them (Edit, Write, a shell command, a script, a subagent), and the
  files it created are deleted. It refuses when one of them changed since the turn ended. Cockpit snapshots the
  working tree before and after every turn under `refs/cockpit/turns/`, from a temporary index, never touching the
  working tree, the index or branches; the newest 50 turns keep theirs. `scripts/check_turn_undo.py` proves the git
  commands on a real repository, in CI.
- The Rules tab opens with what loads into every session: each `CLAUDE.md` that applies and the files it `@import`s
  (5 hops, each once, missing ones marked) with its lines and estimated tokens, a file over 200 lines marked; the
  skills Claude may load by itself, with **Call only** beside the three largest; the MCP servers on; and one estimated
  total of files and skills.
- The Rules tab lists the skills in `.claude/skills` and `~/.claude/skills`, each with its name, description and
  whether Claude loads it by itself or only when you call `/name`. **Call only** and **Let Claude** set or remove
  `disable-model-invocation` in its `SKILL.md`, changing nothing else; a `SKILL.md` whose frontmatter cannot be read
  is shown read only.
- The Rules tab lists the MCP servers that apply here: the project's from `.mcp.json`, this project's local ones and
  yours from `~/.claude.json`, each with its kind, what it runs, and whether it is on, off or needs approval. The
  project's can be added, edited and deleted in `.mcp.json`, the rest of the file kept and a file that is not valid
  JSON refused; `~/.claude.json` is only read. A server's env and header values (tokens) are never shown, only their
  names, and tokens in a URL or in its arguments are masked.
- The Git tab shows the current branch's pull request: its number and title, its review (approved, changes requested,
  review required, draft, or closed and merged), and its checks counted (✓ passed, ✗ failed, ◌ running) with each
  failing check named. **Fix failing checks** hands Claude each failing check's name and the end of its failed log
  (`gh run view --log-failed`) as a prompt. It is read with `gh pr view` and `gh pr checks` when the tab opens, on ↻,
  and after a push; not on the base branch. A pull request title or check name with control characters draws with
  spaces in their place.

### Fixed
- Agents in their own worktree: a twin shows as the agent it is (its name, a pipeline's links, the testers, and Rerun,
  which no longer makes a second worktree); two started together never share a worktree, and only Claude Code's own
  worktrees (`.claude/worktrees/`) are ever taken, never one another session made; one that changed nothing says so instead of waiting for ever; the base is the worktree's
  own commit; an agent made in the session gets its twin at once.
- The Agents tab's Connections header wraps in a narrow pane instead of running past it.
- The Agents tab no longer marks Cockpit's own experts ↗ (from outside Cockpit) when Claude starts them and the
  engine names their plugin as itself or with its marketplace.
- A long branch name no longer runs past a narrow pane: the Git tab's header, the pane's header and the commit card
  cut it with an ellipsis.
- A repository with no `origin` and no main, master or develop branch no longer keeps the branch you first opened
  the Git tab on as its base (which hid that branch's pull request); the base stays empty until you pick one, and a
  base saved that way earlier is let go. With no base, a commit with pull requests on says to pick one instead of
  asking gh for a pull request from the branch into itself.

### Removed
- The parts: `cockpit-core` and its add-ons (`cockpit-overview`, `-activity`, `-agents`, `-git`, `-rules`, `-chat`)
  are gone from the marketplace, along with `scripts/split.py`. Install `cockpit`, which holds all of them; if you
  installed the parts, uninstall them.
- `ui-template`, the earlier mod Cockpit replaced.

## [0.6.0] - 2026-11-08

### Added
- The autopilot in two roles. **Task** (`/cockpit task`, or `autopilot` as before) works on one goal until it is
  achieved. **Product owner** (`/cockpit product <vision>`) leads the product: each round it studies the product and
  where its field is going on the web, proposes two to four next goals, the judges pick one, and the task builds it;
  then the next round. A stalled goal is set aside and another picked. The Agents tab's Autopilot form chooses the
  role; the Overview's card shows the round, the vision and the goals built.
- Judges give a one-line reason with each vote, shown under each seat in the Overview's Decisions.
- Cockpit in parts: `cockpit-core` and an add-on for each tab (`cockpit-overview`, `-activity`, `-agents`, `-git`,
  `-rules`) and for the chat (`cockpit-chat`), to install only what you want. The pane shows a tab for each add-on
  installed. The parts are built from `cockpit/` by `scripts/split.py`; the all-in-one `cockpit` stays as it was.
- The feature map and agent connections in the terminal are drawn as boxes and arrows in characters, each feature with
  its file count, instead of a list of names.

### Changed
- The chat (cockpit-chat): each turn's closing line says what it came to (files, +/−, tests, what it cost) and stays
  with Focus on; a subagent's card shows its tool calls and time while it runs, then what its tests found, and names
  Cockpit's experts by name; file cards show the folder; the activity line says which step the task is on; the band
  names the agents at work and the autopilot's cycle and spend, and offers Compact once the context is 80% full; a
  card's press opens the pane on its tab.
- The pane's header keeps to one line in a narrow terminal: one mark for the theme in use, a press stepping to the
  next, in place of a dot for each theme. Tabs too wide for the pane draw tight, without the space around each name,
  and keep their underline instead of wrapping.
- File rows keep their +/− figures on one line: a long path gives way, cut from its start so its name stays in view
  (the Git tab cut it from its end).
- Claude's replies, your prompts, tool cards and the Done line each open a row apart, as Claude Code's own do; a
  summary of what Claude wrote between tool calls keeps Claude Code's row, which marks it as one.
- The previews of the Overview, Agents and Rules tabs in the docs are redrawn from the new layout.
- The Overview's neural view keeps its lines off the labels: each agent's name and work sit on the side its lines
  do not come from, and every line stops at the circles' rims.
- An agent's result shows once, on its Finished row ("3/3 passed", its report); its Team row says what the expert
  does and points to the run ("done ↓").
- Empty lists are worded alike: the Rules tab's hooks and permission rules say "None yet." as its instructions do.
- A skipped flow step is marked ↷ and dimmed, with a "↷ skipped" legend, instead of struck through as if deleted.
- The pane's header is one line: the folder, branch, judges' mode, theme and the run badge beside the name. The
  Overview no longer repeats the running turn's time under its ring; it shows the last turn's once it ends.
- The source is split for newcomers: the pane in `hooks/tabs/`, one file per tab, and what Cockpit does in
  `hooks/ops/`, one file per concern; no source file is over 900 lines.
- Everything Cockpit draws outside the tabs (the band, the spinner, the chat's cards, the pane's frame) moved from
  `register.tsx` to `hooks/drawings.tsx`, leaving `register.tsx` at 559 lines.

### Fixed
- The autopilot no longer goes round the same work cycle after cycle. Each cycle is told what the earlier ones
  changed and committed; after two cycles with no milestone ticked it is told to split the milestone or change
  approach; a reworded next step no longer hides a stall. The judges decide a claim of done from the roadmap, the
  commits and the diff instead of a summary of the chat, and their reasons for Not done go into the next cycle in
  place of a generic "check everything again"; a second claim on a finished roadmap that took in none of them pauses
  for you. Each goal starts on a roadmap of its own, the last one kept in `.cockpit/roadmaps/`.
- The Git tab reads the accounts again each time it opens, on ↻, and every 15 s while the account box is shown, so a
  GitHub login added or removed outside Cockpit (`gh auth login` in a terminal) shows without pressing Detect. Before,
  they were read only when the session started.
- A GitHub login whose token no longer works is named in the account box, with what to do, instead of disappearing
  from the list; and it can no longer make another login look like gh's active one.
- ↻ and Detect run in the background, as Push and Pull do: a slow `gh` no longer outlasts the press.
- The Git setup says what it does: the commit type, subject and branch kind are written from the diff, not from the
  task or your prompt. The new-branch option has one name in the setup and in the options.
- `tsc -p cockpit` passes in a session without the desktop app's task-list tools connected.
- The feature map on the desktop is drawn at full size: it was laid out on a canvas far wider than its boxes, so the
  pane shrank it until the names were unreadable.
- A loop between features no longer pulls the rest of the map onto one layer or hides nearly every arrow. Uses back up
  a loop are counted under the map instead of drawn.
- Fields say what Enter does (start, run, create, add, save), and grow a row at a time as their text wraps.
- An icon (`cockpit/.claude-plugin/icon.png`): the Overview's progress ring in the Black theme's gold.
- CI on every push and pull request: the tests, validation and the link check.
- `docs/privacy.md` lists every model call Cockpit makes, what it sends and how to turn it off; a check in CI fails
  when a call goes undocumented.
- An architecture guide for contributors (`docs/architecture.md`).
- A short README for newcomers, with the details moved to `docs/`, one page per tab and topic.
- A stopped or failed tester's Finished row says so before its count ("Stopped · 2/2 passed"), and the count is of
  cases that passed, not of every case that did not fail.
- The Overview's checks say what each mark counts ("✓ 3 passed · more running" instead of "✓3 running"), and a
  failure is marked ✗ everywhere.
- The Activity tab no longer says "No files found here yet" over a feed of agents' events, and the feed's count
  is of the rows it shows ("6 events · 3 agents").
- The judges no longer answer a question about what only you can do ("Will you…", "Can you…", "Could you…"):
  it comes to you.
- ui-template validates cleanly: its manifest names its author, licence and repository, and a failed model lookup
  keeps the last model name instead of failing the hook.
- Slow presses no longer run past Claude Code's 10 s budget for a press: Push, Pull, Commit, Add token, Map
  again, Create agent and Compact return at once and run on in the background, named in the pane's header
  ("⟳ Pushing"), one of each at a time.
- Cockpit's auto-commit and a Commit you press share one lock, so two commits never run on the same files at once;
  a press while one runs says "still running".
- End-to-end tests no longer time out when the machine is busy: every test that takes over 300 ms on a quiet
  machine has 20 s, the rest keep the 5 s default so a real hang still fails fast.
- A GitHub token typed into the account box but not added is dropped when the box closes, instead of staying in the
  session's state.

## [0.5.0] - 2026-11-01

### Added
- **Rules tab**: see, add, edit and delete the hooks, permission rules and `CLAUDE.md` instructions of the repository
  or of you everywhere, with each change written back and the rest of the file kept.
- **Autopilot**: `/cockpit autopilot [$budget] [hours h] <goal>` works on a goal cycle after cycle from a roadmap until
  the judges agree it is done, with an optional budget and time limit, and pauses for you on what it must not decide.
- **Agent memory**: earlier agent runs on a similar task are remembered; experts' briefs carry what they found.
- **Neural view** in the Overview: the task, the agents at work on it with their progress, and what is remembered.
- **Connections** in the Agents tab: who started each agent (you, Claude, a pipeline, another agent), and agents from
  outside Cockpit marked.
- **Trackers**: each subagent's own task list shows as its progress, in the Overview, the Agents tab and the pipeline card.
- **Feature map** in the Activity tab: the codebase's features as a diagram, with what is being worked on lit.
- **Checks** in the Overview: the current flow's last failed tool call and the testers' latest count.
- **Changed files** card in the Overview.
- Flows for every turn: `/goal` turns, continuations and prompts another plugin intercepted now show progress.
- Community files: contributing guide, code of conduct, security policy, issue and pull request templates, and a
  link checker (`scripts/check_links.py`).

### Changed
- The Overview is one calm column: one heading style, folded sections, no repeated figures.
- The Agents tab shows each run in one place: Running, the team as a launcher, Finished folded, Settings folded.
- The experts keep a task list, never commit, push or switch branches, and the testers leave no throwaway files.
- The judges leave to you preference questions, choices between things you asked for, and replies that need your
  own words; a judge whose reply names no option abstains instead of voting for the first one.

### Fixed
- A shell command's edits now count in a flow's +/−.
- A task-list call that fails no longer leaves a ghost task.
- A subagent's first task list is kept when it arrives before the agent is recorded.

## [0.4.1] - 2026-10-30

### Changed
- Commit messages are written from the diff; GitHub accounts are really added and removed with gh.

## [0.4.0] - 2026-10-30

### Changed
- The judges leave to you settings, permissions, rules and credentials (advice only), and any question only you can
  answer; an answer that arrives after a newer question or prompt of yours is dropped.
- Agent runs read plainly: Claude's subagents are named by their description, and a run's last step is in plain
  words ("Running the tests") instead of the raw tool call.

### Fixed
- A running agent's icon no longer leaves large gaps in the Agents tab.
- Agent files with Windows line endings register; a stored theme Cockpit does not have is dropped at load.
- A test run (`make tests`) counts as Verify.

## [0.3.1] - 2026-10-30

### Fixed
- Clear finished stays cleared, and team rows go back to idle.

## [0.3.0] - 2026-10-30

### Added
- Several agents at once: run and manage them together.
- Named features in the codebase memory, Claude's own subagents in the Agents tab, reruns with new instructions,
  and Compact and Clear for the context.

## [0.2.1] - 2026-10-30

### Fixed
- A handed-off agent's brief travels in a file its start line names, instead of on the line itself.

## [0.2.0] - 2026-10-30

### Added
- **Experts and pipelines**: six expert agents and the Build, Verify and Review pipelines, started from the pane,
  with two testers on every agent and custom agent types.
- **Flows**: every prompt is a flow in the Overview, with its own steps and a flow picker.
- **Activity**: one live, animated view of the project tree and every file and agent at work.
- **Codebase memory** with the impact of a change, and history kept in `.cockpit`.
- **Judges** for next-step questions, with an advice mode and an off switch.
- **Git**: setup per repository, commit modes, the commit type and branch chosen for you, and settings remembered.
- Colour on the desktop, live timers, and a team board with a pipeline strip.

### Fixed
- The mod loads and type-checks on macOS; the Git tab, desktop drawing and layout work.
- Each palette paints its own background with status colours that read on it; Auto follows the surface's real theme.
- No progress shows before a prompt, skipped steps are not counted, and the terminal ring is smooth.
- `/cockpit focus` accepts any case and rejects other words.

## [0.1.0] - 2026-10-28

### Added
- Cockpit, the Powerhouse design as a Claude Code mod: progress and context around the prompt, chat cards, a focus
  mode, judges for Claude's questions, tester subagents, agents, and a Git tab with several accounts.
- `ui-template`, the earlier mod, and `design/`, the design Cockpit is built from.

[Unreleased]: https://github.com/dhirajnikam/mod-plugin/compare/v0.18.0...main
[0.18.0]: https://github.com/dhirajnikam/mod-plugin/compare/v0.17.0...v0.18.0
[0.17.0]: https://github.com/dhirajnikam/mod-plugin/compare/v0.16.2...v0.17.0
[0.16.2]: https://github.com/dhirajnikam/mod-plugin/compare/v0.16.1...v0.16.2
[0.16.1]: https://github.com/dhirajnikam/mod-plugin/compare/v0.16.0...v0.16.1
[0.16.0]: https://github.com/dhirajnikam/mod-plugin/compare/v0.15.1...v0.16.0
[0.15.1]: https://github.com/dhirajnikam/mod-plugin/compare/v0.15.0...v0.15.1
[0.15.0]: https://github.com/dhirajnikam/mod-plugin/compare/v0.14.0...v0.15.0
[0.14.0]: https://github.com/dhirajnikam/mod-plugin/compare/v0.13.0...v0.14.0
[0.13.0]: https://github.com/dhirajnikam/mod-plugin/compare/v0.12.2...v0.13.0
[0.12.2]: https://github.com/dhirajnikam/mod-plugin/compare/v0.12.1...v0.12.2
[0.12.1]: https://github.com/dhirajnikam/mod-plugin/compare/v0.12.0...v0.12.1
[0.12.0]: https://github.com/dhirajnikam/mod-plugin/compare/v0.11.1...v0.12.0
[0.11.1]: https://github.com/dhirajnikam/mod-plugin/compare/v0.11.0...v0.11.1
[0.11.0]: https://github.com/dhirajnikam/mod-plugin/compare/v0.10.0...v0.11.0
[0.10.0]: https://github.com/dhirajnikam/mod-plugin/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/dhirajnikam/mod-plugin/compare/v0.8.1...v0.9.0
[0.8.1]: https://github.com/dhirajnikam/mod-plugin/compare/v0.8.0...v0.8.1
[0.8.0]: https://github.com/dhirajnikam/mod-plugin/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/dhirajnikam/mod-plugin/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/dhirajnikam/mod-plugin/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/dhirajnikam/mod-plugin/compare/v0.4.1...v0.5.0
[0.4.1]: https://github.com/dhirajnikam/mod-plugin/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/dhirajnikam/mod-plugin/compare/v0.3.1...v0.4.0
[0.3.1]: https://github.com/dhirajnikam/mod-plugin/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/dhirajnikam/mod-plugin/compare/v0.2.1...v0.3.0
[0.2.1]: https://github.com/dhirajnikam/mod-plugin/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/dhirajnikam/mod-plugin/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/dhirajnikam/mod-plugin/releases/tag/v0.1.0
