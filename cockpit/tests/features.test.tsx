import { expect, test } from 'claude-code/testing'
import { openMore, ok, posix } from './more'
import { agentGraph } from '../hooks/agents/agents-view'
import { AUTO, THEMES } from '../hooks/core/theme'

// Every feature driven end to end with the engine stood in: judges, testers, agents, files, commands, accounts, buttons
const scroll = { offset: 0, bodyRows: 60 }
const pane = (tab: string) => ({ plugin: 'cockpit', surface: 'terminal', component: 'Pane', requestId: 'cockpit', props: { title: 'Cockpit', isFocused: true, bodyColumns: 80, placement: 'dock', scroll, view: {} } })
const band = { plugin: 'cockpit', surface: 'terminal', component: 'AbovePrompt', requestId: 'band', props: { hasSurvey: false, isWorking: false, maxRows: 12, bodyColumns: 90, scroll, view: {} } }

type Stubs = { votes?: number[]; score?: number; spawnFails?: boolean; noSteps?: boolean; clearFails?: boolean; tick?: boolean; numstat?: () => string; failTests?: boolean; failPlan?: boolean; cost?: () => number; hold?: Promise<void>; votesWait?: () => Promise<void> | undefined }
function stand($: unknown, on: any, st: Stubs = {}) {
  const log = { toasts: [] as string[], spawned: [] as string[], prompts: [] as string[], registered: [] as string[], ran: [] as string[][], store: {} as Record<string, unknown>, stopped: [] as string[], submitted: [] as string[], notes: [] as string[], commands: [] as string[], compacted: 0, scored: 0, asked: 0, theme: 'dark' }
  let seat = 0
  let clock = 1_000_000
  on('clock.now', async () => ({ value: st.tick ? (clock += 1000) : clock }))
  // A timer's callback runs once its wait resolves
  on('clock.after', async (_: unknown, e: any) => (await new Promise(res => (globalThis as any).setTimeout(res, e.ms)), { value: undefined }) as never)
  on('agent.register', async (_: unknown, e: any) => (log.registered.push(String(e.name)), { value: { agent: `cockpit:${e.name}` } }))
  on('ui.toast', async (_: unknown, e: any) => (log.toasts.push(String(e.text)), { value: undefined }))
  on('ui.open', async () => ({ value: { isPlaced: true } }))
  on('process.run', async (_: unknown, e: any) => {
    const a = Object.values(e as object).find(Array.isArray) as string[]
    log.ran.push(a)
    const cmd = a.join(' ')
    if (cmd.startsWith('git status')) return ok('## master\0 M a.txt\0')
    if (cmd.startsWith('git diff --numstat') && st.numstat) return ok(st.numstat())
    if (cmd.startsWith('git config --global user.name')) return ok('Dev\n')
    if (cmd.startsWith('git config --global user.email')) return ok('dev@x.io\n')
    if (cmd.startsWith('gh auth status')) return ok('github.com\n  ✓ Logged in to github.com account one (keyring)\n  - Active account: false\n\n  ✓ Logged in to github.com account two (keyring)\n  - Active account: true\n')
    if (cmd.startsWith('git rev-parse')) return ok('abc1234\n')
    if (cmd.startsWith('git ls-files')) return ok('README.md\0docs/guide.md\0src/app.ts\0')
    return ok('')
  })
  on('store.get', async (_: unknown, e: any) => ({ value: log.store[e.key] }))
  on('store.set', async (_: unknown, e: any) => ((log.store[e.key] = e.value), { value: undefined }))
  on('config.list', async () => ({ value: [{ key: 'theme', value: log.theme }] }))
  on('config.set', async (_: unknown, e: any) => ({ value: e.value }))
  on('session.measure', async () => ({ changed: [] }))
  on('session.cwd', async () => ({ value: '/repo' }))
  on('session.usage', async () => ({ value: { startedAt: 0, context: { window: 200000, tokens: 50000, percent: 25, breakdown: { categories: [{ name: 'Messages', tokens: 30000 }, { name: 'System prompt', tokens: 20000 }], totalTokens: 50000 } }, rateLimits: [], cost: { usd: st.cost ? st.cost() : 1.5 } } }))
  on('model.complete', async (_: unknown, e: any) => {
    if (String(e.prompt).startsWith('Break this task') && st.noSteps) return { value: { isAnswered: false, reason: 'empty-reply' } } as never
    // The commit is written from the diff
    if (String(e.prompt).startsWith('Write the commit')) return { value: { isAnswered: true, text: '{"type": "fix", "subject": "fix the login bug"}', usage: { inputTokens: 1, outputTokens: 1 } } }
    if (String(e.prompt).startsWith('Break this task')) return { value: { isAnswered: true, text: '[{"step": "Read the limiter code", "kind": "Explore"}, {"step": "Add the rate limit", "kind": "Implement"}, {"step": "Run the tests", "kind": "Verify"}]', usage: { inputTokens: 1, outputTokens: 1 } } }
    const isScore = String(e.prompt).startsWith('Rate how complex')
    if (isScore) log.scored++
    // votesWait: the judges' votes wait for it, so a test can ask a newer question while they vote
    else await st.votesWait?.()
    const text = isScore ? `{"score": ${st.score ?? 2}, "signals": ["small", "reversible"]}` : String(((st.votes ?? [1, 1, 1])[seat++ % (st.votes ?? [1]).length] ?? 0) + 1)
    return { value: { isAnswered: true, text, usage: { inputTokens: 1, outputTokens: 1 } } }
  })
  on('model.fork', async () => ({ value: { isAnswered: true, text: 'The task is small.', usage: { inputTokens: 1, outputTokens: 1 } } }))
  let spawns = 0
  on('agent.spawn', async (_: unknown, e: any) => {
    log.spawned.push(String(e.description))
    log.prompts.push(String(e.prompt))
    return st.spawnFails ? { deny: 'no agents here' } : { model: 'haiku', agentId: `ag${++spawns}` }
  })
  // The person answering a question: the second option
  on('tool.call', async (_: unknown, e: any) => {
    if (e.tool === 'TaskStop') log.stopped.push(String(e.task_id))
    if (st.failTests && e.tool === 'Bash' && e.command === 'npm test') return { result: 'Error: 2 tests failed\nat x', isError: true }
    if (st.failPlan && e.tool === 'TaskCreate') return { result: 'Error: boom', isError: true }
    if (e.tool === 'AskUserQuestion') return (log.asked++, { result: { questions: e.questions, answers: Object.fromEntries(e.questions.map((q: any) => [q.question, q.options[1]?.label ?? ''])) } })
    return { result: 'ok' }
  })
  on('turn.complete', async () => ({ text: '' }))
  on('command.run', async (_: unknown, e: any) => {
    if (st.clearFails && e.command === 'clear') throw new Error('a turn is running')
    return (log.commands.push(String(e.command)), { text: '' })
  })
  // A compaction held back until the test lets it go, as a long one would be
  on('session.compact', async () => (st.hold && (await st.hold), log.compacted++, { skip: 'the stand keeps the conversation' }) as never)
  on('prompt.submit', async (_: unknown, e: any) => (e.origin?.kind === 'plugin' && log.submitted.push(String(e.text)), { text: e.text }))
  on('session.append', async (_: unknown, e: any, next: any) => (log.notes.push(JSON.stringify(e.message?.content ?? '')), next(e)))
  return log
}

// End to end: under a second when the machine is quiet, but it can pass the 5 s default when the machine is busy
test('judges decide a simple question for you, and a split goes to you', { timeoutMs: 20_000 }, async ($, on) => {
  const log = stand($, on, { votes: [0, 0, 0], score: 2 })
  const q = { question: 'Which lib?', options: [{ label: 'date-fns' }, { label: 'dayjs' }], multiSelect: false, header: 'lib' }
  const r = (await $.tool.call({ tool: 'AskUserQuestion', tool_use_id: 't1', questions: [q] } as never)) as any
  expect(r.result?.answers?.['Which lib?']).toBe('date-fns')
  expect(log.toasts.some(t => t.includes('Judge 3/3 · date-fns'))).toBe(true)
  const ui = await $.ui.mount(pane('overview') as never)
  await openMore(ui)
  const drawn = JSON.stringify(await ui.drawn())
  expect(drawn).toContain('Which lib?')
  expect(drawn).toContain('3/3 → date-fns')
  await ui.unmount()
})

