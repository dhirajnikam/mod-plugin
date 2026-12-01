import { expect, test } from 'claude-code/testing'

import { afterChange } from '../hooks/git/git-form'

// What follows a change: each row is who made it, the Git settings, and what must follow
type By = 'turn' | 'agent' | 'verify'
const go = (by: By, commitMode: 'manual' | 'auto' | 'ask', autoWhen: 'step' | 'tests', extra: { changed?: boolean; passed?: boolean; autoVerify?: boolean } = {}) => {
  const d = afterChange({ by, commitMode, autoWhen, ...extra })
  return `${d.verify ? 'verify' : ''}${d.verify && d.commit ? '+' : ''}${d.commit ?? ''}` || 'nothing'
}

test('what follows a change, per who made it and the Git settings', async () => {
  const c = { changed: true }
  const checks: [unknown, unknown][] = [
    // A turn or an agent that changed nothing: nothing, whatever is set
    [go('turn', 'auto', 'step', { autoVerify: true }), 'nothing'],
    [go('agent', 'auto', 'step'), 'nothing'],
    // Commit by hand: only a turn with Verify asked for starts the experts
    [go('turn', 'manual', 'step', c), 'nothing'],
    [go('turn', 'manual', 'tests', c), 'nothing'],
    [go('turn', 'manual', 'step', { ...c, autoVerify: true }), 'verify'],
    [go('agent', 'manual', 'step', c), 'nothing'],
    // Committing after each turn: auto makes the commit, ask proposes it, plus Verify when asked for
    [go('turn', 'auto', 'step', c), 'commit'],
    [go('turn', 'ask', 'step', c), 'propose'],
    [go('turn', 'auto', 'step', { ...c, autoVerify: true }), 'verify+commit'],
    [go('agent', 'ask', 'step', c), 'propose'],
    [go('agent', 'auto', 'step', { ...c, autoVerify: true }), 'commit'],
    // Committing after the tests: a turn starts them with no commit, an agent waits for its own tests
    [go('turn', 'auto', 'tests', c), 'verify'],
    [go('turn', 'ask', 'tests', { ...c, autoVerify: true }), 'verify'],
    [go('agent', 'auto', 'tests', c), 'nothing'],
    // The experts' pass: the commit that waited, only on a pass
    [go('verify', 'auto', 'tests', { passed: true }), 'commit'],
    [go('verify', 'ask', 'tests', { passed: true }), 'propose'],
    [go('verify', 'auto', 'tests', { passed: false }), 'nothing'],
    [go('verify', 'auto', 'tests'), 'nothing'],
    [go('verify', 'manual', 'tests', { passed: true }), 'nothing'],
    [go('verify', 'auto', 'step', { passed: true }), 'nothing'],
  ]
  for (const [got, want] of checks) expect(got).toBe(want)
})
