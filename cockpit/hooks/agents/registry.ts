import type { Agent, PlanItem } from '../../types'
import { slashed } from '../core/text'

// The Agent registry: what matches an agent's start (runExpert, startIn, keepWorktree) to its agent.spawn event
// (agentSpawned, trackAgent, takeWorktree), whichever comes first, with or without an id, however many twins of a type.
// Engine-free: events in, answers out; its state resets in register(). The worktrees themselves are made and removed at
// the edge (worktrees-io.ts)
type Wt = NonNullable<Agent['worktree']>
const fresh = () => ({
  ownStarts: [] as { type: string; prompt: string }[], // spawns started from the pane right now
  handoffs: new Set<string>(), // prompts sent to hand a refused start to Claude
  handoffSeq: 0,
  earlyPlans: new Map<string, PlanItem[]>(), // a task list that came before its agent's row
  isolatedTwin: new Map<string, string>(), // a type's isolated twin
  twinOf: new Map<string, string>(), // and back: a twin's own type
  pendingWorktrees: new Map<string, Wt>(), // worktrees whose agent has no row yet: by agent id, or by folder where the start gave no id
  pendingTwins: new Map<string, Wt[]>(), // twins' worktrees whose start gave no id, by twin type, oldest first
  unmatchedTwins: new Map<string, string[]>(), // twin agents whose spawn came before their start's worktree, by twin type, oldest first
  spawnedIn: new Map<string, string>(), // the folder each spawn event named, for a start that gave no id
  isolating: Promise.resolve() as Promise<unknown>, // twin starts, one at a time
  worktrees: 0, // worktrees Cockpit made, for their ids
  startingPipeline: false, // a pipeline's start in flight
})
let st = fresh()
// A new registration starts with none of the last one's matches: a start and its spawn event belong to one session, and
// the twins are registered again at its session.start (the test kit does not register afresh per test)
export function resetRegistry() {
  st = fresh()
}

// An early task list is held for at most this many ids that never get a row
const EARLY_KEPT = 40

// Own starts: the tool.check hook puts a pane-started spawn to the person
export function startBegun(type: string, prompt: string) {
  const own = { type, prompt }
  st.ownStarts.push(own)
  return () => void st.ownStarts.splice(st.ownStarts.indexOf(own), 1)
}
export const isOwnStart = (type: string, prompt: unknown) => st.ownStarts.some(o => o.type === type && o.prompt === prompt)

// Hand-offs of a refused start to Claude
export const handoffSent = (text: string) => void st.handoffs.add(text)
export const isHandoff = (text: string) => st.handoffs.has(text)
export const takeHandoff = (text: string) => st.handoffs.delete(text)
export const nextHandoff = () => ++st.handoffSeq

// Twins: a type that runs isolated is started as its twin, and is, to everything else, the type it is a twin of
export function twinRegistered(type: string, twin: string) {
  st.isolatedTwin.set(type, twin)
  st.twinOf.set(twin, type)
}
export const twinFor = (type: string) => st.isolatedTwin.get(type)
export const plainType = (type: string) => st.twinOf.get(type) ?? type

// A pipeline's start in flight: a second press while the first expert is still being spawned is refused
// (null), else the call that ends it
export function pipelineStarting() {
  if (st.startingPipeline) return null
  st.startingPipeline = true
  return () => void (st.startingPipeline = false)
}

// Twin starts one at a time: the caller gives the turn back with what this returns
export function takeIsolation(): Promise<() => void> {
  let release = () => {}
  const mine = new Promise<void>(res => (release = res))
  const turn = st.isolating.then(() => release)
  st.isolating = st.isolating.then(() => mine)
  return turn
}
export const nextWorktreeId = () => ++st.worktrees

// A subagent's task list that came before its row (its first plan call can beat the spawn's record)
export function planSeen(id: string, change: (plan: PlanItem[]) => PlanItem[]) {
  // ponytail: ids that never get a row are held to the last 40
  if (st.earlyPlans.size >= EARLY_KEPT && !st.earlyPlans.has(id)) st.earlyPlans.delete(st.earlyPlans.keys().next().value!)
  st.earlyPlans.set(id, change(st.earlyPlans.get(id) ?? []))
}
export function planTaken(id: string) {
  const p = st.earlyPlans.get(id)
  st.earlyPlans.delete(id)
  return p ? { plan: p } : {}
}

// A start handed its agent back, and says whose worktree it made. A worktree Cockpit made (id: the agent's, '' where the
// start gave none): the id, else the agent whose spawn named its folder, else '' (it waits under the folder)
export const ownStarted = (id: string, folder: string) => id || st.spawnedIn.get(slashed(folder)) || ''
// A twin's: the id, else a twin agent whose spawn came first, else null: queued for its type's next spawn event
export function twinStarted(id: string, twin: string, wt: Wt) {
  if (id) return id
  const waiting = st.unmatchedTwins.get(twin)?.shift()
  if (waiting) return waiting
  st.pendingTwins.set(twin, [...(st.pendingTwins.get(twin) ?? []), wt])
  return null
}
// The agent has no row yet: its worktree waits for its spawn (by its id, or by the folder where there is no id)
export const waitFor = (key: string, wt: Wt) => void st.pendingWorktrees.set(key, wt)

// A spawn event for an agent: the worktree that waits for its new row. By its id, by the folder its spawn named, or, for
// a new twin, the next queued for its type; a new twin with none waiting is noted, for its start to find. The early task
// list is taken separately (planTaken), inside the row's own update, so one that comes meanwhile is not left held
export function spawned(a: { id: string; type: string; cwd?: string }, isNew: boolean) {
  if (a.cwd) st.spawnedIn.set(slashed(a.cwd), a.id)
  const key = st.pendingWorktrees.has(a.id) ? a.id : a.cwd && st.pendingWorktrees.has(slashed(a.cwd)) ? slashed(a.cwd) : ''
  const wt = key ? st.pendingWorktrees.get(key) : isNew ? st.pendingTwins.get(a.type)?.shift() : undefined
  if (key) st.pendingWorktrees.delete(key)
  if (isNew && !wt && st.twinOf.has(a.type)) st.unmatchedTwins.set(a.type, [...(st.unmatchedTwins.get(a.type) ?? []), a.id])
  return wt ? { worktree: wt } : {}
}

// A tester a Verify pipeline started on an agent's work is tagged with that agent; a row keeps the tag it has
export function testedAgent(was: Agent | undefined, p: { for?: string; steps: string[]; index: number } | null | undefined, plain: string) {
  return was?.for ?? (p?.for && p.steps[p.index] === plain ? p.for : undefined)
}
