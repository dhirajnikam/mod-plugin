import type { Changed } from '../../types'
import { noTurns, beginTurn, startedTurn, editTurn, openTurn, dropTurn, endTurn } from './flows'
import type { Turns } from './flows'

// The turn book: module state, no engine I/O. What ties a main turn to its flow, and the prompts waiting to open one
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
export const turnBegan = () => void (turns = beginTurn(turns))
export const turnStarted = (changes: Changed[]) => void (turns = startedTurn(turns, changes))
export const turnOpened = (turnId: string, flow: string) => void (turns = openTurn(turns, turnId, flow))
export const turnDropped = () => void (turns = dropTurn(turns))
export const turnEdited = () => void (turns = editTurn(turns))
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
