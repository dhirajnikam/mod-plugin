import type { Changed, FileOp, Ph } from '../types'
import type { $ } from './core/core'
import { look, set } from './core/core'
import { repoRoot } from './core/repos'
import { measure } from './core/session'
import { syncAgents, workChanged } from './agents/agents'
import { planSeen } from './agents/registry'
import { refreshRepo, followEdit } from './git/git'
import { snapTurn } from './git/turns-io'
import { stopAutopilot, autopilotTurnEnd } from './judges/autopilot'
import { updateMemory, loadProject, syncMemory } from './memory/memory-io'
import { applyPlan, patchFlow, openedFlow, droppedFlow, resumedFlow, toolFlow, endedFlow, changesOf, testedAll, ranAll, testedRunning, unjudged } from './flows/flows'
import { saveHistory } from './core/history'
import { onFlow } from './flows/flows-io'
import { stepOf, activityOf, isEditTool, isTestRun, testExitCounts, outcomeOf, isNarrowRun } from './flows/tools'

// The flow-opening half of a prompt: a new flow, the repo read first; returns its id and the repo's changes as they
// stood, to compare at the turn's end
export async function openFlow($: $, text: string, now: number) {
  await refreshRepo($)
  const changes = (await look($)).repo.changed
  const id = `f${now}`
  const task = text.trim().split('\n')[0] ?? ''
  await set($, s => openedFlow(s, id, task, now))
  return { id, changes }
}

// The flow openFlow opened, taken back for a prompt that was refused: no turn runs. was: the state before openFlow
// A flow that was running then, and that openFlow closed to open this one, runs again as it did
export function dropFlow($: $, id: string, was: Ph) {
  return set($, s => droppedFlow(s, id, was))
}

// A turn that carries on the last flow: it runs again, one turn more, its plan and steps kept
export async function resumeFlow($: $, now: number) {
  await refreshRepo($)
  const changes = (await look($)).repo.changed
  await set($, s => resumedFlow(s, now))
  return { changes }
}

// A main-loop tool call, as it starts: it drives the activity line, the file list and the running flow's steps
export function toolStarted($: $, tool: string, input: Record<string, unknown>, op: FileOp | null) {
  const step = stepOf(tool, input)
  return set($, s => ({
    ...(op ? { ops: [...s.ops, op].slice(-200) } : {}),
    ...toolFlow(s, step, op, activityOf(tool, input)),
  }))
}

// A main-loop tool call that was refused or failed: its first line is kept as the last error
export function toolFailed($: $, tool: string, deny: string | undefined, result: unknown, at: number) {
  const out = deny ? `refused: ${deny}` : typeof result === 'string' ? result : JSON.stringify(result ?? '')
  return set($, { lastError: { tool, text: out.trim().split('\n')[0]?.slice(0, 160) ?? '', at } })
}

// A main-loop tool call that went through: the codebase memory follows an edit, and the repo shown follows one made
// in another found repo
// A main-loop test run that succeeded at `at`: the earlier changes it covers are marked tested and the history saved,
// so the Overview's untested tip clears, here and next session
export async function testsPassed($: $, at: number) {
  await set($, s => testedAll(s, at))
  await saveHistory($)
}

// A shell call that went through: a test run is judged by its own exit when nothing after it can replace that, else by
// what its output says; one that cannot be judged (in the background, or output that says neither) marks the earlier
// changes unknown. A failure never gets here (the call reports an error) or is read as one, and changes nothing
export async function testRunDone($: $, input: Record<string, unknown>, result: unknown, at: number) {
  const cmd = String(input.command ?? '')
  if (!isTestRun(cmd)) return
  const bg = input.run_in_background === true || /(^|[^&])&\s*$/.test(cmd.trim())
  const out = typeof result === 'string' ? result : JSON.stringify(result ?? '')
  const verdict = bg ? 'unknown' : testExitCounts(cmd) ? 'pass' : outcomeOf(out)
  if (verdict === 'fail') return testRunFailed($, input, at)
  const narrow = verdict === 'pass' && isNarrowRun(cmd)
  await sawAsk($, verdict === 'pass' ? (narrow ? 'narrow' : '') : 'unknown')
  // A run of one file or one test covers the task it ran for, not the week
  if (narrow) await set($, s => testedRunning(s, at))
  else if (verdict === 'pass') await testsPassed($, at)
  else await set($, s => ranAll(s, at))
  await saveHistory($)
}

// What the tip's own ask saw, while it is pending: the last test run of its turn decides
async function sawAsk($: $, what: Ph['ui']['testAsk']) {
  await set($, s => (s.ui.testAsk === '' ? {} : { ui: { ...s.ui, testAsk: what === '' ? '' : what } }))
}

// A test run that failed: an earlier run that could not be judged no longer hides the changes before it
export async function testRunFailed($: $, input: Record<string, unknown>, at: number) {
  if (!isTestRun(String(input.command ?? ''))) return
  await sawAsk($, 'failed')
  await set($, s => unjudged(s, at))
  await saveHistory($)
}

