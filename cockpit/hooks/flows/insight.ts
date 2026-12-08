import type { Flow } from '../../types'
import { plain } from '../core/text'

// What the last week of finished work says, as at most three short lines for the Overview: a summary, then up to two
// tips that each end in what to do. A tip shows only when its numbers say something, so a quiet week shows only the
// summary, and no finished work shows nothing at all

const DAY = 86_400_000
const WEEK = 7 * DAY

// The history is a file anyone can edit: a number that is not one counts as 0, never as text or NaN
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)
const took = (f: Flow) => Math.max(0, typeof f.ms === 'number' && Number.isFinite(f.ms) ? f.ms : num(f.endedAt) ? num(f.endedAt) - f.startedAt : 0)
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
// Cut by characters, not UTF-16 units, so an emoji is never split in half
const cut = (s: string, n: number) => {
  const cs = Array.from(s)
  return cs.length > n ? `${cs.slice(0, n - 1).join('').trimEnd()}…` : s
}
// A flow as read from the file: its fields of the right kinds, its task on one line with no control characters
const clean = (f: Flow): Flow => ({
  ...f,
  task: plain(typeof f.task === 'string' ? f.task : '').replace(/\s+/g, ' ').trim(),
  reached: Array.isArray(f.reached) ? f.reached : [],
  add: Math.max(0, num(f.add)),
  del: Math.max(0, num(f.del)),
  ...(f.turns !== undefined ? { turns: num(f.turns) } : {}),
})

// A length of time as "45m" or "2h 5m"; under a minute is "<1m", never "0m"
export function hm(ms: number) {
  const m = Math.round(ms / 60_000)
  if (m < 1) return '<1m'
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`
}

// The finished flows (done or stopped) that started in the 7 days before now, each once, oldest first
export function weekOf(flows: Flow[], now: number): Flow[] {
  const byId = new Map<string, Flow>()
  for (const f of flows) {
    if (!f || typeof f !== 'object' || typeof f.id !== 'string' || typeof f.startedAt !== 'number') continue
    if ((f.status === 'done' || f.status === 'aborted') && f.startedAt <= now && now - f.startedAt < WEEK) byId.set(f.id, clean(f))
  }
  return [...byId.values()].sort((a, b) => a.startedAt - b.startedAt)
}

export function insights(flows: Flow[], now: number): string[] {
  const week = weekOf(flows, now)
  if (!week.length) return []
  const add = week.reduce((a, f) => a + f.add, 0)
  const del = week.reduce((a, f) => a + f.del, 0)
  const ms = week.reduce((a, f) => a + took(f), 0)
  const lines = [`${count(week.length, 'task')} with Claude · ${hm(ms)}${add + del ? ` · +${add} −${del}` : ''}`]
  const tips: string[] = []
  // Changes that were never tested: the last ten tasks that changed lines, and how many never reached Verify
  const changes = week.filter(f => f.add + f.del > 0).slice(-10)
  const untested = changes.filter(f => !f.reached.includes('Verify')).length
  if (changes.length >= 3 && untested * 2 >= changes.length) tips.push(`${untested} of the last ${changes.length} changes never reached Verify · /cockpit test runs it`)
  // Tasks stopped part way, of the last ten
  const last = week.slice(-10)
  const stopped = last.filter(f => f.status === 'aborted').length
  if (stopped >= 2) tips.push(`${stopped} of the last ${last.length} tasks were stopped part way · smaller asks finish more often`)
  // Tasks that needed many turns: the one that took most is named
  const long = week.filter(f => (f.turns ?? 1) >= 3)
  if (long.length >= 2) {
    // A task that a plugin or a notification sent (it opens with markup) is counted, but never named
    const named = long.filter(f => f.task && !f.task.startsWith('<'))
    const most = named.length ? named.reduce((a, f) => ((f.turns ?? 1) > (a.turns ?? 1) ? f : a)) : undefined
    tips.push(`${long.length} tasks took 3+ turns${most ? `, most "${cut(most.task, 32)}" (${most.turns})` : ''} · split big asks into steps`)
  }
  return [...lines, ...tips.slice(0, 2)]
}
