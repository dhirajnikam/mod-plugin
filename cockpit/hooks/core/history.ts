import type { Agent, Flow, Commit } from '../../types'
import type { $ } from './core'
import { set, look, toast } from './core'
import { cockpitDir } from './repos'

export const summary = (a: Agent): Agent => ({ ...a, log: [], prompt: '' })

type History = { flows: Flow[]; agents: Agent[]; commits: Commit[]; quiet?: string[] }
const EMPTY: History = { flows: [], agents: [], commits: [] }

// The repository's history: every finished flow and agent run, and Cockpit's commits, across sessions
// showTips: the hidden tips were turned back on, so the session's (empty) list replaces the file's
export async function saveHistory($: $, o: { showTips?: boolean } = {}) {
  const dir = await cockpitDir($)
  if (!dir) return
  const s = await look($)
  // What the file already holds goes first, so a session that never read it (its start hook skipped) adds its own work
  // to the history instead of writing over every earlier session's; a file that could not be read is not written
  const disk = await readHistory($, dir)
  if (!disk) return
  const flows = [...disk.flows, ...s.past, ...s.flows.filter(f => f.status !== 'running')]
  const agents = [...disk.agents, ...s.pastAgents, ...s.agents.filter(a => a.status !== 'running').map(summary)]
  const dedupe = <T extends { id: string }>(xs: T[]) => [...new Map(xs.map(x => [x.id, x])).values()]
  // A flow kept by two sessions keeps its latest test mark, whichever session saw that run
  const latest = (key: 'testAt' | 'ranAt' | 'failAt') => {
    const m = new Map<string, number>()
    for (const f of flows) if (typeof f[key] === 'number' && f[key]! > (m.get(f.id) ?? 0)) m.set(f.id, f[key]!)
    return m
  }
  const tests = latest('testAt')
  const runs = latest('ranAt')
  const fails = latest('failAt')
  const tested = (f: Flow) => ({ ...f, ...(tests.has(f.id) ? { testAt: tests.get(f.id)! } : {}), ...(runs.has(f.id) ? { ranAt: runs.get(f.id)! } : {}), ...(fails.has(f.id) ? { failAt: fails.get(f.id)! } : {}) })
  const commits = [...s.commits, ...disk.commits.filter(c => !s.commits.some(x => x.sha === c.sha))]
  const quiet = o.showTips ? s.quietTips : [...new Set([...(disk.quiet ?? []), ...s.quietTips])]
  await writeHistory($, dir, { flows: dedupe(flows).map(tested).slice(-200), agents: dedupe(agents).slice(-100), commits: commits.slice(0, 50), ...(quiet.length ? { quiet } : {}) })
}

// The file, then a backup copy of it: there is no rename to make a write whole, so a write cut short by a crash leaves
// the backup of the save before it. One that cannot be written is tried again at the next save: it must never fail the turn
async function writeHistory($: $, dir: string, h: History) {
  const text = JSON.stringify({ version: 1, savedAt: await $.clock.now(), ...h }, null, 1)
  if ((await $.fs.write(`${dir}/history.json`, text).then(() => true).catch(() => false))) await $.fs.write(`${dir}/history.bak.json`, text).catch(() => null)
}

// A history file's text as a history, or null when it is not one: not JSON, not an object, or lists that are not lists.
// Entries that are not records are dropped
function parse(text: string): History | null {
  try {
    const d = JSON.parse(text) as Record<string, unknown>
    if (!d || typeof d !== 'object' || Array.isArray(d)) return null
    if ([d.flows, d.agents, d.commits].some(x => x !== undefined && !Array.isArray(x))) return null
    const records = <T,>(x: unknown, key: string) => (Array.isArray(x) ? x.filter(e => e && typeof e === 'object' && typeof (e as Record<string, unknown>)[key] === 'string') : []) as T[]
    const quiet = Array.isArray(d.quiet) ? d.quiet.filter((x): x is string => typeof x === 'string') : []
    return { flows: records<Flow>(d.flows, 'id'), agents: records<Agent>(d.agents, 'id'), commits: records<Commit>(d.commits, 'sha'), ...(quiet.length ? { quiet } : {}) }
  } catch {
    return null
  }
}

// The history on disk: empty when there is none; null when it could not be read (nothing may be written over it then).
// A file that is not a history is kept aside as history.broken-<time>.json, the backup (or an empty history) takes its
// place, and you are told once
async function readHistory($: $, dir: string): Promise<History | null> {
  const main = `${dir}/history.json`
  const exists = await $.fs.exists(main).catch(() => null)
  if (exists === null) return null
  if (!exists) return EMPTY
  const text = await $.fs.read(main).catch(() => null)
  if (text === null) return null
  const h = parse(text)
  if (h) return h
  const aside = `history.broken-${await $.clock.now()}.json`
  if (!(await $.fs.write(`${dir}/${aside}`, text).then(() => true).catch(() => false))) return null
  const bak = parse(await $.fs.read(`${dir}/history.bak.json`).catch(() => '')) ?? EMPTY
  await writeHistory($, dir, bak)
  await toast($, `Cockpit's history could not be read: kept as .cockpit/${aside}, ${bak.flows.length ? 'restored from its backup' : 'started afresh'}`).catch(() => null)
  return bak
}

export async function loadHistory($: $) {
  const dir = await cockpitDir($)
  if (!dir) return
  const d = await readHistory($, dir)
  if (!d) return
  await set($, s => ({
    past: d.flows.filter(f => !s.flows.some(x => x.id === f.id)),
    pastAgents: d.agents.filter(a => !s.agents.some(x => x.id === a.id)),
    commits: [...s.commits, ...d.commits.filter(c => !s.commits.some(x => x.sha === c.sha))].slice(0, 50),
    quietTips: [...new Set([...s.quietTips, ...(d.quiet ?? [])])],
  }))
}
