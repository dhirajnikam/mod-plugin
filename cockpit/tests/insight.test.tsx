import { expect, test } from 'claude-code/testing'
import { ok as out, posix } from './more'
import { insights, weekOf, hm } from '../hooks/flows/insight'
import { ASKS, askPrompt, asksNow } from '../hooks/pane/overview-tab'
import { openMore } from './more'

const NOW = 30 * 86_400_000
const H = 3_600_000
// A finished flow `ago` ms before NOW; `v` says it reached Verify
const flow = (id: string, ago: number, o: { add?: number; del?: number; v?: boolean; status?: 'done' | 'aborted' | 'running'; turns?: number; ms?: number; task?: string } = {}) => ({
  id,
  task: o.task ?? `task ${id}`,
  startedAt: NOW - ago,
  endedAt: NOW - ago + 60_000,
  status: o.status ?? 'done',
  reached: o.v ? ['Understand', 'Implement', 'Verify'] : ['Understand', 'Implement'],
  ops: 1,
  add: o.add ?? 0,
  del: o.del ?? 0,
  decisions: 0,
  commit: '',
  ...(o.turns !== undefined ? { turns: o.turns } : {}),
  ...(o.ms !== undefined ? { ms: o.ms } : {}),
})

test('no finished work in the week says nothing: empty, running only, or all older than 7 days', () => {
  expect(insights([], NOW)).toEqual([])
  expect(insights([flow('r', H, { status: 'running', add: 5 })], NOW)).toEqual([])
  expect(insights([flow('old', 8 * 86_400_000, { add: 5 })], NOW)).toEqual([])
  // A flow from the future (a clock that moved back) is not this week's either
  expect(insights([flow('next', -H, { add: 5 })], NOW)).toEqual([])
})

test('the summary counts each task once, adds its lines and its time, ms first and else start to end', () => {
  const fs = [flow('a', H, { add: 10, del: 2, ms: 20 * 60_000 }), flow('b', 2 * H, { add: 5, del: 1 }), flow('a', H, { add: 10, del: 2, ms: 20 * 60_000 })]
  // a: 20 min from ms; b: 1 min from start to end; a twice is one task
  expect(weekOf(fs, NOW).map(f => f.id)).toEqual(['b', 'a'])
  expect(insights(fs, NOW)).toEqual(['2 tasks with Claude · 21m · +15 −3'])
  // No lines changed: the summary leaves the +/− out
  expect(insights([flow('q', H)], NOW)).toEqual(['1 task with Claude · 1m'])
  expect([hm(0), hm(59_000), hm(45 * 60_000), hm(60 * 60_000), hm(125 * 60_000)]).toEqual(['<1m', '1m', '45m', '1h', '2h 5m'])
})

test('planted: 3 of 4 changes never reached Verify gives the Verify tip; when every change reached it, no tip', () => {
  const planted = [flow('1', 4 * H, { add: 1 }), flow('2', 3 * H, { add: 1 }), flow('3', 2 * H, { add: 1, v: true }), flow('4', H, { del: 1 }), flow('read', H / 2)]
  const lines = insights(planted, NOW)
  expect(lines[1]).toBe('3 of the last 4 changes never reached Verify · /cockpit test runs it')
  // Clean control: the same changes, each tested
  const clean = planted.map(f => ({ ...f, reached: [...f.reached, 'Verify'] }))
  expect(insights(clean, NOW).some(l => l.includes('Verify'))).toBe(false)
  // Fewer than three changes is too few to say anything
  expect(insights(planted.slice(2), NOW)).toHaveLength(1)
})