// End to end: under a second when the machine is quiet, but it can pass the 5 s default when the machine is busy
test('a split vote asks you instead', { timeoutMs: 20_000 }, async ($, on) => {
  const log = stand($, on, { votes: [0, 1, 0, 1, 0, 1], score: 5 })
  const q = { question: 'Which lib?', options: [{ label: 'date-fns' }, { label: 'dayjs' }], multiSelect: false, header: 'lib' }
  await $.tool.call({ tool: 'AskUserQuestion', tool_use_id: 't2', questions: [q] } as never)
  expect(log.asked).toBe(1)
  expect(log.toasts.some(t => t.includes('Judges split'))).toBe(true)
  const ui = await $.ui.mount(pane('overview') as never)
  await openMore(ui)
  expect(JSON.stringify(await ui.drawn())).toContain('You chose · dayjs')
  await ui.unmount()
})

const settle = () => new Promise(res => (globalThis as any).setTimeout(res, 150))
const nextStep = ($: any, ask: string, actions: object[]) => $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', tool_use_id: `w-${ask}`, recap: 'Done.', ask, actions } as never)
const replies = [{ label: 'Keep going', message: 'Yes, keep going with the next step.' }, { label: 'Stop here', message: 'Stop here.' }]

// End to end: under a second when the machine is quiet, but it can pass the 5 s default when the machine is busy
test('Ask me sends every question to you with the judges\' advice; Off runs no judges at all', { timeoutMs: 20_000 }, async ($, on) => {
  const log = stand($, on, { votes: [0, 0, 0] })
  await $.command.run({ command: 'cockpit', args: 'mode ask' } as never)
  await $.tool.call({ tool: 'AskUserQuestion', tool_use_id: 't3', questions: [{ question: 'Q?', options: [{ label: 'a' }, { label: 'b' }], multiSelect: false, header: 'q' }] } as never)
  await settle()
  // You answered (the stand picks b); the judges' pick is kept beside it as advice
  expect(log.asked).toBe(1)
  expect(log.toasts).toContain('◆ Judges recommend "a" · 3/3')
  const ui = await $.ui.mount(pane('overview') as never)
  await openMore(ui)
  const d = JSON.stringify(await ui.drawn())
  // One line a decision: what you chose; the judges' advice opens with it
  expect(d).toContain('You chose · b')
  await ui.press({ key: (JSON.stringify(d).match(/decb-[^"\\]+/) ?? [''])[0] })
  expect(JSON.stringify(await ui.drawn())).toContain('Judges recommend')
  await ui.unmount()
  await $.command.run({ command: 'cockpit', args: 'mode off' } as never)
  const scored = log.scored
  await $.tool.call({ tool: 'AskUserQuestion', tool_use_id: 't4', questions: [{ question: 'R?', options: [{ label: 'a' }, { label: 'b' }], multiSelect: false, header: 'r' }] } as never)
  await nextStep($, 'Keep going?', replies)
  await settle()
  expect(log.asked).toBe(2)
  expect(log.scored).toBe(scored)
  expect(log.submitted).toEqual([])
})

// End to end: under a second when the machine is quiet, but it can pass the 5 s default when the machine is busy
test('in Auto the judges answer a next-step question by sending the winning reply; a risky one only gets advice', { timeoutMs: 20_000 }, async ($, on) => {
  const log = stand($, on, { votes: [0, 0, 0] })
  await nextStep($, 'Keep going?', replies)
  await settle()
  expect(log.submitted).toEqual(['Yes, keep going with the next step.'])
  expect(log.notes.join()).toContain('Judges chose')
  // Hard to undo: advice in the chat and above the prompt, nothing sent
  await nextStep($, 'Make the repo public now?', [{ label: 'Make it public', message: 'Make it public.' }, { label: 'Keep it private' }])
  await settle()
  expect(log.submitted.length).toBe(1)
  expect(log.notes.join()).toContain('it is hard to undo, so it is yours to decide')
  await $.command.run({ command: 'cockpit', args: 'focus off' } as never)
  const b = await $.ui.mount(band as never)
  expect(JSON.stringify(await b.drawn())).toContain('Judges recommend \\"Make it public\\"')
  await b.unmount()
})

// End to end: under a second when the machine is quiet, but it can pass the 5 s default when the machine is busy
test('the judges leave settings, questions only you can answer, and late answers to you', { timeoutMs: 20_000 }, async ($, on) => {
  let wait: Promise<void> | undefined
  const log = stand($, on, { votes: [0, 0, 0], votesWait: () => wait })
  // A settings change is hard to undo: advice only
  await nextStep($, "Add permission allow rules for Cockpit's agents to your settings?", [{ label: 'Add the rules', message: 'Add them.' }, { label: 'Not now' }])
  await settle()
  expect(log.submitted).toEqual([])
  expect(log.notes.join()).toContain('it is hard to undo, so it is yours to decide')
  // What you saw is yours to say: not judged at all
  const scored = log.scored
  await nextStep($, 'After updating the plugin there, did ▶ start the agent?', [{ label: 'It started', message: 'It started.' }, { label: 'Still refused', message: 'Still refused.' }])
  await nextStep($, 'Does the new Agents tab look right in your pane?', [{ label: 'Looks good', message: 'Good.' }, { label: 'Needs changes', message: 'Change it.' }])
  // Which of the things you asked for comes first, the judges' own rules, and a reply that needs your words: yours too
  await nextStep($, 'Which Overview improvement should I build first?', [{ label: 'Name judges on votes' }, { label: 'Tests and errors line' }])
  await nextStep($, 'Should the judges stop picking between options you asked to choose?', [{ label: 'Yes, fix the judges' }, { label: 'Leave them' }])
  await nextStep($, 'Commit the decluttered Overview?', [{ label: 'Commit it' }, { label: 'Tweak it first' }])
  // A preference: what size you want is yours to say
  await nextStep($, 'Want it bigger still, or is this the right size?', [{ label: 'This size is good' }, { label: 'Bigger still' }])
  // Something only you can do: yours to say whether you will
  await nextStep($, 'Will you take the tab screenshots for docs/images/?', [{ label: "I'll take them" }, { label: 'Keep the previews' }])
  await settle()
  expect(log.scored).toBe(scored)
  expect(log.submitted).toEqual([])
  // A newer question while the judges vote on an older one: only the newer answer is sent. The votes wait until both
  // are asked, so the first is still being voted on when the second comes
  let vote = () => {}
  wait = new Promise<void>(res => (vote = res))
  await nextStep($, 'First step?', [{ label: 'Go', message: 'Go on with the first.' }, { label: 'Stop', message: 'Stop.' }])
  await settle()
  await nextStep($, 'Second step?', [{ label: 'Go', message: 'Go on with the second.' }, { label: 'Stop', message: 'Stop.' }])
  await settle()
  vote()
  await settle()
  expect(log.submitted).toEqual(['Go on with the second.'])
})

// A whole session end to end: about a second when the machine is quiet, past the 5 s default when it is busy
test('the judges answer at most three next steps in a row; your own prompt starts the count again', { timeoutMs: 20_000 }, async ($, on) => {
  const log = stand($, on, { votes: [0, 0, 0] })
  for (const n of [1, 2, 3, 4]) {
    await nextStep($, `Step ${n}?`, replies)
    await settle()
  }
  expect(log.submitted.length).toBe(3)
  expect(log.notes.join()).toContain('three were answered in a row')
  await $.prompt.submit({ text: 'carry on', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await nextStep($, 'Step 5?', replies)
  await settle()
  expect(log.submitted.length).toBe(4)
})

test('in Full the judges answer your own questions, past three in a row, and the merge button; settings still come to you', { timeoutMs: 20_000 }, async ($, on) => {
  const log = stand($, on, { votes: [0, 0, 0] })
  await $.command.run({ command: 'cockpit', args: 'mode full' } as never)
  await nextStep($, 'Does the new Agents tab look right in your pane?', [{ label: 'Looks good', message: 'Good.' }, { label: 'Needs changes', message: 'Change it.' }])
  await settle()
  expect(log.submitted).toEqual(['Good.'])
  for (const n of [1, 2, 3, 4]) {
    await nextStep($, `Step ${n}?`, replies)
    await settle()
  }
  expect(log.submitted.length).toBe(5)
  await nextStep($, 'Merge the pull request?', [{ label: 'Merge', action: 'merge' }, { label: 'Wait' }])
  await settle()
  expect(log.submitted.at(-1)).toBe('Merge')
  await nextStep($, "Add permission allow rules for Cockpit's agents to your settings?", [{ label: 'Add the rules', message: 'Add them.' }, { label: 'Not now' }])
  await settle()
  expect(log.submitted.length).toBe(6)
  expect(log.notes.join()).toContain('it is hard to undo, so it is yours to decide')
})

test('in Full a split goes to the most votes instead of waiting for you', { timeoutMs: 20_000 }, async ($, on) => {
  const log = stand($, on, { votes: [0, 1, 2], score: 2 })
  await $.command.run({ command: 'cockpit', args: 'mode full' } as never)
  await nextStep($, 'Which approach?', [{ label: 'A', message: 'Take A.' }, { label: 'B', message: 'Take B.' }, { label: 'C', message: 'Take C.' }])
  await settle()
  expect(log.submitted).toEqual(['Take A.'])
})

test('the Verify pipeline runs the Prover then the Breaker, handing the report along; cases fill the Agents tab and the band', async ($, on) => {
  const log = stand($, on)
  await $.command.run({ command: 'cockpit', args: 'test' } as never)
  expect(log.spawned).toEqual(['Prover'])
  expect(log.prompts[0]).toContain('(none: you are first)')
  let ag = await $.ui.mount(pane('agents') as never)
  await $.command.run({ command: 'cockpit', args: 'tab agents' } as never)
  await openMore(ag)
  let drawn = JSON.stringify(await ag.drawn())
  expect(drawn).toContain('Prover')
  expect(drawn).toContain('cockpit:prover')
  await ag.unmount()
  await $.turn.complete({ agentId: 'ag1', answer: 'CASE PASS login works\nCASE PASS logout works\nREPORT: both paths pass\nHANDOFF: try empty passwords', reason: 'answer', turnId: 'x', isAborted: false, durationMs: 1000 } as never)
  // The Breaker starts with the Prover's report in its brief
  expect(log.spawned).toEqual(['Prover', 'Breaker'])
  expect(log.prompts[1]).toContain('PRIOR REPORTS')
  expect(log.prompts[1]).toContain('REPORT: both paths pass')
  expect(log.prompts[1]).toContain('HANDOFF: try empty passwords')
  await $.turn.complete({ agentId: 'ag2', answer: 'CASE FAIL empty password :: got 200\nREPORT: one hole', reason: 'answer', turnId: 'y', isAborted: false, durationMs: 1000 } as never)
  expect(log.toasts.filter(t => /prover|breaker|pipeline/i.test(t))).toEqual(['◆ Started the prover', '◆ Prover: 2/2 passed', '◆ Started the breaker', '◆ Breaker: 0/1 passed · 1 failing', '◆ Verify pipeline done'])
  ag = await $.ui.mount(pane('agents') as never)
  drawn = JSON.stringify(await ag.drawn())
  expect(drawn).toContain('empty password')
  expect(drawn).toContain('got 200')
  // Passing cases fold into the expert's row; failing ones stay in view under the run
  expect(drawn).toContain('2/2 passed')
  expect(drawn).toContain('   ✗ ')
  await ag.unmount()
  // The Overview carries the testers' count and the first failing case
  const ovt = await $.ui.mount(pane('overview') as never)
  await openMore(ovt)
  await $.command.run({ command: 'cockpit', args: 'tab overview' } as never)
  const od = JSON.stringify(await ovt.drawn())
  expect(od).toContain('✓ 2 passed')
  expect(od).toContain('✗ 1 failed')
  expect(od).toContain('· empty password')
  await ovt.unmount()
  await $.command.run({ command: 'cockpit', args: 'focus on' } as never)
  const b = await $.ui.mount(band as never)
  expect(JSON.stringify(await b.drawn())).toContain('tests 2/3')
  await b.unmount()
})

test('the six experts register from the agents folder at session start', async ($, on) => {
  const log = stand($, on)
  const names = ['planner', 'builder', 'reviewer', 'prover', 'breaker', 'scribe']
  on('fs.list', async (_: unknown, e: any) => ({ value: posix(e.path).endsWith('/agents') ? names.map(n => ({ name: `${n}.md`, kind: 'file', size: 1, mtimeMs: 0, isLink: false })) : [] }))
  on('fs.read', async (_: unknown, e: any) => ({ value: `---\nname: ${posix(e.path).split('/').pop()?.slice(0, -3)}\ndescription: an expert\nmodel: sonnet\ntools: Read, Bash\n---\nYou are an expert.` }))
  on('command.register', async () => ({ value: {} }) as never)
  on('clock.every', async () => ({ value: {} }) as never)
  on('session.start', async () => ({ cwd: '/repo' }))
  const r = await $.session.start({ source: 'startup', cwd: '/repo', surface: 'terminal', isInteractive: true } as never).catch(e => ({ err: String(e) }))
  expect(JSON.stringify(r)).not.toContain('err')
  await new Promise(res => (globalThis as any).setTimeout(res, 50))
  // The six, and a twin of each (plus a general-purpose one) that runs in a worktree of its own
  expect(log.registered.filter(n => !n.endsWith('-in-worktree')).sort()).toEqual(['breaker', 'builder', 'planner', 'prover', 'reviewer', 'scribe'])
  expect(log.registered.filter(n => n.endsWith('-in-worktree')).sort()).toEqual(['agent-in-worktree', 'breaker-in-worktree', 'builder-in-worktree', 'planner-in-worktree', 'prover-in-worktree', 'reviewer-in-worktree', 'scribe-in-worktree'])
})

test('subagents show in the Agents tab with their tool calls, and Stop stops them', async ($, on) => {
  const log = stand($, on)
  await $.agent.spawn({ tool_use_id: 'a1', prompt: 'look around', description: 'look around', subagentType: 'Explore', provider: { plugin: 'engine', tier: 'core' }, parentModel: 'x', background: false, fork: false } as never)
  await $.tool.call({ tool: 'Read', file_path: '/repo/README.md', agentId: 'ag1' } as never)
  await $.command.run({ command: 'cockpit', args: 'tab agents' } as never)
  const ui = await $.ui.mount(pane('agents') as never)
  await openMore(ui)
  let drawn = JSON.stringify(await ui.drawn())
  expect(drawn).toContain('RUNNING')
  expect(drawn).toContain('" 1"')
  // Named by what it was asked to do, not by its type
  expect(drawn).toContain('look around')
  expect(drawn).toContain('1 tool call ')
  await ui.press({ key: 'stop-ag1' })
  expect(log.stopped).toEqual(['ag1'])
  drawn = JSON.stringify(await ui.drawn())
  expect(drawn).toContain('Stopped · ')
  // The form starts a new one
  await ui.press({ key: 'spawn-toggle' })
  await ui.drawn()
  await (ui as any).input({ key: 'spawn-task', text: 'write docs', kind: 'change' })
  await ui.drawn()
  await ui.press({ key: 'spawn-go' })
  expect(log.spawned).toContain('write docs')
  // The form closes once the agent has started; the kit hands no agentId back to the caller, so the row itself needs the engine
  drawn = JSON.stringify(await ui.drawn())
  expect(drawn).not.toContain('spawn-task')
  await ui.unmount()
})

test('the any-type field keeps a listed name as typed, and fields say what Enter does', async ($, on) => {
  stand($, on)
  await $.command.run({ command: 'cockpit', args: 'tab agents' } as never)
  const ui = await $.ui.mount(pane('agents') as never)
  await openMore(ui)
  await ui.press({ key: 'spawn-toggle' })
  const listed = String(((await ui.find({ key: 'spawn-type' }))?.props.options as { value: string }[])[0]?.value)
  await (ui as any).input({ key: 'spawn-type-custom', text: listed, kind: 'change' })
  expect((await ui.find({ key: 'spawn-type-custom' }))?.props.value).toBe(listed)
  expect((await ui.find({ key: 'spawn-type' }))?.props.value).toBe(listed)
  expect((await ui.find({ key: 'spawn-task' }))?.props.submitLabel).toBe('start')
  // A long task grows the field a row at a time instead of scrolling it sideways
  expect((await ui.find({ key: 'spawn-task' }))?.props.rows).toBe(1)
  await (ui as any).input({ key: 'spawn-task', text: 'Document the 429 response in the API guide, with an example of the retry header and a note on backoff for clients', kind: 'change' })
  expect(Number((await ui.find({ key: 'spawn-task' }))?.props.rows)).toBeGreaterThan(1)
  await ui.unmount()
})

test('a reply opens a row apart from what is above it, and a summary keeps the engine\'s marked row', async ($, on) => {
  stand($, on)
  on('ui.render', async (_, e) => {
    const { Text } = _.ui.resolve(e)
    return <Text>ENGINE</Text>
  })
  const site = (props: object) => ({ plugin: 'cockpit', surface: 'terminal', component: 'AssistantMessage', requestId: 'am', props })
  const first = await $.ui.mount(site({ text: 'Done', isFirstOfReply: true }) as never)
  expect(((await first.drawn()) as { props?: { marginTop?: unknown } }).props?.marginTop).toBe('md')
  await first.unmount()
  const summary = await $.ui.mount(site({ text: 'Read two files', isFirstOfReply: true, isSummary: true }) as never)
  expect(JSON.stringify(await summary.drawn())).toContain('ENGINE')
  await summary.unmount()
})

test('file operations build the Files tab, the chat cards and the progress steps', async ($, on) => {
  stand($, on)
  await $.prompt.submit({ text: 'add rate limiting', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await $.tool.call({ tool: 'Read', file_path: '/repo/src/app.ts', tool_use_id: 'r1' } as never)
  await $.tool.call({ tool: 'Edit', file_path: '/repo/src/app.ts', old_string: 'a', new_string: 'b\nc', tool_use_id: 'e1' } as never)
  await $.tool.call({ tool: 'Write', file_path: '/repo/src/limit.ts', content: 'x\ny\nz', tool_use_id: 'w1' } as never)
  await $.tool.call({ tool: 'Bash', command: 'npm test', tool_use_id: 'b1' } as never)
  await $.command.run({ command: 'cockpit', args: 'tab files' } as never)
  const ui = await $.ui.mount(pane('files') as never)
  await openMore(ui)
  // The feed: the operations newest first, an edit opening to its diff
  let drawn = JSON.stringify(await ui.drawn())
  expect(drawn).toContain('limit.ts')
  expect(drawn).toContain('"+5"')
  expect(drawn).toContain('" −1"')
  expect(drawn).toContain('"Edit "')
  await ui.press({ key: 'opb-e1' })
  expect(JSON.stringify(await ui.drawn())).toContain('+ c')
  // The tree is the project's: an untouched folder shows folded, and opens on a press
  // Folded, the project shows the files touched; open, the whole tree
  expect(drawn).not.toContain('README.md')
  await ui.press({ key: 'fold-tree' })
  drawn = JSON.stringify(await ui.drawn())
  expect(drawn).toContain('README.md')
  expect(drawn).toContain('docs/')
  expect(drawn).not.toContain('guide.md')
  await ui.press({ key: 'treeb-docs' })
  expect(JSON.stringify(await ui.drawn())).toContain('guide.md')
  // The tree sits above the feed; pressing a file narrows the feed to it
  expect(drawn).toContain('src/')
  await ui.press({ key: 'treeb-repo/src/limit.ts' })
  drawn = JSON.stringify(await ui.drawn())
  expect(drawn).toContain('FEED')
  expect(drawn).toContain('repo/src/limit.ts')
  expect(drawn).not.toContain('opb-e1')
  await ui.unmount()
  await $.command.run({ command: 'cockpit', args: 'focus off' } as never)
  const b = await $.ui.mount(band as never)
  const bd = JSON.stringify(await b.drawn())
  // The steps written for this task, reached by the kind of work done
  expect(bd).toContain('Run the tests')
  expect(bd).toMatch(/[5-9]\d%/)
  await b.unmount()
  // Each prompt is a flow: this one shows in the Overview with its steps, changes and state
  await $.turn.complete({ answer: 'done', reason: 'answer', turnId: 't', isAborted: false, durationMs: 1000 } as never)
  await $.prompt.submit({ text: 'second task', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  const ov = await $.ui.mount(pane('overview') as never)
  await $.command.run({ command: 'cockpit', args: 'tab overview' } as never)
  await openMore(ov)
  const od = JSON.stringify(await ov.drawn())
  // The current flow is the hero; the list holds the ones before it
  expect(od).toContain('EARLIER FLOWS')
  expect(od).toContain('add rate limiting')
  expect(od).toContain('second task')
  expect(od).toContain('"✓"')
  // The current flow's steps, each marked by its state
  expect(od).toContain('" ○"')
  expect(od).toContain('Read the limiter code')
  await ov.unmount()
  const card = await $.ui.mount({ plugin: 'cockpit', surface: 'terminal', component: 'ToolUse', requestId: 'e1', props: { tool_use_id: 'e1', tool: 'Edit', input: {}, isRunning: false, isErrored: false, isInterrupted: false } } as never)
  // By its folder and name
  expect(JSON.stringify(await card.drawn())).toContain('Edit src/app.ts')
  await card.unmount()
})

test('each prompt picks a flow; a question reaches Answer at turn end, a build waits for its commit', async ($, on) => {
  // No steps written for the task: the templates stand
  stand($, on, { noSteps: true })
  // Before the first prompt the Overview asks for one
  let ui = await $.ui.mount(pane('overview') as never)
  await openMore(ui)
  expect(JSON.stringify(await ui.drawn())).toContain('No task yet: send a prompt.')
  await ui.unmount()
  await $.prompt.submit({ text: 'what does the band draw?', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await $.tool.call({ tool: 'Read', file_path: '/repo/src/app.ts', tool_use_id: 'r1' } as never)
  await $.turn.complete({ answer: 'a bar', reason: 'answer', turnId: 't', isAborted: false, durationMs: 1000 } as never)
  ui = await $.ui.mount(pane('overview') as never)
  await openMore(ui)
  let d = JSON.stringify(await ui.drawn())
  expect(d).toContain('Answer flow')
  expect(d).toContain('"100%"')
  expect(d).not.toContain(' Commit ')
  await ui.unmount()
  // A question that edits files is a Build: Commit joins its steps and it stays short of done
  await $.prompt.submit({ text: 'how is the ring drawn?', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await $.tool.call({ tool: 'Edit', file_path: '/repo/src/ring.ts', old_string: 'a', new_string: 'b', tool_use_id: 'e1' } as never)
  await $.turn.complete({ answer: 'done', reason: 'answer', turnId: 't2', isAborted: false, durationMs: 1000 } as never)
  ui = await $.ui.mount(pane('overview') as never)
  await openMore(ui)
  d = JSON.stringify(await ui.drawn())
  expect(d).toContain('Build flow')
  expect(d).toContain(' Commit ')
  // Explore was skipped (the edit came first): left out of the count, 2 of 4 steps
  expect(d).toContain('"50%"')
  expect(d).toContain('↷ skipped')
  await ui.unmount()
  // Verify run between turns reaches the closed flow too
  await $.command.run({ command: 'cockpit', args: 'test' } as never)
  ui = await $.ui.mount(pane('overview') as never)
  await openMore(ui)
  expect(JSON.stringify(await ui.drawn())).toContain('"75%"')
  // A flow picked by hand stands: by command, then by the picker
  const r = await $.command.run({ command: 'cockpit', args: 'flow answer' } as never)
  expect(JSON.stringify(r)).toContain('Answer flow')
  expect(JSON.stringify(await ui.drawn())).toContain('Answer flow')
  await ui.press({ key: 'flow-pick' })
  await ui.press({ key: 'flow-docs' })
  expect(JSON.stringify(await ui.drawn())).toContain('Docs flow')
  expect(JSON.stringify(await $.command.run({ command: 'cockpit', args: 'flow nope' } as never))).toContain('Flows: build')
  await ui.unmount()
})

test('each prompt gets steps written for its task, moved by the kind of work done', async ($, on) => {
  stand($, on)
  await $.prompt.submit({ text: 'add rate limiting', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await $.tool.call({ tool: 'Read', file_path: '/repo/src/limit.ts', tool_use_id: 'r1' } as never)
  await $.command.run({ command: 'cockpit', args: 'tab overview' } as never)
  const ui = await $.ui.mount(pane('overview') as never)
  await openMore(ui)
  let d = JSON.stringify(await ui.drawn())
  expect(d).toContain(' Read the limiter code ')
  expect(d).toContain(' Add the rate limit ')
  // Where the steps come from, and the picker, fold away under the progress line
  expect(d).not.toContain('steps written for this task')
  await ui.press({ key: 'flow-pick' })
  d = JSON.stringify(await ui.drawn())
  expect(d).toContain('steps written for this task')
  expect(d).toContain('"0%"')
  await $.tool.call({ tool: 'Edit', file_path: '/repo/src/limit.ts', old_string: 'a', new_string: 'b', tool_use_id: 'e1' } as never)
  d = JSON.stringify(await ui.drawn())
  expect(d).toMatch(/"[1-9]\d?%"/)
  // A template picked by hand stands over them
  await ui.press({ key: 'flow-build' })
  expect(JSON.stringify(await ui.drawn())).toContain('steps from the Build flow, your pick')
  await ui.unmount()
})

test("while Claude keeps a task list, the flow's steps are its tasks and progress counts them", async ($, on) => {
  stand($, on)
  await $.prompt.submit({ text: 'add rate limiting', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await $.tool.call({ tool: 'TodoWrite', tool_use_id: 'td1', todos: [
    { content: 'Find the login handler', status: 'completed', activeForm: 'Finding' },
    { content: 'Add the limiter', status: 'in_progress', activeForm: 'Adding' },
    { content: 'Write a test', status: 'pending', activeForm: 'Writing' },
  ] } as never)
  await $.command.run({ command: 'cockpit', args: 'tab overview' } as never)
  const ui = await $.ui.mount(pane('overview') as never)
  await openMore(ui)
  let d = JSON.stringify(await ui.drawn())
  expect(d).toContain(' Add the limiter ')
  expect(d).toContain('"50%"')
  await ui.press({ key: 'flow-pick' })
  expect(JSON.stringify(await ui.drawn())).toContain("steps from Claude's task list")
  // One task at a time: a new task joins, and an update moves it
  await $.tool.call({ tool: 'TaskCreate', tool_use_id: 'tc1', subject: 'Update the docs', description: 'x' } as never)
  await $.tool.call({ tool: 'TaskUpdate', tool_use_id: 'tu1', taskId: 'c3', status: 'completed' } as never)
  d = JSON.stringify(await ui.drawn())
  expect(d).toContain('"63%"')
  // A template picked by hand stands over the plan; Plan takes it back
  await ui.press({ key: 'flow-build' })
  d = JSON.stringify(await ui.drawn())
  expect(d).toContain('steps from the Build flow, your pick')
  await ui.press({ key: 'flow-plan' })
  expect(JSON.stringify(await ui.drawn())).toContain("steps from Claude's task list")
  await ui.unmount()
})

test('a palette paints its own background in the pane and the band, and the chat keeps the terminal\'s text colours', async ($, on) => {
  stand($, on)
  const texts = Object.values(THEMES).map(t => t.text)
  // Each palette has a background of its own
  expect(new Set(Object.values(THEMES).map(t => t.bg)).size).toBe(Object.keys(THEMES).length)
  for (const [name, { bg }] of Object.entries(THEMES)) {
    await $.command.run({ command: 'cockpit', args: `theme ${name}` } as never)
    const ui = await $.ui.mount(pane('overview') as never)
    await openMore(ui)
    const root: any = await ui.drawn()
    expect(root.props.backgroundColor).toBe(bg)
    expect(root.props.minHeight).toBe(60)
    await ui.unmount()
    await $.command.run({ command: 'cockpit', args: 'focus off' } as never)
    const b = await $.ui.mount(band as never)
    expect(((await b.drawn()) as any).props.backgroundColor).toBe(bg)
    await b.unmount()
    // Your message in the chat: the surface's own text colour, never the palette's
    const um = await $.ui.mount({ plugin: 'cockpit', surface: 'terminal', component: 'UserMessage', requestId: 'um', props: { text: 'hi', origin: { kind: 'composer' }, isExpanded: false } } as never)
    const d = JSON.stringify(await um.drawn())
    for (const c of texts) expect(d).not.toContain(c)
    await um.unmount()
  }
  // Auto paints nothing: it follows the terminal
  await $.command.run({ command: 'cockpit', args: 'theme auto' } as never)
  const ui = await $.ui.mount(pane('overview') as never)
  await openMore(ui)
  expect(((await ui.drawn()) as any).props.backgroundColor).toBeUndefined()
  await ui.unmount()
})

test('the context window compacts, and Clear asks first: No keeps the conversation', async ($, on) => {
  const log = stand($, on)
  const ui = await $.ui.mount(pane('overview') as never)
  await openMore(ui)
  await $.command.run({ command: 'cockpit', args: 'tab overview' } as never)
  await ui.press({ key: 'ctx-compact' })
  expect(log.compacted).toBe(1)
  expect(log.toasts.join('|')).toContain('Not compacted: the stand keeps the conversation')
  await ui.press({ key: 'ctx-clear' })
  expect(JSON.stringify(await ui.drawn())).toContain('Clear the conversation?')
  expect(log.commands).not.toContain('clear')
  await ui.press({ key: 'ctx-clear-no' })
  expect(JSON.stringify(await ui.drawn())).not.toContain('Clear the conversation?')
  expect(log.commands).not.toContain('clear')
  await ui.unmount()
})

test('Clear runs /clear once, closes the confirm and says so', async ($, on) => {
  const log = stand($, on)
  const ui = await $.ui.mount(pane('overview') as never)
  await openMore(ui)
  await $.command.run({ command: 'cockpit', args: 'tab overview' } as never)
  await ui.press({ key: 'ctx-clear' })
  await ui.press({ key: 'ctx-clear-yes' })
  expect(log.commands.filter(c => c === 'clear')).toHaveLength(1)
  expect(log.toasts.join('|')).toContain('Context cleared')
  const drawn = JSON.stringify(await ui.drawn())
  expect(drawn).not.toContain('Clear the conversation?')
  expect(drawn).toContain('ctx-clear')
  await ui.unmount()
})

test('Clear that the engine refuses says why and does not claim success', async ($, on) => {
  const log = stand($, on, { clearFails: true })
  const ui = await $.ui.mount(pane('overview') as never)
  await openMore(ui)
  await $.command.run({ command: 'cockpit', args: 'tab overview' } as never).catch(() => {})
  await ui.press({ key: 'ctx-clear' })
  await ui.press({ key: 'ctx-clear-yes' })
  expect(log.toasts.join('|')).toContain('Could not clear')
  expect(log.toasts.join('|')).not.toContain('Context cleared')
  expect(JSON.stringify(await ui.drawn())).not.toContain('Clear the conversation?')
  await ui.unmount()
})

test('themes switch by command and by the header\'s theme mark, a press stepping to the next; Auto uses the theme keys', async ($, on) => {
  stand($, on)
  await $.command.run({ command: 'cockpit', args: 'theme nord' } as never)
  let ui = await $.ui.mount(pane('overview') as never)
  await openMore(ui)
  // Each theme is known in the pane by its own accent
  const accents = [THEMES.nord.accent, AUTO.accent, THEMES.paper.accent]
  expect(new Set(accents).size).toBe(3)
  const shows = async () => {
    const d = JSON.stringify(await ui.drawn())
    return accents.filter(a => d.includes(`"${a}"`))
  }
  expect(await shows()).toEqual([THEMES.nord.accent])
  // Nord is the last theme: the next is Auto, then Paper
  await ui.press({ key: 'theme' })
  expect(await shows()).toEqual([AUTO.accent])
  await ui.press({ key: 'theme' })
  expect(await shows()).toEqual([THEMES.paper.accent])
  await $.command.run({ command: 'cockpit', args: 'theme auto' } as never)
  const auto = JSON.stringify(await ui.drawn())
  expect(await shows()).toEqual([AUTO.accent])
  expect(auto).toContain('"color":"text"')
  for (const t of Object.values(THEMES)) expect(auto).not.toContain(t.text)
  await ui.unmount()
})

test('accounts are detected, a token logs in through gh, and the choice is kept per repository', async ($, on) => {
  const log = stand($, on)
  await $.command.run({ command: 'cockpit', args: 'tab git' } as never)
  const ui = await $.ui.mount(pane('git') as never)
  await openMore(ui)
  // Opening the tab detects the accounts, no press needed. One is now saved: the box shows it, the choices and the
  // login controls wait behind Modify
  let drawn = JSON.stringify(await ui.drawn())
  expect(drawn).toContain('"Modify"')
  expect(drawn).not.toContain('gh-token')
  await ui.press({ key: 'acct-modify' })
  drawn = JSON.stringify(await ui.drawn())
  expect(drawn).toContain('" two "')
  expect(drawn).toContain('" one "')
  await ui.press({ key: 'acct-gh-one' })
  expect(log.store['account:/repo']).toBe('gh-one')
  await (ui as any).input({ key: 'gh-token', text: 'ghp_secret', kind: 'change' })
  await ui.press({ key: 'gh-token-go' })
  const login = log.ran.find(a => a.join(' ').startsWith('gh auth login --with-token'))
  expect(login).toBeDefined()
  expect(log.toasts.some(t => t.includes('Logged in to GitHub'))).toBe(true)
  drawn = JSON.stringify(await ui.drawn())
  expect(drawn).not.toContain('ghp_secret')
  // Logged in: the controls are hidden again
  expect(drawn).not.toContain('gh-token')
  // A token typed and left: closing the box without Add token drops it, so it is not kept in the session
  await ui.press({ key: 'acct-modify' })
  await (ui as any).input({ key: 'gh-token', text: 'ghp_abandoned', kind: 'change' })
  expect(JSON.stringify(await ui.drawn())).toContain('ghp_abandoned')
  await ui.press({ key: 'acct-modify' })
  await ui.press({ key: 'acct-modify' })
  expect(JSON.stringify(await ui.drawn())).not.toContain('ghp_abandoned')
  await ui.unmount()
})

test('ask mode proposes each commit above the prompt, and Commit makes it', async ($, on) => {
  const log = stand($, on)
  await $.prompt.submit({ text: 'fix the login bug', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await $.tool.call({ tool: 'Edit', file_path: '/repo/a.txt', old_string: 'a', new_string: 'b', tool_use_id: 'e1' } as never)
  await $.turn.complete({ answer: 'done', reason: 'answer', turnId: 't', isAborted: false, durationMs: 1000 } as never)
  expect(log.toasts.filter(t => /propos|ommit/.test(t))).toEqual(['◆ Commit proposed: fix: fix the login bug'])
  const b = await $.ui.mount(band as never)
  const drawn = JSON.stringify(await b.drawn())
  expect(drawn).toContain('Commit?')
  expect(drawn).toContain('fix/fix-the-login-bug')
  await b.press({ key: 'ph-commit' })
  const commit = log.ran.find(a => a.includes('commit'))
  expect(commit).toContain('fix: fix the login bug')
  expect(log.ran.some(a => a.join(' ').startsWith('git switch') && a.includes('fix/fix-the-login-bug'))).toBe(true)
  await b.unmount()
})

test('the context and cost come from the session usage', async ($, on) => {
  stand($, on)
  await $.session.measure({} as never)
  const ui = await $.ui.mount(pane('overview') as never)
  await openMore(ui)
  const drawn = JSON.stringify(await ui.drawn())
  expect(drawn).toContain('"25%"')
  expect(drawn).toContain('$1.50')
  // The tokens and their breakdown fold under the bar
  expect(drawn).not.toContain('Messages')
  await ui.press({ key: 'fold-ctx' })
  const open = JSON.stringify(await ui.drawn())
  expect(open).toContain('Messages')
  expect(open).toContain('50k of 200k')
  await ui.unmount()
})

test('turns with no prompt of yours still show progress: /goal, continuations, prompts another plugin kept', async ($, on) => {
  stand($, on, { tick: true })
  on('turn.start', async (_: unknown, e: any) => ({ turnId: e.turnId }))
  const turn = (text: string) => $.turn.start({ text, turnId: 't' } as never)
  const end = () => $.turn.complete({ answer: 'ok', reason: 'answer', turnId: 'x', isAborted: false, durationMs: 1000 } as never)
  // /goal opens a flow named for it when its first turn starts
  await $.command.run({ command: 'goal', args: 'all tests pass' } as never)
  await turn('all tests pass')
  await $.tool.call({ tool: 'mcp__ccd_turn__update_plan', items: [{ content: 'Fix auth', status: 'in_progress' }, { content: 'Run tests', status: 'pending' }], tool_use_id: 'p1' } as never)
  await end()
  // The goal carries on: an empty continued turn reopens that flow with its plan, and the plan moves its progress
  await turn('')
  await $.tool.call({ tool: 'mcp__ccd_turn__update_plan', advance: true, tool_use_id: 'p2' } as never)
  const b = await $.ui.mount(band as never)
  expect(JSON.stringify(await b.drawn())).toContain('Step 2 of 2')
  await b.unmount()
  let ov = await $.ui.mount(pane('overview') as never)
  await openMore(ov)
  let od = JSON.stringify(await ov.drawn())
  expect(od).toContain('◎ ')
  expect(od).toContain('all tests pass')
  // One flow is the current one: no list of flows yet, its turns on the goal line
  expect(od).not.toContain('EARLIER FLOWS')
  expect(od).toContain(' · turn 2')
  // The repository's changes, in a card of their own
  expect(od).toContain('CHANGED FILES')
  expect(od).toContain('a.txt')
  await ov.press({ key: 'changed-git' })
  expect(JSON.stringify(await ov.drawn())).toContain('Branch pattern')
  await $.command.run({ command: 'cockpit', args: 'tab overview' } as never)
  await ov.unmount()
  await end()
  // A prompt another plugin kept from Cockpit's prompt.submit still opens its own flow; a hand-off opens none
  await $.command.run({ command: 'goal', args: 'clear' } as never)
  await turn('fix the login page')
  await end()
  ov = await $.ui.mount(pane('overview') as never)
  await openMore(ov)
  od = JSON.stringify(await ov.drawn())
  expect(od).toContain('EARLIER FLOWS')
  expect(od).toContain('fix the login page')
  // One earlier flow fits in the list: its title is no fold, as pressing it would change nothing
  expect(od).not.toContain('fold-flows')
  expect(od).not.toContain('◎ ')
  await ov.unmount()
})

test("a shell command's edits count in the flow's +/−", async ($, on) => {
  let numstat = '1\t0\ta.txt\0'
  stand($, on, { tick: true, numstat: () => numstat })
  await $.prompt.submit({ text: 'append to a.txt', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  numstat = '4\t2\ta.txt\0'
  await $.tool.call({ tool: 'Bash', command: "sed -i '' s/x/y/ a.txt", tool_use_id: 'b1' } as never)
  await $.turn.complete({ answer: 'ok', reason: 'answer', turnId: 't', isAborted: false, durationMs: 1000 } as never)
  await $.prompt.submit({ text: 'next thing', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  const ov = await $.ui.mount(pane('overview') as never)
  await openMore(ov)
  const od = JSON.stringify(await ov.drawn())
  // 3 lines added and 2 deleted since the turn started, not the file's whole diff
  expect(od).toContain('"+3"')
  expect(od).toContain('" −2"')
  await ov.unmount()
})

test("the Overview shows the current flow's last failed tool call, and the testers' cases", async ($, on) => {
  // The engine answers npm test with an error
  stand($, on, { tick: true, failTests: true })
  await $.prompt.submit({ text: 'fix the tests', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await $.tool.call({ tool: 'Bash', command: 'npm test', tool_use_id: 'b1' } as never)
  const ui = await $.ui.mount(pane('overview') as never)
  await openMore(ui)
  let d = JSON.stringify(await ui.drawn())
  expect(d).toContain('✗ Bash ')
  expect(d).toContain('CHECKS · FAILING')
  expect(d).toContain('Error: 2 tests failed')
  expect(d).not.toContain('at x')
  // A new flow starts clean
  await $.turn.complete({ answer: 'ok', reason: 'answer', turnId: 't', isAborted: false, durationMs: 1 } as never)
  await $.prompt.submit({ text: 'something else', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  d = JSON.stringify(await ui.drawn())
  expect(d).not.toContain('✗ Bash ')
  await ui.unmount()
})

test('a judge whose reply names no option abstains; it never counts for the first option', async ($, on) => {
  // Two judges answer with no option number, one picks the first: one vote of three is no two-thirds win
  const log = stand($, on, { votes: [-1, -1, 0], score: 2 })
  const q = { question: 'Which lib?', options: [{ label: 'date-fns' }, { label: 'dayjs' }], multiSelect: false, header: 'lib' }
  await $.tool.call({ tool: 'AskUserQuestion', tool_use_id: 'a1', questions: [q] } as never)
  // Split: the question went to you (the stand's person picks the second option)
  expect(log.asked).toBe(1)
  const ui = await $.ui.mount(pane('overview') as never)
  await openMore(ui)
  await ui.press({ key: `decb-${'a1-0'}` })
  const d = JSON.stringify(await ui.drawn())
  // On the bench an abstention is –, it counts as answered, and the roll says so
  expect(d).toContain('" –  "')
  expect(d).toContain(' · abstained')
  expect(d).not.toContain('1 of 3 voted')
  await ui.unmount()
})

test("a subagent's task list is its tracker, in the Overview and the Agents tab, and its edits count in the flow", async ($, on) => {
  stand($, on, { tick: true })
  await $.prompt.submit({ text: 'tidy the auth module', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await $.command.run({ command: 'cockpit', args: 'run builder -- tidy auth' } as never)
  await $.tool.call({ tool: 'TodoWrite', agentId: 'ag1', tool_use_id: 'td1', todos: [
    { content: 'Read auth.ts', status: 'completed', activeForm: 'Reading' },
    { content: 'Split the login handler', status: 'in_progress', activeForm: 'Splitting' },
    { content: 'Run the tests', status: 'pending', activeForm: 'Running' },
  ] } as never)
  await $.tool.call({ tool: 'Edit', file_path: '/repo/src/auth.ts', old_string: 'a', new_string: 'b\nc', agentId: 'ag1', tool_use_id: 'e1' } as never)
  // The flow's own plan is left alone: the agent's list is the agent's
  await $.command.run({ command: 'cockpit', args: 'tab overview' } as never)
  const ov = await $.ui.mount(pane('overview') as never)
  await openMore(ov)
  let d = JSON.stringify(await ov.drawn())
  expect(d).toContain('AGENTS')
  expect(d).toContain('Builder')
  expect(d).toContain('1/3  ')
  expect(d).toContain('Split the login handler')
  expect(d).not.toContain(' Read auth.ts ')
  await ov.unmount()
  const ag = await $.ui.mount(pane('agents') as never)
  await $.command.run({ command: 'cockpit', args: 'tab agents' } as never)
  d = JSON.stringify(await ag.drawn())
  expect(d).toContain('RUNNING')
  expect(d).toContain('Split the login handler')
  await ag.unmount()
  // Its edit counted in the running flow
  await $.turn.complete({ answer: 'ok', reason: 'answer', turnId: 't', isAborted: false, durationMs: 1 } as never)
  await $.prompt.submit({ text: 'next', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  const ov2 = await $.ui.mount(pane('overview') as never)
  await openMore(ov2)
  await $.command.run({ command: 'cockpit', args: 'tab overview' } as never)
  expect(JSON.stringify(await ov2.drawn())).toContain('+2 −1')
  await ov2.unmount()
})

test('a plan call that errors adds no task, to a subagent or to the flow', async ($, on) => {
  // Found by the Breaker: a failed TaskCreate has no id, and once left a ghost task under a made-up one
  stand($, on, { tick: true, failPlan: true })
  await $.prompt.submit({ text: 'tidy the auth module', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await $.command.run({ command: 'cockpit', args: 'run builder -- tidy auth' } as never)
  await $.tool.call({ tool: 'TaskCreate', agentId: 'ag1', tool_use_id: 'tc1', subject: 'Ghost from the agent', description: 'x' } as never)
  await $.tool.call({ tool: 'TaskCreate', tool_use_id: 'tc2', subject: 'Ghost from the flow', description: 'x' } as never)
  const ov = await $.ui.mount(pane('overview') as never)
  await $.command.run({ command: 'cockpit', args: 'tab overview' } as never)
  await openMore(ov)
  const d = JSON.stringify(await ov.drawn())
  expect(d).not.toContain('Ghost from the agent')
  expect(d).not.toContain('Ghost from the flow')
  await ov.unmount()
})

test("a subagent's task list that comes before its row is kept, and the row takes it", async ($, on) => {
  // Found by the Breaker: the first plan call can beat the record of the agent's start
  stand($, on, { tick: true })
  await $.prompt.submit({ text: 'tidy the auth module', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await $.tool.call({ tool: 'TodoWrite', agentId: 'ag1', tool_use_id: 'td0', todos: [
    { content: 'Read auth.ts', status: 'completed', activeForm: 'Reading' },
    { content: 'Split the early handler', status: 'in_progress', activeForm: 'Splitting' },
  ] } as never)
  // The start is recorded only now: the stand hands this one the id ag1
  await $.command.run({ command: 'cockpit', args: 'run builder -- tidy auth' } as never)
  const ov = await $.ui.mount(pane('overview') as never)
  await $.command.run({ command: 'cockpit', args: 'tab overview' } as never)
  await openMore(ov)
  const d = JSON.stringify(await ov.drawn())
  expect(d).toContain('1/2  ')
  expect(d).toContain('Split the early handler')
  await ov.unmount()
})

// End to end: under a second when the machine is quiet, but it can pass the 5 s default when the machine is busy
test('the autopilot sends cycle after cycle, ends when the judges agree it is done, and stops at its budget or on a stall', { timeoutMs: 20_000 }, async ($, on) => {
  let spend = 1.5
  const log = stand($, on, { tick: true, votes: [0, 0, 0], cost: () => spend })
  // Claude's roadmap, every milestone ticked: done is claimed against milestones, never against none
  on('fs.read', async (_: unknown, e: any) => ({ value: posix(e.path).endsWith('/roadmap.md') ? '# Roadmap\n- [x] sync: the sync test passes\n' : '' }))
  const end = (answer: string) => $.turn.complete({ answer, reason: 'answer', turnId: 't', isAborted: false, durationMs: 1000 } as never)
  const ov = async () => {
    const ui = await $.ui.mount(pane('overview') as never)
    await openMore(ui)
    await $.command.run({ command: 'cockpit', args: 'tab overview' } as never)
    const d = JSON.stringify(await ui.drawn())
    await ui.unmount()
    return d
  }
  // No budget, no hours: cycle 1 goes out at once, with the roadmap rules
  expect(JSON.stringify(await $.command.run({ command: 'cockpit', args: 'autopilot add offline sync' } as never))).toContain('no budget')
  // The prompt goes once the command's hook has returned
  await settle()
  expect(log.submitted.at(-1)).toContain('Autopilot, cycle 1. Goal: add offline sync')
  expect(log.submitted.at(-1)).toContain('.cockpit/roadmap.md')
  expect(await ov()).toContain('AUTOPILOT · CYCLE 1')
  // A cycle that names the next milestone: the next cycle carries it
  await $.prompt.submit({ text: log.submitted.at(-1)!, command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await $.tool.call({ tool: 'Edit', file_path: '/repo/src/sync.ts', old_string: 'a', new_string: 'b', tool_use_id: 'e1' } as never)
  await end('Wrote the roadmap and the queue.\nAUTOPILOT: CONTINUE build the sync engine')
  await settle()
  expect(log.submitted.at(-1)).toContain('Autopilot, cycle 2.')
  expect(log.submitted.at(-1)).toContain('Next: build the sync engine')
  // A claim of done goes to the judges; three votes for Done end it
  await $.prompt.submit({ text: 'cycle 2', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await $.tool.call({ tool: 'Edit', file_path: '/repo/src/sync.ts', old_string: 'b', new_string: 'c', tool_use_id: 'e2' } as never)
  await end('All criteria pass.\nAUTOPILOT: DONE sync works offline and the tests pass')
  let d = await ov()
  expect(d).toContain('AUTOPILOT · DONE')
  expect(d).toContain('the judges agree')
  expect(log.notes.join()).toContain('Autopilot done')
  // A budget: the session's spend past it stops the run at the turn's end
  await $.command.run({ command: 'cockpit', args: 'autopilot $1 tidy the docs' } as never)
  await $.prompt.submit({ text: 'docs', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  spend = 3
  await end('AUTOPILOT: CONTINUE more docs')
  d = await ov()
  expect(d).toContain('AUTOPILOT · STOPPED')
  expect(d).toContain('the $1 budget is spent')
  // Three cycles in a row that change nothing (after the one that names the milestone) pause it; Resume starts it again
  await $.command.run({ command: 'cockpit', args: 'autopilot polish the readme' } as never)
  for (const i of [1, 2, 3, 4]) {
    await $.prompt.submit({ text: `idle ${i}`, command: null, isMeta: false, origin: { kind: 'composer' } } as never)
    await end('AUTOPILOT: CONTINUE same milestone')
  }
  d = await ov()
  expect(d).toContain('AUTOPILOT · PAUSED')
  expect(d).toContain('three cycles in a row changed nothing')
  const ui = await $.ui.mount(pane('overview') as never)
  await openMore(ui)
  await ui.press({ key: 'ap-resume' })
  expect(JSON.stringify(await ui.drawn())).toContain('AUTOPILOT · CYCLE')
  await ui.press({ key: 'ap-stop' })
  expect(JSON.stringify(await ui.drawn())).toContain('AUTOPILOT · STOPPED')
  await ui.unmount()
})

test('agents remember similar tasks: the brief carries what earlier runs found, and the Overview shows them as memories', async ($, on) => {
  const log = stand($, on, { tick: true })
  // An earlier task, tested
  await $.prompt.submit({ text: 'check the login password rules', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await $.command.run({ command: 'cockpit', args: 'test' } as never)
  await $.turn.complete({ agentId: 'ag1', answer: 'CASE PASS strong passwords\nREPORT: password rules hold for normal input', reason: 'answer', turnId: 'a', isAborted: false, durationMs: 1 } as never)
  await $.turn.complete({ agentId: 'ag2', answer: 'CASE FAIL empty password :: accepted\nREPORT: empty passwords get through the login check', reason: 'answer', turnId: 'b', isAborted: false, durationMs: 1 } as never)
  await $.turn.complete({ answer: 'ok', reason: 'answer', turnId: 'm', isAborted: false, durationMs: 1 } as never)
  // A similar one: its first expert is told what was found before; an unrelated earlier task is not remembered
  await $.prompt.submit({ text: 'fix the empty password bug in login', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await $.command.run({ command: 'cockpit', args: 'test' } as never)
  expect(log.prompts.at(-1)).toContain('REMEMBERED')
  expect(log.prompts.at(-1)).toContain('empty passwords get through the login check')
  const ui = await $.ui.mount(pane('overview') as never)
  await openMore(ui)
  await $.command.run({ command: 'cockpit', args: 'tab overview' } as never)
  const d = JSON.stringify(await ui.drawn())
  expect(d).toContain('2 remembered')
  expect(d).toContain('remembers ')
  await ui.unmount()
})

test('the connection map says who started each agent, and an agent from outside Cockpit is marked', async () => {
  const base = { prompt: '', status: 'running' as const, startedAt: 0, tools: 0, log: [], cases: [], report: '' }
  const g = agentGraph([
    { ...base, id: 'a', name: 'Reviewer', type: 'cockpit:reviewer', task: 'review', by: 'you', provider: 'cockpit' },
    { ...base, id: 'b', name: 'Explore', type: 'Explore', task: 'scan', by: 'claude', provider: 'engine' },
    { ...base, id: 'c', name: 'Prover', type: 'cockpit:prover', task: 'prove', by: 'pipeline', provider: 'cockpit', for: 'a' },
    { ...base, id: 'd', name: 'helper', type: 'other:helper', task: 'help', by: 'agent', parent: 'b', provider: 'other' },
  ])
  const uses = (n: string) => g.nodes.find(x => x.name === n)?.uses ?? []
  expect(uses('You')).toEqual(['Reviewer'])
  expect(uses('Claude')).toEqual(['↗ Explore'])
  // A tester points at the work it tests; an agent's own agents hang from it
  expect(uses('Prover')).toEqual(['Reviewer'])
  expect(uses('↗ Explore')).toEqual(['↗ helper'])
  expect(g.marks.Reviewer).toBe('now')
})

test('slow work a press starts runs on after it: the press returns at once, one of each kind runs at a time, and the header names it', { timeoutMs: 20_000 }, async ($, on) => {
  let release = () => {}
  const hold = new Promise<void>(res => (release = res))
  const log = stand($, on, { hold })
  await $.command.run({ command: 'cockpit', args: 'tab overview' } as never)
  const ui = await $.ui.mount(pane('overview') as never)
  await openMore(ui)
  // Compact with the compaction held back: the press settles well inside the engine's 10 s budget
  const started = Date.now()
  const first = await Promise.race([ui.press({ key: 'ctx-compact' }).then(() => 'press'), new Promise(res => (globalThis as any).setTimeout(() => res('timer'), 2000))])
  expect(first).toBe('press')
  expect(Date.now() - started).toBeLessThan(2000)
  // It runs on, named in the header; a second press while it runs is refused, not a second compaction
  expect(JSON.stringify(await ui.drawn())).toContain('⟳ Compacting')
  await ui.press({ key: 'ctx-compact' })
  expect(log.toasts).toContain('◆ Compacting: still running')
  // Let it go: it ends once, says so, and leaves the header
  release()
  await settle()
  expect(log.compacted).toBe(1)
  expect(log.toasts.some(t => t.includes('Not compacted'))).toBe(true)
  expect(JSON.stringify(await ui.drawn())).not.toContain('⟳ Compacting')
  await ui.unmount()
})

test("Cockpit's own experts started by Claude are not marked as from outside Cockpit; another plugin's agents and Claude's own are", async ($, on) => {
  stand($, on)
  // However the engine names the provider: as itself, or as the plugin with its marketplace
  await $.agent.spawn({ tool_use_id: 'r1', prompt: 'review the diff', description: 'review the diff', subagentType: 'cockpit:reviewer', provider: { plugin: 'engine', tier: 'core' }, parentModel: 'x', background: false, fork: false } as never)
  await $.agent.spawn({ tool_use_id: 'b1', prompt: 'break it', description: 'break it', subagentType: 'cockpit:breaker', provider: { plugin: 'cockpit@mod-plugin', tier: 'user' }, parentModel: 'x', background: false, fork: false } as never)
  await $.agent.spawn({ tool_use_id: 'e1', prompt: 'look around', description: 'look around', subagentType: 'Explore', provider: { plugin: 'engine', tier: 'core' }, parentModel: 'x', background: false, fork: false } as never)
  await $.agent.spawn({ tool_use_id: 'o1', prompt: 'other work', description: 'other work', subagentType: 'other:helper', provider: { plugin: 'other', tier: 'user' }, parentModel: 'x', background: false, fork: false } as never)
  await $.command.run({ command: 'cockpit', args: 'tab agents' } as never)
  const ui = await $.ui.mount(pane('agents') as never)
  await openMore(ui)
  const drawn = JSON.stringify(await ui.drawn())
  expect(drawn).not.toContain('↗ Reviewer')
  expect(drawn).not.toContain('↗ Breaker')
  expect(drawn).toContain('↗ look around')
  expect(drawn).toContain('↗ other work')
  await ui.unmount()
})
