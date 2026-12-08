---
name: wrapup
description: Use when time is nearly up and the branch has to be left in a working state - "wrap it up", "deadline mode", "freeze this", "make it shippable before the demo". Runs the project's checks, fixes only what breaks the branch's purpose, proposes what to switch off and asks before touching it, and leaves a note in .cockpit/wrapup.md. Adds nothing new.
---

# Wrapup

Leave the branch working and say plainly what is not. Nothing new is added, however small.

## Steps

1. **Find the branch's purpose.** Find the default branch with `git symbolic-ref --short refs/remotes/origin/HEAD` (strip `origin/`; if that fails, try `main`, then `master`). From the README, the last finished tasks in `.cockpit/history.json` and `git diff <default>...HEAD --stat`, say in one sentence what this branch is for. Everything else is secondary.
2. **Run the checks.** Run the project's own checks (its test, lint and type-check commands, from the README, `package.json` scripts, `Makefile` or CI file). Write each command and its result down.
3. **Fix only what breaks the purpose.** A failing test or a crash on it gets the smallest fix at its cause. Anything else that fails is listed, not fixed.
4. **Propose what to switch off, and ask.** List the unfinished work off the branch's purpose, each with how you would park it (behind its existing switch, or reverted to the default branch's version) and how to bring it back. Ask once, with your guess attached, and change none of it until the developer says yes. Never delete a file, and never touch one this branch did not change.
5. **Run the checks again.** They must pass, or the note says plainly which still fails and why.
6. **Write the note** to `.cockpit/wrapup.md` (Cockpit's folder is kept out of git; say so in the reply), and leave committing to the developer, or to Cockpit's commit card:

```
# Wrap-up · <date>
Works: <the branch's purpose, and the command that shows it>
Checks: <each command and its result>
Parked: <what was switched off with the developer's yes, and how to bring it back, or "nothing">
Known issues: <what still fails, or "none">
Next: <the first thing to do when work resumes>
```

## Reply

Three lines: what works, what was parked, what still fails. Then the command for the developer to commit, e.g. `git commit -am "chore: wrap up"`; you do not commit.
