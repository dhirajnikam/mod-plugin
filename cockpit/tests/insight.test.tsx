import { expect, test } from 'claude-code/testing'
import { ok as out, posix, openMore } from './more'
import { insights, weekOf, hm, visibleTips, asksNow, isTested } from '../hooks/flows/insight'
import { isTestRun, stepOf } from '../hooks/flows/tools'
import { testedAll, toolFlow } from '../hooks/flows/flows'
import { ASKS, askPrompt, TIP_ASKS } from '../hooks/pane/overview-tab'

const NOW = 30 * 86_400_000
const H = 3_600_000
// A finished flow `ago` ms before NOW: `v` says a test ran after its edit; `edit` that it changed code by the shell
const flow = (id: string, ago: number, o: { add?: number; del?: number; v?: boolean; edit?: boolean; status?: 'done' | 'aborted' | 'running'; turns?: number; ms?: number; task?: string } = {}) => ({
  id,
  task: o.task ?? `task ${id}`,
  startedAt: NOW - ago,
  endedAt: NOW - ago + 60_000,
  status: o.status ?? 'done',
  reached: o.v ? ['Understand', 'Implement', 'Verify'] : o.edit ? ['Understand', 'Implement'] : ['Understand', 'Explore'],
  ops: 1,
  add: o.add ?? 0,
  del: o.del ?? 0,
  decisions: 0,
  commit: '',
  ...(o.turns !== undefined ? { turns: o.turns } : {}),
  ...(o.ms !== undefined ? { ms: o.ms } : {}),
})
const texts = (fs: unknown[]) => insights(fs, NOW)?.tips.map(t => t.text) ?? []

test('a test run is a test runner or a test script, in any part of a chain; reading or naming "test" is not', () => {
  for (const c of ['npm test', 'cd /x && npm test', 'npm run test:unit', 'pnpm test', 'yarn ci', 'bundle exec rspec', 'make check', 'mvn verify', './gradlew test', 'vendor/bin/phpunit', 'go test ./...', 'cargo test', 'python -m pytest', 'npx vitest run', 'claude plugin test ./cockpit', 'CI=1 npm test', 'python manage.py test'])
    expect([c, isTestRun(c)]).toEqual([c, true])
  for (const c of ['grep -rn test src', 'ls tests', 'cat test.log', 'echo test', 'git checkout -b test-branch', 'npx tsc --noEmit', 'npm run lint', 'find . -name test', 'cat tests/x', 'rg test'])
    expect([c, isTestRun(c)]).toEqual([c, false])
  expect(stepOf('Bash', { command: 'bundle exec rspec' })).toBe('Verify')
  expect(stepOf('Bash', { command: 'grep -rn test src' })).toBe('Explore')
})

test('no finished work in the week says nothing: empty, running only, all older than 7 days, or from the future', () => {
  expect(insights([], NOW)).toBe(null)
  expect(insights([flow('r', H, { status: 'running', add: 5 })], NOW)).toBe(null)
  expect(insights([flow('old', 8 * 86_400_000, { add: 5 })], NOW)).toBe(null)
  expect(insights([flow('next', -H, { add: 5 })], NOW)).toBe(null)
})

test('the summary counts each of your tasks once, adds lines and time; a task a plugin or notification sent is left out', () => {
  const fs = [flow('a', H, { add: 10, del: 2, ms: 20 * 60_000 }), flow('b', 2 * H, { add: 5, del: 1 }), flow('a', H, { add: 10, del: 2, ms: 20 * 60_000 }), flow('n', H / 2, { ms: 17 * 60_000, task: '<task-notification>x' })]
  expect(weekOf(fs, NOW).map(f => f.id)).toEqual(['b', 'a'])
  expect(insights(fs, NOW)?.summary).toBe('2 tasks with Claude · 21m · +15 −3')
  expect(insights([flow('q', H)], NOW)?.summary).toBe('1 task with Claude · 1m')
  expect([hm(0), hm(59_000), hm(45 * 60_000), hm(60 * 60_000), hm(125 * 60_000)]).toEqual(['<1m', '1m', '45m', '1h', '2h 5m'])
})