test('stopped and many-turn tasks give their tips, never more than two, and a markup task is counted but never named', () => {
  const fs = [
    flow('1', 6 * H, { add: 1 }), flow('2', 5 * H, { add: 1 }), flow('3', 4 * H, { add: 1 }),
    flow('s1', 3 * H, { status: 'aborted' }), flow('s2', 2 * H, { status: 'aborted' }),
    flow('t1', H, { turns: 3, task: '<task-notification>x</task-notification>' }), flow('t2', H / 2, { turns: 4, task: '<system>y' }),
  ]
  const lines = insights(fs, NOW)
  expect(lines).toHaveLength(3)
  expect(lines[1]).toContain('3 of the last 3 changes never reached Verify')
  expect(lines[2]).toBe('2 of the last 7 tasks were stopped part way · smaller asks finish more often')
  // Without the untested changes, the turns tip shows, and neither markup task is named
  const turns = insights(fs.slice(3), NOW)
  expect(turns[2]).toBe('2 tasks took 3+ turns · split big asks into steps')
  const named = insights([flow('t1', H, { turns: 3, task: 'fix the login form and the tests' }), flow('t2', H / 2, { turns: 5, task: 'rewrite the whole billing module from scratch please' })], NOW)
  expect(named[1]).toBe('2 tasks took 3+ turns, most "rewrite the whole billing modul…" (5) · split big asks into steps')
  // Every tip ends in what to do
  for (const l of [...lines.slice(1), ...turns.slice(1), ...named.slice(1)]) expect(l).toMatch(/ · \S/)
})

const scroll = { offset: 0, bodyRows: 80 }
const pane = (surface: string, w: number) => ({ plugin: 'cockpit', surface, component: 'Pane', requestId: 'cockpit', props: { title: 'Cockpit', isFocused: true, bodyColumns: w, placement: 'dock', scroll, view: {} } })
const text = (n: unknown): string => (typeof n === 'string' ? n : n && typeof n === 'object' ? ((n as { children?: unknown[] }).children ?? []).map(text).join('\n') : '')

// The engine stood in with a repository at /repo whose history file is `history`
function stand(on: any, history?: string) {
  const disk: Record<string, string> = history ? { '/repo/.cockpit/history.json': history } : {}
  on('clock.now', async () => ({ value: NOW }))
  on('session.cwd', async () => ({ value: '/repo' }))
  on('session.start', async () => ({ cwd: '/repo' }))
  on('session.measure', async () => ({ changed: [] }))
  on('session.usage', async () => ({ value: { startedAt: 0, context: { window: 200000, tokens: 1000, percent: 1, breakdown: { categories: [], totalTokens: 1000 } }, rateLimits: [], cost: { usd: 0 } } }) as never)
  on('config.list', async () => ({ value: [] }))
  on('ui.panes', async () => ({ value: [] }) as never)
  on('agent.register', async (_: unknown, e: any) => ({ value: { agent: `cockpit:${e.name}` } }))
  on('command.register', async () => ({ value: {} }) as never)
  on('clock.every', async () => ({ value: {} }) as never)
  on('fs.list', async () => ({ value: [] }))
  on('store.get', async () => ({ value: undefined }))
  on('store.set', async () => ({ value: undefined }))
  on('ui.toast', async () => ({ value: undefined }))
  on('ui.open', async () => ({ value: { isPlaced: true } }))
  on('fs.exists', async (_: unknown, e: any) => ({ value: posix(e.path) in disk }))
  on('fs.read', async (_: unknown, e: any) => {
    if (!(posix(e.path) in disk)) throw new Error('ENOENT')
    return { value: disk[posix(e.path)] } as never
  })
  on('fs.write', async (_: unknown, e: any) => ((disk[posix(e.path)] = e.text), { value: undefined }))
  on('process.run', async (_: unknown, e: any) => {
    const cmd = (Object.values(e as object).find(Array.isArray) as string[]).join(' ')
    if (cmd.startsWith('git rev-parse --show-toplevel')) return out('/repo\n')
    if (cmd.startsWith('git status')) return out('## main\0')
    return out('')
  })
  return disk
}

