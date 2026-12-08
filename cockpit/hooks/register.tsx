
import type { Register } from 'claude-code'

import type { Ph } from '../types'
import { ACTS, act } from './acts'
import { runCockpitCommand } from './commands'
import { set, look, note, loadPrefs, applyOptions, openPane, readTermBg } from './core/core'
import { loadHistory, saveHistory } from './core/history'
import { measure } from './core/session'
import { resetRegistry, isHandoff, takeHandoff } from './agents/registry'
import { registerExperts, discoverAgentTypes, isOwnSpawn, agentSpawned, agentToolCall, agentToolDone, agentTurnEnd } from './agents/agents'
import { expertName } from './core/experts'
import { resetNoVerdict, sawRefusal, noVerdictHooks } from './core/no-verdict'
import { liveTimers } from './live'
import { goal } from './flows/goal'
import { drawings } from './chat/drawings'
import { carriesOn, promptQueued, promptOpens, promptRefused, promptStepped, turnCarries, turnStarts, turnEndFailed } from './flows/flow-hooks'
import { turnEdited, turnEnded, resetTurns } from './flows/turns'
import { toOp, isEditTool, needsTest } from './flows/tools'
import { OWN_ASK } from './flows/insight'
import { repoPath } from './core/repos'
import { editLanded } from './flows/flows'
import { toolStarted, toolFailed, toolDone, testRunDone, testRunFailed, mainTurnEnd, trackPlan } from './turn-io'
import { loadAccounts } from './git/accounts'
import { refreshRepo, loadGitPrefs } from './git/git'
import { snapTurn } from './git/turns-io'
import { nextStep } from './judges/autopilot'
import { setJudgeModels } from './judges/judges'
import { personSpoke, judgeQuestions, personAnswered } from './judges/decisions'
import { loadGuide } from './memory/explain'
import { memoryText, cueFor } from './memory/memory'
import { buildMemory, syncMemory } from './memory/memory-io'
import { fullPane } from './pane/full-pane'
import { ticketsText } from './tickets/tickets'
import { ticketsConnect, loadSaved } from './tickets/tickets-io'

