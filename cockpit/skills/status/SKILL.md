---
name: status
description: Use when the developer asks where their work in this repository stands - "where am I", "what was I doing", "catch me up", "status of my branch" - or comes back after a break. Reads the branch, the uncommitted files, Cockpit's task history and the pull request, and answers with one labelled line for each. Read only.
---

# Status

Catch the developer up on this repository: the branch, the last task, what comes next. Read only.

## Read

1. `git status --short --branch` and `git log --oneline -5`: the branch, how far it is ahead or behind, what is uncommitted.
2. `.cockpit/history.json` when it exists: `flows` holds every finished task (`task`, `startedAt`, `endedAt`, `status` done or aborted, `reached` steps, `add`, `del`). The newest few say what was being done. Its `commit` is set only when Cockpit's own commit card made the commit, so an empty one does not mean uncommitted: git says what is committed.
3. `.cockpit/roadmap.md` when it exists: an autopilot goal and its milestones, `[x]` done.
4. The branch's pull request, only if `gh` is signed in: `gh pr view --json title,state,reviewDecision,statusCheckRollup`. Skip it quietly when that fails.

## Answer

Exactly this shape, one idea per line, each line starting with its label, no line longer than the facts need:

```
Branch: <branch> · <n files uncommitted, +add −del, or "clean"> · <ahead/behind its remote, or "in step">
Last task: <the newest finished task in a few words, when, and whether it was stopped>
Up next: <the first open roadmap milestone, the stopped task, or what the uncommitted files point to>
Watch: <a failing check, a stopped task, a branch far behind the default branch, or "nothing seen">
PR: <title · checks · review>   (leave this line out when there is no PR or gh is not signed in)
Your call: <the one decision only the developer can make, or "none">
```

"Last task" is the newest task the developer typed: skip tasks whose text starts with `<`, `Use the cockpit:` or `Cockpit asks:`. Name what came after it only as "then N agent notices".

- Every number comes from a command you ran. Never guess a count.
- A task text that starts with `<` was sent by a tool, not typed: describe it ("a plugin's message") instead of quoting it.
- No preamble, no closing offer. If a source was missing, say so in the line it would have filled ("no Cockpit history yet").