test('the Overview shows This week from the history, on both surfaces, and its Run tests button starts the Verify pipeline', { timeoutMs: 20_000 }, async ($, on) => {
  const asked: string[] = []
  // A tester's run that is still going: its Agent call never comes back in this test
  on('tool.call', async (_: unknown, e: any) => (asked.push(JSON.stringify(e)), e.tool === 'Agent' ? new Promise(() => {}) : { result: 'ok' }) as never)
  on('agent.spawn', async (_: unknown, e: any) => (asked.push(JSON.stringify(e)), { model: 'haiku', agentId: 'ag1' }))
  stand(on, JSON.stringify({ version: 1, flows: [flow('1', 3 * H, { add: 4, ms: 10 * 60_000 }), flow('2', 2 * H, { add: 2, ms: 5 * 60_000 }), flow('3', H, { del: 3, ms: 5 * 60_000 })], agents: [], commits: [] }))
  await $.session.start({ source: 'startup', cwd: '/repo', surface: 'terminal', isInteractive: true } as never)
  await $.command.run({ command: 'cockpit', args: 'tab overview' } as never)
  for (const surface of ['terminal', 'desktop']) {
    const p = await $.ui.mount(pane(surface, 40) as never)
    const drawn = text(await p.drawn())
    expect(drawn).toContain('THIS WEEK')
    expect(drawn).toContain('3 tasks with Claude · 20m · +6 −3')
    expect(drawn).toContain('3 of the last 3 changes never reached Verify')
    expect(drawn).toContain('Run tests now ›')
    expect(drawn).not.toContain('/cockpit test runs it')
    await p.unmount()
  }
  // The tip's button runs the tests: the Verify pipeline's first expert is asked for
  const p = await $.ui.mount(pane('terminal', 40) as never)
  await p.press({ key: 'wk-test' })
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  expect(asked.join('\n')).toContain('prover')
  // The press shows: the button gives way to a running line until the tests are done
  const after = text(await p.drawn())
  expect(after).toContain('Tests running…')
  expect(after).not.toContain('Run tests now ›')
  await p.unmount()
})

test('with no history the Overview has no This week heading, and each Ask Claude button hands Claude its skill', { timeoutMs: 20_000 }, async ($, on) => {
  stand(on)
  const sent: string[] = []
  on('prompt.submit', async (_: unknown, e: any) => (sent.push(String(e.text)), { text: e.text }))
  on('clock.after', async (_: unknown, e: any) => (await new Promise(res => (globalThis as any).setTimeout(res, e.ms)), { value: undefined }) as never)
  await $.session.start({ source: 'startup', cwd: '/repo', surface: 'terminal', isInteractive: true } as never)
  const p = await $.ui.mount(pane('terminal', 40) as never)
  const drawn = text(await p.drawn())
  expect(drawn.toUpperCase()).not.toContain('THIS WEEK')
  // Before any task: the two that fit, on one line
  expect(drawn).toContain('Ask Claude ›')
  await p.press({ key: 'ask-status' })
  await new Promise(r => (globalThis as any).setTimeout(r, 50))
  expect(sent).toEqual(['Use the cockpit:status skill: where does my work stand?'])
  sent.length = 0
  // All six under More
  await openMore(p)
  expect(text(await p.drawn())).toContain('ASK CLAUDE')
  for (const id of ASKS.map(a => a.id)) {
    await p.press({ key: `ask-all-${id}` })
    await new Promise(r => (globalThis as any).setTimeout(r, 50))
  }
  expect(sent).toEqual(ASKS.map(askPrompt))
  expect(sent[3]).toBe('Use the cockpit:ship-check skill: is this branch ready to push?')
  await p.unmount()
})


test('edges: exactly half the changes untested is worth saying; stopped tasks count only among the last ten', () => {
  const half = [flow('1', 4 * H, { add: 1 }), flow('2', 3 * H, { add: 1 }), flow('3', 2 * H, { add: 1, v: true }), flow('4', H, { add: 1, v: true })]
  expect(insights(half, NOW)[1]).toBe('2 of the last 4 changes never reached Verify · /cockpit test runs it')
  // Under half is not
  expect(insights([...half, flow('5', H / 2, { add: 1, v: true })], NOW)).toHaveLength(1)
  // Two stopped tasks, then ten finished ones: the stopped ones are out of the last ten, so no tip
  const old = [flow('s1', 20 * H, { status: 'aborted' }), flow('s2', 19 * H, { status: 'aborted' })]
  const ten = Array.from({ length: 10 }, (_, i) => flow(`d${i}`, (10 - i) * H))
  expect(insights([...old, ...ten], NOW).some(l => l.includes('stopped'))).toBe(false)
  expect(insights([...old, ...ten.slice(1)], NOW).some(l => l.includes('stopped'))).toBe(false)
  expect(insights([...old, ...ten.slice(2)], NOW)[1]).toBe('2 of the last 10 tasks were stopped part way · smaller asks finish more often')
})

