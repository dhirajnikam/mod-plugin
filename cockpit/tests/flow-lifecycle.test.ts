import { expect, test } from 'claude-code/testing'

import type { Flow, Ph } from '../types'
import { register } from '../hooks/register'
import { queuePrompt, takeQueued, carryOnNext, takeCarryOn, turnOpened, turnEnded, turnEdited, resetTurns } from '../hooks/flows/turns'
import { beginning } from '../hooks/flows/flow-hooks'
import { patchFlow, reachStep, openedFlow, droppedFlow, resumedFlow, toolFlow, endedFlow, noTurns, beginTurn, startedTurn, openTurn, dropTurn, endTurn, changesOf } from '../hooks/flows/flows'

const flow = (id: string, status: Flow['status'], more: Partial<Flow> = {}): Flow => ({ id, task: id, startedAt: 1, status, reached: ['Understand'], ops: 0, add: 0, del: 0, decisions: 0, commit: '', costAt: 0, ...more })
const ph = (flows: Flow[], more: Record<string, unknown> = {}) => ({ flows, task: '', turnStart: 0, isWorking: false, activity: '', reached: [] as string[], cost: 0, ...more }) as unknown as Ph
const ch = (path: string) => ({ path, meta: 'M', add: 1, del: 0 }) as never

// Which flow a write means: the newest, the newest while it runs, or the one named
test('patchFlow targets the last flow, the last running one, or one by id', async () => {
  const flows = [flow('a', 'running'), flow('b', 'done')]
  const ids = (fs: Flow[]) => fs.filter(f => f.commit === 'x').map(f => f.id)
  const rows: [Flow[], string[]][] = [
    [patchFlow(flows, 'last', { commit: 'x' }), ['b']],
    [patchFlow(flows, 'running', { commit: 'x' }), []],
    [patchFlow([flow('a', 'done'), flow('b', 'running')], 'running', { commit: 'x' }), ['b']],
    [patchFlow(flows, 'a', { commit: 'x' }), ['a']],
    [patchFlow(flows, 'gone', { commit: 'x' }), []],
    [patchFlow(flows, 'b', f => ({ ops: f.ops + 1, commit: 'x' })), ['b']],
    [patchFlow([], 'last', { commit: 'x' }), []],
  ]
  for (const [got, want] of rows) expect(ids(got)).toEqual(want)
  expect(patchFlow(flows, 'b', f => ({ ops: f.ops + 1 }))[1]!.ops).toBe(1)
})

// The flow writes that also keep the state's mirror fields
test('the flow reducers keep the flow and its mirror fields together', async () => {
  const s = ph([flow('a', 'running', { reached: ['Understand', 'Explore'] })], { reached: ['Understand', 'Explore'], isWorking: true })
  const open = openedFlow(s, 'b', 'do b', 5)
  expect(open.flows!.map(f => [f.id, f.status])).toEqual([['a', 'aborted'], ['b', 'running']])
  expect([open.task, open.isWorking, open.reached]).toEqual(['do b', true, ['Understand']])
  // refused: the flow it stopped runs again, the mirror as before
  const back = droppedFlow(ph(open.flows!), 'b', s)
  expect(back.flows!.map(f => [f.id, f.status])).toEqual([['a', 'running']])
  expect(back.flows![0]).not.toHaveProperty('endedAt')
  expect([back.isWorking, back.reached]).toEqual([true, ['Understand', 'Explore']])
  // carried on: one turn more, plan and steps kept
  const done = ph([flow('a', 'done', { endedAt: 3, turns: 1 })])
  const again = resumedFlow(done, 9)
  expect([again.flows![0]!.status, again.flows![0]!.turns, again.turnStart]).toEqual(['running', 2, 9])
  // a tool: the running flow counts it, a closed one does not
  // Lines count once the edit lands (editLanded), not as the call starts
  expect(toolFlow(s, 'Verify', { add: 2, del: 1 }).flows![0]).toMatchObject({ ops: 1, add: 0, del: 0, reached: ['Understand', 'Explore', 'Verify'] })
  expect(toolFlow(done, null, null).flows![0]!.ops).toBe(0)
  expect(reachStep(done, 'Commit').flows[0]!.reached).toEqual(['Understand', 'Commit'])
})

