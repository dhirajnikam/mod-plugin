import type { Agent, Flow, Commit } from '../../types'
import type { $ } from './core'
import { set, look } from './core'
import { cockpitDir } from './repos'

export const summary = (a: Agent): Agent => ({ ...a, log: [], prompt: '' })

// The repository's history: every finished flow and agent run, and Cockpit's commits, across sessions
export async function saveHistory($: $) {
  const dir = await cockpitDir($)
  if (!dir) return
  const s = await look($)
  // What the file already holds goes first, so a session that never read it (its start hook skipped, or a read that
  // failed) adds its own work to the history instead of writing over every earlier session's
  // A file that does not parse is someone's to fix, never Cockpit's to replace
  const disk = await readHistory($, dir).catch(() => null)
  if (!disk) return
  const flows = [...disk.flows, ...s.past, ...s.flows.filter(f => f.status !== 'running')]
  const agents = [...disk.agents, ...s.pastAgents, ...s.agents.filter(a => a.status !== 'running').map(summary)]
  const dedupe = <T extends { id: string }>(xs: T[]) => [...new Map(xs.map(x => [x.id, x])).values()]
  const now = await $.clock.now()
  const commits = [...s.commits, ...disk.commits.filter(c => !s.commits.some(x => x.sha === c.sha))]
  const data = { version: 1, savedAt: now, flows: dedupe(flows).slice(-200), agents: dedupe(agents).slice(-100), commits: commits.slice(0, 50) }
  // A history that cannot be written is tried again at the next save: it must never fail the turn
  await $.fs.write(`${dir}/history.json`, JSON.stringify(data, null, 1)).catch(() => null)
}

// The history file as it is on disk; one that is missing reads as empty
async function readHistory($: $, dir: string): Promise<{ flows: Flow[]; agents: Agent[]; commits: Commit[] }> {
  const text = await $.fs.read(`${dir}/history.json`).catch(() => '')
  if (!text) return { flows: [], agents: [], commits: [] }
  const d = JSON.parse(text) as { flows?: Flow[]; agents?: Agent[]; commits?: Commit[] }
  const list = <T,>(x: T[] | undefined) => (Array.isArray(x) ? x : [])
  return { flows: list(d.flows), agents: list(d.agents), commits: list(d.commits) }
}

export async function loadHistory($: $) {
  const dir = await cockpitDir($)
  if (!dir) return
  try {
    const d = await readHistory($, dir)
    await set($, s => ({
      past: d.flows.filter(f => !s.flows.some(x => x.id === f.id)),
      pastAgents: d.agents.filter(a => !s.agents.some(x => x.id === a.id)),
      commits: [...s.commits, ...d.commits.filter(c => !s.commits.some(x => x.sha === c.sha))].slice(0, 50),
    }))
  } catch {
    // A history file that does not parse is left as it is and read as empty
  }
}