test('a session that never read the history adds its work to the file instead of writing over earlier sessions', { timeoutMs: 20_000 }, async ($, on) => {
  const old = [flow('old1', 3 * H, { add: 4 }), flow('old2', 2 * H, { add: 2 })]
  on('prompt.submit', async (_: unknown, e: any) => ({ text: e.text }))
  on('tool.call', async () => ({ result: 'ok' }) as never)
  on('turn.complete', async () => ({ text: '' }))
  on('model.complete', async () => ({ value: { isAnswered: false, reason: 'empty-reply' } }) as never)
  const disk = stand(on, JSON.stringify({ version: 1, flows: old, agents: [], commits: [{ sha: 'abc1234', msg: 'feat: x', meta: '', auto: false }] }))
  // No session start: the hook that reads the history was skipped, as when another plugin ran first
  await $.prompt.submit({ text: 'fix the login', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await $.turn.start({ text: 'fix the login', turnId: 't1' } as never).catch(() => null)
  await $.turn.complete({ answer: 'done', reason: 'answer', turnId: 't1', isAborted: false, durationMs: 5000 } as never)
  const saved = JSON.parse(disk['/repo/.cockpit/history.json'] ?? '{}')
  expect(saved.flows.map((f: any) => f.id).slice(0, 2)).toEqual(['old1', 'old2'])
  expect(saved.flows.length).toBe(3)
  expect(saved.flows[2].task).toBe('fix the login')
  expect(saved.commits.map((c: any) => c.sha)).toContain('abc1234')
  // A history that does not parse is left as it is
  disk['/repo/.cockpit/history.json'] = '{ not json'
  await $.prompt.submit({ text: 'again', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await $.turn.start({ text: 'again', turnId: 't2' } as never).catch(() => null)
  await $.turn.complete({ answer: 'done', reason: 'answer', turnId: 't2', isAborted: false, durationMs: 5000 } as never)
  expect(disk['/repo/.cockpit/history.json']).toBe('{ not json')
})

test('a history someone edited by hand never throws, never shows NaN, text for a number, a split emoji or a control character', () => {
  const bad: any[] = [
    null, 7, 'x', { id: 'noStart' }, { id: 1, startedAt: NOW - H, status: 'done' },
    { id: 'r', startedAt: NOW - H, status: 'done' },
    { ...flow('s', H, { turns: 3 }), add: '057', del: null, ms: 'soon', task: 'line one\nline\u001b[31m two' },
    { ...flow('t', H / 2, { turns: 4 }), task: `${'a'.repeat(30)}😀${'b'.repeat(10)}` },
    { ...flow('u', H / 3, { turns: 3 }), task: 42 },
  ]
  const lines = insights(bad, NOW)
  expect(lines[0]).toBe('4 tasks with Claude · 3m')
  for (const l of lines) {
    expect(l).not.toMatch(/NaN|undefined|\+0?57|[\u0000-\u001f]/)
    expect(l).not.toMatch(/[\ud800-\udbff](?![\udc00-\udfff])/)
  }
  expect(lines[1]).toBe(`3 tasks took 3+ turns, most "${'a'.repeat(30)}😀…" (4) · split big asks into steps`)
})

test('Ask Claude offers the two skills that fit the moment, and none mid-turn or while something waits on you', () => {
  expect(asksNow({ working: true, needs: false, changed: 3, flows: 1 })).toEqual([])
  expect(asksNow({ working: false, needs: true, changed: 3, flows: 1 })).toEqual([])
  expect(asksNow({ working: false, needs: false, changed: 3, flows: 1 })).toEqual(['ship-check', 'handoff'])
  expect(asksNow({ working: false, needs: false, changed: 0, flows: 0 })).toEqual(['status', 'standup'])
  expect(asksNow({ working: false, needs: false, changed: 0, flows: 2 })).toEqual(['standup', 'insight'])
  for (const o of [[false, false, 3, 1], [false, false, 0, 0], [false, false, 0, 2]] as const)
    for (const id of asksNow({ working: o[0], needs: o[1], changed: o[2], flows: o[3] })) expect(ASKS.some(a => a.id === id)).toBe(true)
})
