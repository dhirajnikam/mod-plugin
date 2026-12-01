import type { Flow, Autopilot } from '../../types'
import type { $ } from '../core/core'
import { look, toast, set, note, submitPrompt } from '../core/core'
import { cockpitDir, git } from '../core/repos'
import { slug } from '../core/text'
import { judge, openDecision, reasonsFor, judgeNext } from './decisions'
import { freeRun, haltFor, nextCycle, onRepeatedClaim } from './policy'

// The autopilot: Claude works on one goal, cycle after cycle, each cycle a turn Cockpit sends, until the judges agree it
// is achieved. It pauses for you on what is hard to undo, after three cycles that change nothing, and when you stop it;
// it ends at a budget or a time limit when you set one (none by default)

// The rule the prompts carry. Full: a run with a limit goes on its own, pushes and merges included
const SAFETY = '- Never push, publish, deploy, delete branches, or change settings, permissions or credentials. If the next step needs one of those, ask, and stop the cycle there.'
const FULL_SAFETY = '- Commit your work, push this branch, open a pull request, and merge it once its checks pass. Never force-push, delete branches, deploy, publish a release, or change settings, permissions or credentials: if a step needs one, leave it, note it in the roadmap as left for the person, and go on with the rest. Ask the person nothing.'
const taskRules = (free: boolean) => `How the task runs:
- The roadmap lives in .cockpit/roadmap.md (git-ignored): milestones as "- [ ] <milestone>: <acceptance criteria a test or command can check>", under its title line, which you keep as it is. If it has no milestones yet, study the codebase and well-known open-source projects of the same kind for proven patterns, then write them. Tick a milestone ("- [x]") only when its criteria pass, and add milestones as you learn.
- Each cycle, take the next unticked milestone: run the project's tests first so you know what passed before you, plan, write the test for the milestone's criteria and watch it fail, build until it passes, then verify (run the project's tests and checks; use the cockpit:prover and cockpit:breaker agents for anything non-trivial, and cockpit:reviewer before you tick it). Keep your task list for the cycle.
- Do not redo what the earlier cycles did. Every cycle ticks a milestone or changes code toward one; checking again what already passed is not a cycle's work.
${free ? FULL_SAFETY : SAFETY}
- End your answer with exactly one last line: "AUTOPILOT: CONTINUE <the next milestone>" or "AUTOPILOT: DONE <why every milestone's criteria pass>".`
// What the last four cycles of this goal did, from their flows (each named by its prompt's first line, "Autopilot,
// cycle N. Goal: <goal>"): so a cycle builds on them instead of repeating them; another goal's cycles are left out
function cycleMemory(flows: Flow[], since: number, goal: string) {
  const own = `Goal: ${goal.split('\n')[0]}`
  return flows
    .filter(f => f.startedAt >= since && /^Autopilot, cycle \d+\. /.test(f.task) && f.task.slice(f.task.indexOf('Goal: ')) === own && f.status !== 'running')
    .slice(-4)
    .map(f => {
      const c = f.task.match(/cycle (\d+)/)?.[1] ?? '?'
      const did = f.add || f.del ? `+${f.add} −${f.del} lines` : 'no lines changed'
      return `- cycle ${c}: ${did}${f.ops ? `, ${f.ops} file operations` : ''}${f.commit ? `, committed ${f.commit}` : ''}`
    })
}
function autopilotPrompt(ap: Autopilot, past: string[], free = false) {
  const parts = [ap.cycle === 1 ? `Autopilot, cycle 1. Goal: ${ap.goal}` : `Autopilot, cycle ${ap.cycle}. Goal: ${ap.goal}\nNext: ${ap.next || 'the next unticked milestone in .cockpit/roadmap.md'}`]
  if (past.length) parts.push(`What the earlier cycles of this goal did:\n${past.join('\n')}`)
  if (ap.gaps) parts.push(`The judges found it not done yet. What they said is missing:\n${ap.gaps}\nAdd each as a milestone with criteria a test or command can check and build it, or show in your answer, with the command that proves it, why it is already met.`)
  if ((ap.stuck ?? 0) >= 2) parts.push(`No milestone has been ticked for ${ap.stuck} cycles. Do not repeat the last approach: split the milestone into smaller ones you can tick, or take a different approach.`)
  parts.push(taskRules(free))
  return parts.join('\n\n')
}
// Its milestones, ticked and in all, from the roadmap, and the roadmap's text for the judges
async function roadmapCount($: $) {
  const dir = await cockpitDir($)
  const text = String(dir ? await $.fs.read(`${dir}/roadmap.md`).catch(() => '') : '')
  const all = text.match(/^\s*[-*] \[[ xX]\]/gm) ?? []
  return { done: all.filter(l => /\[[xX]\]/.test(l)).length, total: all.length, text }
}
// A new goal starts on a roadmap of its own: one left by another goal is kept in .cockpit/roadmaps/ and the roadmap
// starts again from its title. One already for this goal (a restart) is kept as it is
async function freshRoadmap($: $, goal: string) {
  const dir = await cockpitDir($)
  if (!dir) return
  const path = `${dir}/roadmap.md`
  const old = String(await $.fs.read(path).catch(() => ''))
  const title = `# Roadmap: ${goal}`
  if (old.split('\n')[0]?.trim() === title) return
  if (old.trim()) await $.fs.write(`${dir}/roadmaps/${slug(old.split('\n')[0]?.replace(/^#\s*(Roadmap:)?\s*/i, '') ?? '') || 'roadmap'}-${await $.clock.now()}.md`, old).catch(() => null)
  await $.fs.write(path, `${title}\n\n`).catch(() => null)
}
// The next turn's prompt: a cycle of the task. One that cannot be sent pauses the run
async function sendCycle($: $) {
  const s = await look($)
  const ap = s.autopilot
  if (!ap || ap.status !== 'running') return
  const free = freeRun(s, ap)
  const text = autopilotPrompt(ap, cycleMemory(s.flows, ap.goalAt ?? ap.at, ap.goal), free)
  submitPrompt($, text, () => stopAutopilot($, 'paused', 'its next cycle could not be sent'))
}

