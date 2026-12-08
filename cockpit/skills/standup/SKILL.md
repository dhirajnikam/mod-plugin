---
name: standup
description: Use when the developer needs a standup, daily update or progress summary - "standup", "what did I do yesterday", "daily update", "summarise my week for the team". Builds yesterday, today and blockers from git and Cockpit's history. Changes nothing.
---

# Standup

Write the update the developer would say at standup, from what actually happened. Read, never write.

## Read

1. `git log --since="<last working day> 00:00" --author="$(git config user.email)" --format="%h %ad %s" --date=format:%a\ %H:%M --all`. On a Monday, the last working day is Friday. With "week" in the ask, take 7 days.
2. `.cockpit/history.json`: finished `flows` in the same window, for tasks that were stopped (`status` aborted) and for work git does not show yet. A flow's `commit` is set only when Cockpit's own commit card made it, so never read an empty one as uncommitted: work is uncommitted only when `git status --short` shows it.
3. `git status --short` and `.cockpit/roadmap.md`, for today's plan.
4. The developer's open pull requests, only if `gh` is signed in: `gh pr list --author @me --json title,reviewDecision,statusCheckRollup`.

## Answer

```
Yesterday:
- <done item, in plain words, with the PR or commit where there is one>
Today:
- <what the uncommitted work, the roadmap or the stopped task points to>
Blockers:
- <a failing check, a review waited on, a question open, or "none">
```

- Three to five items under Yesterday, merged by feature, never one per commit.
- Plain words a teammate understands: "fixed the login timeout", not "fix: handle ETIMEDOUT in auth.ts".
- Nothing invented: an item with no commit, task or file behind it does not go in.
- Ready to paste: no preamble before it, no offer after it.