export async function toolDone($: $, tool: string, op: FileOp | null) {
  if (!op || !isEditTool(tool)) return
  await updateMemory($, op.path)
  if (op.path) await followEdit($, op.path).catch(() => null)
}

// The main loop's turn ended: its flow closes, the repo and the figures are read again, and what follows a turn
// runs (the autopilot's next cycle, a notice, the testers, the commit, the budget's warning).
// turn: what the hooks kept of it, namely whether a tool of its own edited a file, the repo's changes when it started
// (null: no prompt of this load started it) with each file's lines then, and the flow it started in
export async function mainTurnEnd($: $, e: { isAborted?: boolean | undefined; durationMs: number; answer?: string | undefined; turnId: string }, turn: { changed: boolean; atStart: string | null; linesWere: Changed[]; flow: string }) {
  const now = await $.clock.now()
  // The tip's own ask ended without a test run Cockpit recognised
  await set($, s => (s.ui.testAsk === 'asked' ? { ui: { ...s.ui, testAsk: 'none' } } : {}))
  // Everything here is the flow's the turn started in. A prompt sent as the turn ended may already have opened the
  // next (and closed this one as stopped): that one's steps and its working mark are not this turn's to end
  const flowId = turn.flow || ((await look($)).flows.at(-1)?.id ?? '')
  await set($, st => ({
    // A question the person never answered (the turn was interrupted) waits no longer
    waiting: '',
    // The engine's own figure, the one the TurnDuration row is matched against
    lastTurnMs: e.durationMs,
    ...endedFlow(st, flowId, e, now),
  }))
  await refreshRepo($)
  // The Activity tab's file list, as the turn left the project
  await loadProject($).catch(() => null)
  // The working tree as the turn left it, before any auto-commit
  await snapTurn($, flowId, 'after').catch(() => null)
  await measure($)
  await syncAgents($)
  const s = await look($)
  const didChange = turn.changed || (turn.atStart !== null && s.repo.changed.length > 0 && changesOf(s.repo.changed) !== turn.atStart)
  // The autopilot's next cycle, once this turn's figures are in (cost for its budget, changes for its stall count)
  // A failure here must not leave the run marked running with no next cycle: it pauses, saying why
  await autopilotTurnEnd($, e.answer ?? '', didChange, !!e.isAborted, s.turnStart).catch(err => stopAutopilot($, 'paused', `its turn's end failed: ${String((err as Error)?.message ?? err).slice(0, 120)}`).catch(() => null))
  // Files a shell command or script changed reach the memory here
  if (didChange && s.repo.changed.length) {
    const root = await repoRoot($)
    for (const c of s.repo.changed.slice(0, 40)) await updateMemory($, `${root}/${c.path}`)
  }
  // And the files that came or went that status does not name one by one (a new folder's, a rename's old path)
  if (didChange) await syncMemory($).catch(() => null)
  // The flow's +/− counts what changed in the repository this turn, a shell command's edits too: the lines each file
  // gained since the turn started, or the edits' own count where that is more
  // ponytail: git's numstat leaves untracked files out, so a new file a shell command wrote counts no lines
  if (didChange && turn.atStart !== null) {
    const was = new Map(turn.linesWere.map(c => [c.path, c]))
    const add = s.repo.changed.reduce((n, c) => n + Math.max(0, c.add - (was.get(c.path)?.add ?? 0)), 0)
    const del = s.repo.changed.reduce((n, c) => n + Math.max(0, c.del - (was.get(c.path)?.del ?? 0)), 0)
    await onFlow($, flowId, f => ({ add: Math.max(f.add, add), del: Math.max(f.del, del) }))
  }
  await workChanged($, { by: 'turn', changed: didChange })
}

// The plan after one of Claude's plan tools ran. A task list kept by the main loop is the current flow's; one a
// subagent keeps is that agent's own, its progress
export async function trackPlan($: $, e: { tool: string; agentId?: string }, r: unknown) {
  const { tool, agentId } = e
  // A refused or failed plan call changed no list: a failed TaskCreate has no id, and would leave a ghost task
  if (typeof r !== 'object' || r === null || ('deny' in r && (r as { deny?: unknown }).deny) || ('isError' in r && (r as { isError?: unknown }).isError)) return
  const result = 'result' in r ? (r as { result?: unknown }).result : undefined
  if (agentId) {
    // Row or hold, decided in the one update: a row that lands between a look and a hold would never get the plan
    return set($, s => {
      if (!s.agents.some(a => a.id === agentId)) return void planSeen(agentId, held => applyPlan(held, tool, e as Record<string, unknown>, result)), {}
      return { agents: s.agents.map(a => (a.id === agentId ? { ...a, plan: applyPlan(a.plan ?? [], tool, e as Record<string, unknown>, result) } : a)) }
    })
  }
  await set($, s => ({
    flows: patchFlow(s.flows, 'last', f => ({ plan: applyPlan(f.plan ?? [], tool, e as Record<string, unknown>, result, s.flows.slice(0, -1).map(x => x.plan ?? [])) })),
  }))
}
