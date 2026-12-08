# Cockpit for Claude Code

[![CI](https://github.com/dhirajnikam/mod-plugin/actions/workflows/ci.yml/badge.svg)](https://github.com/dhirajnikam/mod-plugin/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**See what Claude Code is doing, and steer it.** Cockpit is a Claude Code mod (a plugin that adds its own interface): a side pane and a band around the
prompt that show each task's progress, the agents at work and what they found, your codebase as a map, and git, with
the controls to act on all of it. It can also work on a goal by itself, cycle after cycle, until a panel of judges
agrees it is done.

![Cockpit's Overview between tasks: changed files, then This week: 6 tasks with Claude, 3 of the last 4 changes had no passing test run after the edit with a button to ask Claude to run the tests, 2 tasks stopped part way with a button to ask what they left, then the Ask Claude line](docs/images/week.png)

*A preview of the Overview, drawn from the desktop pane.*

## Install

Requires Claude Code 2.1.275 or later. At the prompt of a Claude Code session, type:

```
/plugin install cockpit --marketplace dhirajnikam/mod-plugin
```

Answer `y` to add this repository as a marketplace, then pick a scope: you everywhere, or one project. Cockpit loads
at once; `/cockpit` opens its pane. **Setup on install**: the install asks how to set it up (theme, judges and their models, testing); every choice is a row in `/config` later. Later versions arrive with `claude plugin update cockpit`.

## A tour

Every tab opens on one plain sentence of what is happening and the few things you act on; the rest is under **More**.

| Tab | What you see and do |
|---|---|
| [**Overview**](docs/overview.md) | One plain sentence of what Claude is doing now, then changed files, checks, agents and the pull request; the steps as a checklist and the last decisions as short sentences; **This week**: tips from your week's work, each with what to do, shown only when there is one; **Ask Claude**: the two skills that fit the moment, all six under More; a **codebase guide** Claude writes and you refine; under More: the progress ring, the agents as a neural view, context with Compact and Clear, **Undo this turn** on each earlier flow |
| [**Activity**](docs/activity.md) | A live feed of every file read, edited or searched; your codebase's features as a map, with what is being worked on lit; the impact of a change |
| [**Agents**](docs/agents.md) | Build, Verify and Review pipelines; the **model and effort** for each agent chosen from its task; six experts and agents you describe in plain words; each agent's progress, who started it, and two testers on every change; agents **in their own worktree** (Claude Code's isolation) with Bring back and Remove; a notice when work is done while you are not watching |
| [**Git**](docs/git.md) | **Several repositories** in one folder, with a picker; the next commit, written from the diff; commit modes from manual to automatic; a git graph of every branch; the branch's **pull request** with its review and CI checks, kept live while a check runs, and Fix failing checks |
| [**Rules**](docs/rules.md) | What loads into every session, with its estimated tokens; the hooks, permission rules, MCP servers, skills and `CLAUDE.md` instructions of the repository or of you, to add, edit, delete or switch |
| [**Tickets**](docs/tickets.md) | Your **Jira** or **Notion** tickets, read through their makers' own MCP servers: the project this repository is for, its open tickets, the ones you are working on (Claude, the Git tab and the Overview all know), and for each what it asks for and which features it touches |

Around the prompt: a Progress and Context band, a spinner that says what is happening, and tool activity as cards in
the chat ([Focus](docs/overview.md#focus-colours-and-live-figures) hides them).

- **[Autopilot](docs/autopilot.md)**: give it a goal, and an optional budget and time limit. Claude writes a roadmap
  of checkable milestones and works through them, testing each, each cycle told what the earlier ones did, until the
  judges agree every one is done. It pauses for you on anything hard to undo, unless you opt into **Full** mode with a
  budget or time limit: then the run goes on by itself and pushes and merges its pull request, until its session ends.
- **[Skills](docs/skills.md)**: six skills Claude follows when you ask: **status** (where your work stands, in six
  lines), **insight** (what in your last week is worth changing), **standup**, **ship-check** (ready to push, or
  not and why), **handoff** (a note to pick the work up cold) and **wrapup** (deadline mode). Ask in your own words,
  type `/cockpit:status`, or press one under **Ask Claude** on the Overview.
- **[Judges](docs/judges.md)**: when Claude asks you something, a panel of 3 to 9 model judges, each with its own point
  of view, votes. In Auto mode a clear winner answers; anything that publishes, pushes, deletes or touches settings
  comes to you.

## Commands

| Command | Does |
|---|---|
| `/cockpit` | open the pane |
| `/cockpit tab <overview\|files\|agents\|git\|rules\|tickets>` | open a tab (`files` is Activity) |
| `/cockpit tickets <jira\|notion> [project \| none]` | connect and list the projects, or set this repository's project and list its tickets |
| `/cockpit ticket <KEY>` | one Jira ticket: a short summary, the work on existing features, and what is new |
| `/cockpit task [$budget] [hours h] <goal>` | work on a goal until the judges agree it is done (`autopilot` is the same); `stop`, `resume` |
| `/cockpit run <agents> [-- task]` | run [the experts](docs/agents.md#the-experts) at once: planner, builder, reviewer, prover, breaker, scribe |
| `/cockpit test` | run the Verify pipeline now |
| `/cockpit explain` | Claude writes (or refreshes) a [codebase guide](docs/overview.md#codebase-guide) at `docs/CODEBASE.md` that you can then ask it to change |
| `/cockpit mode <auto\|ask\|off\|full>` | the judges decide, advise, or stay off; **full**: they decide everything and the autopilot runs [fully on its own](docs/autopilot.md#full-mode-fully-on-its-own) |
| `/cockpit flow <plan\|task\|build\|docs\|check\|answer>` | put the current task on another [flow](docs/flows.md) (where its steps come from) |
| `/cockpit focus [on\|off]` | hide or show Claude's tool activity in the chat |
| `/cockpit tips on` | show the Overview tips you hid in this repository again |
| `/cockpit theme <auto\|paper\|white\|black\|solarized\|nord>` | switch the theme |
| `/cockpit:status`, `:insight`, `:standup`, `:ship-check`, `:handoff`, `:wrapup` | the [skills](docs/skills.md): ask in your own words, or by name |

## Privacy and cost

- Cockpit keeps its history and codebase memory in a `.cockpit/` folder at the top of each repository, with its own
  `.gitignore`, so nothing in it is ever committed. It stores no credentials.
- It makes small model calls: one per prompt for its steps, one for each commit message, and a few per decision for the
  judges (`/cockpit mode off` stops those). Testing each agent's work starts two subagents after any agent run that
  changes files (off in the Agents tab).
- Push, pull requests and Verify after each turn are off until you turn them on. Full mode (`/cockpit mode full`)
  lets a budgeted autopilot push, open and merge its pull request through Claude's own git commands. Before a push it switches gh to the
  account you chose, which changes the active GitHub account on your machine.
- The autopilot runs until it is done unless you give it a budget or a time limit, spending as it goes.
- Plugins your organization manages (installed by an admin) may run before Cockpit and skip some of its hooks; the
  rest keeps working.

The details: [Privacy and cost](docs/privacy.md) and the [security policy](SECURITY.md). Everything else: [all docs](docs/README.md).

## Develop

```sh
./dev.sh        # start Claude Code with Cockpit loaded from this checkout (dev.cmd on Windows)
```

Saving a file under `cockpit/hooks/` reloads the mod when the turn ends. The checks, the code's layout and how to write
a test are in [CONTRIBUTING.md](CONTRIBUTING.md); every change is listed in [CHANGELOG.md](CHANGELOG.md).

Also here: [`design/`](design), the "Powerhouse Mod v2" design Cockpit is built from.

## License

[MIT](LICENSE)
