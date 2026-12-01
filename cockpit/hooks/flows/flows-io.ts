import type { $ } from '../core/core'
import { set } from '../core/core'
import type { Flow, Changed } from '../../types'
import { parseSteps, patchFlow, noTurns, beginTurn, openTurn, dropTurn, endTurn } from './flows'
import type { FlowAt, Turns } from './flows'

// Patch the flow `at` names (see FlowAt): the one write to a flow that is nothing else's too
export function onFlow($: $, at: FlowAt, fn: Partial<Flow> | ((f: Flow) => Partial<Flow>)) {
  return set($, st => ({ flows: patchFlow(st.flows, at, fn) }))
}

export function pickFlow($: $, kind: string) {
  return onFlow($, 'last', { kind })
}

// The turn lifecycle's state: one book for the main loop's running turn, and the flow each turn id began in
let turns: Turns = noTurns()
// Prompts typed over a running turn: each opens its flow when a turn of its own starts with it
let queued: string[] = []
// The last prompt was a command or the engine's own: the turn it starts carries on the last flow
let carryOn = false
// A fresh registration starts with none of the last one's turns, as when this state lived in register()'s closure
export function resetTurns() {
  turns = noTurns()
  queued = []
  carryOn = false
}
export const turnBegan = (changes: Changed[]) => void (turns = beginTurn(turns, changes))
export const turnOpened = (turnId: string, flow: string) => void (turns = openTurn(turns, turnId, flow))
export const turnDropped = () => void (turns = dropTurn(turns))
export const turnEdited = () => void (turns = { ...turns, changed: true })
export function turnEnded(turnId: string) {
  const [next, mine] = endTurn(turns, turnId)
  turns = next
  return mine
}
export const carryOnNext = () => void (carryOn = true)
export function takeCarryOn() {
  const was = carryOn
  carryOn = false
  return was
}
export const queuePrompt = (text: string) => void queued.push(text)
export const clearQueued = () => void (queued = [])
export function takeQueued(text: string) {
  const had = queued.includes(text)
  queued = queued.filter(q => q !== text)
  return had
}

// The steps of this prompt's task, written by a quick model in the background; the template stands until they come
export async function writeSteps($: $, flowId: string, task: string) {
  // privacy: flow-steps (docs/privacy.md lists what it sends)
  const r = await $.model
    .complete({
      model: 'haiku',
      maxTokens: 400,
      system: 'You plan coding work. Answer with JSON only.',
      prompt: `Break this task for a coding assistant into 3 to 6 steps, in the order they will happen, each under 7 words and specific to this task (name the files or features where you can). Tag each step with the kind of work that reaches it, one of: Understand, Explore, Decide, Implement, Verify, Commit, Answer. A question ends in Answer; a change to code ends in Verify, then Commit. Answer with JSON only: [{"step": "...", "kind": "..."}].\n\nTask: ${task.slice(0, 800)}`,
    })
    .catch(() => null)
  const steps = r && r.isAnswered ? parseSteps(r.text) : []
  if (steps.length >= 2) await onFlow($, flowId, { steps })
}
