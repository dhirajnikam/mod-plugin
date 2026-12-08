---
name: status
description: Use when the developer asks where their work stands in this repository - "where am I", "what's the state", "what was I doing", "status" - or opens a session after a break. Answers in at most six lines from Cockpit's history and git, and changes nothing.
---

# Status

Say where the work in this repository stands, in at most six lines. Read, never write.

## Read

1. `git status --short --branch` and `git log --oneline -5`: the branch, how far it is ahead or behind, what is uncommitted.
2. `.cockpit/history.json` when it exists: `flows` holds every finished task (`task`, `startedAt`, `endedAt`, `status` done or aborted, `reached` steps, `add`, `del`, `commit`). The newest few say what was being done.
3. `.cockpit/roadmap.md` when it exists: an autopilot goal and its milestones, `[x]` done.
4. The branch's pull request, only if `gh` is signed in: `gh pr view --json title,state,reviewDecision,statusCheckRollup`. Skip it quietly when that fails.

## Answer

Exactly this shape, one idea per line, each line starting with its label, no line longer than the facts need:

```
Now: <branch> · <n files uncommitted, +add −del, or "clean"> · <ahead/behind, or "in step">
Done: <the last finished task in a few words, and when, e.g. "2h ago">
Next: <the first open roadmap milestone, or the task that was stopped, or what the uncommitted files suggest>
Risks: <failing checks, a stopped task, a branch far behind main, or "none seen">
PR: <title · checks · review>   (leave this line out when there is no PR or gh is not signed in)
Waiting on you: <the one decision only the developer can make, or "nothing">
```

- Every number comes from a command you ran. Never guess a count.
- A task text that starts with `<` was sent by a tool, not typed: describe it ("a plugin's message") instead of quoting it.
- No preamble, no closing offer. If a source was missing, say so in the line it would have filled ("no Cockpit history yet").
