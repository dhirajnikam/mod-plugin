import type { $ } from '../core/core'
import { look } from '../core/core'
import { saveHistory } from '../core/history'
import { startPipeline } from '../agents/agents'
import { refreshRepo, decideCommit } from './git'
import { afterChange } from './git-form'

// What follows a change, once, for the turn's end, an agent's end and the Verify experts' pass: Verify, the repo read
// again (a turn's was, a moment ago), the commit by the Git settings, then the history (not after the experts' pass,
// whose run the agent's end or the turn's saves)
export async function workChanged($: $, o: { by: 'turn' | 'agent' | 'verify'; changed?: boolean; passed?: boolean }) {
  const s = await look($)
  const d = afterChange({ ...o, commitMode: s.git.commitMode, autoWhen: s.git.autoWhen, autoVerify: s.autoVerify })
  if (d.verify) await startPipeline($, 'verify')
  if (d.commit) {
    if (o.by !== 'turn') await refreshRepo($)
    await decideCommit($)
  }
  if (o.by !== 'verify') await saveHistory($)
}
