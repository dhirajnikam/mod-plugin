# Skills

Cockpit ships six skills: instructions Claude Code loads with the plugin and follows when you ask for what they do. Each one reads what Cockpit and git already know about your work and answers in a fixed, short shape: the answer first, one idea per line, and at most one question at the end with Claude's guess attached.

Ask in your own words ("where am I?", "write my standup"), type the skill's name (`/cockpit:status`), or press its name under **Ask Claude** on the [Overview](overview.md#this-week-and-ask-claude).

| Skill | Ask it when | What you get | Writes |
|---|---|---|---|
| `cockpit:status` | you come back to a repository, or lose track | six lines: now, done, next, risks, the pull request, what waits on you | nothing |
| `cockpit:insight` | you want to work better, or a weekly retro | the week in one line, then at most three findings, each with its number and one thing to do | nothing |
| `cockpit:standup` | standup, a daily update, a week's summary for the team | Yesterday, Today, Blockers, ready to paste | nothing |
| `cockpit:ship-check` | before a push, a pull request or a release | Ready yes or no, each check's result, blockers with file and line | nothing |
| `cockpit:handoff` | you stop for the day, switch task, or pass work on | a note that lets the next person, or the next session, start cold | `.cockpit/handoff.md` |
| `cockpit:wrapup` | a deadline is close and it must just work | the main path working from a clean start, half-done work hidden, a short note | `WRAPUP.md`, and only the fixes the main path needs |

## What they read

- `.cockpit/history.json`: every finished task Cockpit saw in this repository, with its time, the steps it reached (`Verify` means a test ran), the lines it changed, its turns and whether it was stopped.
- `.cockpit/roadmap.md`: an [autopilot](autopilot.md) goal and its milestones, when there is one.
- git: the branch, uncommitted files, recent commits and their files.
- `gh`, only when it is signed in: the branch's pull request, its checks and review. A skill skips it quietly when it is not.

## What they never do

- Commit, push, merge or delete. `ship-check` ends by asking whether to push, and you push. `wrapup` leaves the commit to you, or to Cockpit's commit card.
- Guess a number. Every count comes from a command or a file, so you can check it.
- Make extra model calls of Cockpit's own. A skill runs in your conversation, on Claude's turn, like any other ask.

Work done outside Claude Code is not in Cockpit's history; `insight` says so when git shows much more than the history.
