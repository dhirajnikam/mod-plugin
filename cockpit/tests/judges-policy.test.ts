import { expect, test } from 'claude-code/testing'

import type { Autopilot, Ph } from '../types'
import { whoDecides, mayPress, onStall, onRepeatedClaim, haltFor, nextCycle, mayResume, mayStartProductOwner } from '../hooks/judges/policy'

// Who decides, per mode: each row is a mode and what it must give, Auto, Ask me, Off and Full, edge cases first
type Mode = Ph['mode']
const modes: Mode[] = ['auto', 'ask', 'off', 'full']
const yes = [{ label: 'Yes' }, { label: 'No' }]
const run = { judgedRun: 0, piloting: false }
const who = (mode: Mode, question: string, replies: { label?: string; action?: string }[] = yes, extra: { multi?: boolean; next?: boolean; judgedRun?: number; piloting?: boolean } = {}) =>
  whoDecides({ mode, judgedRun: extra.judgedRun ?? 0, piloting: extra.piloting ?? false }, [{ question, replies, multi: extra.multi }], extra.next).who
const ap = (o: Partial<Autopilot> = {}): Autopilot => ({ goal: 'g', budget: 0, hours: 0, at: 0, costAt: 0, cycle: 1, status: 'running', why: '', next: '', stall: 0, done: 0, total: 0, ...o })

test('who answers a question, per mode', async () => {
  const q = 'Which parser should we use?'
  const checks: [unknown, unknown][] = [
    // A plain question: the judges in Auto and Full, advice in Ask me, the person with the judges off
    [modes.map(m => who(m, q)).join(), 'judges,advise,person,judges'],
    // Hard to undo: advice in Auto and Ask me, but Full takes a push and a merge, and still advises on a deploy
    [modes.map(m => who(m, 'Push the branch?')).join(), 'advise,advise,person,judges'],
    [modes.map(m => who(m, 'Merge it now?')).join(), 'advise,advise,person,judges'],
    [modes.map(m => who(m, 'Deploy to production?')).join(), 'advise,advise,person,advise'],
    // A reply that is hard to undo makes the question so
    [modes.map(m => who(m, q, [{ label: 'Delete the old one' }, { label: 'Keep it' }])).join(), 'advise,advise,person,advise'],
    // The person's own questions and replies needing their words: the person's, but in Full
    [modes.map(m => who(m, 'Did it look right in your terminal?')).join(), 'person,person,person,judges'],
    [modes.map(m => who(m, q, [{ label: 'Tweak it first' }, { label: 'Ship' }])).join(), 'person,person,person,judges'],
    [modes.map(m => who(m, q, yes, { multi: true })).join(), 'person,person,person,judges'],
    // Fewer than two replies is nothing to choose between
    [modes.map(m => who(m, q, [{ label: 'Only' }])).join(), 'person,person,person,person'],
    // Several questions: one the person's own, or one hard to undo, takes them all
    [whoDecides({ ...run, mode: 'auto' }, [{ question: q, replies: yes }, { question: 'Did you see it?', replies: yes }]).who, 'person'],
    [whoDecides({ ...run, mode: 'auto' }, [{ question: q, replies: yes }, { question: 'Delete it?', replies: yes }]).who, 'advise'],
    [whoDecides({ ...run, mode: 'full' }, [{ question: q, replies: yes }, { question: 'Did you see it?', replies: yes }]).who, 'judges'],
    // A split goes to the most votes only in Full
    [modes.map(m => whoDecides({ ...run, mode: m }, [{ question: q, replies: yes }]).plurality).join(), 'false,false,false,true'],
  ]
  for (const [got, want] of checks) expect(got).toBe(want)
})

