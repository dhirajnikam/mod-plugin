import type { $ } from '../core/core'
import { look, paneShown, readTermBg } from '../core/core'
import { measure } from '../core/session'
import { syncAgents } from '../agents/agents'
import { loadAccounts } from '../git/accounts'
import { refreshRepo } from '../git/git'
import { livePr } from '../git/pr'
import { keepLease } from '../judges/autopilot'
import { loadGuide } from '../memory/explain'
import { loadProject } from '../memory/memory-io'

// Live figures: a redraw a few times a second while anything runs; the repo and usage read again every 15 s while the
// pane is shown. The timers come back for the caller to cancel
export function liveTimers($: $) {
  return [
    $.clock.every(400, async () => {
      const s = await look($)
      const busy = s.isWorking || s.waiting !== '' || s.agents.some(a => a.status === 'running')
      if (busy) $.ui.invalidate('ui.render')
    }),
    // Claude's subagents, from the engine's own list: seen even where Cockpit's hooks are not
    $.clock.every(2000, async () => {
      const s = await look($)
      if (s.isWorking || s.agents.some(a => a.status === 'running') || (await paneShown($))) await syncAgents($)
    }),
    $.clock.every(15000, async () => {
      // The terminal's background, so Auto switches when the terminal does
      if ((await look($)).theme === 'auto') await readTermBg($).catch(() => null)
      // A running autopilot's lease, so the next session knows whether this one still holds it
      await keepLease($).catch(() => null)
      if (await paneShown($)) {
        // Each reading by itself: one that fails must not skip the rest of the tick
        await refreshRepo($).catch(() => null)
        // The branch's PR while a check is pending: green or red by itself, and a notice when the run finishes
        await livePr($).catch(() => null)
        await measure($).catch(() => null)
        await loadGuide($).catch(() => null)
        // The accounts too while their box is on screen (the Git tab's setup, or its options open): a gh login added
        // or a token that stopped working shows by itself
        const s = await look($)
        if (s.tab === 'git' && (s.ui.more || !s.git.setupDone)) await loadAccounts($).catch(() => null)
        // The Activity tab's file list, while it is the tab on screen
        if (s.tab === 'files') await loadProject($).catch(() => null)
      }
    }),
  ]
}
