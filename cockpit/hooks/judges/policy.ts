import type { Autopilot, Ph } from '../../types'
import { judgesAct } from '../core/modes'

// Who decides, for the judges and the autopilot: the rules alone, with no model call, note or state. decisions.ts and
// autopilot.ts carry out what these say

type Mode = Ph['mode']

// Decisions that publish, push, delete, merge, send or are otherwise hard to undo: the judges only advise on these
const RISKY = /\b(public|publish|push|pushed|delete|remove|merge|deploy|release|send|post|email|force|drop|reset|overwrite|revoke|pay|purchase|production|prod|permissions?|settings?|config|rules?|allow|credentials?|tokens?|secrets?|passwords?|keys?|auth|login)\b/i

// Full mode hands the judges pushes, pull requests and merges: only the rest of what is hard to undo stays the person's
const DANGER = new RegExp(RISKY.source.replace('push|pushed|', '').replace('merge|', ''), 'i')

// Questions only the person can answer, about what they saw, did or want: the judges never take these. What to do
// next among things the person asked for ("Which … should I build first?"), and anything about the judges themselves,
// are theirs too
const PERSONAL = /^(did|does|do you|have you|has it|is it|are you|was it|were you|should i|shall i|would you|will you|can you|could you|want|wants)\b|\b(did|you see|you saw|in your (pane|terminal|screen|app|session|browser)|look right|work for you|for you now|your (preference|choice|call)|do you want|do you prefer|you'?d (like|prefer)|is (this|that|it) the right|right (size|amount|look|level)|judges?)\b|\bwhich\b[^?]*\b(should i|first|next)\b/i
// A reply that needs the person's own words ("Tweak it first", "Something else"): no judge can say what they would
const OPEN = /^other\b|\b(tweak|something else|adjust|change (it|something)|let me|my own|explain)\b/i

// Answers the judges may give in a row with nobody's own prompt between: the next decision is then the person's.
// judgeNext's note says "three" in words
export const JUDGED_IN_A_ROW = 3

// Full mode with a budget or a time limit: the run never pauses for a stall and resumes in the next session. Without a
// limit, Full keeps Auto's pauses, since nothing else would ever stop it
export const freeRun = (s: Pick<Ph, 'mode'>, ap: Pick<Autopilot, 'budget' | 'hours'>) => s.mode === 'full' && !!(ap.budget || ap.hours)

// Only Full goes on with a run its last session left, and only where the judges decide may a product owner start: it
// asks for their choices, which in Ask me or Off would be the person's
export const mayResume = (mode: Mode) => mode === 'full'
export const mayStartProductOwner = (mode: Mode) => judgesAct(mode)

type Reply = { label?: string | undefined; description?: string | undefined; action?: string | undefined }
// A question and its replies; multi: more than one reply may be picked
export type Ask = { question: string; replies: Reply[]; multi?: boolean | undefined }

// Who decides a question (or, with next, the app's next-step box): the judges act, only advise, or it is the person's.
// why says what kept the judges to advice: 'risky' (hard to undo) or 'run' (three answered in a row); plurality: a
// split goes to the option with the most votes (Full)
export function whoDecides(s: { mode: Mode; judgedRun: number; piloting: boolean }, asks: Ask[], next = false) {
  const full = s.mode === 'full'
  // Full: the judges take the person's own questions too, and a multi-select gets its one most-voted reply
  const judgeable = asks.every(a => a.replies.length >= 2 && (full || (!a.multi && !PERSONAL.test(a.question) && !a.replies.some(r => OPEN.test(r.label ?? '')))))
  // Hard to undo, in the question's own words or any reply's; the app's own merge and pull-request buttons are too
  // whatever their labels say (Full hands those two to the judges: its reply asks Claude to do it)
  const risky = asks.some(a => (full ? DANGER : RISKY).test([a.question, ...a.replies.map(r => `${r.label ?? ''} ${r.description ?? ''}`)].join(' ')) || (!full && a.replies.some(r => r.action === 'merge' || r.action === 'create_pr')))
  const run = next && s.judgedRun >= JUDGED_IN_A_ROW
  const why = risky ? ('risky' as const) : run && s.mode === 'auto' ? ('run' as const) : ''
  const who = s.mode === 'off' || !judgeable ? ('person' as const) : s.mode === 'ask' || risky || (run && !full && !s.piloting) ? ('advise' as const) : ('judges' as const)
  return { who, why, plurality: full }
}
// The judges' winner may be pressed for the person only where it is a plain reply: an app action only Full may take
export const mayPress = (mode: Mode, action: string | undefined) => !action || mode === 'full'

// What a stall comes to. idle: cycles that changed nothing or ticked nothing: the product owner sets its goal aside,
// the task pauses (Auto, Ask me, and Full without a limit) or goes on with another approach (a Full free run).
// scout: the product owner proposed no goals twice. asides: three goals in a row set aside
export function onStall(ap: Autopilot, mode: Mode, kind: 'idle' | 'scout' | 'asides') {
  const free = freeRun({ mode }, ap)
  if (kind === 'idle') return ap.role === 'product' ? ('setAside' as const) : free ? ('retry' as const) : ('pause' as const)
  return (kind === 'scout' ? ap.stall >= 1 : (ap.asides ?? 0) >= 3) && !free ? ('pause' as const) : ('retry' as const)
}
// A second claim of done in a row on a finished roadmap, against the judges' open points: the product owner and a
// free run move on with the points noted, the rest pause for the person
export const onRepeatedClaim = (ap: Autopilot, mode: Mode) => (ap.role === 'product' || freeRun({ mode }, ap) ? ('finish' as const) : ('pause' as const))

// A turn that must not go on: you interrupted it, or the budget or the time limit is spent
export function haltFor(ap: Autopilot, cost: number, now: number, aborted: boolean) {
  if (aborted) return { status: 'paused' as const, why: 'you interrupted the turn' }
  if (ap.budget && cost - ap.costAt >= ap.budget) return { status: 'stopped' as const, why: `the $${ap.budget} budget is spent` }
  if (ap.hours && now - ap.at >= ap.hours * 3_600_000) return { status: 'stopped' as const, why: `the ${ap.hours}h limit is up` }
  return null
}

// What the autopilot does after a task turn: read its AUTOPILOT: line and the roadmap's counts, then send the next
// cycle, put a claim of done to the judges, pause, or (the product owner) set the goal aside. patch: the counts to
// keep; retry: a stall that goes on with another approach, its why and the counts to start again, applied before the
// action; claim: what a DONE claim said
export function nextCycle(ap: Autopilot, mode: Mode, turn: { answer: string; changed: boolean; done: number; total: number }) {
  const { done, total } = turn
  const line = turn.answer.trim().split('\n').reverse().find(l => /^\s*AUTOPILOT:/i.test(l)) ?? ''
  const m = line.match(/AUTOPILOT:\s*(CONTINUE|DONE)\s*(.*)$/i)
  const claimsDone = m?.[1]?.toUpperCase() === 'DONE'
  const claim = (m?.[2] ?? '').trim()
  const next = m?.[1]?.toUpperCase() === 'CONTINUE' ? claim : ap.next
  // Progress is a milestone ticked or added, or code changed; a reworded "next" is not
  const stall = !turn.changed && done <= ap.done && total <= ap.total ? ap.stall + 1 : 0
  const stuck = done > ap.done ? 0 : (ap.stuck ?? 0) + 1
  const patch = { next, stall, stuck, done, total }
  const allTicked = total > 0 && done === total
  const out = { patch, claim, allTicked, retry: null as { why: string; patch: { stall: number; stuck: number } } | null }
  // Cycles that change nothing pause the task: it is spinning. Cycles that change code without ticking a milestone are
  // work, so the task goes on (told past two to split the milestone or change approach), but not without end: code
  // churned for twelve cycles with nothing ticked is no progress either. The product owner, which has other goals to
  // build, sets such a goal aside after six. A DONE claim on a fully ticked roadmap goes to the judges first: checking
  // finished work changes nothing
  const limit = ap.role === 'product' ? 6 : 12
  const spinning = stall >= 3
  if (!(claimsDone && allTicked) && (spinning || stuck >= limit)) {
    const why = spinning ? 'three cycles in a row changed nothing' : `${limit} cycles without a milestone ticked (on: ${next || 'the next milestone'})`
    const stalled = onStall({ ...ap, ...patch }, mode, 'idle')
    if (stalled !== 'retry') return { ...out, action: stalled, why }
    // Full: no pause; the counts start again and the next cycle is told to take another approach
    out.retry = { why, patch: { stall: 0, stuck: 2 } }
  }
  return { ...out, action: claimsDone ? ('judgeDone' as const) : ('send' as const), why: '' }
}
