import type { Register } from 'claude-code'
import { set } from '../core/core'

// The goal Claude works toward across turns: set by /goal or Claude's ProposeGoal, cleared by /goal clear
export function goal(on: Parameters<Register>[0]) {
  on('command.run', { command: 'goal' }, async ($, e, next) => {
    const r = await next(e)
    const args = e.args.trim()
    if (args === 'clear') await set($, { goal: undefined })
    else if (args) await set($, { goal: { text: args, at: await $.clock.now() } })
    return r
  }).catch(($, e, next) => next(e))
  on('tool.call', { tool: 'ProposeGoal' } as {}, async ($, e, next) => {
    const r = await next(e)
    const cond = 'result' in r ? (r.result as { condition?: unknown } | undefined)?.condition : undefined
    if (!e.agentId && !r.isError && typeof cond === 'string' && cond) await set($, { goal: { text: cond, at: await $.clock.now() } })
    return r
  }).catch(($, e, next) => next(e))
}
