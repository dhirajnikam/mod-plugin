---
name: ship-check
description: Use before a push, a pull request or a release - "ship check", "is this ready to push", "pre-flight before PR", "can I merge this". Reviews the branch's diff against a short list of what most often breaks a ship, runs the project's checks, and answers ready or not with the reasons. Changes nothing.
---

# Ship check

Answer one question: can this branch go out as it is? Read and run checks; never change files, commit or push.

## Steps

1. **The diff.** The default branch is `git symbolic-ref --short refs/remotes/origin/HEAD` without `origin/` (if that fails, try `main`, then `master`). Then `git diff <default branch>...HEAD --stat`, then the diff itself. Uncommitted changes count too: `git status --short`.
2. **The checks.** Run the project's own test, lint and type-check commands (from the README, `package.json` scripts, `Makefile`, or the CI file). Note each command and its exit code.
3. **The list.** Look through the diff for each of these, and note the file and line of anything found:
   - secrets or keys, `.env` files, credentials in config
   - debug leftovers: `console.log`, `print(` used for debugging, `debugger`, `TODO`/`FIXME` added on this branch, commented-out blocks
   - tests: changed logic with no test changed or added next to it; a test skipped or deleted
   - a dependency added or bumped (lockfile changed): is it used, and is it needed
   - migrations, config or schema changes without a note on how to roll back
   - user-facing text or behaviour changed without the README, docs or changelog following
   - files that are not part of this change (generated output, editor files, large binaries)
4. **The branch.** Behind the default branch? `git rev-list --count HEAD..origin/<default>`. Conflicts? Pull request checks, if `gh` is signed in.

## Answer

```
Ready: <yes | no>
Checks: <command → pass/fail, one per line>
Blockers: <file:line · what · the fix>   (or "none")
Worth a look: <smaller things, at most three>   (or "none")
```

- "Ready: yes" only with every check passing and no blocker. A check you could not run is a blocker until it runs.
- Blockers first, by how badly they would hurt in production.
- Then the commands for the developer to run when it is ready (`git push -u origin <branch>`, `gh pr create`). Do not offer to run them and do not run them.