test('planted: 3 of 4 changes with no test after the edit gives the tip with its verify action; tested changes give none', () => {
  // A change by the shell (Implement, no lines counted) is a change too
  const planted = [flow('1', 4 * H, { add: 1, edit: true }), flow('2', 3 * H, { edit: true }), flow('3', 2 * H, { add: 1, v: true }), flow('4', H, { del: 1, edit: true }), flow('read', H / 2)]
  expect(insights(planted, NOW)?.tips[0]).toEqual({ text: '3 of the last 4 changes had no test run after the edit', act: 'run the tests', action: 'verify' })
  const clean = planted.map(f => ({ ...f, reached: [...f.reached, 'Verify'] }))
  expect(texts(clean).some(l => l.includes('test run'))).toBe(false)
  expect(texts(planted.slice(2))).toEqual([])
})

test('tested means a test after the last edit: times when the flow has them, else Verify after Implement in its steps', () => {
  const f = flow('x', H, { add: 1, edit: true })
  expect(isTested({ ...f, editAt: 10, testAt: 20 })).toBe(true)
  expect(isTested({ ...f, editAt: 30, testAt: 20 })).toBe(false)
  expect(isTested({ ...f, editAt: 30 })).toBe(false)
  expect(isTested({ ...f, reached: ['Verify', 'Implement'] })).toBe(false)
  expect(isTested({ ...f, reached: ['Implement', 'Verify'] })).toBe(true)
  // The times survive the read from the file: an edit after the last test is untested there too
  const later = [1, 2, 3].map(i => ({ ...flow(`e${i}`, i * H, { add: 1, v: true }), editAt: NOW - H / 2, testAt: NOW - H }))
  expect(texts(later)[0]).toBe('3 of the last 3 changes had no test run after the edit')
})

test('a tool call stamps the running flow: an edit with editAt, a test run with testAt, anything else with neither', () => {
  const s = { reached: [], flows: [{ ...flow('r', 0), status: 'running' }] } as any
  expect(toolFlow(s, 'Implement', { add: 1 }, undefined, 5).flows![0]!.editAt).toBe(5)
  expect(toolFlow(s, 'Verify', null, undefined, 9).flows![0]!.testAt).toBe(9)
  const read = toolFlow(s, 'Explore', null, undefined, 7).flows![0]!
  expect([read.editAt, read.testAt]).toEqual([undefined, undefined])
})

test('a test run that succeeded marks every earlier finished change tested, never a running one', () => {
  const past = [flow('p1', 3 * H, { add: 1, edit: true }), flow('p2', 2 * H, { add: 1, edit: true }), flow('p3', H, { add: 1, edit: true })]
  expect(texts(past)[0]).toContain('3 of the last 3')
  const s = { past, flows: [{ ...flow('run', 0, { add: 1 }), status: 'running' as const }] } as any
  const after = testedAll(s, NOW)
  expect(after.past!.every(f => f.testAt === NOW)).toBe(true)
  expect(after.flows![0]!.testAt).toBeUndefined()
  expect(texts(after.past!)).toEqual([])
})

