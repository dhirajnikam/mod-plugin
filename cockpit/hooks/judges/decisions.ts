import type { Decision } from '../../types'
import type { $ } from '../core/core'
import { look, set, toast, note } from '../core/core'
import { patchFlow, activityNow } from '../flows/flows'
import { nJ, tally, SEATS, seatModel } from './judges'
import { whoDecides, mayPress } from './policy'

// What the judges read where no evidence is given: a summary of the conversation, or the task where none comes
async function recentContext($: $, task: string, q: string) {
  // privacy: judge-context (docs/privacy.md lists what it sends)
  const r = await $.model.fork({ prompt: `In at most 120 words, state the task and the facts that matter for this decision: "${q}". No preamble.` }).catch(() => null)
  return r?.isAnswered ? r.text : task
}

// The decisions the session keeps
const DECISIONS_KEPT = 50
// A new decision on the list, waiting to be scored
const newDecision = (id: string, q: string, opts: string[], at: number): Decision => ({ id, q, opts, at, score: 0, signals: [], votes: [], status: 'scoring', result: '' })

export function openDecision($: $, id: string, q: string, opts: string[], at: number, kind?: 'next') {
  return set($, st => ({ decisions: [...st.decisions, { ...newDecision(id, q, opts, at), ...(kind ? { kind } : {}) }].slice(-DECISIONS_KEPT) }))
}

