import { expect, test } from 'claude-code/testing'
import { resetRegistry, twinRegistered, plainType, ownStarted, twinStarted, waitFor, spawned, planSeen, startBegun, isOwnStart, handoffSent, isHandoff, takeHandoff, pipelineStarting, testedAgent, planTaken, takeIsolation } from '../hooks/agents/registry'

const wt = (n: string) => ({ path: '', branch: '', base: 'h', claude: true, before: [n] })

test('a twin is, to everything else, its own type; a reset forgets it', () => {
  resetRegistry()
  twinRegistered('cockpit:builder', 'cockpit:builder-in-worktree')
  expect(plainType('cockpit:builder-in-worktree')).toBe('cockpit:builder')
  expect(plainType('cockpit:builder')).toBe('cockpit:builder')
  resetRegistry()
  expect(plainType('cockpit:builder-in-worktree')).toBe('cockpit:builder-in-worktree')
})

test('a twin start with an id: the spawn first or the start first, the worktree reaches the agent either way', () => {
  resetRegistry()
  twinRegistered('t', 't-in')
  // start first: the id is the owner, it waits for the row, the spawn takes it
  expect(twinStarted('a1', 't-in', wt('x'))).toBe('a1')
  waitFor('a1', wt('x'))
  expect(spawned({ id: 'a1', type: 't-in' }, true)).toEqual({ worktree: wt('x') })
  // taken once
  expect(spawned({ id: 'a1', type: 't-in' }, false)).toEqual({})
  // spawn first: nothing waits, the twin is noted; a start with that id still owns it
  expect(spawned({ id: 'a2', type: 't-in' }, true)).toEqual({})
  expect(twinStarted('a2', 't-in', wt('y'))).toBe('a2')
})

test('a twin start with no id: spawn then start takes the spawned agent; start then spawn queues; two twins of a type pair oldest first', () => {
  resetRegistry()
  twinRegistered('t', 't-in')
  // spawn then start
  spawned({ id: 'a1', type: 't-in' }, true)
  expect(twinStarted('', 't-in', wt('one'))).toBe('a1')
  // start then spawn
  expect(twinStarted('', 't-in', wt('two'))).toBeNull()
  expect(twinStarted('', 't-in', wt('three'))).toBeNull()
  expect(spawned({ id: 'a2', type: 't-in' }, true)).toEqual({ worktree: wt('two') })
  expect(spawned({ id: 'a3', type: 't-in' }, true)).toEqual({ worktree: wt('three') })
  // a row that exists already takes none from the queue
  twinStarted('', 't-in', wt('four'))
  expect(spawned({ id: 'a2', type: 't-in' }, false)).toEqual({})
})

test('a worktree Cockpit made: by id, or by the folder its spawn named where the start gave no id, in either order', () => {
  resetRegistry()
  // spawn (cwd) first, start without id
  spawned({ id: 'a1', type: 'x', cwd: 'C:\\r\\w1' }, true)
  expect(ownStarted('', 'C:/r/w1')).toBe('a1')
  // start without id first: waits under its folder, the spawn names the folder
  expect(ownStarted('', '/r/w2')).toBe('')
  waitFor('/r/w2', wt('w2'))
  expect(spawned({ id: 'a2', type: 'x', cwd: '/r/w2' }, true)).toEqual({ worktree: wt('w2') })
  // with an id the id wins; waiting under the id
  expect(ownStarted('a3', '/r/w3')).toBe('a3')
  waitFor('a3', wt('w3'))
  expect(spawned({ id: 'a3', type: 'x' }, true)).toEqual({ worktree: wt('w3') })
})

test('a task list that comes before the row is held, grows with each change, and is taken once; only the last 40 ids are held', () => {
  resetRegistry()
  const item = (t: string) => ({ t }) as never
  planSeen('a1', p => [...p, item('1')])
  planSeen('a1', p => [...p, item('2')])
  // The spawn match leaves the early list to the row's own update, so a change that comes between the two is not left held
  expect(spawned({ id: 'a1', type: 'x' }, true)).toEqual({})
  planSeen('a1', p => [...p, item('3')])
  expect(planTaken('a1')).toEqual({ plan: [item('1'), item('2'), item('3')] })
  expect(planTaken('a1')).toEqual({})
  for (let i = 0; i < 41; i++) planSeen(`e${i}`, p => [...p, item('x')])
  expect(planTaken('e0')).toEqual({})
  expect(planTaken('e40')).toEqual({ plan: [item('x')] })
})

test('own starts, hand-offs and the pipeline lock are held until reset', () => {
  resetRegistry()
  const end = startBegun('t', 'p')
  expect(isOwnStart('t', 'p')).toBe(true)
  expect(isOwnStart('t', 'other')).toBe(false)
  end()
  expect(isOwnStart('t', 'p')).toBe(false)
  handoffSent('go')
  expect(isHandoff('go')).toBe(true)
  expect(takeHandoff('go')).toBe(true)
  expect(isHandoff('go')).toBe(false)
  const done = pipelineStarting()
  expect(typeof done).toBe('function')
  expect(pipelineStarting()).toBeNull()
  done!()
  expect(typeof pipelineStarting()).toBe('function')
  resetRegistry()
  expect(typeof pipelineStarting()).toBe('function')
})

test("a pipeline's tester is tagged with the agent it tests; a row keeps its own tag", () => {
  const p = { for: 'a9', steps: ['prover', 'breaker'], index: 1 }
  expect(testedAgent(undefined, p, 'breaker')).toBe('a9')
  expect(testedAgent(undefined, p, 'prover')).toBeUndefined()
  expect(testedAgent({ for: 'a1' } as never, p, 'breaker')).toBe('a1')
  expect(testedAgent(undefined, null, 'breaker')).toBeUndefined()
})

test('twin starts take turns, one at a time', async () => {
  resetRegistry()
  const order: string[] = []
  const first = await takeIsolation()
  const second = takeIsolation().then(r => (order.push('second'), r))
  await Promise.resolve()
  expect(order).toEqual([])
  first()
  const r2 = await second
  expect(order).toEqual(['second'])
  r2()
})