// A goal's fresh start: cycle 1, nothing ticked, nothing carried
const goalStart = (goal: string, goalAt: number) => ({ goal, goalAt, cycle: 1, next: '', stall: 0, done: 0, total: 0, stuck: 0, gaps: '', claims: 0 })
export async function startAutopilot($: $, goal: string, budget = 0, hours = 0) {
  const s = await look($)
  const no = s.autopilot?.status === 'running' ? 'The autopilot is already running: stop it first' : ''
  if (no) return (await toast($, no), no)
  const at = await $.clock.now()
  await freshRoadmap($, goal)
  await set($, { autopilot: { ...goalStart(goal, at), budget, hours, at, costAt: s.cost, status: 'running', why: '' } })
  const fullNote = s.mode !== 'full' ? '' : budget || hours ? ' · Full: on its own until done or the limit' : ' · Full needs a budget or time limit to skip pauses, so it pauses as in Auto'
  await note($, `⟳ Autopilot started: ${goal}${budget ? ` · budget $${budget}` : ' · no budget'}${hours ? ` · ${hours}h` : ''}${fullNote}`)
  // A turn already running ends first; this cycle then starts
  if (!s.isWorking) await sendCycle($)
  return ''
}
export async function stopAutopilot($: $, status: 'paused' | 'stopped' | 'done', why: string) {
  const ap = (await look($)).autopilot
  if (!ap || ap.status !== 'running') return
  await set($, { autopilot: { ...ap, status, why } })
  await note($, `⟳ Autopilot ${status}: ${why}`)
}
export async function resumeAutopilot($: $) {
  const s = await look($)
  if (!s.autopilot || s.autopilot.status === 'running' || s.autopilot.status === 'done') return
  const ap = s.autopilot
  // A resume is your call to go on: the counts that paused it start again
  await set($, { autopilot: { ...ap, status: 'running', why: '', stall: 0, stuck: 0, cycle: ap.cycle + 1 } })
  if (!s.isWorking) await sendCycle($)
}
// A goal reached: the task ends
function finishGoal($: $, why: string) {
  return stopAutopilot($, 'done', why)
}
// The facts the judges weigh a claim of done by: the roadmap, the commits since the run began, what is uncommitted,
// and the end of Claude's own answer
async function doneEvidence($: $, ap: Autopilot, roadmap: string, answer: string) {
  const log = await git($, ['log', '--oneline', '-n', '30', `--since=${new Date(ap.goalAt ?? ap.at).toISOString()}`])
  const stat = await git($, ['diff', '--stat', 'HEAD'])
  return [
    `Goal: ${ap.goal}`,
    `Roadmap (.cockpit/roadmap.md):\n${roadmap.slice(0, 5000) || '(empty)'}`,
    `Commits since this goal began:\n${log.stdout.trim() || '(none)'}`,
    `Uncommitted changes:\n${stat.stdout.trim().slice(-1500) || '(none)'}`,
    `The end of Claude's answer:\n${answer.trim().slice(-1500)}`,
  ].join('\n\n')
}
// A main turn ended while the autopilot runs: read its last lines, check the limits, then send the next cycle, put a
// claim of done to the judges
export async function autopilotTurnEnd($: $, answer: string, changed: boolean, aborted: boolean, turnAt: number) {
  const s = await look($)
  const ap = s.autopilot
  if (!ap || ap.status !== 'running') return
  const now = await $.clock.now()
  const halt = haltFor(ap, s.cost, now, aborted)
  if (halt) return stopAutopilot($, halt.status, halt.why)
  // A question or next step from this turn is the judges' or yours: their reply, or yours, drives the next turn
  const asked = s.waiting !== '' || s.decisions.some(d => d.at >= turnAt && d.kind === 'next')

  const { done, total, text: roadmap } = await roadmapCount($)
  const c = nextCycle(ap, s.mode, { answer, changed, done, total })
  const { claim, allTicked } = c
  await set($, { autopilot: { ...ap, ...c.patch } })
  if (asked) return
  if (c.action === 'pause') return stopAutopilot($, 'paused', c.why)
  if (c.retry) {
    await note($, `⟳ ${c.retry.why}: going on with another approach (Full)`)
    await set($, st => ({ autopilot: st.autopilot && { ...st.autopilot, ...c.retry!.patch } }))
  }
  if (c.action === 'judgeDone') {
    const id = `ap-${now}-${ap.cycle}`
    const q = `Is this goal fully achieved? Goal: ${ap.goal}. The claim: ${claim || 'done'}. Roadmap: ${done} of ${total} milestones ticked.`
    await openDecision($, id, q, ['Done', 'Not done yet'], now)
    const evidence = await doneEvidence($, ap, roadmap, answer)
    const win = await judge($, id, q, [{ label: 'Done', description: 'every milestone is ticked and the evidence shows its criteria pass' }, { label: 'Not done yet', description: 'something in the goal or the roadmap is unfinished or unproven by the evidence' }], true, evidence)
    if (win === 'Done' && allTicked) return finishGoal($, `the judges agree: ${claim || 'the goal is reached'}`)
    const d = (await look($)).decisions.find(x => x.id === id)
    const said = d ? reasonsFor(d, 1).slice(0, 5) : []
    // No roadmap is no proof: done is claimed against milestones a check can pass
    const gaps =
      total === 0 ? '- .cockpit/roadmap.md has no milestones: write them, with criteria a test or command can check, and tick each that passes'
      : win === 'Done' ? `- ${total - done} of ${total} milestones in the roadmap are still unticked`
      : said.map(r => `- ${r}`).join('\n') || '- the evidence does not show every milestone passing'
    // A second claim in a row on a finished roadmap that took in none of the judges' points: arguing again would only
    // repeat the last cycles, so the task stops for you, and a free run ends as built with the points noted
    if ((ap.claims ?? 0) >= 1 && allTicked && total <= ap.total) {
      if (onRepeatedClaim(ap, s.mode) === 'finish') return finishGoal($, `built; the judges still name open points: ${gaps.replace(/\n/g, ' ')}`)
      return stopAutopilot($, 'paused', `every milestone is ticked but the judges still find it not done: ${gaps.replace(/\n/g, ' ')}`)
    }
    await set($, st => ({ autopilot: st.autopilot && { ...st.autopilot, cycle: st.autopilot.cycle + 1, gaps, claims: allTicked ? (st.autopilot.claims ?? 0) + 1 : 0 } }))
    return sendCycle($)
  }
  await set($, st => ({ autopilot: st.autopilot && { ...st.autopilot, cycle: st.autopilot.cycle + 1, gaps: '', claims: 0 } }))
  await sendCycle($)
}
// The next-step box at a turn's end goes to the judges; the autopilot waits for you on what they cannot decide
export async function nextStep($: $, input: Record<string, unknown>) {
  const piloting = (await look($)).autopilot?.status === 'running'
  const waits = await judgeNext($, input)
  if (waits && piloting) await stopAutopilot($, 'paused', `a decision waits for you: ${waits}`)
}
