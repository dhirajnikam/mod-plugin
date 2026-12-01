import type { Register } from 'claude-code'
import { note } from './core'

// Auto mode's safety check gave no verdict on a call (it skipped it, and Claude Code then refuses the call): until
// the session starts again, every call that would go to that check is put to the person in the permission dialog
// instead, so the work goes on with their yes rather than stopping at a check that does not answer
let noVerdict = false
export function resetNoVerdict() {
  noVerdict = false
}
export async function sawRefusal($: Parameters<typeof note>[0], tool: string, r: { deny?: string | undefined; isError?: boolean | undefined; result?: unknown }) {
  const text = r.deny ?? (r.isError ? (typeof r.result === 'string' ? r.result : JSON.stringify(r.result ?? '')) : '')
  if (noVerdict || !/classifier gave no verdict/i.test(text)) return
  noVerdict = true
  await note($, `Auto mode's safety check gave no verdict on ${tool}, so Claude Code refused it. For the rest of this session Cockpit puts such calls to you in the permission dialog instead: Claude can try again.`)
}

// While auto mode's check does not answer: a call it would have decided is the person's to decide
export function noVerdictHooks(on: Parameters<Register>[0]) {
  on('tool.check', async (_$, e, next) => {
    const v = await next(e)
    if (!noVerdict || v.decision !== 'ask') return v
    return { decision: 'ask', reason: `Auto mode's safety check is not answering, so Cockpit asks you${v.reason ? `: ${v.reason}` : ` about ${e.tool}`}` }
  }).catch((_$, e, next) => next(e))
}
