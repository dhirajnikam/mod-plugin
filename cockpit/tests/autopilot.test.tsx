import { expect, test } from 'claude-code/testing'
import { openMore, ok, posix, repoGit } from './more'

// The autopilot's two roles end to end, with the engine stood in: a file system in memory, judges whose replies the
// test writes, and the prompts Cockpit sends
const scroll = { offset: 0, bodyRows: 80 }
const pane = { plugin: 'cockpit', surface: 'terminal', component: 'Pane', requestId: 'cockpit', props: { title: 'Cockpit', isFocused: true, bodyColumns: 100, placement: 'dock', scroll, view: {} } }
const settle = () => new Promise(res => (globalThis as any).setTimeout(res, 60))

function stand(on: any) {
  const log = { submitted: [] as string[], notes: [] as string[], judged: [] as string[], files: {} as Record<string, string>, vote: '1 - it is fine', notices: [] as { title?: string; text: string }[], prefs: undefined as unknown }
  on('ui.notify', async (_: unknown, e: any) => (log.notices.push({ title: e.title, text: String(e.text) }), { value: { isSent: true, channel: 'terminal' } }) as never)
  on('ui.panes', async () => ({ value: [] }) as never)
  let clock = 1_000_000
  on('clock.now', async () => ({ value: (clock += 1000) }))
  on('clock.after', async (_: unknown, e: any) => (await new Promise(res => (globalThis as any).setTimeout(res, e.ms)), { value: undefined }) as never)
  on('ui.toast', async () => ({ value: undefined }))
  on('ui.open', async () => ({ value: { isPlaced: true } }))
  on('agent.register', async (_: unknown, e: any) => ({ value: { agent: `cockpit:${e.name}` } }))
  on('process.run', async (_: unknown, e: any) => {
    const cmd = (Object.values(e as object).find(Array.isArray) as string[]).join(' ')
    if (cmd.startsWith('git log --oneline')) return ok('abc1234 feat: the work so far\n')
    return repoGit(cmd, { status: '## master\0' }) ?? ok('')
  })
  on('fs.read', async (_: unknown, e: any) => {
    const f = log.files[posix(e.path)]
    if (f === undefined) throw new Error('ENOENT')
    return { value: f }
  })
  on('fs.write', async (_: unknown, e: any) => ((log.files[posix(e.path)] = String(e.text)), { value: undefined }))
  on('fs.exists', async (_: unknown, e: any) => ({ value: posix(e.path) in log.files }))
  on('fs.list', async () => ({ value: [] }))
  on('store.get', async (_: unknown, e: any) => ({ value: e.key === 'prefs' ? log.prefs : undefined }))
  on('store.set', async () => ({ value: undefined }))
  on('session.cwd', async () => ({ value: '/repo' }))
  on('session.measure', async () => ({ changed: [] }))
  on('session.usage', async () => ({ value: { startedAt: 0, context: { window: 200000, tokens: 1000, percent: 1, breakdown: { categories: [], totalTokens: 1000 } }, rateLimits: [], cost: { usd: 1 } } }))
  on('model.complete', async (_: unknown, e: any) => {
    const p = String(e.prompt)
    if (p.startsWith('Rate how complex')) return { value: { isAnswered: true, text: '{"score": 2, "signals": ["small"]}', usage: { inputTokens: 1, outputTokens: 1 } } }
    if (p.startsWith('Context:')) log.judged.push(p)
    return { value: { isAnswered: true, text: p.startsWith('Context:') ? log.vote : '[]', usage: { inputTokens: 1, outputTokens: 1 } } }
  })
  on('model.fork', async () => ({ value: { isAnswered: true, text: 'A summary.', usage: { inputTokens: 1, outputTokens: 1 } } }))
  on('tool.call', async () => ({ result: 'ok' }))
  on('turn.complete', async () => ({ text: '' }))
  on('prompt.submit', async (_: unknown, e: any) => (e.origin?.kind === 'plugin' && log.submitted.push(String(e.text)), { text: e.text }))
  on('session.append', async (_: unknown, e: any, next: any) => (log.notes.push(JSON.stringify(e.message?.content ?? '')), next(e)))
  return log
}

// One cycle as Claude would run it: the turn the prompt Cockpit sent starts (and with it the cycle's flow), files
// change, the turn ends with its answer
async function cycle($: any, log: { submitted: string[] }, answer: string, edit = true) {
  await $.turn.start({ text: log.submitted.at(-1)!, turnId: 't' } as never).catch(() => null)
  if (edit) await $.tool.call({ tool: 'Edit', file_path: '/repo/src/ui.ts', old_string: 'a', new_string: 'b', tool_use_id: `e${log.submitted.length}` } as never)
  await $.turn.complete({ answer, reason: 'answer', turnId: 't', isAborted: false, durationMs: 1000 } as never)
  await settle()
}

