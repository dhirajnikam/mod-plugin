import type { Flow } from '../../types'
import { plain } from '../core/text'

// What the last week of finished work says, for the Overview: a summary, and up to two tips, each with the number it
// rests on and what to do. The section shows only with a tip, as a count alone asks nothing of the developer. The pane
// only draws what this file decides: which tips, which action each carries, and which skills fit the moment

const DAY = 86_400_000
const WEEK = 7 * DAY

export type Tip = { text: string; act: string; action?: 'verify' | 'status' }
export type Week = { summary: string; tips: Tip[] }

// The history is a file anyone can edit: a number that is not one counts as 0, never as text, NaN or 1e308
const num = (x: unknown, max: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(0, Math.trunc(x))) : 0)
const took = (f: Flow) => (typeof f.ms === 'number' && Number.isFinite(f.ms) ? num(f.ms, WEEK) : f.endedAt !== undefined ? num(f.endedAt - f.startedAt, WEEK) : 0)
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
// Cut by characters, not UTF-16 units, so an emoji is never split in half
const cut = (s: string, n: number) => {
  const cs = Array.from(s)
  return cs.length > n ? `${cs.slice(0, n - 1).join('').trimEnd()}…` : s
}
// A flow as read from the file: its fields of the right kinds, its task on one line with no control characters
const clean = (f: Flow): Flow => {
  const { editAt, testAt, ...rest } = f
  return {
    ...rest,
    task: plain(typeof f.task === 'string' ? f.task : '').replace(/\s+/g, ' ').trim(),
    reached: Array.isArray(f.reached) ? f.reached.filter(x => typeof x === 'string') : [],
    add: num(f.add, 1e7),
    del: num(f.del, 1e7),
    ...(f.turns !== undefined ? { turns: num(f.turns, 999) } : {}),
    ...(typeof editAt === 'number' ? { editAt } : {}),
    ...(typeof testAt === 'number' ? { testAt } : {}),
  }
}

// The developer's finished flows (done or stopped) that started in the 7 days before now, each once, oldest first. A
// task a plugin or a notification sent (it opens with markup) is not the developer's work and is left out
export function weekOf(flows: unknown[], now: number): Flow[] {
  const byId = new Map<string, Flow>()
  for (const x of flows) {
    const f = x as Flow
    if (!f || typeof f !== 'object' || typeof f.id !== 'string' || typeof f.startedAt !== 'number') continue
    if (typeof f.task === 'string' && f.task.trim().startsWith('<')) continue
    if ((f.status === 'done' || f.status === 'aborted') && f.startedAt <= now && now - f.startedAt < WEEK) byId.set(f.id, clean(f))
  }
  return [...byId.values()].sort((a, b) => a.startedAt - b.startedAt)
}

// A flow changed the code: lines counted from its edits, or it reached Implement (a shell command that writes counts)
export const isChange = (f: Flow) => f.add + f.del > 0 || f.reached.includes('Implement') || f.editAt !== undefined
// A test ran after its last edit. Older records have no times: there Verify must come after Implement in its steps
export function isTested(f: Flow) {
  if (f.testAt !== undefined) return f.editAt === undefined || f.testAt > f.editAt
  const v = f.reached.indexOf('Verify')
  const i = f.reached.indexOf('Implement')
  return f.editAt === undefined && v >= 0 && (i < 0 || v > i)
}

export function insights(flows: unknown[], now: number): Week | null {
  const week = weekOf(flows, now)
  if (!week.length) return null
  const add = week.reduce((a, f) => a + f.add, 0)
  const del = week.reduce((a, f) => a + f.del, 0)
  const ms = week.reduce((a, f) => a + took(f), 0)
  const summary = `${count(week.length, 'task')} with Claude · ${hm(ms)}${add + del ? ` · +${add} −${del}` : ''}`
  const tips: Tip[] = []
  // Changes with no test run after the edit: the last ten changes, worth saying at half or more of at least three
  const changes = week.filter(isChange).slice(-10)
  const untested = changes.filter(f => !isTested(f)).length
  if (changes.length >= 3 && untested * 2 >= changes.length) tips.push({ text: `${untested} of the last ${changes.length} changes had no test run after the edit`, act: 'run the tests', action: 'verify' })
  // Tasks stopped part way, of the last ten
  const last = week.slice(-10)
  const stopped = last.filter(f => f.status === 'aborted').length
  if (stopped >= 2) tips.push({ text: `${stopped} of the last ${last.length} tasks were stopped part way`, act: 'Status shows what they left', action: 'status' })
  // Tasks that needed many turns: the one that took most is named
  const long = week.filter(f => (f.turns ?? 1) >= 3)
  if (long.length >= 2) {
    const named = long.filter(f => f.task)
    const most = named.length ? named.reduce((a, f) => ((f.turns ?? 1) > (a.turns ?? 1) ? f : a)) : undefined
    tips.push({ text: `${long.length} tasks took 3+ turns${most ? `, most "${cut(most.task, 32)}" (${most.turns})` : ''}`, act: 'plan the next big ask first: /cockpit flow plan' })
  }
  return { summary, tips: tips.slice(0, 2) }
}

// The tips the pane shows: the untested tip waits while the current task's tests have passed, so it never argues with
// Checks above it; a pane under 40 columns shows one
export function visibleTips(w: Week | null, o: { testedNow: boolean; narrow: boolean }): Tip[] {
  return (w?.tips ?? []).filter(t => !(o.testedNow && t.action === 'verify')).slice(0, o.narrow ? 1 : 2)
}

// The skills worth one press now: none mid-turn or while something waits on you; with changes, check and hand off;
// before any task, where things stand (and the standup, once there is work to report); after work, the update and the week
export function asksNow(o: { working: boolean; needs: boolean; changed: number; flows: number; history: boolean }): string[] {
  if (o.working || o.needs) return []
  if (o.changed > 0) return ['ship-check', 'handoff']
  if (o.flows === 0) return o.history ? ['status', 'standup'] : ['status']
  return ['standup', 'insight']
}

// A length of time as "45m" or "2h 5m"; under a minute is "<1m", never "0m"
export function hm(ms: number) {
  const m = Math.round(ms / 60_000)
  if (m < 1) return '<1m'
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`
}
