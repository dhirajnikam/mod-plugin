import type { $ } from '../core/core'
import { look, set } from '../core/core'
import type { Changed, Ph } from '../../types'
import { workStopped } from './flows'
import { writeSteps } from './flows-io'
import { turnBegan, turnStarted, turnOpened, turnDropped, carryOnNext, takeCarryOn, queuePrompt, clearQueued, takeQueued } from './turns'
import { openFlow, dropFlow, resumeFlow } from '../turn-io'
import { snapTurn } from '../git/turns-io'

// The hooks' side of the flow lifecycle: which flow a turn belongs to. register.tsx keeps each `on(...)` where the
// engine's order for the event needs it, and calls these for the flow's part of it

// A turn begins: nothing of its own changed yet, then the repository as its flow's opening read it is what its end
// compares with. The first is before the await: a tool of this turn may edit a file while the opening runs
export async function beginning<F extends { changes: Changed[] }>(opening: Promise<F>) {
  turnBegan()
  const flow = await opening
  turnStarted(flow.changes)
  return flow
}

// A prompt that is no task of yours (a command, the engine's own message): the turn it starts carries on the last flow
export function carriesOn(e: { command?: unknown; isMeta?: unknown; text: string }) {
  if (!(e.command || e.isMeta || !e.text.trim())) return false
  carryOnNext()
  return true
}
// Typed over a running turn: that turn and its flow go on; this one opens its flow if a turn starts with it
export const promptQueued = (text: string) => queuePrompt(text.trim())
// Typed when idle, so any prompt typed over an earlier turn has run or was read inside it: its flow opens
export function promptOpens($: $, text: string, now: number) {
  clearQueued()
  return beginning(openFlow($, text, now))
}
// Refused beneath (a settings hook's block, the engine's limit): no turn runs, so no flow either
export function promptRefused($: $, flowId: string, was: Ph) {
  turnDropped()
  return dropFlow($, flowId, was)
}
// The prompt's flow gets its own steps, in the background so the prompt is not held
export function promptStepped($: $, flowId: string, task: string) {
  void writeSteps($, flowId, task).catch(() => null)
}

// Whether this turn carries on the last flow: after a prompt that was no task, or with no prompt text
export const turnCarries = (text: string) => takeCarryOn() || !text.trim()

// Every main turn runs in a flow. A prompt typed over a turn that the engine ran as a turn of its own opens its flow
// now; so does a prompt another plugin's hook kept from Cockpit's prompt.submit. A turn with no prompt of yours (a
// /goal carrying on, a background task's notice, a continuation) carries on the last flow, or opens the goal's flow
// when /goal was set after it ended
export async function turnStarts($: $, text: string, turnId: string, carried: boolean) {
  const t = text.trim()
  const now = await $.clock.now()
  const s = await look($)
  const last = s.flows[s.flows.length - 1]
  const fresh = async (task: string) => {
    const flow = await beginning(openFlow($, task, now))
    promptStepped($, flow.id, task)
  }
  if (t && takeQueued(t)) await fresh(t)
  else if (last?.status !== 'running') {
    const goalAfter = s.goal && (!last || s.goal.at > (last.endedAt ?? last.startedAt))
    if (goalAfter) await fresh(`Goal: ${s.goal!.text}`)
    else if (!carried) await fresh(t)
    else if (last) await beginning(resumeFlow($, now))
  }
  // The working tree as it is before Claude's first tool call, to undo this turn by; the flow is kept for its end,
  // which may run after the next turn has opened another
  const turnFlow = (await look($)).flows.at(-1)?.id ?? ''
  turnOpened(turnId, turnFlow)
  await snapTurn($, turnFlow, 'before').catch(() => null)
}

// Whatever failed in a main turn's end, the turn is over: the band and the timers must not think it still runs
export function turnEndFailed($: $) {
  return set($, { ...workStopped(), waiting: '' }).catch(() => null)
}