const overview = async ($: any) => {
  await $.command.run({ command: 'cockpit', args: 'tab overview' } as never)
  const ui = await $.ui.mount(pane as never)
  await openMore(ui)
  const d = JSON.stringify(await ui.drawn())
  await ui.unmount()
  return d
}

test('a finished roadmap the judges doubt ends in two claims, not a loop: their reasons and the evidence carry over', { timeoutMs: 20_000 }, async ($, on) => {
  const log = stand(on)
  await $.command.run({ command: 'cockpit', args: 'task polish the ui' } as never)
  await settle()
  expect(log.submitted.at(-1)).toContain('Autopilot, cycle 1. Goal: polish the ui')
  // A goal starts on a roadmap of its own
  expect(log.files['/repo/.cockpit/roadmap.md']).toBe('# Roadmap: polish the ui\n\n')
  log.files['/repo/.cockpit/roadmap.md'] = '# Roadmap: polish the ui\n- [x] spacing: the sizes test passes\n- [x] colours: the contrast test passes\n'
  // Claude claims done; the judges read the roadmap and the commits, and say what is missing
  log.vote = '2 - the header contrast in dark mode is not checked'
  await cycle($, log, 'Everything passes.\nAUTOPILOT: DONE every milestone passes')
  expect(log.judged.at(-1)).toContain('- [x] spacing: the sizes test passes')
  expect(log.judged.at(-1)).toContain('abc1234 feat: the work so far')
  const second = log.submitted.at(-1)!
  expect(second).toContain('Autopilot, cycle 2.')
  expect(second).toContain('the header contrast in dark mode is not checked')
  expect(second).toContain('Add each as a milestone')
  // The cycle remembers what the earlier one did
  expect(second).toContain('What the earlier cycles of this goal did')
  expect(second).toContain('- cycle 1: +1 −1 lines')
  expect(await overview($)).toContain('Judges: not done yet')
  // Claude claims done again without taking in a single point: it stops for you instead of cycling on
  await cycle($, log, 'Still all good.\nAUTOPILOT: DONE nothing left', false)
  expect(log.submitted.length).toBe(2)
  const d = await overview($)
  expect(d).toContain('AUTOPILOT · PAUSED')
  expect(d).toContain('the judges still find it not done')
  // The judges' reasons show in the Decisions card, each under its seat
  const id = d.match(/decb-(ap-\d+-2)/)?.[1]
  await $.command.run({ command: 'cockpit', args: 'tab overview' } as never)
  const ui = await $.ui.mount(pane as never)
  await openMore(ui)
  await ui.press({ key: `decb-${id}` })
  // Each seat a row: its name, the model it voted with, its pick, and its reason under it
  const open = JSON.stringify(await ui.drawn())
  expect(open).toContain('THE BENCH')
  expect(open).toContain('"(P) "')
  expect(open).toContain('"Pragmatist"')
  expect(open).toContain(' · haiku · Not done yet')
  expect(open).toContain('the header contrast in dark mode is not checked')
  expect(open).toContain('🔨 3 of 3 · Not done yet  (needs 2)')
  await ui.unmount()
})

test('cycles that tick nothing are told to change approach, and a reworded next step is no progress', { timeoutMs: 20_000 }, async ($, on) => {
  const log = stand(on)
  await $.command.run({ command: 'cockpit', args: 'task add offline sync' } as never)
  await settle()
  log.files['/repo/.cockpit/roadmap.md'] = '# Roadmap: add offline sync\n- [ ] queue: the queue test passes\n'
  await cycle($, log, 'AUTOPILOT: CONTINUE the queue')
  expect(log.submitted.at(-1)).not.toContain('Do not repeat the last approach')
  await cycle($, log, 'AUTOPILOT: CONTINUE the queue, again')
  expect(log.submitted.at(-1)).toContain('No milestone has been ticked for 2 cycles')
  // Cycles that change code without ticking go on past six: that is work, not a stall
  for (let c = 0; c < 6; c++) await cycle($, log, 'AUTOPILOT: CONTINUE the queue')
  expect(log.submitted.at(-1)).toContain('Autopilot, cycle 9.')
  expect(await overview($)).toContain('AUTOPILOT · CYCLE 9')
  // ...but not without end: twelve with nothing ticked pause it
  for (let c = 0; c < 4; c++) await cycle($, log, 'AUTOPILOT: CONTINUE the queue')
  expect(await overview($)).toContain('12 cycles without a milestone ticked')
  await $.command.run({ command: 'cockpit', args: 'task resume' } as never)
  await settle()
  // Rewording the next milestone while nothing changes still counts toward the stall
  for (const w of ['one', 'two', 'three', 'four']) await cycle($, log, `AUTOPILOT: CONTINUE the queue, ${w}`, false)
  expect(await overview($)).toContain('three cycles in a row changed nothing')
})