test('stopped and many-turn tasks give their tips, at most two, each with what to do; the pane picks by action, never by words', () => {
  const fs = [
    flow('1', 6 * H, { add: 1, edit: true }), flow('2', 5 * H, { add: 1, edit: true }), flow('3', 4 * H, { add: 1, edit: true }),
    flow('s1', 3 * H, { status: 'aborted' }), flow('s2', 2 * H, { status: 'aborted' }),
    flow('t1', H, { turns: 3 }), flow('t2', H / 2, { turns: 4 }),
  ]
  const w = insights(fs, NOW)!
  expect(w.tips.map(t => t.text)).toEqual(['3 of the last 3 changes had no test run after the edit', '2 of the last 7 tasks were stopped part way'])
  expect(w.tips[1]).toMatchObject({ act: 'Status shows what they left', action: 'status' })
  expect(insights(fs.slice(3), NOW)!.tips[1]).toEqual({ text: '2 tasks took 3+ turns, most "task t2" (4)', act: 'plan the next big ask first: /cockpit flow plan' })
  // A task whose name holds the command never gets the button
  const named = insights([flow('t1', H, { turns: 3, task: 'why does /cockpit test fail here' }), flow('t2', H / 2, { turns: 5, task: 'make /cockpit test runs it faster' })], NOW)!
  expect(named.tips[0]!.action).toBeUndefined()
  // The pane: the verify tip waits while current tests pass; a narrow pane shows one
  expect(visibleTips(w, { testedNow: true, narrow: false }).map(t => t.action)).toEqual(['status'])
  expect(visibleTips(w, { testedNow: false, narrow: true })).toHaveLength(1)
  expect(visibleTips(null, { testedNow: false, narrow: false })).toEqual([])
})

test('edges: exactly half untested is worth saying, under half is not; stopped tasks count only among the last ten', () => {
  const half = [flow('1', 4 * H, { add: 1, edit: true }), flow('2', 3 * H, { add: 1, edit: true }), flow('3', 2 * H, { add: 1, v: true }), flow('4', H, { add: 1, v: true })]
  expect(texts(half)[0]).toBe('2 of the last 4 changes had no test run after the edit')
  expect(texts([...half, flow('5', H / 2, { add: 1, v: true })])).toEqual([])
  const old = [flow('s1', 20 * H, { status: 'aborted' }), flow('s2', 19 * H, { status: 'aborted' })]
  const ten = Array.from({ length: 10 }, (_, i) => flow(`d${i}`, (10 - i) * H))
  expect(texts([...old, ...ten])).toEqual([])
  expect(texts([...old, ...ten.slice(1)])).toEqual([])
  expect(texts([...old, ...ten.slice(2)])).toEqual(['2 of the last 10 tasks were stopped part way'])
})

test('a history someone edited by hand never throws, and never shows NaN, huge numbers, a split emoji or a control character', () => {
  const bad: any[] = [
    null, 7, 'x', { id: 'noStart' }, { id: 1, startedAt: NOW - H, status: 'done' },
    { id: 'r', startedAt: NOW - H, status: 'done' },
    { ...flow('s', H, { turns: 3 }), add: '057', del: null, ms: 'soon', task: 'line one\nline\u001b[31m two' },
    { ...flow('t', H / 2, { turns: 4 }), task: `${'a'.repeat(30)}😀${'b'.repeat(10)}` },
    { ...flow('u', H / 3, { turns: 3.5 }), task: 42, add: 1e308, ms: 1e300 },
  ]
  const w = insights(bad, NOW)!
  for (const l of [w.summary, ...w.tips.map(t => t.text)]) {
    expect(l).not.toMatch(/NaN|undefined|e\+|\+0?57|[\u0000-\u001f]|\.5/)
    expect(l).not.toMatch(/[\ud800-\udbff](?![\udc00-\udfff])/)
  }
  expect(w.tips[0]!.text).toBe(`3 tasks took 3+ turns, most "${'a'.repeat(30)}😀…" (4)`)
})

test('Ask Claude offers the two skills that fit the moment, and none mid-turn or while something waits on you', () => {
  expect(asksNow({ working: true, needs: false, changed: 3, flows: 1, history: true })).toEqual([])
  expect(asksNow({ working: false, needs: true, changed: 3, flows: 1, history: true })).toEqual([])
  expect(asksNow({ working: false, needs: false, changed: 3, flows: 1, history: true })).toEqual(['ship-check', 'handoff'])
  expect(asksNow({ working: false, needs: false, changed: 0, flows: 0, history: true })).toEqual(['status', 'standup'])
  expect(asksNow({ working: false, needs: false, changed: 0, flows: 2, history: true })).toEqual(['standup', 'insight'])
  // Day one: nothing to report yet, so Status alone
  expect(asksNow({ working: false, needs: false, changed: 0, flows: 0, history: false })).toEqual(['status'])
  for (const ids of [['ship-check', 'handoff'], ['status', 'standup'], ['standup', 'insight']]) for (const id of ids) expect(ASKS.some(a => a.id === id)).toBe(true)
})