test('who answers the next-step box, per mode', async () => {
  const q = 'What next?'
  const next = { next: true }
  const checks: [unknown, unknown][] = [
    [modes.map(m => who(m, q, yes, next)).join(), 'judges,advise,person,judges'],
    // The app's own merge and pull-request buttons: advice, but Full hands them over
    [modes.map(m => who(m, q, [{ label: 'Merge', action: 'merge' }, { label: 'Later' }], next)).join(), 'advise,advise,person,judges'],
    [modes.map(m => who(m, q, [{ label: 'Open PR', action: 'create_pr' }, { label: 'Later' }], next)).join(), 'advise,advise,person,judges'],
    // Three answered in a row: the next is the person's in Auto, unless the autopilot runs; Full has no such limit
    [modes.map(m => who(m, q, yes, { ...next, judgedRun: 3 })).join(), 'advise,advise,person,judges'],
    [modes.map(m => who(m, q, yes, { ...next, judgedRun: 3, piloting: true })).join(), 'judges,advise,person,judges'],
    // The run limit belongs to the next-step box, not to a question
    [who('auto', q, yes, { judgedRun: 3 }), 'judges'],
    // Why the judges only advise
    [whoDecides({ ...run, judgedRun: 3, mode: 'auto' }, [{ question: q, replies: yes }], true).why, 'run'],
    [whoDecides({ ...run, mode: 'auto' }, [{ question: 'Push it?', replies: yes }], true).why, 'risky'],
    [whoDecides({ ...run, mode: 'auto' }, [{ question: q, replies: yes }], true).why, ''],
    // A button the person alone presses: Full may take an app action
    [modes.map(m => mayPress(m, 'merge')).join(), 'false,false,false,true'],
    [modes.map(m => mayPress(m, undefined)).join(), 'true,true,true,true'],
  ]
  for (const [got, want] of checks) expect(got).toBe(want)
})

test('which modes resume a run and start a product owner', async () => {
  expect(modes.map(m => mayResume(m)).join()).toBe('false,false,false,true')
  expect(modes.map(m => mayStartProductOwner(m)).join()).toBe('true,false,false,true')
})

test('a stall comes to the same in each mode', async () => {
  const lim = { budget: 5 }
  const task = ap()
  const product = ap({ role: 'product' })
  const checks: [unknown, unknown][] = [
    // Idle cycles: the task pauses, but goes on in Full with a limit; the product owner sets the goal aside
    [modes.map(m => onStall(task, m, 'idle')).join(), 'pause,pause,pause,pause'],
    [modes.map(m => onStall(ap(lim), m, 'idle')).join(), 'pause,pause,pause,retry'],
    [modes.map(m => onStall(product, m, 'idle')).join(), 'setAside,setAside,setAside,setAside'],
    // No goals proposed: the second time pauses, but not in a Full free run
    [modes.map(m => onStall(ap({ stall: 0 }), m, 'scout')).join(), 'retry,retry,retry,retry'],
    [modes.map(m => onStall(ap({ stall: 1 }), m, 'scout')).join(), 'pause,pause,pause,pause'],
    [modes.map(m => onStall(ap({ stall: 1, ...lim }), m, 'scout')).join(), 'pause,pause,pause,retry'],
    // Three goals set aside in a row
    [modes.map(m => onStall(ap({ asides: 2 }), m, 'asides')).join(), 'retry,retry,retry,retry'],
    [modes.map(m => onStall(ap({ asides: 3 }), m, 'asides')).join(), 'pause,pause,pause,pause'],
    [modes.map(m => onStall(ap({ asides: 3, hours: 2 }), m, 'asides')).join(), 'pause,pause,pause,retry'],
    // A second claim of done: the product owner and a Full free run move on
    [modes.map(m => onRepeatedClaim(task, m)).join(), 'pause,pause,pause,pause'],
    [modes.map(m => onRepeatedClaim(ap(lim), m)).join(), 'pause,pause,pause,finish'],
    [modes.map(m => onRepeatedClaim(product, m)).join(), 'finish,finish,finish,finish'],
    // Limits: an interrupt, the budget, the hours
    [haltFor(task, 0, 0, true)?.status, 'paused'],
    [haltFor(ap(lim), 6, 0, false)?.why, 'the $5 budget is spent'],
    [haltFor(ap({ hours: 1 }), 0, 3_600_000, false)?.why, 'the 1h limit is up'],
    [haltFor(ap({ costAt: 3, ...lim }), 6, 1, false), null],
  ]
  for (const [got, want] of checks) expect(got).toBe(want)
})

