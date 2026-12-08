import type { Line, FileOp } from '../../types'
import { base } from '../core/text'

const A = (t: string): Line => ({ t: `+ ${t}`, k: 'a' })
const D = (t: string): Line => ({ t: `− ${t}`, k: 'd' })
const lines = (s: string) => s.replace(/\r/g, '').split('\n')
// A shell command that runs tests: a test runner, or a project script named test, ci or check. Each part of a chain is
// read on its own, and a part that only reads or prints (`grep -rn test`, `ls tests`, `echo test`, `git checkout -b
// test-x`) is never a test run, whatever words follow it
// A test run is decided by what runs, never by the word "test" somewhere in the line. Each part of a chain is read as a
// command: env settings and wrappers (sudo, time, npx, bundle exec, python -m, uv run...) are skipped, then the program
// must be a test runner, or a tool whose sub-command runs tests (`go test`, `npm test`, `make check`, `python manage.py
// test`), or a test script (`./test.sh`, `bash run_tests.sh`, `python tests/x.py`). Installing, asking for help or a
// version, or listing tests is not a run
const RUNNER = /^(jest|vitest|pytest|py\.test|nextest|rspec|phpunit|pest|mocha|ava|karma|ctest|tox|nox|behave|cucumber(-js)?|testem|tap)$/
const SUB: Record<string, RegExp> = {
  go: /^test$/, cargo: /^(test|nextest)$/, dotnet: /^test$/, swift: /^test$/, mix: /^test$/, deno: /^test$/, flutter: /^test$/, dart: /^test$/,
  npm: /^(test|t|tst)$/, pnpm: /^(test|t)$/, yarn: /^test$/, bun: /^test$/, make: /^(test|check)\w*$/, rake: /^(test|spec)\w*$/,
  rails: /^test$/, just: /^test\w*$/, bazel: /^test$/, bazelisk: /^test$/, nx: /^test$/, turbo: /^test$/, task: /^test\w*$/, composer: /^test$/,
  cypress: /^run$/, playwright: /^test$/,
}
const SCRIPTED = /^(npm|pnpm|yarn|bun)$/ // `<pm> run <script>` (and pnpm/yarn/bun `<script>`) runs a test script by its name
const BUILD = /^(mvn|mvnw|gradle|gradlew)$/
const WRAP = /^(sudo|time|nice|env|npx|pnpx|bunx|exec|command)$/
const INTERP = /^(bash|sh|zsh|python[\d.]*|node|ruby|perl|php)$/
const NOT_A_RUN = /^(--?(version|help|h|list|list-tests|collect-only|co|listTests|dry-run)|install|i|add|remove|view|info|init)$/
const TEST_SCRIPT = /^(run[_-]?)?tests?([_-][\w-]+)?(\.\w+)?$|^test_[\w-]+\.py$|_test\.\w+$|\.(test|spec)\.\w+$/
const leaf = (w: string) => w.replace(/^.*\//, '')
function runsTests(part: string): boolean {
  let w = part.trim().split(/\s+/).filter(Boolean)
  while (w.length && /^\w+=/.test(w[0]!)) w = w.slice(1)
  for (;;) {
    if (w[0] && WRAP.test(w[0])) {
      w = w.slice(1)
      while (w[0]?.startsWith('-')) w = w.slice(1)
    }
    else if (w[0] === 'bundle' && w[1] === 'exec') w = w.slice(2)
    else if ((w[0] === 'uv' || w[0] === 'poetry' || w[0] === 'pipenv') && w[1] === 'run') w = w.slice(2)
    else if (/^python[\d.]*$/.test(w[0] ?? '') && w[1] === '-m') w = w.slice(2)
    else if (w[0] && /^\w+=/.test(w[0])) w = w.slice(1)
    else break
  }
  const prog = leaf(w[0] ?? '')
  const args = w.slice(1)
  if (!prog || args.some(a => NOT_A_RUN.test(a))) return false
  if (RUNNER.test(prog) || prog === 'unittest') return true
  if (SUB[prog]?.test(args[0] ?? '')) return true
  if (prog === 'claude' && args[0] === 'plugin' && args[1] === 'test') return true
  if (prog === 'node' && args.includes('--test')) return true
  if (SCRIPTED.test(prog)) {
    const script = args[0] === 'run' || args[0] === 'run-script' ? args[1] : prog === 'npm' ? undefined : args[0]
    return !!script && /^(test|ci|check)([:._-]\w+)*$/.test(script)
  }
  if (BUILD.test(prog)) return args.some(a => /^(test|verify|check|connectedCheck)$/.test(a))
  // A program's own test command: `python manage.py test`, `bin/rails test`, `php artisan test`
  if (INTERP.test(prog) && /^(manage\.py|artisan)$/.test(leaf(args[0] ?? '')) && args[1] === 'test') return true
  if (prog === 'rails' || prog === 'artisan') return args[0] === 'test'
  // A test script, run directly or by an interpreter
  const script = INTERP.test(prog) ? args.find(a => !a.startsWith('-')) : w[0]!.includes('/') ? w[0] : undefined
  return !!script && (TEST_SCRIPT.test(leaf(script)) || (INTERP.test(prog) && /(^|\/)(tests?|spec)\//.test(script)))
}
// A part of a chain and the operator that follows it ('' for the last)
const chain = (cmd: string) => {
  const parts: { cmd: string; then: string }[] = []
  const re = /&&|\|\||;|\||\n/g
  let at = 0
  for (const m of cmd.matchAll(re)) {
    parts.push({ cmd: cmd.slice(at, m.index), then: m[0] })
    at = m.index! + m[0].length
  }
  parts.push({ cmd: cmd.slice(at), then: '' })
  return parts
}
export const isTestRun = (cmd: string) => chain(cmd).some(p => runsTests(p.cmd))
// A test command whose exit says whether its tests passed: every test run in it is followed only by `&&` (or ends it).
// Piped to `tail`, followed by `|| true` or by `; echo done`, the exit is another command's, so it proves nothing
export const testExitCounts = (cmd: string) => {
  const ps = chain(cmd)
  const pipefail = /set\s+-\w*o\s+pipefail|set\s+-o\s+pipefail/.test(cmd)
  const first = ps.findIndex(p => runsTests(p.cmd))
  return first >= 0 && ps.slice(first).every(p => p.then === '' || p.then === '&&' || (p.then === '|' && pipefail))
}
// The tools that write or edit a file: the one list every reader of "did this change a file" goes by
export const EDIT_TOOLS = ['Edit', 'Write', 'NotebookEdit', 'MultiEdit']
export const isEditTool = (tool: string) => EDIT_TOOLS.includes(tool)
// A tool call's input as a file operation, or null for tools that touch no file
export function toOp(tool: string, input: Record<string, unknown>, id: string, at: number): FileOp | null {
  const str = (k: string) => (typeof input[k] === 'string' ? (input[k] as string) : '')
  const path = str('file_path') || str('notebook_path') || str('path')
  if (tool === 'Read') {
    return { id, op: 'Read', path, at, meta: 'read', add: 0, del: 0, lines: [] }
  }
  if (tool === 'Grep' || tool === 'Glob') {
    const where = path || '.'
    return { id, op: 'Search', path: `${where}  "${str('pattern')}"`, at, meta: 'search', add: 0, del: 0, lines: [] }
  }
  if (tool === 'Write') {
    const body = lines(str('content'))
    return { id, op: 'Write', path, at, meta: `+${body.length}`, add: body.length, del: 0, lines: body.slice(0, 12).map(A) }
  }
  if (tool === 'Edit') {
    const o = lines(str('old_string'))
    const n = lines(str('new_string'))
    return { id, op: 'Edit', path, at, meta: `+${n.length} −${o.length}`, add: n.length, del: o.length, lines: [...o.slice(0, 8).map(D), ...n.slice(0, 8).map(A)] }
  }
  // A notebook cell: its new source is what is known (the cell it replaces is not in the input)
  if (tool === 'NotebookEdit') {
    const n = input.edit_mode === 'delete' ? [] : lines(str('new_source'))
    return { id, op: 'Edit', path, at, meta: `+${n.length}`, add: n.length, del: 0, lines: n.slice(0, 8).map(A) }
  }
  // Several edits of one file: counted together, the first lines of each side shown
  if (tool === 'MultiEdit') {
    const edits = (Array.isArray(input.edits) ? input.edits : []) as { old_string?: unknown; new_string?: unknown }[]
    const o = edits.flatMap(x => lines(typeof x?.old_string === 'string' ? x.old_string : ''))
    const n = edits.flatMap(x => lines(typeof x?.new_string === 'string' ? x.new_string : ''))
    return { id, op: 'Edit', path, at, meta: `+${n.length} −${o.length}`, add: n.length, del: o.length, lines: [...o.slice(0, 8).map(D), ...n.slice(0, 8).map(A)] }
  }
  if (tool === 'Bash') {
    const m = str('command').match(/^\s*(?:rm|git rm|del|Remove-Item)\s+(?:-\S+\s+)*([^\s;&|]+)/)
    if (m?.[1]) return { id, op: 'Delete', path: m[1], at, meta: 'deleted', add: 0, del: 0, lines: [] }
  }
  return null
}
// What the spinner says while a tool runs
export function activityOf(tool: string, input: Record<string, unknown>) {
  const p = base(String(input.file_path ?? input.notebook_path ?? input.path ?? ''))
  switch (tool) {
    case 'Read':
      return `Reading ${p}`
    case 'Write':
      return `Writing ${p}`
    case 'Edit':
    case 'NotebookEdit':
    case 'MultiEdit':
      return `Editing ${p}`
    case 'Grep':
    case 'Glob':
      return `Searching ${p || 'the project'}`
    case 'Bash':
      return isTestRun(String(input.command ?? '')) ? 'Running tests' : `Running ${String(input.command ?? '').split(/\s+/)[0]}`
    case 'Agent':
    case 'Task':
      return `Starting a subagent`
    case 'AskUserQuestion':
      return 'Deciding'
    default:
      return `Using ${tool}`
  }
}
export function stepOf(tool: string, input: Record<string, unknown>) {
  if (tool === 'Read' || tool === 'Grep' || tool === 'Glob' || tool === 'WebFetch' || tool === 'WebSearch') return 'Explore'
  if (tool === 'AskUserQuestion') return 'Decide'
  if (isEditTool(tool)) return 'Implement'
  if (tool !== 'Bash') return ''
  const cmd = String(input.command ?? '')
  if (/git commit/.test(cmd)) return 'Commit'
  if (isTestRun(cmd)) return 'Verify'
  // Work done through the shell counts as the tools' would: writing files is implementing, reading them exploring
  if (/(^|[\s;&|(])(sed\s+-i|perl\s+-p?i|tee\b|mv\b|cp\b|rm\b|mkdir\b|touch\b|patch\b|git\s+apply|python3?\s+-\s*<<|cat\s*>|cat\s*<<[^>]*>)|>\s*[\w./-]+\.\w+/.test(cmd)) return 'Implement'
  if (/(^|[\s;&|(])(cat|head|tail|less|sed\s+-n|grep|rg|find|ls|awk|wc|tree|git\s+(log|show|diff|status|grep|blame))\b/.test(cmd)) return 'Explore'
  return ''
}
// An agent's last step, as its log line says it ("Bash cd /x && npm test", "Edit /a/b.ts"), in plain words
export function stepWords(line?: string) {
  if (!line) return 'starting'
  const sp = line.indexOf(' ')
  const tool = sp < 0 ? line : line.slice(0, sp)
  const rest = sp < 0 ? '' : line.slice(sp + 1).trim()
  const file = base(rest)
  if (tool === 'Read') return `Reading ${file}`
  if (tool === 'Write') return `Writing ${file}`
  if (isEditTool(tool)) return `Editing ${file}`
  if (tool === 'Grep' || tool === 'Glob') return `Searching ${rest.slice(0, 40)}`
  if (tool === 'Bash') {
    const cmd = rest.replace(/^(cd\s+\S+\s*&&\s*)+/, '')
    if (isTestRun(cmd)) return 'Running the tests'
    if (/\btsc\b/.test(cmd)) return 'Type-checking'
    return `Running ${cmd.split(/\s+/).slice(0, 3).join(' ').slice(0, 40)}`
  }
  if (tool === 'Agent' || tool === 'Task') return 'Starting a subagent'
  if (tool === 'WebFetch' || tool === 'WebSearch') return 'Reading the web'
  return `Using ${tool}`
}