const scroll = { offset: 0, bodyRows: 80 }
const pane = (surface: string, w: number) => ({ plugin: 'cockpit', surface, component: 'Pane', requestId: 'cockpit', props: { title: 'Cockpit', isFocused: true, bodyColumns: w, placement: 'dock', scroll, view: {} } })
const text = (n: unknown): string => (typeof n === 'string' ? n : n && typeof n === 'object' ? ((n as { children?: unknown[] }).children ?? []).map(text).join('\n') : '')

// The engine stood in with a repository at /repo whose history file is `history`
// `fail` makes the history unreadable: a read that throws, or an exists check that throws
const fail = { read: false, exists: false }
const toasts: string[] = []
function stand(on: any, history?: string) {
  toasts.length = 0
  fail.read = false
  fail.exists = false
  const disk: Record<string, string> = history ? { '/repo/.cockpit/history.json': history } : {}
  // A clock that moves, so each prompt opens a flow of its own
  let tick = 0
  on('clock.now', async () => ({ value: NOW + (tick += 1000) }))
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
  on('ui.toast', async (_: unknown, e: any) => (toasts.push(String(e.text ?? e)), { value: undefined }))
  on('ui.open', async () => ({ value: { isPlaced: true } }))
  on('fs.exists', async (_: unknown, e: any) => {
    if (fail.exists) throw new Error('EACCES')
    return { value: posix(e.path) in disk }
  })
  on('fs.read', async (_: unknown, e: any) => {
    if (fail.read && posix(e.path).endsWith('/history.json')) throw new Error('EBUSY')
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

test('This week sits under the now line, its button asks Claude to run the tests, and it is words only while Claude works', { timeoutMs: 20_000 }, async ($, on) => {
  const sent: string[] = []
  on('prompt.submit', async (_: unknown, e: any) => (sent.push(String(e.text)), { text: e.text }))
  on('clock.after', async (_: unknown, e: any) => (await new Promise(res => (globalThis as any).setTimeout(res, e.ms)), { value: undefined }) as never)
  stand(on, JSON.stringify({ version: 1, flows: [flow('1', 3 * H, { add: 4, ms: 10 * 60_000, edit: true }), flow('2', 2 * H, { add: 2, ms: 5 * 60_000, edit: true }), flow('3', H, { del: 3, ms: 5 * 60_000, edit: true })], agents: [], commits: [] }))
  await $.session.start({ source: 'startup', cwd: '/repo', surface: 'terminal', isInteractive: true } as never)
  await $.command.run({ command: 'cockpit', args: 'tab overview' } as never)
  for (const surface of ['terminal', 'desktop']) {
    for (const w of [28, 56, 80]) {
      const p = await $.ui.mount(pane(surface, w) as never)
      const drawn = text(await p.drawn())
      // Its own line under the heading at every width, so the numbers wrap and are never cut
      expect(drawn).toContain('THIS WEEK\n3 tasks with Claude · 20m · +6 −3')
      expect(drawn).toContain('3 of the last 3 changes had no test run after the edit')
      expect(drawn).toContain(TIP_ASKS.verify.label)
      // Right under the now line, above the guide; no steps before any task
      expect(drawn.indexOf('THIS WEEK')).toBeLessThan(drawn.indexOf('CODEBASE GUIDE'))
      expect(drawn).not.toContain('STEPS')
      expect(drawn).not.toContain('step 1 of 5')
      await p.unmount()
    }
  }
  const p = await $.ui.mount(pane('terminal', 40) as never)
  await p.press({ key: 'wk-verify' })
  await new Promise(r => (globalThis as any).setTimeout(r, 100))
  expect(sent).toEqual([TIP_ASKS.verify.prompt])
  await p.unmount()
  // While Claude works the tip is words only: no button that would start a turn
  await $.prompt.submit({ text: 'fix the login', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await $.turn.start({ text: 'fix the login', turnId: 't1' } as never).catch(() => null)
  const q = await $.ui.mount(pane('terminal', 40) as never)
  const mid = text(await q.drawn())
  expect(mid).toContain('3 of the last 3 changes had no test run after the edit')
  expect(mid).toContain('· run the tests')
  expect(mid).not.toContain(TIP_ASKS.verify.label)
  await q.unmount()
})

test('a test command that succeeds clears the untested tip, this session and in the history; one that fails does not', { timeoutMs: 20_000 }, async ($, on) => {
  let failing = true
  on('prompt.submit', async (_: unknown, e: any) => ({ text: e.text }))
  on('turn.complete', async () => ({ text: '' }))
  on('model.complete', async () => ({ value: { isAnswered: false, reason: 'empty-reply' } }) as never)
  on('tool.call', async (_: unknown, e: any) => (e.tool === 'Bash' && failing ? { result: 'Error: 2 tests failed', isError: true } : { result: 'ok' }) as never)
  const disk = stand(on, JSON.stringify({ version: 1, flows: [flow('1', 3 * H, { add: 4, edit: true }), flow('2', 2 * H, { add: 2, edit: true }), flow('3', H, { del: 3, edit: true })], agents: [], commits: [] }))
  await $.session.start({ source: 'startup', cwd: '/repo', surface: 'terminal', isInteractive: true } as never)
  await $.prompt.submit({ text: 'run the tests', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await $.turn.start({ text: 'run the tests', turnId: 't1' } as never).catch(() => null)
  await $.tool.call({ tool: 'Bash', command: 'npm test', tool_use_id: 'b1' } as never).catch(() => null)
  await $.turn.complete({ answer: 'failed', reason: 'answer', turnId: 't1', isAborted: false, durationMs: 5000 } as never)
  const p = await $.ui.mount(pane('terminal', 60) as never)
  expect(text(await p.drawn())).toContain('3 of the last 3 changes had no test run after the edit')
  await p.unmount()
  failing = false
  await $.prompt.submit({ text: 'again', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await $.turn.start({ text: 'again', turnId: 't2' } as never).catch(() => null)
  await $.tool.call({ tool: 'Bash', command: 'npm test', tool_use_id: 'b2' } as never).catch(() => null)
  await $.turn.complete({ answer: 'passed', reason: 'answer', turnId: 't2', isAborted: false, durationMs: 5000 } as never)
  const q = await $.ui.mount(pane('terminal', 60) as never)
  expect(text(await q.drawn())).not.toContain('had no test run')
  await q.unmount()
  // Saved: the next session reads them as tested
  expect(JSON.parse(disk['/repo/.cockpit/history.json']!).flows.filter((f: any) => ['1', '2', '3'].includes(f.id)).every((f: any) => typeof f.testAt === 'number')).toBe(true)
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
  // Day one: Status alone
  expect(drawn).toContain('Ask Claude:')
  expect(drawn).not.toContain('Standup')
  await p.press({ key: 'ask-status' })
  await new Promise(r => (globalThis as any).setTimeout(r, 50))
  expect(sent).toEqual(['Use the cockpit:status skill: where does my work stand?'])
  sent.length = 0
  await openMore(p)
  const more = text(await p.drawn())
  expect(more).toContain('ASK CLAUDE')
  // The quick row gives way while More shows all six
  expect(more).not.toContain('Ask Claude:')
  for (const id of ASKS.map(a => a.id)) {
    await p.press({ key: `ask-all-${id}` })
    await new Promise(r => (globalThis as any).setTimeout(r, 50))
  }
  expect(sent).toEqual(ASKS.map(askPrompt))
  await p.unmount()
})

// A turn that ends: what saves the history
async function turn($: any, text: string) {
  await $.prompt.submit({ text, command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await $.turn.start({ text, turnId: text } as never).catch(() => null)
  await $.turn.complete({ answer: 'done', reason: 'answer', turnId: text, isAborted: false, durationMs: 5000 } as never)
}
function quiet(on: any) {
  on('prompt.submit', async (_: unknown, e: any) => ({ text: e.text }))
  on('tool.call', async () => ({ result: 'ok' }) as never)
  on('turn.complete', async () => ({ text: '' }))
  on('model.complete', async () => ({ value: { isAnswered: false, reason: 'empty-reply' } }) as never)
  return toasts
}
const HIST = '/repo/.cockpit/history.json'
const saved = (disk: Record<string, string>) => JSON.parse(disk[HIST] ?? '{}')

test('a session that never read the history adds its work to the file instead of writing over earlier sessions', { timeoutMs: 20_000 }, async ($, on) => {
  quiet(on)
  const disk = stand(on, JSON.stringify({ version: 1, flows: [flow('old1', 3 * H, { add: 4 }), flow('old2', 2 * H, { add: 2 })], agents: [], commits: [{ sha: 'abc1234', msg: 'feat: x', meta: '', auto: false }] }))
  // No session start: the hook that reads the history was skipped, as when another plugin ran first
  await turn($, 'fix the login')
  expect(saved(disk).flows.map((f: any) => f.id).slice(0, 2)).toEqual(['old1', 'old2'])
  expect(saved(disk).flows).toHaveLength(3)
  expect(saved(disk).commits.map((c: any) => c.sha)).toContain('abc1234')
  // The backup copy is the same save
  expect(disk['/repo/.cockpit/history.bak.json']).toBe(disk[HIST])
})

test('a history that cannot be read is never written over: a read or an exists check that fails', { timeoutMs: 20_000 }, async ($, on) => {
  quiet(on)
  const before = JSON.stringify({ version: 1, flows: [flow('old1', 3 * H, { add: 4 })], agents: [], commits: [] })
  const disk = stand(on, before)
  fail.read = true
  await turn($, 'one')
  expect(disk[HIST]).toBe(before)
  fail.read = false
  fail.exists = true
  await turn($, 'two')
  expect(disk[HIST]).toBe(before)
  // Readable again: both turns' work is added to it
  fail.exists = false
  await turn($, 'three')
  expect(saved(disk).flows.map((f: any) => f.task)).toEqual(['task old1', 'one', 'two', 'three'])
})

test('a history that is not one is kept aside, the backup takes its place, and you are told once', { timeoutMs: 20_000 }, async ($, on) => {
  const toasts = quiet(on)
  const disk = stand(on, '{"version":1,"flows":[{"id":"a"')
  disk['/repo/.cockpit/history.bak.json'] = JSON.stringify({ version: 1, flows: [flow('fromBak', 2 * H, { add: 1 })], agents: [], commits: [] })
  await turn($, 'one')
  await turn($, 'two')
  const aside = Object.keys(disk).filter(k => k.includes('history.broken-'))
  expect(aside).toHaveLength(1)
  expect(disk[aside[0]!]).toBe('{"version":1,"flows":[{"id":"a"')
  expect(saved(disk).flows.map((f: any) => f.id)[0]).toBe('fromBak')
  expect(saved(disk).flows).toHaveLength(3)
  expect(toasts.filter(t => t.includes('history could not be read'))).toHaveLength(1)
  expect(toasts[0]).toContain('restored from its backup')
})

test('valid JSON of the wrong shape is kept aside too; entries that are not records are dropped, the rest kept', { timeoutMs: 20_000 }, async ($, on) => {
  const toasts = quiet(on)
  const disk = stand(on, '[]')
  await turn($, 'one')
  expect(Object.keys(disk).some(k => k.includes('history.broken-'))).toBe(true)
  expect(toasts.some(t => t.includes('started afresh'))).toBe(true)
  disk[HIST] = JSON.stringify({ version: 1, flows: [null, 5, flow('k', H, { add: 1 })], agents: [], commits: [] })
  await turn($, 'two')
  expect(saved(disk).flows.map((f: any) => f.id)).toContain('k')
  expect(saved(disk).flows.some((f: any) => f === null || typeof f !== 'object')).toBe(false)
})
