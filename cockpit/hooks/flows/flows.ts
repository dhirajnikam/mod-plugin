import { cut, workOf } from '../core/text'
import type { PlanItem, Ph, Autopilot, Flow, Changed } from '../../types'

// Every step a flow can reach, in order. A flow shows its own template's steps plus any it reaches beyond them
const STEPS = ['Understand', 'Explore', 'Decide', 'Implement', 'Verify', 'Commit', 'Answer']
// The predefined flows: each prompt picks one from its words, and progress is measured against that flow's steps
export const FLOWS: { name: string; label: string; steps: string[]; what: string }[] = [
  { name: 'build', label: 'Build', steps: ['Understand', 'Explore', 'Implement', 'Verify', 'Commit'], what: 'a feature, fix or refactor' },
  { name: 'docs', label: 'Docs', steps: ['Understand', 'Explore', 'Implement', 'Commit'], what: 'README, docs, comments' },
  { name: 'check', label: 'Check', steps: ['Understand', 'Explore', 'Verify', 'Answer'], what: 'review, verify, run the tests' },
  { name: 'answer', label: 'Answer', steps: ['Understand', 'Explore', 'Answer'], what: 'a question, an explanation' },
]
// The flow a prompt is on: from its words, and from what was reached: a question that starts editing files is a Build
export function flowOf(task: string, reached: string[] = [], kind?: string) {
  const t = task.trim().toLowerCase()
  const docs = workOf(t) === 'docs'
  const pick = (name: string) => FLOWS.find(f => f.name === name) ?? FLOWS[0]!
  if (kind && FLOWS.some(f => f.name === kind)) return pick(kind)
  if (reached.includes('Implement')) return pick(docs ? 'docs' : 'build')
  if (/\b(review|check|verify|audit|lint|make sure|run (the )?tests?|does it work)\b/.test(t)) return pick('check')
  if (/\?\s*$/.test(t) || /^(what|why|how|where|which|who|when|is|are|does|can|could|should|explain|show|list|tell|describe|summari[sz]e)\b/.test(t)) return pick('answer')
  return pick(docs ? 'docs' : 'build')
}
// Progress of one flow. Its steps are Claude's own task list while it keeps one (each task's status as Claude set it),
// else the flow template the words of the prompt pick, with any step reached beyond it added. A step done counts 1,
// the one in progress ½: progress is that over the number of steps. A flow picked by hand stands over both
export function progressOf(task: string, reached: string[], isWorking: boolean, kind?: string, plan: PlanItem[] = [], own: { name: string; kind: string }[] = []) {
  const template = !!kind && kind !== 'plan' && kind !== 'task'
  // Steps written for the task: the furthest one whose kind of work was reached is in progress, the ones before it done
  if (own.length && !template && (kind === 'task' || !plan.length)) {
    const last = own.reduce((m, x, i) => (reached.includes(x.kind) ? i : m), -1)
    const steps = own.map((x, i) => ({ name: x.name, st: stepState(i, last, reached.includes(x.kind), isWorking) }))
    const flow = { name: 'task', label: 'Task', steps: steps.map(x => x.name), what: 'steps written for this task' }
    return { flow, steps, ...tallySteps(steps), stepName: steps.find(x => x.st === 'active')?.name ?? (reached.length ? 'Idle' : 'Ready') }
  }
  if (plan.length && !template) {
    const steps = plan.map(p => ({ name: cut(p.text, 48), st: p.st === 'completed' ? 'done' : p.st === 'in_progress' ? 'active' : 'pending' }))
    const flow = { name: 'plan', label: 'Plan', steps: steps.map(x => x.name), what: "Claude's own task list" }
    const t = tallySteps(steps)
    return { flow, steps, ...t, stepName: steps.find(x => x.st === 'active')?.name ?? (t.done === steps.length ? 'Done' : isWorking ? 'Working' : 'Idle') }
  }
  const flow = flowOf(task, reached, template ? kind : undefined)
  const names = STEPS.filter(n => flow.steps.includes(n) || reached.includes(n))
  const last = names.reduce((m, name, i) => (reached.includes(name) ? i : m), -1)
  const steps = names.map((name, i) => ({ name, st: stepState(i, last, reached.includes(name), isWorking) }))
  return { flow, steps, ...tallySteps(steps), stepName: steps.find(x => x.st === 'active')?.name ?? (reached.length ? 'Idle' : 'Ready') }
}
// A step's state on a template or written steps: the furthest one reached is in progress while the turn runs and done
// after; one before it is done if its work was reached, else skipped (shown so, and left out of the count)
function stepState(i: number, last: number, isReached: boolean, isWorking: boolean) {
  if (i > last) return 'pending'
  if (i === last) return isWorking ? 'active' : 'done'
  return isReached ? 'done' : 'skipped'
}
// Progress: (steps done + ½ × steps in progress) ÷ the steps that count, a skipped one not among them
function tallySteps(steps: { st: string }[]) {
  const done = steps.filter(x => x.st === 'done').length
  const active = steps.filter(x => x.st === 'active').length
  const skipped = steps.filter(x => x.st === 'skipped').length
  const total = steps.length - skipped
  return { done, active, skipped, total, pct: total ? Math.round(((done + active / 2) / total) * 100) : 0 }
}
// Steps a model wrote for a task, kept only where each names a known kind of work
export function parseSteps(text: string) {
  try {
    const arr = JSON.parse(text.match(/\[\s*\{[\s\S]*\]/)?.[0] ?? '[]') as { step?: unknown; kind?: unknown }[]
    return arr
      .map(x => ({ name: String(x.step ?? '').trim().slice(0, 60), kind: STEPS.find(k => k.toLowerCase() === String(x.kind ?? '').toLowerCase()) ?? '' }))
      .filter(x => x.name && x.kind)
      .slice(0, 7)
  } catch {
    return []
  }
}
export const progress = (s: Ph) => {
  const f = s.flows[s.flows.length - 1]
  // Before the first prompt there is no task, so nothing has progressed (a pipeline started by hand included)
  if (!f) return progressOf('', [], false)
  return progressOf(s.task, s.reached, s.isWorking, f.kind, f.plan, f.steps)
}
// "Step N of M", the same number wherever it is said: the step in progress by its place among all the flow's steps (a
// skipped one keeps its place); with none in progress, the one after those done. None before a flow has steps that count
export function stepNo(p: { steps: { st: string }[]; done: number; total: number }) {
  if (!p.steps.length || !p.total) return undefined
  const at = p.steps.findIndex(x => x.st === 'active')
  return { n: (at >= 0 ? at : Math.min(p.done, p.steps.length - 1)) + 1, of: p.steps.length }
}
// The autopilot in a few words, the same in the Overview's heading and the band: the cycle it is on, or how it ended
export function autopilotWords(ap: Autopilot) {
  return `⟳ Autopilot · ${ap.status !== 'running' ? ap.status : `cycle ${ap.cycle}`}`
}
// Claude's task list after one of its plan tools: TodoWrite sends the whole list; TaskCreate adds one (its id is in the
// result), TaskUpdate changes or deletes one by id. An update to a task of an earlier prompt's plan carries that plan over
export function applyPlan(plan: PlanItem[], tool: string, input: Record<string, unknown>, result: unknown, earlier: PlanItem[][] = []): PlanItem[] {
  const st = (x: unknown): PlanItem['st'] => (x === 'completed' || x === 'in_progress' ? x : 'pending')
  // This app's task list: items replace it; advance finishes the task in progress and starts the next; done and start
  // name tasks by their 1-based place; the turn's wrap-up ticks off the rest
  if (tool === 'mcp__ccd_turn__update_plan') {
    if (Array.isArray(input.items)) return (input.items as Record<string, unknown>[]).map((t, i) => ({ id: `p${i}`, text: String(t.content ?? ''), st: st(t.status) })).filter(p => p.text)
    let next = plan.map(p => ({ ...p }))
    if (input.advance === true) {
      const at = next.findIndex(p => p.st === 'in_progress')
      if (at >= 0) next[at] = { ...next[at]!, st: 'completed' }
      const go = next.findIndex((p, i) => i > at && p.st === 'pending')
      if (go >= 0) next[go] = { ...next[go]!, st: 'in_progress' }
    }
    for (const n of Array.isArray(input.done) ? (input.done as number[]) : []) if (next[n - 1]) next[n - 1] = { ...next[n - 1]!, st: 'completed' }
    if (typeof input.start === 'number' && next[input.start - 1]) next = next.map((p, i) => (i === (input.start as number) - 1 ? { ...p, st: 'in_progress' } : p.st === 'in_progress' ? { ...p, st: 'completed' } : p))
    return next
  }
  if (tool === 'mcp__ccd_turn__wrap_up') return plan.map(p => ({ ...p, st: 'completed' as const }))
  if (tool === 'TodoWrite') {
    const todos = Array.isArray(input.todos) ? (input.todos as Record<string, unknown>[]) : []
    return todos.map((t, i) => ({ id: `t${i}`, text: String(t.content ?? ''), st: st(t.status) })).filter(p => p.text)
  }
  if (tool === 'TaskCreate') {
    const id = String(((result as { task?: { id?: unknown } } | undefined)?.task?.id) ?? `c${plan.length}`)
    return [...plan.filter(p => p.id !== id), { id, text: String(input.subject ?? ''), st: 'pending' as const }].filter(p => p.text)
  }
  if (tool === 'TaskUpdate') {
    const id = String(input.taskId ?? '')
    const base = plan.some(p => p.id === id) ? plan : earlier.slice().reverse().find(e => e.some(p => p.id === id)) ?? plan
    if (input.status === 'deleted') return base.filter(p => p.id !== id)
    return base.map(p => (p.id === id ? { ...p, ...(input.subject ? { text: String(input.subject) } : {}), ...(input.status ? { st: st(input.status) } : {}) } : p))
  }
  return plan
}
// An agent's progress from its own task list: done of all, and the task it is on (the next one when none is started)
export function planProgress(plan: PlanItem[] = []) {
  const done = plan.filter(p => p.st === 'completed').length
  const now = plan.find(p => p.st === 'in_progress') ?? plan.find(p => p.st === 'pending')
  return { done, total: plan.length, now: now?.text ?? '' }
}

// ---- The flow lifecycle: every write to a flow goes through here ----

// Which flow a write means, one rule per intent: 'last' is the newest flow, running or not (a commit, a plan or a
// Verify counts toward the flow just closed too); 'running' is the newest, and only while it runs (a tool's lines, a
// decision); any other string is that flow's id (a turn's own flow, whatever opened since)
export type FlowAt = 'last' | 'running' | string

// The flows with the one `at` names patched by fn (its fields, or a function of the flow); no such flow, no change
export function patchFlow(flows: Flow[], at: FlowAt, fn: Partial<Flow> | ((f: Flow) => Partial<Flow>)): Flow[] {
  return flows.map((f, i) => {
    const hit = at === 'last' ? i === flows.length - 1 : at === 'running' ? i === flows.length - 1 && f.status === 'running' : f.id === at
    return hit ? { ...f, ...(typeof fn === 'function' ? fn(f) : fn) } : f
  })
}

// The step added to a flow's reached, once
const withStep = (f: Flow, step: string): Partial<Flow> => (f.reached.includes(step) ? {} : { reached: [...f.reached, step] })
// A step reached: the state's mirror and the last flow's
export const reachStep = (s: Ph, step: string) => ({ reached: s.reached.includes(step) ? s.reached : [...s.reached, step], flows: patchFlow(s.flows, 'last', f => withStep(f, step)) })
// A commit made: the last flow keeps its sha and has reached Commit, as the mirror has
export const committedFlow = (s: Ph, sha: string) => ({ ...reachStep(s, 'Commit'), flows: patchFlow(s.flows, 'last', f => ({ commit: sha, ...withStep(f, 'Commit') })) })
// The line the band shows for what is happening; and the working mark cleared (the turn is over, however it ended)
export const activityNow = (activity: string): Partial<Ph> => ({ activity })
export const workStopped = (): Partial<Ph> => ({ isWorking: false })

// A prompt opens its flow: the one running is stopped, the state's mirror fields (task, working mark, steps reached)
// start over. Kept to the last 30
export function openedFlow(s: Ph, id: string, task: string, now: number): Partial<Ph> {
  const open: Flow = { id, task, startedAt: now, status: 'running', reached: ['Understand'], ops: 0, add: 0, del: 0, decisions: 0, commit: '', costAt: s.cost }
  return { task, turnStart: now, isWorking: true, activity: 'Reading the request', reached: ['Understand'], flows: [...s.flows.map(f => (f.status === 'running' ? { ...f, status: 'aborted' as const, endedAt: now } : f)), open].slice(-30) }
}

// A refused prompt's flow taken back (was: the state before it opened): the flow it stopped runs again as it did
export function droppedFlow(s: Ph, id: string, was: Ph): Partial<Ph> {
  const flows = s.flows
    .filter(f => f.id !== id)
    .map(f => {
      if (f.status !== 'aborted' || !was.flows.some(w => w.id === f.id && w.status === 'running')) return f
      const { endedAt: _, ...open } = f
      return { ...open, status: 'running' as const }
    })
  return { task: was.task, turnStart: was.turnStart, isWorking: was.isWorking && flows.at(-1)?.status === 'running', activity: was.activity, reached: was.reached, flows }
}

// A turn that carries on the last flow: it runs again, one turn more, its plan and steps kept
export function resumedFlow(s: Ph, now: number): Partial<Ph> {
  const f = s.flows[s.flows.length - 1]!
  const { endedAt: _, ...open } = f
  return { task: f.task, turnStart: now, isWorking: true, activity: 'Carrying on', reached: f.reached, flows: [...s.flows.slice(0, -1), { ...open, status: 'running' as const, turns: (f.turns ?? 1) + 1 }] }
}

// A main-loop tool call as it starts: the running flow counts it and the step it reaches; the mirror keeps the step
export function toolFlow(s: Ph, step: string | null, op: { add?: number; del?: number } | null, activity?: string): Partial<Ph> {
  return {
    ...(activity === undefined ? {} : activityNow(activity)),
    ...(step && !s.reached.includes(step) ? { reached: [...s.reached, step] } : {}),
    flows: patchFlow(s.flows, 'running', f => ({ ops: f.ops + (op ? 1 : 0), ...(step ? withStep(f, step) : {}) })),
  }
}

// An edit that went through at `at`, the main loop's or a subagent's: its lines count and the running flow was last
// edited then. A refused or failed edit changed nothing, so it never gets here
export function editLanded(s: Ph, op: { add?: number; del?: number } | null, at: number): Partial<Ph> {
  return { flows: patchFlow(s.flows, 'running', f => ({ add: f.add + (op?.add ?? 0), del: f.del + (op?.del ?? 0), editAt: at })) }
}

// A test run succeeded at `at`: every change edited before it, this session's and the history's, counts as tested
export function testedAll(s: Ph, at: number): Partial<Ph> {
  return markAll(s, at, 'testAt')
}
// A test run whose result could not be judged (piped on, in the background, output that says neither): the changes
// before it are neither tested nor untested, so the tip leaves them out instead of accusing them
export function ranAll(s: Ph, at: number): Partial<Ph> {
  return markAll(s, at, 'ranAt')
}
// A run of one file or test passed at `at`: only the running task, if edited before it, counts as tested
export function testedRunning(s: Ph, at: number): Partial<Ph> {
  return { flows: patchFlow(s.flows, 'running', f => (typeof f.editAt === 'number' && f.editAt <= at ? { testAt: at } : {})) }
}
// A test run failed at `at`: the changes before it are marked so, and a run that could not be judged before it no
// longer hides them (a mark, not a deletion, so a save that merges an older copy cannot bring the hiding back)
export function unjudged(s: Ph, at: number): Partial<Ph> {
  return markAll(s, at, 'failAt')
}
function markAll(s: Ph, at: number, key: 'testAt' | 'ranAt' | 'failAt'): Partial<Ph> {
  const mark = (f: Flow) => (typeof f.editAt === 'number' && f.editAt <= at && (f[key] ?? 0) < at ? { ...f, [key]: at } : f)
  return { past: s.past.map(mark), flows: s.flows.map(mark) }
}

// The main turn of flow `id` ends. A prompt sent as the turn ended may already have opened the next (and closed this
// one as stopped): that one's steps and its working mark are not this turn's to end
export function endedFlow(s: Ph, id: string, e: { isAborted?: boolean | undefined; durationMs: number }, now: number): Partial<Ph> {
  const isLast = s.flows.at(-1)?.id === id
  const mine = s.flows.find(f => f.id === id)
  const was = isLast ? s.reached : (mine?.reached ?? [])
  const reached = !e.isAborted && was.length && flowOf(isLast ? s.task : (mine?.task ?? ''), was, mine?.kind).steps.includes('Answer') && !was.includes('Answer') ? [...was, 'Answer'] : was
  return {
    ...(isLast || s.flows.at(-1)?.status !== 'running' ? { isWorking: false, activity: 'Done' } : {}),
    ...(isLast ? { reached } : {}),
    flows: s.flows.map(f => (f.id === id && (f.status === 'running' || (!isLast && f.status === 'aborted')) ? { ...f, status: e.isAborted ? ('aborted' as const) : ('done' as const), endedAt: now, reached, ms: (f.turns ?? 1) > 1 && typeof f.ms === 'number' ? f.ms + e.durationMs : e.durationMs } : f)),
  }
}

// The repository's changes as one text: a turn changed files when it differs at the turn's end, however the turn
// edited them (Edit and Write, a shell command, a script, a formatter)
export const changesOf = (c: { path: string; meta: string }[]) => c.map(x => `${x.path} ${x.meta}`).join('\n')

// ---- The turn lifecycle: what ties a main turn to its flow, as pure steps on one book ----

// changed: a tool of the running turn edited a file; atStart: the repo's changes when the turn began (null: no prompt
// of this load began it, so a reload never commits what no turn of its changed); lines: each file's lines then;
// cur: the flow of the running turn; byTurn: the same by turn id, so a turn's end finds its own flow when the next
// turn began first
export type Turns = { changed: boolean; atStart: string | null; lines: Changed[]; cur: string; byTurn: [string, string][] }
export const noTurns = (): Turns => ({ changed: false, atStart: null, lines: [], cur: '', byTurn: [] })

// A turn begins in a flow opened or resumed: nothing of its own changed yet; startedTurn then keeps the repo as it
// stood, which its end compares with
export const beginTurn = (t: Turns): Turns => ({ ...t, changed: false })
// The repo as the flow's opening read it: set after the opening, so an edit that landed meanwhile is not forgotten
export const startedTurn = (t: Turns, changes: Changed[]): Turns => ({ ...t, lines: changes, atStart: changesOf(changes) })
// A tool of the running turn edited a file
export const editTurn = (t: Turns): Turns => ({ ...t, changed: true })
// The running turn's own flow is known, for its end (the last 20 turns are kept: a turn whose end never came leaves one)
export const openTurn = (t: Turns, turnId: string, flow: string): Turns => ({ ...t, cur: flow, byTurn: turnId ? [...t.byTurn.filter(([k]) => k !== turnId), [turnId, flow] as [string, string]].slice(-20) : t.byTurn })
// A prompt refused beneath: no turn runs, so nothing to compare
export const dropTurn = (t: Turns): Turns => ({ ...t, atStart: null })
// The turn ends; its figures come out first. A turn with no start of its own here (a hand-off's) must not end the flow
// of an earlier one, and a next turn that began first keeps its own
export function endTurn(t: Turns, turnId: string): [Turns, { changed: boolean; atStart: string | null; linesWere: Changed[]; flow: string }] {
  const own = t.byTurn.find(([k]) => k === turnId)?.[1]
  return [{ ...t, changed: false, atStart: null, byTurn: t.byTurn.filter(([k]) => k !== turnId), cur: own === undefined || own === t.cur ? '' : t.cur }, { changed: t.changed, atStart: t.atStart, linesWere: t.lines, flow: own ?? t.cur }]
}
