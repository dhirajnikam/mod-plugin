---
name: insight
description: Use when the developer asks how to work better or faster, where their time goes, or for a retro - "insight", "where does my time go", "how can I optimise", "what slows me down", "weekly review". Reads Cockpit's history and git for the last 7 days and answers with at most three findings, each with the number behind it and one thing to do. Changes nothing.
---

# Insight

Find the few patterns in the last week of work that are worth changing, and say what to do about each. Read, never write.

## Read

1. `.cockpit/history.json`. Take `flows` whose `status` is `done` or `aborted` and whose `startedAt` (ms since 1970) falls in the last 7 days. For each: time is `ms`, else `endedAt - startedAt`; lines changed are `add + del`; `reached` lists the steps it got to; `turns` above 1 means it needed more than one go (its `ms` is the working time of all its turns); `editAt` is when it last changed a file and `testAt` when a test run last passed after that, so it was tested only when `testAt` is at or after `editAt`. `commit` is set only when Cockpit's own commit card made the commit: use git, not this field, to say what is committed. A task whose text starts with `<` (a plugin or a notification sent it) is not counted as a task or named, but its lines and changes count.
2. `agents` in the same file: each agent run's `type`, `status` and, for the testers, what they found.
3. `git log --since="7 days ago" --numstat --format="%h %ad %s" --date=short`: commits, the files they touch most, and fix commits (`fix:` or "fix" in the subject) that follow soon after a change to the same file.

No history file means Cockpit has not seen a finished task here yet: say that in one line and use git alone.

## Find

Count exactly as Cockpit's Overview does, so the numbers here match the ones in its This week section:

- **The week**: flows with `status` `done` or `aborted`, `startedAt` in the 7 days before now and not in the future, each `id` once. Tasks you did not write (text opening with a lowercase tag such as `<task-notification>`, or with `Use the cockpit:` or `Cockpit asks:`) are not counted as tasks or named; their time and lines count (the notice's work is Claude's), and Cockpit's own asks are never changes. Time per flow is `ms` (the working time of all its turns), else `endedAt - startedAt`, never more than a week.
- **Untested changes**: of the last ten flows that changed code (an `editAt` and `add + del` above 0, not one of Cockpit's own asks; `editAt` is set only for files a test could cover, and a record with no `editAt` is from before 0.18 and is left out), how many had no passing test run at or after their last edit (no `testAt` at or after `editAt`). Worth saying at half or more of at least three: "Cockpit saw no passing test run after N of the last M changes". Leave out of that count the ones with a `blindAt` at or after `editAt` (a test run Cockpit could not read: piped on, in the background); they were tested as far as the developer knows. Name how many there were only when the tip holds for the others.
- **Stopped tasks**: `aborted` flows among the last ten of the week, except one whose next task started within 5 minutes of its end (that was a rephrase, and it is not counted as a task either). Worth saying at two or more.
- **Many-turn tasks**: flows with `turns` of 3 or more. Worth saying at two or more; name the one with the most.

Then, from git and the agents, which the Overview does not show:

- **Hot files**: a file changed in many of the week's commits, or a file with a fix commit soon after a change. Worth saying at three commits or one quick fix.
- **Time sinks**: the share of the week's time taken by the longest two tasks. Worth saying above half.
- **Testers that failed**: agent runs of the prover or breaker that reported failures, and whether a later run passed.

## Answer

```
This week: <n tasks> · <total time> · +<add> −<del> · <n commits>
1. <finding with its number> → <one concrete thing to do, a command where there is one>
2. ...
3. ...
```

- At most three findings. Zero is a fine answer: "Nothing stands out this week" beats a weak finding.
- Each finding carries the count it rests on ("4 of 6 changes"), so the developer can check it.
- The action is specific to this repository: "run `npm test` before you commit" (the project's own command), "start the next big ask in plan mode", "add a test for <file>".
- Work done outside Claude Code is not in Cockpit's history: when git shows much more than the history, say the figures cover work with Claude only.