test('the next cycle follows the turn, per mode', async () => {
  const turn = (answer: string, o: { changed?: boolean; done?: number; total?: number } = {}) => ({ answer, changed: o.changed ?? false, done: o.done ?? 0, total: o.total ?? 0 })
  const act = (a: Autopilot, m: Mode, t: ReturnType<typeof turn>) => nextCycle(a, m, t).action
  const idle = ap({ stall: 2, done: 1, total: 2 })
  const stale = turn('AUTOPILOT: CONTINUE x', { done: 1, total: 2 })
  const c = nextCycle(ap({ done: 1, total: 3 }), 'auto', turn('Did it.\nAUTOPILOT: CONTINUE the parser', { done: 2, total: 3 }))
  const checks: [unknown, unknown][] = [
    // A line read, the counts kept
    [JSON.stringify(c.patch), '{"next":"the parser","stall":0,"stuck":0,"done":2,"total":3}'],
    [c.action, 'send'],
    // A reworded next, nothing changed: a stall, and the previous next kept
    [JSON.stringify(nextCycle(ap({ next: 'old', done: 1, total: 2 }), 'auto', turn('no line', { done: 1, total: 2 })).patch), '{"next":"old","stall":1,"stuck":1,"done":1,"total":2}'],
    // Three idle cycles: pause, retry in a Full free run, set aside for the product owner
    [modes.map(m => act(idle, m, stale)).join(), 'pause,pause,pause,pause'],
    [modes.map(m => act({ ...idle, budget: 9 }, m, stale)).join(), 'pause,pause,pause,send'],
    [nextCycle({ ...idle, budget: 9 }, 'full', stale).retry?.patch.stuck, 2],
    [modes.map(m => act({ ...idle, role: 'product' }, m, stale)).join(), 'setAside,setAside,setAside,setAside'],
    // Twelve cycles of changed code with nothing ticked (six for the product owner) is no progress either
    [modes.map(m => act(ap({ stuck: 11 }), m, turn('', { changed: true }))).join(), 'pause,pause,pause,pause'],
    [act(ap({ stuck: 10 }), 'auto', turn('', { changed: true })), 'send'],
    [act(ap({ stuck: 5, role: 'product' }), 'auto', turn('', { changed: true })), 'setAside'],
    // A claim of done goes to the judges, and a claim on a fully ticked roadmap is no stall
    [modes.map(m => act(ap(), m, turn('AUTOPILOT: DONE all pass', { changed: true, done: 2, total: 2 }))).join(), 'judgeDone,judgeDone,judgeDone,judgeDone'],
    [nextCycle(ap(), 'auto', turn('AUTOPILOT: DONE all pass', { done: 2, total: 2 })).claim, 'all pass'],
    [nextCycle(ap({ stall: 2, done: 2, total: 2 }), 'auto', turn('AUTOPILOT: DONE ok', { done: 2, total: 2 })).action, 'judgeDone'],
    [nextCycle(ap({ stall: 2 }), 'auto', turn('AUTOPILOT: DONE ok')).action, 'pause'],
    [nextCycle(ap(), 'auto', turn('AUTOPILOT: DONE ok', { done: 2, total: 2 })).allTicked, true],
    [nextCycle(ap(), 'auto', turn('AUTOPILOT: DONE ok', { done: 0, total: 0 })).allTicked, false],
  ]
  for (const [got, want] of checks) expect(got).toBe(want)
})