test('stop and resume act only alone; no roadmap is never done', { timeoutMs: 20_000 }, async ($, on) => {
  const log = stand(on)
  // "stop using jquery" is a goal, not the stop command
  await $.command.run({ command: 'cockpit', args: 'task stop using jquery' } as never)
  await settle()
  expect(log.submitted.at(-1)).toContain('Goal: stop using jquery')
  expect(await overview($)).toContain('AUTOPILOT · CYCLE 1')
  // A claim of done with no milestones goes back with what is missing, though the judges said Done
  log.vote = '1 - looks fine'
  await cycle($, log, 'AUTOPILOT: DONE all done')
  expect(log.submitted.at(-1)).toContain('has no milestones: write them')
  expect(await overview($)).not.toContain('AUTOPILOT · DONE')
})

test('DONE claim on the third no-change cycle is judged, not paused', { timeoutMs: 20_000 }, async ($, on) => {
  const log = stand(on)
  await $.command.run({ command: 'cockpit', args: 'task x' } as never)
  await settle()
  log.files['/repo/.cockpit/roadmap.md'] = '# R\n- [x] a: t\n'
  await cycle($, log, 'AUTOPILOT: CONTINUE verify')
  await cycle($, log, 'AUTOPILOT: CONTINUE verify', false)
  await cycle($, log, 'AUTOPILOT: CONTINUE verify', false)
  log.vote = '1 - done'
  await cycle($, log, 'AUTOPILOT: DONE all good', false)
  expect(log.judged.length).toBeGreaterThan(0)
  const d = await overview($)
  expect(d).not.toContain('AUTOPILOT · PAUSED')
  expect(d).toContain('AUTOPILOT · DONE')
})

test("while the autopilot runs, each cycle's end tells you once, with its milestones and spend, instead of a turn's notice", { timeoutMs: 20_000 }, async ($, on) => {
  const log = stand(on)
  await $.command.run({ command: 'cockpit', args: 'task tidy the docs' } as never)
  await settle()
  log.files['/repo/.cockpit/roadmap.md'] = '# Roadmap: tidy the docs\n- [x] readme: links pass\n- [ ] guide: links pass\n'
  await cycle($, log, 'Ticked the readme.\nAUTOPILOT: CONTINUE guide')
  const cycleNotes = log.notices.filter(x => x.title?.startsWith('Autopilot cycle'))
  expect(cycleNotes.length).toBe(1)
  expect(cycleNotes[0]!.title).toBe('Autopilot cycle 1 done')
  expect(cycleNotes[0]!.text).toMatch(/^1 of 2 milestones ticked · \$\d+\.\d\d spent$/)
  expect(log.notices.some(x => x.title === 'Claude is done')).toBe(false)
})

test('Full with a limit never pauses for a stall, and its prompt lets Claude push, open and merge the pull request', { timeoutMs: 20_000 }, async ($, on) => {
  const log = stand(on)
  await $.command.run({ command: 'cockpit', args: 'mode full' } as never)
  await $.command.run({ command: 'cockpit', args: 'task $20 add offline sync' } as never)
  await settle()
  expect(log.submitted.at(-1)).toContain('push this branch, open a pull request, and merge it')
  expect(log.submitted.at(-1)).not.toContain('Never push')
  log.files['/repo/.cockpit/roadmap.md'] = '# Roadmap: add offline sync\n- [ ] queue: the queue test passes\n'
  // Three cycles that change nothing pause it in Auto; in Full the next cycle goes, told to change approach
  for (const w of ['one', 'two', 'three', 'four']) await cycle($, log, `AUTOPILOT: CONTINUE the queue, ${w}`, false)
  expect(log.submitted.at(-1)).toContain('Autopilot, cycle 5.')
  expect(log.submitted.at(-1)).toContain('Do not repeat the last approach')
  expect(log.notes.join()).toContain('going on with another approach (Full)')
  expect(await overview($)).not.toContain('AUTOPILOT · PAUSED')
})

test('Full without a limit keeps the pauses, since nothing else would stop it', { timeoutMs: 20_000 }, async ($, on) => {
  const log = stand(on)
  await $.command.run({ command: 'cockpit', args: 'mode full' } as never)
  await $.command.run({ command: 'cockpit', args: 'task add offline sync' } as never)
  await settle()
  expect(log.submitted.at(-1)).toContain('Never push')
  expect(log.notes.join()).toContain('Full needs a budget or time limit')
  log.files['/repo/.cockpit/roadmap.md'] = '# Roadmap: add offline sync\n- [ ] queue: the queue test passes\n'
  for (const w of ['one', 'two', 'three', 'four']) await cycle($, log, `AUTOPILOT: CONTINUE the queue, ${w}`, false)
  expect(await overview($)).toContain('three cycles in a row changed nothing')
})