// A turn's end names its flow: an end after the next begin must close its own flow, not the newer one
test('endedFlow closes the flow it names, even after the next flow began', async () => {
  const s = ph([flow('a', 'running', { reached: ['Understand'] })], { task: 'a', reached: ['Understand'], isWorking: true })
  const e = { durationMs: 40 }
  const own = endedFlow(s, 'a', e, 10)
  expect([own.flows![0]!.status, own.flows![0]!.ms, own.isWorking]).toEqual(['done', 40, false])
  // b opened and stopped a; a's end comes late: a closes, b keeps running and working
  const next = openedFlow(s, 'b', 'b', 11)
  const late = endedFlow({ ...s, ...next } as Ph, 'a', e, 12)
  expect(late.flows!.map(f => f.status)).toEqual(['done', 'running'])
  expect(late).not.toHaveProperty('isWorking')
  expect(endedFlow(s, 'a', { durationMs: 1, isAborted: true }, 10).flows![0]!.status).toBe('aborted')
})

// begin, carry, drop and end, with turn ids interleaved
test('the turn lifecycle pairs each turn with its own flow', async () => {
  let t = noTurns()
  t = startedTurn(beginTurn(t), [ch('x.ts')])
  expect([t.atStart, t.changed]).toEqual([changesOf([ch('x.ts')]), false])
  t = openTurn(t, 't1', 'f1')
  t = { ...t, changed: true }
  // a drop leaves nothing to compare, and an end with no figures of this turn's own
  expect(dropTurn(t).atStart).toBeNull()
  // t2 begins before t1 ends
  t = openTurn(startedTurn(beginTurn(t), [ch('y.ts')]), 't2', 'f2')
  const [afterEnd, mine] = endTurn(t, 't1')
  expect(mine.flow).toBe('f1')
  expect(afterEnd.cur).toBe('f2')
  expect(afterEnd.byTurn).toEqual([['t2', 'f2']])
  // t2's end finds its flow and clears the current one
  const [clear, two] = endTurn(afterEnd, 't2')
  expect([two.flow, clear.cur, clear.atStart, clear.changed]).toEqual(['f2', '', null, false])
  // a hand-off's turn (no start here) falls back on the current flow and ends it
  const [kept, hand] = endTurn(openTurn(noTurns(), 't9', 'f9'), 'unknown')
  expect([hand.flow, kept.cur]).toEqual(['f9', ''])
  // the entries of turns that never ended are capped
  let many = noTurns()
  for (let i = 0; i < 25; i++) many = openTurn(many, `t${i}`, `f${i}`)
  expect([many.byTurn.length, many.byTurn[0]![0]]).toEqual([20, 't5'])
})

// The turn book lives at module level: a fresh registration must not inherit the last one's prompts, turns or carry-on
test('a fresh registration starts with none of the last one\'s queued prompts, carry-on or open turns', async () => {
  queuePrompt('typed over a turn that never started')
  carryOnNext()
  turnOpened('t-old', 'f-old')
  register((() => Promise.resolve()) as never, {} as never)
  expect(takeQueued('typed over a turn that never started')).toBe(false)
  expect(takeCarryOn()).toBe(false)
  expect(turnEnded('t-old').flow).toBeFalsy()
})

// An edit that lands while a turn's flow is still opening (the repo is read first) counts for that turn: beginning a
// turn clears `changed` before the await, so the edit is not lost to a clear that comes after it
test('an edit that lands while the flow opens still counts for the turn', async () => {
  resetTurns()
  let open: (f: { changes: never[] }) => void = () => {}
  const turn = beginning(new Promise<{ changes: never[] }>(r => (open = r)))
  turnEdited()
  open({ changes: [] })
  await turn
  turnOpened('t1', 'f1')
  expect(turnEnded('t1').changed).toBe(true)
})
