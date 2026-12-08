---
name: handoff
description: Use when the developer stops for the day, switches task, or passes work to someone else - "hand off", "write a handoff", "I'm done for today", "note for tomorrow", "pass this to <name>". Writes one note that lets the next person, or the next session, pick the work up cold.
---

# Handoff

Write what the next person needs to continue without asking. The next person may be the developer tomorrow, a teammate, or a fresh Claude session.

## Read

1. The default branch: `git symbolic-ref --short refs/remotes/origin/HEAD` without `origin/` (if that fails, try `main`, then `master`). Then `git status --short --branch`, `git log --oneline <default>..HEAD`, `git stash list`.
2. `.cockpit/history.json`: the last few finished `flows`, and any `aborted` one (the task that was stopped).
3. `.cockpit/roadmap.md` when it exists: open milestones.
4. This conversation: the decisions made, the dead ends tried, the question left open.

## Write

To `.cockpit/handoff.md` (Cockpit's folder is kept out of git). Overwrite the previous one; say in the reply that you did.

```
# Handoff · <date time> · <branch>
Goal: <what this branch is for, one sentence>
State: <what works now, what is uncommitted, how to see it run>
Done: <the last 3 things finished>
Next: <the very next step, concrete enough to start in a minute>
Tried and dropped: <dead ends, so nobody tries them again>
Open questions: <what needs a decision, and who decides>
Watch out: <a failing check, a fragile file, a setting that must not change>
```

- Every claim is checked against a command you ran or a file you read.
- Names exact: files with paths, commands as typed, branch and PR numbers.

## Reply

One line saying where the note is, then the `Next:` line, so it shows in the chat too.
