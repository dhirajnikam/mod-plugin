---
name: wrapup
description: Use when a deadline is close and the work must simply work - "wrap it up", "I have until 5pm", "make it shippable", "stop adding, finish". Gets the main path working from a clean start, hides or removes what is half done, and leaves a short note. No new features.
---

# Wrapup

Finish what is here so it works, then stop. No new features, however small.

## Steps

1. **Find the main path.** From the README, the last finished tasks in `.cockpit/history.json` and `git diff main...HEAD --stat`, name in one sentence what this branch is for. Everything else is secondary.
2. **Run it from clean.** Run the project's own checks (its test, lint and type-check commands, from the README, `package.json` scripts, `Makefile` or CI file). Write each command and its result down.
3. **Fix only what blocks the main path.** A failing test or a crash on the main path gets the smallest fix at its cause. Anything else that fails is listed, not fixed.
4. **Cut what is half done.** Code that is unfinished and off the main path is hidden behind its existing switch, or removed cleanly if it has none. Never delete work that is finished, and never delete a file you did not change on this branch.
5. **Run the checks again.** They must pass, or the note says plainly which still fails and why.
6. **Write the note** to `WRAPUP.md` at the repository root (say so in the reply), and leave committing to the developer, or to Cockpit's commit card:

```
# Wrap-up · <date>
Works: <the main path, and the command that shows it>
Checks: <each command and its result>
Hidden or removed: <what, and how to bring it back>
Known issues: <what still fails, or "none">
Next: <the first thing to do when work resumes>
```

## Reply

Three lines: what works, what was cut, what still fails. Then one question with your guess attached, e.g. "Commit this as `chore: wrap up`? (yes)".
