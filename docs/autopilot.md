# Autopilot

The autopilot works on its own, turn after turn, on one goal. Start it with **⟳ Autopilot** in the Agents tab or from the
prompt. Cockpit sends each cycle as a turn of its own, so each is a flow in the Overview.

## Task: one goal, until it is achieved

`/cockpit task [$budget] [hours h] <goal>` (or `/cockpit autopilot …`, the same) sets Claude working on a goal until it
is reached. The goal gets a roadmap of its own in `.cockpit/roadmap.md`: on the first cycle Claude studies the codebase
and well-known open-source projects of the same kind and writes milestones, each with acceptance criteria a test or
command can check. A roadmap another goal left behind is kept in `.cockpit/roadmaps/`. Each cycle then takes the next
milestone: run the tests, plan, write the failing test, build, verify with the tests and the Prover, Breaker and Reviewer, and tick it only when its criteria
pass.

- **Each cycle knows what the earlier ones did**: its prompt lists them (lines changed, files, commits) and asks it not
  to redo them. After two cycles with no milestone ticked it is told to split the milestone or take another approach.
- **It stops when the judges agree.** Claude ends each cycle with `AUTOPILOT: CONTINUE <next milestone>` or
  `AUTOPILOT: DONE <why>`. A claim of done goes to the judges with the evidence: the roadmap, the commits since the run
  began, what is uncommitted, and the end of Claude's answer. The run ends when two thirds vote Done and every
  milestone is ticked (a roadmap with no milestones is never done). Otherwise each judge's reason for Not done goes into the next cycle, which adds them as
  milestones and builds them, or shows why they are met. A second claim in a row on a finished roadmap that took in
  none of the judges' points pauses the run for you instead of arguing on.
- **Limits are yours.** A budget in dollars and a time limit, each optional: leave them out and it runs until it is
  done. The Overview's Autopilot card shows the cycle, the milestones ticked, what the judges said is missing, the
  spend and the time, with ■ Stop, and ▶ Resume when it has paused.
- **It pauses for you** on a decision it must not make (anything that publishes, pushes, deletes, merges, or touches
  settings, permissions or credentials, and a question only you can answer), after three cycles in a row that change
  nothing (a reworded next step is not a change), after twelve that tick no milestone, and when you interrupt a turn.
  Cycles that change code without ticking a milestone go on until then, told after two to split the milestone or
  change approach.
  While it runs, the judges answer Claude's questions and next steps without the usual three-in-a-row limit.

## Full mode: fully on its own

`/cockpit mode full`, then start a task **with a budget or a time limit**
(`/cockpit task $20 4h <goal>`). The run then:

- never pauses for a stall: cycles that change nothing, or tick nothing, are told to take another approach and go on;
  a finished roadmap the judges still doubt twice ends as built, with their points noted;
- commits, pushes its branch, opens a pull request and merges it once its checks pass;
- ends with its session: a new session does not go on with it.

It still stops at its budget or time limit, when you interrupt a turn, and on a step that deletes branches,
force-pushes, deploys, releases, or touches settings, permissions or credentials. Without a budget or time limit Full
keeps the pauses above, since nothing else would ever stop it. Claude's own git commands still go through Claude
Code's permission mode.

## What it does not do

Outside Full mode, it never pushes, publishes, deploys, deletes branches or changes settings, permissions or credentials: a step that needs
one pauses the run for you, whatever the judges would say. Commits follow your Git settings.

[All docs](README.md) · [Project README](../README.md)