// The hooks module: every hook Cockpit registers, in the order the engine runs them for one event. Each hook keeps
// its `next` here; the work around it lives with its feature (commands.ts, core/, flows/, agents/, judges/, git/, memory/)
export const register: Register = (on, options) => {
  resetTurns()
  resetNoVerdict()
  resetRegistry()
  setJudgeModels(options.judgeModels)
  // Root of the session's working directory, for relative paths
  let root = ''
  // The live-figure timers, so a second session.start (an enable) replaces them rather than doubling them
  let timers: { cancel: () => void }[] = []

  // Agents finished while others of theirs still ran, for the one notice when the last is done

  on('session.start', async ($, e, next) => {
    const r = await next(e)
    root = await $.session.cwd()
    // The command and the timers first: a load below that fails must not leave /cockpit unregistered
    await $.command.register({
      name: 'cockpit',
      description: 'Open the Cockpit pane; or: task|autopilot [$budget] [hours h] <goal> (stop, resume), focus [on|off], explain (Claude writes a codebase guide), theme <auto|paper|white|black|solarized|nord>, mode <auto|ask|off|full>, tab <overview|files|agents|git|rules|tickets>, tickets <jira|notion> [project] (connect and list the projects, or set the project of this repository and list its tickets), ticket <KEY> (the summary of a ticket and the work it means), flow <plan|task|build|docs|check|answer>, run <agents> [-- task], test',
      argumentHint: '[task [$budget] [hours h] <goal> | explain | focus [on|off] | theme <name> | mode <auto|ask|off|full> | tab <name> | tickets <jira|notion> [project] | ticket <KEY> | flow <name> | run <agents> [-- task] | test]',
    })
    for (const t of timers) t.cancel()
    timers = []
    // Background work does not outlive a load of the mod (its promises went with the old module): its names go too
    await set($, { busy: {} })
    resetNoVerdict()
    timers.push(...liveTimers($))
    await loadPrefs($)
    // What the install screen or /config chose, over the saved settings where it changed
    await applyOptions($, options).catch(() => null)
    await readTermBg($).catch(() => null)
    await loadHistory($)
    void buildMemory($).catch(() => null)
    void loadGuide($).catch(() => null)
    await refreshRepo($)
    await loadGitPrefs($)
    // The tickets being worked on in this repository, as saved: no tracker is asked until the Tickets tab is
    await loadSaved($).catch(() => null)
    await loadAccounts($)
    await measure($)
    void registerExperts($)
    void discoverAgentTypes($)
    // Focus keeps the pane closed until /cockpit asks for it
    if ((await look($)).focus === false) void openPane($)
    return r
  })

  // A sub-command that fails answers so, rather than failing the command
  on('command.run', { command: 'cockpit' }, async ($, e) => runCockpitCommand($, e.args)).catch(() => ({ text: 'Cockpit could not run that: try again, or /cockpit alone to open the pane.' }))

  on('prompt.submit', async ($, e, next) => {
    // Cockpit's own hand-off of an agent start is no task of yours: no flow, no steps (turn.start drops the mark)
    if (isHandoff(e.text)) return next(e)
    // A command (/goal) or the engine's own message: the turn it starts carries on the last flow
    if (carriesOn(e)) return next(e)
    const now = await $.clock.now()
    if (e.origin?.kind === 'composer') await personSpoke($, now)
    // A new prompt of yours ends what the tip's ask has to say; the ask's own prompt starts it
    await set($, s => ({ ui: { ...s.ui, testAsk: e.text.startsWith(OWN_ASK) ? 'asked' : '' } }))
    // Typed over a running turn: that turn and its flow go on; this one opens its own flow if a turn starts with it
    if (e.turnId) {
      const r = await next(e)
      if (!('drop' in r && r.drop)) promptQueued(r.text ?? e.text)
      return r
    }
    // Idle, so any prompt typed over an earlier turn has run or was read inside it
    const was = await look($)
    const flow = await promptOpens($, e.text, now)
    // Files changed since the last turn (an editor, a checkout) join the memory, in the background so the prompt is not held
    void syncMemory($).catch(() => null)
    // What the prompt brings to mind goes beside it, so Claude checks those features first
    const cue = cueFor(was.memory, was.ops, e.text)
    const r = await next(cue ? { ...e, context: [...(e.context ?? []), cue] } : e)
    // Refused beneath (a settings hook's block, the engine's limit): no turn runs, so no flow either
    if ('drop' in r && r.drop) {
      await promptRefused($, flow.id, was)
      return r
    }
    // Its own steps, in the background so the prompt is not held
    promptStepped($, flow.id, e.text.trim())
    return r
  }).catch(($, e, next) => next(e))

  // Which flow a turn belongs to is flows/flow-hooks.ts's; the handoff mark is agents'
  on('turn.start', async ($, e, next) => {
    if (e.agentId) return next(e)
    const carried = turnCarries(e.text)
    if (takeHandoff(e.text)) return next(e)
    await turnStarts($, e.text, e.turnId, carried)
    return next(e)
  }).catch(($, e, next) => next(e))

  goal(on)

  // Every tool call: subagent calls go to that agent's log; main-loop calls drive activity, steps and the file list
  on('tool.call', async ($, e, next) => {
    const input = e as unknown as Record<string, unknown>
    const now = await $.clock.now()
    const op = toOp(e.tool, input, e.tool_use_id ?? `op${now}`, now)
    if (e.agentId) {
      await agentToolCall($, e.agentId, e.tool, input, now)
      const r = await next(e)
      if (!r.deny && !r.isError) {
        await agentToolDone($, e.tool, input, op, now)
        // A subagent's test run is the same evidence as the main loop's
        if (e.tool === 'Bash') await testRunDone($, input, now)
      } else {
        await sawRefusal($, e.tool, r)
        if (e.tool === 'Bash' && !r.deny) await testRunFailed($, input)
      }
      return r
    }
    await toolStarted($, e.tool, input, op)
    const r = await next(e)
    // A refused or failed edit changed nothing: no tests, no commit, no re-read for it
    if (r.deny || r.isError) {
      await sawRefusal($, e.tool, r)
      await toolFailed($, e.tool, r.deny, r.result, now)
      // A test run that failed is a verdict: changes an earlier run could not judge count again
      if (e.tool === 'Bash' && !r.deny) await testRunFailed($, input)
      return r
    }
    // Set before anything awaits, so a failure below does not lose it
    if (isEditTool(e.tool) || op?.op === 'Delete') turnEdited()
    // The edit landed: its lines count and the flow was edited now (a shell command that writes too)
    // Only an edit tool's, to a file in the repository: a shell command's writes and deletes (a scratch file, /tmp,
    // coverage output) cannot be told apart from noise, so they never make a task a change; nor do docs or Cockpit's
    // own notes, which no test covers (their lines still count)
    const rel = isEditTool(e.tool) ? await repoPath($, op?.path) : null
    if (rel !== null) await set($, s => editLanded(s, op, now, needsTest(rel)))
    await toolDone($, e.tool, op)
    // A test run judged passed covers the code as it is now, so every change made before it counts as tested
    if (e.tool === 'Bash') await testRunDone($, input, now)
    return r
  }).catch(($, e, next) => next(e))

  on('prompt.compose', async ($, e, next) => {
    const r = await next(e)
    const s = await look($)
    const m = s.memory
    // The tickets being worked on, so Claude knows what the work is for
    const tickets = ticketsText(s.tickets)
    const sections = [
      ...r.sections,
      ...(Object.keys(m.files).length ? [{ id: 'cockpit:memory', text: memoryText(m.files, 2600, m.features), scope: 'session' as const }] : []),
      ...(tickets ? [{ id: 'cockpit:tickets', text: tickets, scope: 'session' as const }] : []),
    ]
    return sections.length === r.sections.length ? r : { ...r, sections }
  }).catch(($, e, next) => next(e))

  // Claude's own task list: while it keeps one, the current flow's steps are its tasks, live
  on('tool.call', { tool: ['TodoWrite', 'TaskCreate', 'TaskUpdate'] }, async ($, e, next) => {
    const r = await next(e)
    await trackPlan($, e, r)
    return r
  }).catch(($, e, next) => next(e))
  // This app's own task list, and the wrap-up that ticks it off. The matcher is cast loose: the generated
  // types know only the MCP tools connected when they were written, so the literals alone fail tsc in other sessions
  on('tool.call', { tool: ['mcp__ccd_turn__update_plan', 'mcp__ccd_turn__wrap_up'] } as {}, async ($, e, next) => {
    const r = await next(e)
    await trackPlan($, e, r)
    // The wrap-up's question goes to the judges, in the background: the turn ends as it would
    if ((e.tool as string) === 'mcp__ccd_turn__wrap_up' && !e.agentId) void nextStep($, e as unknown as Record<string, unknown>).catch(() => null)
    return r
  }).catch(($, e, next) => next(e))

  // Claude's questions: judges vote in auto mode, the person answers in ask mode or on a split
  on('tool.call', { tool: 'AskUserQuestion' }, async ($, e, next) => {
    if (e.agentId) return next(e)
    const put = await judgeQuestions($, e.questions, e.tool_use_id)
    if (put.answers) return { result: { questions: e.questions, answers: put.answers } }
    const r = await next(e)
    await personAnswered($, put.ids, ('result' in r && r.result ? (r.result as { answers?: Record<string, string> }).answers : undefined) ?? {})
    return r
  }).catch(($, e, next) => next(e))

  // A subagent started from the pane: where the engine would hand it to the mode's decider (auto mode's classifier,
  // which judges a spawn by a model request and has none for a press), it is put to the person in the permission
  // dialog instead. A rule or mode that allows it, or one that denies it, stands; every other Agent call is untouched
  on('tool.check', { tool: 'Agent' }, async ($, e, next) => {
    const v = await next(e)
    if (v.decision !== 'ask' || !isOwnSpawn(e.input)) return v
    const i = (e.input ?? {}) as Record<string, unknown>
    return { decision: 'ask', reason: `Cockpit pane: you asked it to start the ${expertName(String(i.subagent_type ?? 'general-purpose'))} agent` }
  }).catch(($, e, next) => next(e))

  noVerdictHooks(on)

  // Subagents the model or anyone else starts show in the Agents tab
  on('agent.spawn', async ($, e, next) => {
    const r = await next(e)
    if ('agentId' in r && r.agentId) await agentSpawned($, r.agentId, e)
    return r
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    // This turn's figures, taken before anything awaits: the next turn may start while this hook still runs, and a
    // failure below must not carry them into it
    const turn = e.agentId ? undefined : turnEnded(e.turnId)
    const r = await next(e)
    if (e.agentId) await agentTurnEnd($, e.agentId, e.answer, e.isAborted, e.reason === 'error')
    else if (turn) await mainTurnEnd($, e, turn)
    return r
  }).catch(async ($, e, next) => {
    // Whatever failed, the main turn is over: the band and the timers must not think it still runs
    if (!e.agentId) await turnEndFailed($)
    return next(e)
  })

  ticketsConnect(on)

  // A session that ends keeps its spend: the figures measured once more and the history saved
  on('session.end', async ($, e, next) => {
    await measure($).catch(() => null)
    await saveHistory($).catch(() => null)
    return next(e)
  }).catch(($, e, next) => next(e))

  on('session.measure', async ($, e, next) => {
    await measure($)
    return next(e)
  }).catch(($, e, next) => next(e))

  // What another plugin hooking Cockpit calls: they read the state and change it through these, answered here (the
  // state itself is written in core/core.ts); `act` runs an action of ./acts by name, its result handed back as plain data
  on('engine.create', async (_$, e, next) => ({ ...(await next(e)), cockpit: { set: async () => true, act: async () => null, tab: async () => true } }))
  on('cockpit.set', async ($, e) => {
    await set($, e.patch as Partial<Ph>)
    return { value: true }
  }).catch(() => ({ deny: 'Cockpit could not change its state' }))
  on('cockpit.act', async ($, e) => {
    if (!(ACTS as readonly string[]).includes(e.name)) return { deny: `Cockpit has no action ${e.name}` }
    const r = await act($, e.name, e.args)
    return { value: r === undefined ? null : JSON.parse(JSON.stringify(r)) }
  }).catch((_$, e) => ({ deny: `Cockpit's action ${e.name} failed` }))
  // An add-on says which tab it draws; the pane shows only those, and opens on one of them
  on('cockpit.tab', async ($, e) => {
    await set($, st => {
      const tabs = [...new Set([...(st.tabsAvailable ?? []), e.id])]
      return { tabsAvailable: tabs, tab: tabs.includes(st.tab) ? st.tab : (tabs[0] ?? st.tab) }
    })
    return { value: true }
  }).catch(() => ({ deny: 'Cockpit could not add the tab' }))
  drawings(on)
  fullPane(on, () => root)
}
