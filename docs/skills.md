# Skills

Cockpit ships six skills: instructions Claude Code loads with the plugin and follows when you ask for what they do. Each one reads what Cockpit and git already know about your work and answers in a fixed, short shape: the answer first, one idea per line, and at most one question at the end with Claude's guess attached.

Ask in your own words ("where am I?", "write my standup"), type the skill's name (`/cockpit:status`), or press its name under **Ask Claude** on the [Overview](overview.md#this-week-and-ask-claude).

| Skill | Ask it when | What you get | Writes |
|---|---|---|---|
| `cockpit:status` | you come back to a repository, or lose track | one labelled line each: branch, last task, up next, watch, the pull request, your call | nothing |
| `cockpit:insight` | you want to work better, or a weekly retro | the week in one line, then at most three findings, each with its number and one thing to do | nothing |
| `cockpit:standup` | standup, a daily update, a week's summary for the team | Yesterday, Today, Blockers, ready to paste | nothing |
| `cockpit:ship-check` | before a push, a pull request or a release | Ready yes or no, each check's result, blockers with file and line | nothing |
| `cockpit:handoff` | you stop for the day, switch task, or pass work on | a note that lets the next person, or the next session, start cold | `.cockpit/handoff.md` |
| `cockpit:wrapup` | time is nearly up and the branch must be left working | the checks run, the fixes the branch's purpose needs, a list of what to switch off that waits for your yes, a note | `.cockpit/wrapup.md`; the smallest fixes; what you said yes to |

## What they read

- `.cockpit/history.json`: every finished task Cockpit saw in this repository, with its time, the steps it reached, when it last edited and last ran a test, the lines it changed, its turns and whether it was stopped. What is committed comes from git, not from this file.
- `.cockpit/roadmap.md`: an [autopilot](autopilot.md) goal and its milestones, when there is one.
- git: the branch, uncommitted files, recent commits and their files.
- `gh`, only when it is signed in: the branch's pull request, its checks and review. A skill skips it quietly when it is not.

## What they never do

- Commit, push, merge or delete a file. `ship-check` ends with the commands for you to run. `wrapup` is the one that changes code: only the smallest fixes its checks need, and what it proposes to switch off only after you say yes; the commit is yours.
- Guess a number. Every count comes from a command or a file, so you can check it.
- Make extra model calls of Cockpit's own. A skill runs in your conversation, on Claude's turn, like any other ask.

Work done outside Claude Code is not in Cockpit's history; `insight` says so when git shows much more than the history.