// Score a question's complexity, seat 3/6/9 judges and let them vote; returns the winning label, or '' on a split.
// act false: the judges only advise (their pick is kept as advice, the decision stays the person's). evidence: what
// the judges read in place of a summary of the conversation (the autopilot's roadmap, commits and diff). plurality: a
// split goes to the option with the most votes (Full mode), so long as any judge voted
export async function judge($: $, id: string, q: string, opts: { label: string; description?: string }[], act = true, evidence = '', plurality = false) {
  const s0 = await look($)
  // The brief is the slow read (the session's own model): it runs while the complexity is scored
  const briefing = evidence ? Promise.resolve(evidence) : recentContext($, s0.task, q)
  // privacy: judge-complexity (docs/privacy.md lists what it sends)
  const scoreR = await $.model
    .complete({
      model: 'haiku',
      maxTokens: 200,
      prompt: `Rate how complex and risky this decision is for a coding agent, 0 (trivial, reversible) to 10 (security, data loss, irreversible). Question: "${q}" Options: ${opts.map(o => o.label).join(' | ')}. Answer as JSON only: {"score": n, "signals": ["2-4 word reason", "...", "..."]}`,
    })
    .catch(() => null)
  let score = 5
  let signals: string[] = []
  try {
    const j = JSON.parse((scoreR?.isAnswered ? scoreR.text : '{}').replace(/^[^{]*/, '').replace(/[^}]*$/, ''))
    score = Math.max(0, Math.min(10, Math.round(Number(j.score) || 5)))
    signals = Array.isArray(j.signals) ? j.signals.slice(0, 3).map(String) : []
  } catch {
    // An answer that cannot be read keeps the middle score, 5
  }
  const n = nJ(score)
  await set($, s => ({
    ...activityNow(`Judging · ${n} judges`),
    decisions: s.decisions.map(d => (d.id === id ? { ...d, score, signals, votes: Array(n).fill(-1), reasons: Array(n).fill(''), models: Array.from({ length: n }, (_, i) => seatModel(i)), status: d.status === 'you' ? 'you' : 'voting' } : d)),
  }))
  const brief = await briefing
  const menu = opts.map((o, i) => `${i + 1}. ${o.label}${o.description ? ` — ${o.description}` : ''}`).join('\n')
  await Promise.all(
    Array.from({ length: n }, async (_, seat) => {
      // privacy: judge-votes (docs/privacy.md lists what it sends)
      const r = await $.model
        .complete({
          model: seatModel(seat),
          maxTokens: 90,
          system: `You are ${SEATS[seat % SEATS.length]!.persona} on a panel deciding for a coding agent. Judge from the context's facts, not from how confident a claim sounds. Reply on one line: the option number, then " - ", then your reason in at most 20 words.`,
          prompt: `Context: ${brief}\n\nQuestion: ${q}\n${menu}`,
        })
        .catch(() => null)
      // The vote is the reply's leading number, as asked, else an "option N" it names; none is an abstention (-2),
      // never a vote for the first option
      const text = (r?.isAnswered ? r.text : '').trim()
      const pick = Number(text.match(/^\D{0,12}?(\d+)/)?.[1] ?? text.match(/\boption\s*(?:number\s*)?#?(\d+)/i)?.[1] ?? 0) - 1
      const vote = pick >= 0 && pick < opts.length ? pick : -2
      const why = text.replace(/^\D{0,12}?\d+\s*[-—–:.)]*\s*/, '').split('\n')[0]?.slice(0, 160) ?? ''
      await set($, s => ({ decisions: s.decisions.map(d => (d.id === id ? { ...d, votes: d.votes.map((v, i) => (i === seat ? vote : v)), reasons: (d.reasons ?? []).map((x, i) => (i === seat ? why : x)) } : d)) }))
    }),
  )
  const d = (await look($)).decisions.find(x => x.id === id) as Decision
  const t = tally(d)
  const winner = d.opts[t.top] ?? ''
  if (!act) {
    const advice = t.passes ? `Judges recommend "${winner}" · ${t.yes}/${t.n}` : `Judges split ${t.counts.join('/')}: no clear pick`
    await set($, s => ({ decisions: s.decisions.map(x => (x.id === id ? { ...x, advice, status: x.status === 'you' ? 'you' : 'advised' } : x)) }))
    await toast($, advice)
    return t.passes ? winner : ''
  }
  const most = !t.passes && plurality && t.revealed > 0
  await set($, s => ({
    decisions: s.decisions.map(x => (x.id === id ? { ...x, status: t.passes || most ? 'decided' : 'split', result: t.passes ? `${t.yes}/${t.n} → ${winner}` : most ? `Split ${t.counts.join('/')} → ${winner} (most votes)` : `Split ${t.counts.join('/')} · asking you` } : x)),
  }))
  await toast($, t.passes ? `Judge ${t.yes}/${t.n} · ${winner}` : most ? `Judges split ${t.counts.join('/')} · most votes: ${winner}` : `Judges split ${t.counts.join('/')} · your call`)
  return t.passes || most ? winner : ''
}

// Claude's questions (the AskUserQuestion tool), each a decision on the list and one more on the running flow. In Auto
// mode the judges answer them. Returns their answers, or none where the person answers: the judges are off, a question
// is the person's own, they only advise (Ask me mode, or a decision that is hard to undo), or they split. The first
// question is then marked as waiting for the person
export async function judgeQuestions($: $, qs: { question: string; multiSelect?: boolean | undefined; options: { label: string; description?: string }[] }[], useId: string | undefined) {
  const s = await look($)
  const at = await $.clock.now()
  // chat/drawings.tsx finds a call's decisions by the tool call's id at the front of theirs
  const asked = qs.map((q, i) => ({ ...q, id: `${useId ?? at}-${i}` }))
  const ids = asked.map(q => q.id)
  await set($, st => ({
    decisions: [...st.decisions, ...asked.map(q => newDecision(q.id, q.question, q.options.map(o => o.label), at))].slice(-DECISIONS_KEPT),
    flows: patchFlow(st.flows, 'running', f => ({ decisions: f.decisions + asked.length })),
  }))
  const toPerson = async () => {
    await set($, { waiting: ids[0] ?? '', ...activityNow('Waiting for your answer') })
    return { ids, answers: null }
  }
  const v = whoDecides({ mode: s.mode, judgedRun: s.judgedRun, piloting: false }, asked.map(q => ({ question: q.question, multi: q.multiSelect, replies: q.options })))
  if (v.who === 'person') return toPerson()
  // Ask me, or a decision that is hard to undo: the judges advise while the question waits for you
  if (v.who === 'advise') {
    for (const q of asked) void judge($, q.id, q.question, q.options, false).catch(() => null)
    return toPerson()
  }
  const answers: Record<string, string> = {}
  for (const q of asked) {
    const win = await judge($, q.id, q.question, q.options, true, '', v.plurality)
    if (!win) return toPerson()
    answers[q.question] = win
  }
  await set($, activityNow('Judges decided'))
  return { ids, answers }
}

// The person answered the questions that waited for them: nothing waits, and each decision the judges had not made
// says what they chose
export function personAnswered($: $, ids: string[], answers: Record<string, string>) {
  return set($, st => ({
    waiting: '',
    decisions: st.decisions.map(d => (ids.includes(d.id) && d.status !== 'decided' ? { ...d, status: 'you', result: answers[d.q] ? `You chose · ${answers[d.q]}` : 'Answered by you' } : d)),
  }))
}

// A split the most votes settled (the product owner's way, and Full's): the decision is made, and says so
export function decideSplit($: $, id: string, result: string) {
  return set($, st => ({ decisions: st.decisions.map(x => (x.id === id ? { ...x, status: 'decided', result } : x)) }))
}

export async function personSpoke($: $, at: number) {
  await set($, { personAt: at, judgedRun: 0 })
}

// The app's next-step box: Claude ends a turn with a question and reply buttons. In Auto mode the judges vote between
// the buttons and the winner's reply is sent as the next prompt; they only advise where the decision is hard to undo,
// where they split, where the winner is an app action they cannot press, after three in a row, and in Ask me mode.
// Returns the question when it is left waiting for you
export async function judgeNext($: $, input: Record<string, unknown>) {
  const s = await look($)
  const ask = typeof input.ask === 'string' ? input.ask.trim() : ''
  const acts = (Array.isArray(input.actions) ? input.actions : []) as { action?: string; label?: string; message?: string }[]
  const piloting = s.autopilot?.status === 'running'
  const v = whoDecides({ mode: s.mode, judgedRun: s.judgedRun, piloting }, [{ question: ask, replies: acts.map(a => ({ label: a.label, description: a.message, action: a.action })) }], true)
  // Off, no question, one button, or a question only you can answer (what you saw, did or want): left to you, but for Full
  if (!ask || v.who === 'person') return
  const canAct = v.who === 'judges'
  const opts = acts.map(a => ({ label: a.label || a.action || 'Option', ...(a.message ? { description: a.message } : {}) }))
  const at = await $.clock.now()
  // The tool call's own id keeps two next steps apart
  const id = `next-${String(input.tool_use_id ?? '')}-${at}`
  await openDecision($, id, ask, opts.map(o => o.label), at, 'next')
  const win = await judge($, id, ask, opts, canAct, '', v.plurality)
  const choice = acts[opts.findIndex(o => o.label === win)]
  const d = (await look($)).decisions.find(x => x.id === id)
  if (!canAct || !win || !choice || !mayPress(s.mode, choice.action)) {
    const why = v.why === 'risky' ? ': it is hard to undo, so it is yours to decide' : v.why === 'run' ? ': three were answered in a row, so this one is yours' : choice?.action ? ': it is a button only you can press' : ''
    const text = d?.advice ?? (win ? `Judges recommend "${win}"` : d?.result ?? '')
    if (text) await note($, `⚖ ${text}${why}`)
    if (canAct && win && choice?.action) await set($, st => ({ decisions: st.decisions.map(x => (x.id === id ? { ...x, status: 'advised', advice: `Judges recommend "${win}"` } : x)) }))
    return ask
  }
  // Late: you sent a prompt of your own, or Claude asked a newer question, while the judges voted. Not sent
  const now = await look($)
  const mine = now.decisions.findIndex(x => x.id === id)
  if (now.personAt > at || now.decisions.some((x, i) => i > mine && x.kind === 'next')) {
    await set($, st => ({ decisions: st.decisions.map(x => (x.id === id ? { ...x, status: 'advised', advice: `Judges recommended "${choice.label}" (not sent: a newer question or your prompt came first)` } : x)) }))
    return
  }
  await set($, st => ({ judgedRun: st.judgedRun + 1 }))
  await note($, `⚖ Judges chose "${choice.label}" · ${d?.result ?? ''}`)
  await $.prompt.submit({ text: choice.message || choice.label || '' })
}

// "PRODUCT: OPTION <goal> :: <why>" lines from the product owner's answer
// The line may come quoted, bulleted, numbered, bold or as code ("> ", "- ", "1. ", "**…**", "`…`") and end in \r; the goal ends at the first " :: ", so
// a goal may hold "a::b"; a line with no goal before its reason is no option
export function parseOptions(text: string) {
  const seen = new Set<string>()
  return text
    .split(/\r?\n|[\u2028\u2029]/)
    .map(l => l.replace(/[`*]/g, '').replace(/^(?:[\s>#-]|\d+[.)])*/, '').match(/^PRODUCT:\s*OPTION\s+(.*)$/i)?.[1] ?? '')
    .map(rest => {
      // One whitespace before "::", not a run of them: a run would make the search quadratic on a line of spaces
      const m = /(?:^|\s)::(?:\s|$)/.exec(rest)
      return { label: (m ? rest.slice(0, m.index) : rest).trim(), description: m ? rest.slice(m.index + m[0].length).trim() : '' }
    })
    // The rules' own template line ("<the goal>") echoed back is no goal
    .filter(o => o.label && !o.label.startsWith('::') && !/^<[^>]*>$/.test(o.label))
    .map(o => ({ label: o.label.replace(/\s+/g, ' ').slice(0, 200), description: o.description.slice(0, 300) }))
    // The same goal twice is one option, so the judges never split their votes over a repeat
    .filter(o => !seen.has(o.label.toLowerCase()) && !!seen.add(o.label.toLowerCase()))
    .slice(0, 4)
}

// The reasons the judges who voted for an option gave, one per line, each once
export function reasonsFor(d: Decision, option: number) {
  return [...new Set(d.votes.flatMap((v, i) => (v === option && d.reasons?.[i] ? [d.reasons[i]] : [])))]
}
