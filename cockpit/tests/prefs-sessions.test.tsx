import { expect, test } from 'claude-code/testing'

// Several sessions share one store. A session that changes one setting must not write back the others as it read them
// at its start: Focus turned on in another session stays on when this one changes its mode
test('changing one setting keeps the settings another session changed since', { timeoutMs: 20_000 }, async ($, on) => {
  const store: Record<string, any> = { prefs: { focus: false, theme: 'auto', mode: 'auto' } }
  on('store.get', async (_: unknown, e: any) => ({ value: store[e.key] }))
  on('store.set', async (_: unknown, e: any) => ((store[e.key] = e.value), { value: undefined }))
  on('clock.now', async () => ({ value: 1_000_000 }))
  on('clock.every', async () => ({ value: {} }) as never)
  on('ui.toast', async () => ({ value: undefined }))
  on('ui.open', async () => ({ value: { isPlaced: true } }))
  on('ui.panes', async () => ({ value: [] }) as never)
  on('session.cwd', async () => ({ value: '/repo' }))
  on('session.start', async () => ({ cwd: '/repo' }))
  on('session.usage', async () => ({ value: {} }) as never)
  on('config.list', async () => ({ value: [] }))
  on('fs.list', async () => ({ value: [] }))
  on('fs.exists', async () => ({ value: false }))
  on('fs.read', async () => { throw new Error('ENOENT') })
  on('fs.write', async () => ({ value: undefined }))
  on('agent.register', async (_: unknown, e: any) => ({ value: { agent: `cockpit:${e.name}` } }))
  on('agent.list', async () => ({ value: [] }))
  on('command.register', async () => ({ value: {} }) as never)
  on('model.complete', async () => ({ value: { isAnswered: false, reason: 'empty-reply' } }) as never)
  on('process.run', async () => ({ value: { exitCode: 1, stdout: '', stderr: '' } }) as never)
  await $.session.start({ source: 'startup', cwd: '/repo', surface: 'terminal', isInteractive: true } as never)
  // Another session turns Focus on
  store.prefs = { ...store.prefs, focus: true }
  // This one, which read Focus off at its start, changes its mode
  await $.command.run({ command: 'cockpit', args: 'mode ask' } as never)
  expect(store.prefs.mode).toBe('ask')
  expect(store.prefs.focus).toBe(true)
})
