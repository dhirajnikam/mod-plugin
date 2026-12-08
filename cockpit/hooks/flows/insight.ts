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
// A task's time: its turns' working time (ms, summed across turns), else start to end
const took = (f: Flow) => (typeof f.ms === 'number' && Number.isFinite(f.ms) ? num(f.ms, WEEK) : typeof f.endedAt === 'number' ? num(f.endedAt - f.startedAt, WEEK) : 0)
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
// Cut by characters, not UTF-16 units, so an emoji is never split in half
const cut = (s: string, n: number) => {
  const cs = Array.from(s)
  return cs.length > n ? `${cs.slice(0, n - 1).join('').trimEnd()}…` : s
}
// A flow as read from the file: its fields of the right kinds, its task on one line with no control characters
const clean = (f: Flow): Flow => {
  const { editAt, testAt, blindAt, ...rest } = f
  return {
    ...rest,
    // Direction overrides (U+202A-202E, U+2066-2069) could make a task's text read backwards in the pane
    task: plain(typeof f.task === 'string' ? f.task : '').replace(/[\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim(),
    reached: Array.isArray(f.reached) ? f.reached.filter(x => typeof x === 'string') : [],
    add: num(f.add, 1e7),
    del: num(f.del, 1e7),
    ...(f.turns !== undefined ? { turns: num(f.turns, 999) } : {}),
    ...(Number.isFinite(editAt) ? { editAt } : {}),
    ...(Number.isFinite(testAt) ? { testAt } : {}),
    ...(Number.isFinite(blindAt) ? { blindAt } : {}),
  }
}

// The developer's finished flows (done or stopped) that started in the 7 days before now, each once, oldest first. A
// task a plugin or a notification sent (it opens with markup) is not the developer's ask and is left out
export const weekOf = (flows: unknown[], now: number) => workOf(flows, now).filter(f => !isSent(f.task))
// A task the developer did not write: a plugin's or a notification's (it opens with markup), or one of Cockpit's own
// buttons (a skill, or a tip's ask)
export const OWN_ASK = 'Cockpit asks: '
const isOwnAsk = (task: string) => task.startsWith('Use the cockpit:') || task.startsWith(OWN_ASK)
// Sent markup is a lowercase tag (<task-notification>, <command-name>); a prompt you typed about <Button/> is yours
const isSent = (task: string) => /^<[a-z][\w-]*[\s>]/.test(task) || isOwnAsk(task)
// Every finished flow of the week, sent ones too: the work Claude did after an agent's notice is still lines and changes
function workOf(flows: unknown[], now: number): Flow[] {
  const byId = new Map<string, Flow>()
  for (const x of Array.isArray(flows) ? flows : []) {
    const f = x as Flow
    if (!f || typeof f !== 'object' || typeof f.id !== 'string' || typeof f.startedAt !== 'number') continue
    if ((f.status === 'done' || f.status === 'aborted') && f.startedAt <= now && now - f.startedAt < WEEK) byId.set(f.id, clean(f))
  }
  return [...byId.values()].sort((a, b) => a.startedAt - b.startedAt)
}

// A flow changed the code: it has an edit time and lines counted. A shell command that wrote outside the repository
// counts no lines, and a record from before 0.18 has no times: neither is known to be a change, so neither counts
export const isChange = (f: Flow) => typeof f.editAt === 'number' && f.add + f.del > 0
// A test run passed after its last edit
export const isTested = (f: Flow) => typeof f.testAt === 'number' && typeof f.editAt === 'number' && f.testAt >= f.editAt

export function insights(flows: unknown[], now: number): Week | null {
  const work = workOf(flows, now)
  const asked = work.filter(f => !isSent(f.task))
  // Stopping to rephrase is steering, not leaving work: a stop followed within minutes by the next ask is one task
  const rephrased = (f: Flow) => {
    const next = asked[asked.indexOf(f) + 1]
    return f.status === 'aborted' && !!next && next.startedAt - (f.endedAt ?? f.startedAt) < 5 * 60_000
  }
  const week = asked.filter(f => !rephrased(f))
  if (!work.length) return null
  const add = work.reduce((a, f) => a + f.add, 0)
  const del = work.reduce((a, f) => a + f.del, 0)
  // Time and lines from the same work: your tasks, and Claude's after agents' notices and Cockpit's own asks
  const ms = [...week, ...work.filter(f => isSent(f.task))].reduce((a, f) => a + took(f), 0)
  // A week of only the work after agents' notices still has its numbers; it is just no task of yours
  const summary = `${week.length ? `${count(week.length, 'task')} with Claude` : 'Claude after agent notices'} · ${hm(ms)}${add + del ? ` · +${add} −${del}` : ''}`
  const tips: Tip[] = []
  // Changes with no passing test run that Cockpit saw after the edit: the last ten changes, worth saying at half or more of at least three
  // Cockpit's own asks wrote notes no test covers: not changes either
  const changes = work.filter(f => isChange(f) && !isOwnAsk(f.task)).slice(-10)
  // A change with a test run after it that Cockpit could not read (piped on, in the background) was tested as far as
  // the developer knows: it is not counted, only named, so the tip is never about work they watched pass
  const missed = changes.filter(f => !isTested(f))
  const ran = (f: Flow) => typeof f.blindAt === 'number' && f.blindAt >= f.editAt!
  const untested = missed.filter(f => !ran(f)).length
  const blind = missed.length - untested
  const why = blind ? `; ${blind} more had tests run piped or in the background` : ''
  if (changes.length >= 3 && untested * 2 >= changes.length) tips.push({ text: `Cockpit saw no passing test run after ${untested} of the last ${changes.length} changes${why}`, act: 'run the tests', action: 'verify' })
  // Tasks stopped part way, of the last ten
  const last = week.slice(-10)
  const stopped = last.filter(f => f.status === 'aborted').length
  if (stopped >= 2) tips.push({ text: `${stopped} of the last ${last.length} tasks were stopped part way`, act: 'Status shows what they left', action: 'status' })
  // Tasks that needed many turns: the one that took most is named
  const long = week.filter(f => (f.turns ?? 1) >= 3)
  if (long.length >= 2) {
    const named = long.filter(f => f.task)
    const most = named.length ? named.reduce((a, f) => ((f.turns ?? 1) > (a.turns ?? 1) ? f : a)) : undefined
    tips.push({ text: `${long.length} tasks took 3+ turns${most ? `, most "${cut(most.task, 32)}" (${most.turns})` : ''}`, act: 'start the next big ask in plan mode' })
  }
  // Every tip that clears its bar: the pane drops the hidden ones, then shows two at most
  return { summary, tips }
}

// The tips the pane shows: the untested tip waits while the current task's tests have passed, so it never argues with
// Checks above it; a pane under 40 columns shows one
export function visibleTips(w: Week | null, o: { testedNow: boolean; narrow: boolean; quiet?: string[] }): Tip[] {
  return (w?.tips ?? []).filter(t => !(o.testedNow && t.action === 'verify') && !(t.action && o.quiet?.includes(t.action))).slice(0, o.narrow ? 1 : 2)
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
  if (!(m >= 1)) return '<1m'
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`
}
