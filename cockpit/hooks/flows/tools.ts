import type { Line, FileOp } from '../../types'
import { base } from '../core/text'

const A = (t: string): Line => ({ t: `+ ${t}`, k: 'a' })
const D = (t: string): Line => ({ t: `− ${t}`, k: 'd' })
const lines = (s: string) => s.replace(/\r/g, '').split('\n')
// A test run is decided by what runs, never by the word "test" somewhere in the line. Each part of a chain (split
// outside quotes) is read as a command: env settings and wrappers (sudo, timeout, npx, bundle exec, python -m, pnpm
// exec...) are skipped, then the program must be a test runner, a tool whose sub-command or target runs tests (`go
// test`, `npm test`, `make check`, `nx run web:test`, `python manage.py test`), a runner run by path (`node
// node_modules/.bin/jest`), or a test script (`./test.sh`, `python test_api.py`). Installing, listing, watching, help
// or a version is not a run
const RUNNER = /^(jest|vitest|pytest|py\.test|nextest|rspec|phpunit|pest|mocha|ava|karma|ctest|tox|nox|behave|cucumber(-js)?|testem|tap|unittest|gotestsum|ginkgo|jasmine|bats)$/
const SUB: Record<string, RegExp> = {
  go: /^test$/, cargo: /^(test|t|nextest)$/, dotnet: /^test$/, swift: /^test$/, mix: /^test$/, deno: /^test$/, flutter: /^test$/, dart: /^test$/,
  bun: /^test$/, rake: /^(test|spec)[\w:]*$/, rails: /^test(:\w+)?$/, poe: /^test[\w:-]*$/, sail: /^test$/, just: /^test\w*$/, bazel: /^test$/, bazelisk: /^test$/, task: /^test\w*$/,
  composer: /^test$/, cypress: /^run$/, playwright: /^test$/, ng: /^test$/, hatch: /^test$/, stack: /^test$/, cabal: /^test$/,
  lein: /^test$/, gleam: /^test$/, meson: /^test$/, ninja: /^test$/, dune: /^test$/, rush: /^test$/,
}
const PM = /^(npm|pnpm|yarn|bun)$/
const PM_FLAG_ARG = /^(--prefix|-C|--dir|--filter|-F|--workspace|-w)$/
const MONO = /^(turbo|nx|lerna)$/
const BUILD = /^(mvn|mvnw|gradle|gradlew|xcodebuild|sbt|ant)$/
const WRAP = /^(sudo|time|nice|env|npx|pnpx|bunx|uvx|exec|xvfb-run|nohup|stdbuf|caffeinate|nyc|c8|cross-env|dotenv)$/
const INTERP = /^(bash|sh|zsh|python[\d.]*|node|ruby|perl|php)$/
const CONTAINER = /^(docker|podman|docker-compose)$/
// A flag anywhere, or a sub-command right after the program, that means no tests run
const NOT_A_RUN = /^--?(version|help|h|list|list-tests|collect-only|co|listTests|dry-run|no-run|fixtures|clearCache|showConfig|watch|watchAll|ui|init|if-present)$|^-D(skipTests|maven\.test\.skip)/
const NOT_A_RUN_SUB = /^(install|i|ci|add|remove|view|info|init|list|ls|watch|bench|dev|typecheck)$/
const TEST_SCRIPT = /^(run[_-]?)?tests?(\.(sh|bash|py|js|mjs|ts|rb|pl|ps1))?$|^run[_-](all[_-])?tests?([_-]\w+)?\.\w+$|^test_[\w-]+\.py$|_test\.(py|go|rb|js|ts)$|\.(test|spec)\.\w+$/
const leaf = (w: string) => w.replace(/^.*\//, '')
const bare = (w: string) => leaf(w).replace(/\.(c?js|mjs|cjs|phar)$/, '')
// The words of a command, quotes taken off
const words = (part: string) => [...part.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(m => m[1] ?? m[2] ?? m[3]!)
function runsTests(part: string): boolean {
  let w = words(part.trim().replace(/^\(+/, '').replace(/\)+$/, ''))
  const drop = (n: number) => { w = w.slice(n) }
  for (;;) {
    if (w[0] && /^\w+=/.test(w[0])) drop(1)
    else if (w[0] === '--') drop(1)
    else if (w[0] === 'timeout' || w[0] === 'gtimeout') { drop(1); while (w[0]?.startsWith('-')) drop(1); drop(1) }
    else if (w[0] && WRAP.test(w[0])) { drop(1); while (w[0]?.startsWith('-')) drop(w[0] === '-e' || w[0] === '-c' || w[0] === '-u' ? 2 : 1) }
    else if (w[0] === 'bundle' && w[1] === 'exec') drop(2)
    else if (/^(uv|poetry|pipenv|hatch|pdm|rye)$/.test(w[0] ?? '') && w[1] === 'run') { drop(2); while (w[0]?.startsWith('-')) drop(1) }
    else if (w[0] === 'coverage' && w[1] === 'run') { drop(2); if ((w[0] as string | undefined) === '-m') drop(1) }
    else if (/^(python[\d.]*|py)$/.test(w[0] ?? '') && w[1] === '-m') drop(2)
    else if (/^(conda|mamba|micromamba)$/.test(w[0] ?? '') && w[1] === 'run') { drop(2); while (w[0]?.startsWith('-')) drop(/^(-n|--name|-p|--prefix)$/.test(w[0]) ? 2 : 1) }
    else if (PM.test(w[0] ?? '') && /^(exec|dlx|x)$/.test(w[1] ?? '')) drop(2)
    else break
  }
  // npm.cmd, gradlew.bat: the program, not its Windows wrapper
  const prog = leaf(w[0] ?? '').replace(/\.(cmd|exe|bat)$/i, '')
  let args = w.slice(1)
  // mvn install and gradle build run the tests on the way
  if (/^(mvn|mvnw|gradle|gradlew)$/.test(prog) && args.some(a => /^(install|package|build)$/.test(a)) && !args.some(a => NOT_A_RUN.test(a) || /^-x$/.test(a))) return true
  if (!prog || args.some(a => NOT_A_RUN.test(a)) || NOT_A_RUN_SUB.test(args[0] ?? '')) return false
  if (/^(tox|nox)$/.test(prog)) {
    // An environment or session that is not a test one (tox -e lint, nox -s docs) runs no tests
    if (args.includes('-l')) return false
    const env = args[args.findIndex(a => a === '-e' || a === '-s') + 1]
    if (args.some(a => a === '-e' || a === '-s') && !/test|unit|integration|py\d/.test(env ?? '')) return false
  }
  if (RUNNER.test(bare(prog))) return true
  if (SUB[prog]?.test(args[0] ?? '')) return true
  if (prog === 'claude' && args[0] === 'plugin' && args[1] === 'test') return true
  // A container's run or exec: the command it runs is after the image or service name, wherever the flags end
  if (prog === 'kubectl' && args.includes('--')) return runsTests(args.slice(args.indexOf('--') + 1).join(' '))
  if (prog === 'manage.py' || prog === 'artisan') return args[0] === 'test'
  if (prog === 'deno' && args[0] === 'task') return /^test/.test(args[1] ?? '')
  if (prog === 'composer' && /^(run|run-script)$/.test(args[0] ?? '')) return /^test/.test(args[1] ?? '')
  if ((prog === 'tsx' || prog === 'node') && args.includes('--test')) return true
  if (prog === 'rake' && args.length === 0) return true
  if (prog === 'ninja') return args.includes('test')
  if (/^(test|tests)$/.test(prog) && /\b(uv|poetry|hatch|pdm|rye|pipenv)\s+run\b/.test(part)) return true
  if (CONTAINER.test(prog)) {
    const at = args.findIndex(a => a === 'run' || a === 'exec')
    return at >= 0 && args.some((a, k) => k > at + 1 && !a.startsWith('-') && runsTests(args.slice(k).join(' ')))
  }
  if (INTERP.test(prog) && /^-\w*c$/.test(args[0] ?? '')) return isTestRun(args[1] ?? '')
  if (prog === 'node' && args.includes('--test')) return true
  if (PM.test(prog)) {
    while (args.length) {
      if (PM_FLAG_ARG.test(args[0]!)) args = args.slice(2)
      else if (args[0]!.startsWith('-')) args = args.slice(1)
      else if (prog === 'yarn' && args[0] === 'workspace') args = args.slice(2)
      else break
    }
    const sub = args[0] ?? ''
    if (/^(test|t|tst)$/.test(sub)) return true
    // pnpm playwright test, yarn cypress run, bun vitest run: a runner the package manager starts
    if (RUNNER.test(sub) || SUB[sub]?.test(args[1] ?? '')) return true
    // pnpm turbo test, yarn nx test web: the monorepo tool's own command
    if (MONO.test(sub)) return runsTests(args.join(' '))
    let rest = sub === 'run' || sub === 'run-script' ? args.slice(1) : prog === 'npm' || prog === 'bun' ? [] : RUNNER.test(sub) ? ['test'] : args
    while (rest.length && rest[0]!.startsWith('-')) rest = PM_FLAG_ARG.test(rest[0]!) ? rest.slice(2) : rest.slice(1)
    const script = rest[0]
    if (script && RUNNER.test(script)) return true
    return !!script && /^(tests?|e2e|spec|unit)([:._-][\w-]+)*$/.test(script) && !/(^|[:._-])(watch|dev|ui|setup|build|clean|lint|types?)($|[:._-])/.test(script)
  }
  if (prog === 'make') return args.some(a => /^(tests?|check|tests?[-_][\w-]+)$/.test(a))
  if (MONO.test(prog)) return args.some(a => /^(test|[\w@/.-]+:test)$/.test(a))
  if (BUILD.test(prog)) return args.some(a => /^(test(?!Classes)\w*|verify|check|connectedCheck|:[\w:-]*:test(?!Classes)\w*)$|^testOnly\b/.test(a))
  if (INTERP.test(prog)) {
    const file = args.find(a => !a.startsWith('-')) ?? ''
    if (/^(manage\.py|artisan)$/.test(leaf(file))) return args[args.indexOf(file) + 1] === 'test'
    // A runner run by its path: node node_modules/.bin/jest, php vendor/bin/phpunit
    if (RUNNER.test(bare(file)) || /node_modules\/(\.bin\/)?(jest|vitest|mocha|ava)\b/.test(file)) return true
    return TEST_SCRIPT.test(leaf(file))
  }
  if (prog === 'rails' || prog === 'artisan') return args[0] === 'test'
  if (prog === 'zig') return args[0] === 'build' && args[1] === 'test'
  return w[0]!.includes('/') && TEST_SCRIPT.test(prog)
}
// A part of a chain and the operator that follows it ('' for the last); quotes keep their operators
// A heredoc's body is text, not commands (`cat <<EOF > run.sh` holding npm test runs nothing), and a trailing `;` or
// newline ends the chain
const chain = (raw: string) => {
  const cmd = raw.replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n[ \t]*\2[ \t]*(?=\n|$)/g, '$3').replace(/[\s;]+$/, '')
  const parts: { cmd: string; then: string }[] = []
  let at = 0
  let q = ''
  for (let k = 0; k < cmd.length; k++) {
    const c = cmd[k]!
    if (q) { if (c === q) q = ''; continue }
    if (c === '"' || c === "'") { q = c; continue }
    const op = ['&&', '||'].includes(cmd.slice(k, k + 2)) ? cmd.slice(k, k + 2) : /[;|&\n]/.test(c) && !(c === '&' && /[>]/.test(cmd[k - 1] ?? '')) && !(c === '&' && cmd[k + 1] === '>') ? c : ''
    if (!op) continue
    parts.push({ cmd: cmd.slice(at, k), then: op === '\n' ? ';' : op })
    at = k + op.length
    k += op.length - 1
  }
  parts.push({ cmd: cmd.slice(at), then: '' })
  return parts.filter(p => p.cmd.trim() || p.then)
}
export const isTestRun = (cmd: string): boolean => chain(cmd).some(p => runsTests(p.cmd))
// A test command whose exit says whether its tests passed: every test run in it is followed only by `&&` (or ends it).
// Piped to `tail`, followed by `|| true` or `; echo done`, or sent to the background with `&`, the exit is another
// command's, so it proves nothing
// root: the repository's top folder, when known, so `cd /the/repo && npm test` is a run in it
export const testExitCounts = (cmd: string, root = ''): boolean => {
  const ps = chain(cmd)
  const pipefail = /set\s+-\w*o\s+pipefail/.test(cmd)
  const first = ps.findIndex(p => runsTests(p.cmd))
  if (first < 0) return false
  // After `||` the run may never have happened (`true || npm test` exits 0 with no test run)
  if (first > 0 && ps[first - 1]!.then === '||') return false
  // Another folder, or the tree changed under the run: `cd ../other && npm test`, `(cd /x && npm test)`, `git stash &&
  // npm test`, `npm --prefix /x test`, `make -C ../other test`. A folder inside (`cd web`) is fine
  const top = root.replace(/\/+$/, '')
  const away = (p: string) => (p.startsWith('/') && !!top && (p.replace(/\/+$/, '') === top || p.startsWith(`${top}/`)) ? false : /^(\.\.|\/|~|\$)/.test(p))
  for (const p of ps.slice(0, first + 1)) {
    const w = words(p.cmd.trim().replace(/^\(+/, ''))
    if (/^(cd|pushd)$/.test(w[0] ?? '') && (w.length < 2 || away(w[1]!))) return false
    if (w[0] === 'git' && /^(stash|checkout|switch|reset)$/.test(w[1] ?? '')) return false
  }
  const rw = words(ps[first]!.cmd)
  if (rw.some((x, k) => /^(--prefix|-C|--dir|--cwd)$/.test(x) && away(rw[k + 1] ?? '')) || rw.some(x => /^--(prefix|dir|cwd)=/.test(x) && away(x.replace(/^[^=]*=/, '')))) return false
  if (!ps.slice(first).every(p => p.then === '' || p.then === '&&' || (p.then === '|' && pipefail))) return false
  // sh -c "...": the inner command's exit is the shell's
  const w = words(ps[first]!.cmd.trim())
  const c = w.findIndex(x => /^-\w*c$/.test(x))
  return !(INTERP.test(leaf(w[0] ?? '')) && c === 1) || testExitCounts(w[2] ?? '', root)
}
// A run that names part of the suite covers only what it ran. Only a positive sign says so, as the list of flags that
// take a value is never complete: `path::name`, a filter flag (-k, --grep, -t, --onlyChanged, -Dtest=, -pl), a test
// file (`a.test.ts`, `test_a.py`, `user_spec.rb`, `src/a.py`), or a name right after a runner that takes names as a
// filter (`jest login`, `bun test login`, `cargo test parse`). Any other word, `discover` or `./cockpit`, is not
const VALUE_FLAG = /^(--config|-c|--require|-r|--cov|--cov-report|--deselect|--rootdir|--manifest-path|--reporter|--reporters|--coverageReporters|--project|--workspace|--timeout|-timeout|-n|--maxWorkers|-j|--jobs|--prefix|--dir|-C|--env|-e|-p|-m|--tb|--durations|--format|-f|--junitxml|--maxfail|--seed|--shard|--retries|-count|-parallel|-W|--log-level|--out|-o)$/
const FILTER_FLAG = /^(--onlyChanged|--changedSince|--changed|--lf|--last-failed|--onlyFailures|--only-failures|--findRelatedTests|--testPathPattern|--grep|-g|--testNamePattern|--test-name-pattern|--spec|--package|--tests|--only|--match|--filter|-k)(=.*)?$|^-Dtest=|^-k\S/
const TEST_FILE = /\.(test|spec)\.\w+$|(^|\/)test_\w*\.py$|_(test|spec)\.\w+$|Tests?\.(java|kt|cs|swift|scala)$|(^|\/)[\w.-]+\/[\w.-]+\.(jsx?|tsx?|mjs|cjs|py|rb|go|rs|java|kt|php|exs?|swift|cs)$/
const NAMES_RUNNER = /^(jest|vitest|test|t|nextest)$/
export function isNarrowRun(cmd: string) {
  const part = chain(cmd).find(p => runsTests(p.cmd))?.cmd ?? ''
  const ws = words(part.replace(/\d?>>?\s*\S+/g, ''))
  if (ws.some(x => /^testOnly\b/.test(x))) return true
  const names = /\b(jest|vitest)\b|\bbun\s+test\b|\bcargo\s+(test|t|nextest)\b/.test(part)
  const cargo = /\bcargo\b/.test(part)
  let rest = false
  for (let k = 0; k < ws.length; k++) {
    const a = ws[k]!
    if (a === '--') { rest = true; continue }
    if (a.includes('::') || FILTER_FLAG.test(a)) return true
    if ((a === '-t' && /jest|vitest|bun|npm|pnpm|yarn/.test(part)) || (a === '-run' && /\bgo\b/.test(part)) || (a === '-o' && /jest/.test(part)) || (a === '-p' && cargo) || (a === '-pl' && /\bmvn\b|mvnw/.test(part))) return true
    if (VALUE_FLAG.test(a)) { k++; continue }
    if (a.startsWith('-') || /[*?]/.test(a)) continue
    if (TEST_FILE.test(a) && !/\.config\./.test(a)) return true
    // A name right after the runner (not after a flag, not after cargo's --): jest's path filter, cargo's test name
    if (names && !(rest && cargo) && k > 0 && NAMES_RUNNER.test(bare(ws[k - 1]!)) && /^[\w.-]+$/.test(a) && !/^(run|watch)$/.test(a) && !/^\d+$/.test(a)) return true
  }
  return false
}

// A file a test could cover, by its path from the repository root: not a doc, a picture or a licence, not under a
// dot folder (.cockpit, .github, .vscode; an agent's worktree under .claude/worktrees is code), not a lock file, a
// snapshot or VERSION, not a stylesheet, a page or a translation, and not vendored or build output (node_modules,
// dist, vendor, third_party anywhere; build, target, coverage at the top). Told by its name: docs/site.ts is
// code, and so are requirements.txt and CMakeLists.txt
export function needsTest(rel: string) {
  const p = rel.replace(/\\/g, '/').replace(/^\.\//, '')
  const segs = p.split('/')
  const name = segs.at(-1) ?? ''
  if (/^\.claude\/worktrees\/[^/]+\/./.test(p)) return needsTest(segs.slice(3).join('/'))
  if (segs.some(seg => seg.startsWith('.') && seg !== '.' && seg !== '..')) return false
  if (segs.some(seg => /^(node_modules|dist|vendor|third_party|__pycache__)$/.test(seg)) || /^(build|target|out|coverage)$/.test(segs[0] ?? '')) return false
  // Styles, pages and translations: no unit test covers how they look or read
  if (/\.(css|scss|sass|less|styl|html?)$/i.test(name) || segs.some(seg => /^(locales?|i18n|translations?|lang)$/.test(seg))) return false
  // Lock files, snapshots and a version file: written by tools, not code a test covers
  if (/(\.lock|-lock\.json|-lock\.yaml|\.sum|\.snap)$|^(VERSION|Gemfile\.lock|poetry\.lock)$/.test(name)) return false
  if (/^(requirements.*|constraints.*|CMakeLists)\.txt$/i.test(name)) return true
  if (/\.(md|mdx|markdown|txt|rst|adoc|png|jpe?g|gif|svg|ico|webp|pdf)$/i.test(name)) return false
  return !/^(CHANGELOG|CHANGES|HISTORY|LICENSE|LICENCE|NOTICE|AUTHORS|CODEOWNERS|CONTRIBUTING|README)(\.(md|txt|rst))?$/i.test(name)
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
