import { expect, test } from 'claude-code/testing'
import { ok as out, posix, openMore } from './more'
import { insights, weekOf, hm, visibleTips, asksNow, isTested } from '../hooks/flows/insight'
import { isTestRun, stepOf, testExitCounts, isNarrowRun, needsTest } from '../hooks/flows/tools'
import { testedAll, toolFlow, editLanded } from '../hooks/flows/flows'
import { ASKS, askPrompt, TIP_ASKS } from '../hooks/pane/overview-tab'

const NOW = 30 * 86_400_000
const H = 3_600_000
// A finished flow `ago` ms before NOW: `edit` says it changed code (an edit time and a line, unless add or del say otherwise);
// `v` that a test run passed after the edit
const flow = (id: string, ago: number, o: { add?: number; del?: number; v?: boolean; edit?: boolean; status?: 'done' | 'aborted' | 'running'; turns?: number; ms?: number; task?: string } = {}) => ({
  id,
  task: o.task ?? `task ${id}`,
  startedAt: NOW - ago,
  endedAt: NOW - ago + 60_000,
  status: o.status ?? 'done',
  reached: o.v ? ['Understand', 'Implement', 'Verify'] : o.edit ? ['Understand', 'Implement'] : ['Understand', 'Explore'],
  ...(o.v || o.edit ? { editAt: NOW - ago + 10_000 } : {}),
  ...(o.v ? { testAt: NOW - ago + 20_000 } : {}),
  ops: 1,
  add: o.add ?? (o.del === undefined && (o.v || o.edit) ? 1 : 0),
  del: o.del ?? 0,
  decisions: 0,
  commit: '',
  ...(o.turns !== undefined ? { turns: o.turns } : {}),
  ...(o.ms !== undefined ? { ms: o.ms } : {}),
})
const texts = (fs: unknown[]) => insights(fs, NOW)?.tips.map(t => t.text) ?? []

test('a test run is what runs, never the word: runners, sub-commands, monorepo forms and test scripts count; naming "test" does not', () => {
  for (const c of ['npm test', 'cd /x && npm test', 'npm run test:unit', 'pnpm test', 'yarn test', 'bundle exec rspec', 'make check', 'make -C api test', 'mvn verify', './gradlew test', 'vendor/bin/phpunit', 'php vendor/bin/phpunit', 'go test ./...', 'cargo test', 'python -m pytest', 'pytest -l', 'npx vitest run', 'claude plugin test ./cockpit', 'CI=1 npm test', 'python manage.py test', 'bin/rails test', 'php artisan test', 'just test', 'bazel test //...', 'node --test', 'sudo -E time pytest -x', 'uv run pytest', './test.sh', 'bash scripts/run_tests.sh', 'python test_api.py', 'python -m unittest discover',
    'timeout 300 npm test', 'pnpm vitest run', 'pnpm exec vitest run', 'yarn jest', '(cd web && npm test)', 'pnpm -r test', 'pnpm --filter web test', 'npm --prefix web test', 'yarn workspace web test', 'turbo run test', 'nx run web:test', 'lerna run test', 'docker compose run --rm app pytest', 'node node_modules/.bin/jest', 'node --experimental-vm-modules node_modules/jest/bin/jest.js', 'xvfb-run npm test', 'sh -c "npm test"',
    'ng test', 'xcodebuild -scheme App test', 'sbt test', 'hatch test', 'stack test', 'zig build test', 'pdm run pytest', 'rye run pytest', 'coverage run -m pytest', 'nyc mocha', 'c8 vitest run', 'cross-env CI=1 jest', 'dotenv -e .env.test -- jest', './gradlew testDebugUnitTest', 'npm run tests', 'uv run --frozen pytest', 'npm run e2e', 'npm run -w web test', 'npm run test:suite', 'cargo test add', 'npm test -- -t init', 'docker exec web npm test',
    './manage.py test', 'hatch run test', 'deno task test', 'composer run test', 'pnpm turbo test', 'rails test:system', 'rake', 'yarn run jest', 'bash -lc "npm test"', 'ninja -C build test', 'uv run poe test', 'npx tsx --test', './vendor/bin/sail test', 'sbt "testOnly *Foo"', 'cargo t', 'env -u FOO npm test', 'kubectl exec pod -- pytest',
    './gradlew build', 'mvn package', 'mvn install', 'pnpm playwright test', 'yarn playwright test', 'pnpm cypress run', 'npm run unit', 'npm run unit-test', 'bun vitest run', 'gotestsum', 'ginkgo ./...', 'npx jasmine', 'dune test', 'uvx pytest', 'conda run -n env pytest', 'py -m pytest', 'npm.cmd test', 'rush test', 'bats test'])
    expect([c, isTestRun(c)]).toEqual([c, true])
  for (const c of ['grep -rn test src', 'ls tests', 'cat test.log', 'echo test', 'git checkout -b test-branch', 'npx tsc --noEmit', 'npm run lint', 'find . -name test', 'cat tests/x', 'rg test', 'mkdir tests', 'npm install -D jest', 'export NODE_ENV=test', 'curl http://localhost:3000/test', 'npm ci', 'jest --version', 'pytest --collect-only', 'npx jest --listTests', 'touch test.txt', 'rm -rf tests', 'docker build -t test .', 'pip install pytest', 'yarn add vitest', 'npm view jest',
    'yarn check', 'npm run check', 'npm run ci', 'jest --clearCache', 'pytest --fixtures', 'command -v pytest', 'tox -l', 'nox -l', 'cargo test --no-run', 'node test/server.js', 'git commit -m "wip && pytest && done"', 'jest --watch', 'jest --showConfig', 'vitest list', 'vitest --ui', 'npm run test:watch', 'python tests/fixtures/gen.py', 'bash test-deploy.sh', './test_connection.sh', 'node tests/seed.js', 'make checkstyle', 'docker build -t test .', 'npm run test:ui', 'grep test x', 'test -f a', 'npx eslint test', 'rubocop test', 'createdb test', 'mytool test',
    'npm test --if-present', 'tox -e lint', 'nox -s lint', 'tox -e docs', 'gradle testClasses', 'npm run test:setup', 'mvn test -DskipTests', 'vitest watch', 'vitest bench', 'rake db:migrate', 'just check', 'deno task build', 'kubectl exec pod -- ls', 'cat <<EOF > run.sh\n#!/bin/sh\nnpm test\nEOF', "cat > notes.md <<'EOF'\npytest passes\nEOF", 'mvn install -DskipTests'])
    expect([c, isTestRun(c)]).toEqual([c, false])
  // Its exit is the tests' only when nothing after it can replace it
  for (const c of ['npm test', 'npm test && echo ok', 'cd x && pytest', 'set -o pipefail; npm test | tail -20', 'npm test 2>&1'])
    expect([c, testExitCounts(c)]).toEqual([c, true])
  for (const c of ['npm test 2>&1 | tail -20', 'npm test || true', 'pytest; echo done', 'echo hi', 'npm test &', "bash -c 'npm test || true'", 'sh -c "pytest; true"', 'true || npm test', 'git diff --quiet || npm test', 'cd ../other && npm test', '(cd ../other && npm test)', 'cd /other/project && npm test', 'pushd /tmp/x && npm test', 'npm --prefix /tmp/other test', 'make -C ../other test', 'git stash && npm test && git stash pop'])
    expect([c, testExitCounts(c)]).toEqual([c, false])
  // Its own exit: a trailing ; or newline ends the chain, a folder inside the repository is fine
  for (const c of ['npm test;', 'npm test\n', 'cd web && npm test', 'npm --prefix web test'])
    expect([c, testExitCounts(c)]).toEqual([c, true])
  // The repository's own folder by its full path is inside it
  for (const c of ['cd /repo && npm test', 'cd /repo/cockpit && claude plugin test .', 'make -C /repo test', 'npm --prefix /repo test'])
    expect([c, testExitCounts(c, '/repo'), testExitCounts(c)]).toEqual([c, true, false])
  expect(testExitCounts('cd /repo2 && npm test', '/repo')).toBe(false)
  expect([isNarrowRun('pytest tests/test_a.py::test_one'), isNarrowRun('npm test -- -t init'), isNarrowRun('cargo test add'), isNarrowRun('go test ./...'), isNarrowRun('npm test')]).toEqual([true, true, true, false, false])
  // Read from the runner's own words: a test file is narrow; a log file, a timeout -t or a whole folder is not
  expect([isNarrowRun('pytest tests/test_a.py'), isNarrowRun('npm test > test_out.log'), isNarrowRun('pytest -t 30'), isNarrowRun('pytest tests/'), isNarrowRun('jest -t login')]).toEqual([true, false, false, false, true])
  // Part of the suite: a bare name after the runner, a filter, a package; not a flag's value, a folder, ./... or a glob
  for (const c of ['npx jest login', 'bun test login', 'mvn test -Dtest=FooTest', 'cargo test -p core', 'sbt "testOnly *Foo"', 'npx vitest run src/a.test.ts', 'bundle exec rspec spec/models/user_spec.rb', 'npx jest -o', 'pytest --lf', 'vitest run --changed', 'jest --changedSince=main', 'npm test -- --testPathPattern=foo', 'jest --onlyFailures', 'rspec --only-failures', 'node --test test/a.test.js', 'mvn -pl core test'])
    expect([c, isNarrowRun(c)]).toEqual([c, true])
  for (const c of ['npx vitest run --config vitest.config.ts', 'npx jest --config jest.config.js', 'npx mocha -r ts-node/register "test/**/*.ts"', 'pytest --cov src/app', 'pytest -q --deselect tests/test_a.py', 'npm run test:unit', 'make test', 'python manage.py test', 'pytest tests', 'npx jest --coverage', 'go test -v ./...', 'claude plugin test ./cockpit', 'python -m unittest discover -s tests', 'go test -tags integration ./...', 'go test -cover -coverprofile cover.out ./...', 'dotnet test App.sln', 'dotnet test --configuration Release', 'xcodebuild test -scheme App -destination platform=iOS', 'make test V=1', 'ctest --test-dir build', 'karma start --single-run', 'cargo test --features foo', 'cargo test -- --test-threads 1', 'jest --testTimeout 10000', 'npx vitest run --pool forks', 'jest --coverage --coverageDirectory out', 'pytest --ignore tests/slow', 'npx vitest --run', 'npm test -- --run', 'go test -timeout 30s ./...', 'pytest --cov-report term-missing', 'pytest -p no:cacheprovider', 'rspec --format documentation', 'pytest --tb short', 'pytest --durations 10', 'jest --coverage --coverageReporters text'])
    expect([c, isNarrowRun(c)]).toEqual([c, false])
  // Files a test could cover; docs, pictures, licences, dot folders and docs/ are not
  expect(['src/a.ts', 'lib/x.py', 'Makefile', 'package.json'].map(needsTest)).toEqual([true, true, true, true])
  expect(['node_modules/x/a.js', 'dist/a.js', 'coverage/lcov.js'].map(needsTest)).toEqual([false, false, false])
  expect(['README.md', 'CHANGELOG.md', 'docs/guide.md', '.cockpit/handoff.md', '.gitignore', '.100x/notes.md', 'LICENSE', 'img/a.png'].map(needsTest)).toEqual([false, false, false, false, false, false, false, false])
  // Told by the name: code in docs/ or a file called readme.ts is code
  expect(['docs/site.ts', 'src/readme.ts', 'src/changelog.py', 'requirements.txt', 'CMakeLists.txt', 'src/build/compiler.ts', '.claude/worktrees/x/src/a.ts'].map(needsTest)).toEqual([true, true, true, true, true, true, true])
  // Build output at the top, lock files, snapshots, VERSION and dot folders at any depth are not
  expect(['target/debug/x', 'build/out.js', 'package-lock.json', 'yarn.lock', 'Cargo.lock', 'go.sum', 'VERSION', 'src/a.snap', 'web/.github/x.yml', 'styles/site.css', 'public/index.html', 'locales/en.json', 'i18n/en.yaml', 'packages/web/dist/a.js', 'vendor/x/a.php', 'third_party/x.c'].map(needsTest)).toEqual(Array(16).fill(false))
  expect(stepOf('Bash', { command: 'bundle exec rspec' })).toBe('Verify')
  expect(stepOf('Bash', { command: 'grep -rn test src' })).toBe('Explore')
})

test('no finished work in the week says nothing: empty, running only, all older than 7 days, or from the future', () => {
  expect(insights([], NOW)).toBe(null)
  expect(insights([flow('r', H, { status: 'running', add: 5 })], NOW)).toBe(null)
  expect(insights([flow('old', 8 * 86_400_000, { add: 5 })], NOW)).toBe(null)
  expect(insights([flow('next', -H, { add: 5 })], NOW)).toBe(null)
})

test('the summary counts each of your tasks once; its time and lines are all the work, a notice\'s too, which is no task', () => {
  const fs = [flow('a', H, { add: 10, del: 2, ms: 20 * 60_000 }), flow('b', 2 * H, { add: 5, del: 1 }), flow('a', H, { add: 10, del: 2, ms: 20 * 60_000 }), flow('n', H / 2, { ms: 17 * 60_000, task: '<task-notification>x' })]
  expect(weekOf(fs, NOW).map(f => f.id)).toEqual(['b', 'a'])
  expect(insights(fs, NOW)?.summary).toBe('2 tasks with Claude · 38m · +15 −3')
  expect(insights([flow('q', H)], NOW)?.summary).toBe('1 task with Claude · 1m')
  expect([hm(0), hm(59_000), hm(45 * 60_000), hm(60 * 60_000), hm(125 * 60_000)]).toEqual(['<1m', '1m', '45m', '1h', '2h 5m'])
})

test('planted: 3 of 4 changes with no test after the edit gives the tip with its verify action; tested changes give none', () => {
  // A turn that wrote only outside the repository (an edit time, no lines) is not a change; nor is a read
  const planted = [flow('1', 4 * H, { add: 1, edit: true }), flow('2', 3 * H, { edit: true }), flow('3', 2 * H, { add: 1, v: true }), flow('4', H, { del: 1, edit: true }), flow('read', H / 2), flow('tmp', H / 3, { edit: true, add: 0, del: 0 })]
  expect(insights(planted, NOW)?.tips[0]).toEqual({ text: 'Cockpit saw no passing test run after 3 of the last 4 changes', act: 'run the tests', action: 'verify' })
  const clean = planted.map(f => ({ ...f, testAt: NOW }))
  expect(texts(clean).some(l => l.includes('test run'))).toBe(false)
  expect(texts(planted.slice(2))).toEqual([])
})

test('tested means a passing test run after the last edit; a record with no times (before 0.18) is not counted at all', () => {
  const f = flow('x', H, { add: 1, edit: true })
  expect(isTested({ ...f, editAt: 10, testAt: 20 })).toBe(true)
  expect(isTested({ ...f, editAt: 30, testAt: 20 })).toBe(false)
  expect(isTested({ ...f, editAt: 30 })).toBe(false)
  // Upgrade day: old records, even "test, edit, test", say nothing either way
  const old = [1, 2, 3].map(i => { const { editAt, testAt, ...o } = flow(`o${i}`, i * H, { add: 5, edit: true }); return { ...o, reached: ['Verify', 'Implement', 'Verify'] } })
  expect(texts(old)).toEqual([])
  // The times survive the read from the file: an edit after the last test is untested there too
  const later = [1, 2, 3].map(i => ({ ...flow(`e${i}`, i * H, { add: 1, v: true }), editAt: NOW - H / 2, testAt: NOW - H }))
  expect(texts(later)[0]).toBe('Cockpit saw no passing test run after 3 of the last 3 changes')
})

test('a tool call that starts stamps nothing; an edit that landed counts its lines and its time', () => {
  const s = { reached: [], flows: [{ ...flow('r', 0), status: 'running' }] } as any
  const started = toolFlow(s, 'Implement', { add: 1 }).flows![0]!
  expect([started.editAt, started.add, started.testAt]).toEqual([undefined, 0, undefined])
  const landed = editLanded(s, { add: 2, del: 1 }, 5).flows![0]!
  expect([landed.editAt, landed.add, landed.del]).toEqual([5, 2, 1])
})

test('a test run that succeeded marks every change edited before it tested, the running task too', () => {
  const past = [flow('p1', 3 * H, { add: 1, edit: true }), flow('p2', 2 * H, { add: 1, edit: true }), flow('p3', H, { add: 1, edit: true })]
  expect(texts(past)[0]).toContain('3 of the last 3')
  const s = { past, flows: [{ ...flow('run', 0, { edit: true }), editAt: NOW - 5, status: 'running' as const }, { ...flow('later', 0, { edit: true }), editAt: NOW + 5 }] } as any
  const after = testedAll(s, NOW)
  expect(after.past!.every(f => f.testAt === NOW)).toBe(true)
  // Edited before the run: tested; edited after it: not
  expect(after.flows!.map(f => f.testAt)).toEqual([NOW, undefined])
  expect(texts(after.past!)).toEqual([])
})

test('stopped and many-turn tasks give their tips, at most two, each with what to do; the pane picks by action, never by words', () => {
  const fs = [
    flow('1', 6 * H, { add: 1, edit: true }), flow('2', 5 * H, { add: 1, edit: true }), flow('3', 4 * H, { add: 1, edit: true }),
    flow('s1', 3 * H, { status: 'aborted' }), flow('s2', 2 * H, { status: 'aborted' }),
    flow('t1', H, { turns: 3 }), flow('t2', H / 2, { turns: 4 }),
  ]
  const w = insights(fs, NOW)!
  expect(visibleTips(w, { testedNow: false, narrow: false }).map(t => t.text)).toEqual(['Cockpit saw no passing test run after 3 of the last 3 changes', '2 of the last 7 tasks were stopped part way'])
  // A hidden tip gives its slot to the next
  expect(visibleTips(w, { testedNow: false, narrow: false, quiet: ['verify'] }).map(t => t.text)).toEqual(['2 of the last 7 tasks were stopped part way', '2 tasks took 3+ turns, most "task t2" (4)'])
  expect(w.tips[1]).toMatchObject({ act: 'Status shows what they left', action: 'status' })
  expect(insights(fs.slice(3), NOW)!.tips[1]).toEqual({ text: '2 tasks took 3+ turns, most "task t2" (4)', act: 'start the next big ask in plan mode' })
  // A task whose name holds the command never gets the button
  const named = insights([flow('t1', H, { turns: 3, task: 'why does /cockpit test fail here' }), flow('t2', H / 2, { turns: 5, task: 'make /cockpit test runs it faster' })], NOW)!
  expect(named.tips[0]!.action).toBeUndefined()
  // The pane: the verify tip waits while current tests pass; a narrow pane shows one
  expect(visibleTips(w, { testedNow: true, narrow: false }).map(t => t.action)).toEqual(['status', undefined])
  expect(visibleTips(w, { testedNow: false, narrow: true })).toHaveLength(1)
  expect(visibleTips(null, { testedNow: false, narrow: false })).toEqual([])
})

test('edges: exactly half untested is worth saying, under half is not; stopped tasks count only among the last ten', () => {
  const half = [flow('1', 4 * H, { add: 1, edit: true }), flow('2', 3 * H, { add: 1, edit: true }), flow('3', 2 * H, { add: 1, v: true }), flow('4', H, { add: 1, v: true })]
  expect(texts(half)[0]).toBe('Cockpit saw no passing test run after 2 of the last 4 changes')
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
  // A task that would read backwards, a list that is not one, a time that is not a number
  const bidi = [flow('b1', H, { turns: 5, task: '\u202eevil\u2066x' }), flow('b2', 2 * H, { turns: 3 })]
  expect(insights(bidi, NOW)!.tips[0]!.text).toBe('2 tasks took 3+ turns, most "evilx" (5)')
  expect(insights({} as any, NOW)).toBe(null)
  expect([hm(NaN), hm(-5)]).toEqual(['<1m', '<1m'])
})

test('stopping to rephrase is not a stopped task; Cockpit\'s own asks are not your tasks', () => {
  const steer = [flow('a', 5 * H, { status: 'aborted' }), { ...flow('b', 5 * H - 2 * 60_000) }, flow('c', 3 * H, { status: 'aborted' }), flow('d', 3 * H - 60_000)]
  expect(texts(steer)).toEqual([])
  // and each rephrase is one task, not two
  expect(insights(steer, NOW)!.summary).toBe('2 tasks with Claude · 2m')
  const left = [flow('a', 5 * H, { status: 'aborted' }), flow('b', 4 * H), flow('c', 3 * H, { status: 'aborted' }), flow('d', 2 * H)]
  expect(texts(left)).toEqual(['2 of the last 4 tasks were stopped part way'])
  const own = [flow('x', H, { task: 'Use the cockpit:status skill: where does my work stand?', turns: 4 }), flow('y', 2 * H, { task: `${TIP_ASKS.verify.prompt}`, turns: 3 }), flow('z', 3 * H)]
  // Their time is Claude's work and counts; they are not tasks of yours
  expect(insights(own, NOW)!.summary).toBe('1 task with Claude · 3m')
  // A prompt you typed about a component is yours
  expect(insights([flow('j', H, { task: '<Button/> crashes on click, fix it' })], NOW)!.summary).toBe('1 task with Claude · 1m')
})

test('work Claude did after an agent\'s notice counts its lines and changes, but is no task of yours; its time counts too', () => {
  const fs = [flow('a', 3 * H, { edit: true }), flow('b', 2 * H, { edit: true }), { ...flow('n', H, { edit: true, add: 9 }), task: '<task-notification>done' }]
  const w = insights(fs, NOW)!
  expect(w.summary).toBe('2 tasks with Claude · 3m · +11 −0')
  expect(w.tips[0]!.text).toBe('Cockpit saw no passing test run after 3 of the last 3 changes')
  // A task's time is its turns' working time, never the break between them
  expect(insights([{ ...flow('m', 20 * H, { turns: 2, ms: 120_000 }), endedAt: NOW - H }], NOW)!.summary).toBe('1 task with Claude · 2m')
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
      expect(drawn).toContain('Cockpit saw no passing test run after 3 of the last 3 changes')
      // Under 40 columns the button is short, so it keeps to one row
      expect(drawn).toContain(w < 40 ? 'Ask to run tests ›' : TIP_ASKS.verify.label)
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
  expect(mid).toContain('Cockpit saw no passing test run after 3 of the last 3 changes')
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
  const pd = text(await p.drawn())
  expect(pd).toContain('Cockpit saw no passing test run after 3 of the last 3 changes')
  // The failed run's Verify step has the failing mark, not the tick
  expect(pd).toContain('✗ Verify')
  expect(pd).not.toContain('✓ Verify')
  await p.unmount()
  failing = false
  await $.prompt.submit({ text: 'again', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await $.turn.start({ text: 'again', turnId: 't2' } as never).catch(() => null)
  await $.tool.call({ tool: 'Bash', command: 'npm test', tool_use_id: 'b2' } as never).catch(() => null)
  await $.turn.complete({ answer: 'passed', reason: 'answer', turnId: 't2', isAborted: false, durationMs: 5000 } as never)
  const q = await $.ui.mount(pane('terminal', 60) as never)
  const qd = text(await q.drawn())
  expect(qd).not.toContain('saw no passing test run')
  expect(qd).not.toContain('✗ Verify')
  await q.unmount()
  // Saved: the next session reads them as tested
  expect(JSON.parse(disk['/repo/.cockpit/history.json']!).flows.filter((f: any) => ['1', '2', '3'].includes(f.id)).every((f: any) => typeof f.testAt === 'number')).toBe(true)
})

test('a failed run then a passing rerun in the same turn ends the failing mark, even when the rerun is piped', { timeoutMs: 20_000 }, async ($, on) => {
  let failing = true
  on('prompt.submit', async (_: unknown, e: any) => ({ text: e.text }))
  on('turn.complete', async () => ({ text: '' }))
  on('model.complete', async () => ({ value: { isAnswered: false, reason: 'empty-reply' } }) as never)
  on('tool.call', async (_: unknown, e: any) => (e.tool === 'Bash' && failing ? { result: 'Error: 2 tests failed', isError: true } : { result: 'ok' }) as never)
  stand(on, JSON.stringify({ version: 1, flows: [], agents: [], commits: [] }))
  await $.session.start({ source: 'startup', cwd: '/repo', surface: 'terminal', isInteractive: true } as never)
  await $.prompt.submit({ text: 'run the tests', command: null, isMeta: false, origin: { kind: 'composer' } } as never)
  await $.turn.start({ text: 'run the tests', turnId: 't1' } as never).catch(() => null)
  await $.tool.call({ tool: 'Bash', command: 'npm test', tool_use_id: 'b1' } as never).catch(() => null)
  failing = false
  await $.tool.call({ tool: 'Bash', command: 'cd /repo && npm test 2>&1 | tail -5', tool_use_id: 'b2' } as never).catch(() => null)
  await $.turn.complete({ answer: 'passed', reason: 'answer', turnId: 't1', isAborted: false, durationMs: 5000 } as never)
  const p = await $.ui.mount(pane('terminal', 60) as never)
  expect(text(await p.drawn())).not.toContain('✗ Verify')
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

test('a subagent\'s passing test run clears the tip; a piped run proves nothing, whatever its output says', { timeoutMs: 20_000 }, async ($, on) => {
  on('tool.call', async () => ({ result: 'Tests: 12 passed, 12 total' }) as never)
  on('prompt.submit', async (_: unknown, e: any) => ({ text: e.text }))
  on('turn.complete', async () => ({ text: '' }))
  on('model.complete', async () => ({ value: { isAnswered: false, reason: 'empty-reply' } }) as never)
  const disk = stand(on, JSON.stringify({ version: 1, flows: [flow('1', 3 * H, { edit: true }), flow('2', 2 * H, { edit: true }), flow('3', H, { edit: true })], agents: [], commits: [] }))
  await $.session.start({ source: 'startup', cwd: '/repo', surface: 'terminal', isInteractive: true } as never)
  const tip = async () => {
    const p = await $.ui.mount(pane('terminal', 60) as never)
    const d = text(await p.drawn())
    await p.unmount()
    return d.includes('saw no passing test run')
  }
  // Piped, its exit is tail's: no pass is marked, but a test run did happen after those changes, so they are not
  // counted against the work
  await $.tool.call({ tool: 'Bash', command: 'npm test 2>&1 | tail -20', tool_use_id: 'b1' } as never).catch(() => null)
  expect(await tip()).toBe(false)
  await $.tool.call({ tool: 'Bash', command: 'npm test', tool_use_id: 'b2', agentId: 'ag9' } as never).catch(() => null)
  expect(await tip()).toBe(false)
  expect(saved(disk).flows.every((f: any) => typeof f.testAt === 'number')).toBe(true)
})

test('a refused edit is no change; a subagent\'s edit is one; a run in the background changes nothing', { timeoutMs: 20_000 }, async ($, on) => {
  let deny = false
  on('tool.call', async (_: unknown, e: any) => (e.tool === 'Edit' && deny ? { deny: 'not allowed in plan mode' } : { result: 'done' }) as never)
  on('prompt.submit', async (_: unknown, e: any) => ({ text: e.text }))
  on('turn.complete', async () => ({ text: '' }))
  on('model.complete', async () => ({ value: { isAnswered: false, reason: 'empty-reply' } }) as never)
  const disk = stand(on, JSON.stringify({ version: 1, flows: [], agents: [], commits: [] }))
  await $.session.start({ source: 'startup', cwd: '/repo', surface: 'terminal', isInteractive: true } as never)
  const edit = async (t: string, o: { agentId?: string } = {}) => {
    await $.prompt.submit({ text: t, command: null, isMeta: false, origin: { kind: 'composer' } } as never)
    await $.turn.start({ text: t, turnId: t } as never).catch(() => null)
    await $.tool.call({ tool: 'Edit', file_path: '/repo/a.ts', old_string: 'a', new_string: 'b\nc', tool_use_id: `e-${t}`, ...o } as never).catch(() => null)
    await $.turn.complete({ answer: 'ok', reason: 'answer', turnId: t, isAborted: false, durationMs: 5000 } as never)
  }
  const flows = () => saved(disk).flows as any[]
  deny = true
  for (const t of ['d1', 'd2', 'd3']) await edit(t)
  expect(flows().map(f => [f.add, f.editAt])).toEqual([[0, undefined], [0, undefined], [0, undefined]])
  deny = false
  for (const t of ['s1', 's2', 's3']) await edit(t, { agentId: 'ag1' })
  expect(flows().slice(3).every(f => f.add === 2 && typeof f.editAt === 'number')).toBe(true)
  expect(insights(flows(), NOW + 86_400_000)!.tips[0]!.text).toBe('Cockpit saw no passing test run after 3 of the last 3 changes')
  // A run sent to the background returns before a test has run: no pass seen, so the tip stays
  await $.tool.call({ tool: 'Bash', command: 'npm test', run_in_background: true, tool_use_id: 'bg' } as never).catch(() => null)
  expect(flows().slice(3).every(f => f.testAt === undefined)).toBe(true)
  // ...and a change with a test run after it is not counted, only named when the tip shows for others
  expect(insights(flows(), NOW + 86_400_000)!.tips).toEqual([])
  for (const t of ['s4', 's5', 's6', 's7']) await edit(t, { agentId: 'ag1' })
  expect(insights(flows(), NOW + 86_400_000)!.tips[0]!.text).toBe('Cockpit saw no passing test run after 4 of the last 7 changes; 3 more had tests run piped or in the background')
})

test('a read, a doc edit or Cockpit\'s own note after a passing test changes nothing; one test file covers its task only; docs-only tasks are no changes; a hidden tip stays hidden', { timeoutMs: 20_000 }, async ($, on) => {
  on('tool.call', async () => ({ result: 'ok' }) as never)
  on('prompt.submit', async (_: unknown, e: any) => ({ text: e.text }))
  on('turn.complete', async () => ({ text: '' }))
  on('model.complete', async () => ({ value: { isAnswered: false, reason: 'empty-reply' } }) as never)
  const disk = stand(on, JSON.stringify({ version: 1, flows: [], agents: [], commits: [] }))
  await $.session.start({ source: 'startup', cwd: '/repo', surface: 'terminal', isInteractive: true } as never)
  let n = 0
  const task = async (calls: any[]) => {
    const t = `task ${++n}`
    await $.prompt.submit({ text: t, command: null, isMeta: false, origin: { kind: 'composer' } } as never)
    await $.turn.start({ text: t, turnId: t } as never).catch(() => null)
    for (const c of calls) await $.tool.call({ tool_use_id: `c${n}-${c.tool}-${Math.random()}`, ...c } as never).catch(() => null)
    await $.turn.complete({ answer: 'ok', reason: 'answer', turnId: t, isAborted: false, durationMs: 5000 } as never)
  }
  const ed = { tool: 'Edit', file_path: '/repo/a.ts', old_string: 'a', new_string: 'b\nc' }
  const later = NOW + 86_400_000
  const tips = () => insights(saved(disk).flows, later)?.tips.map(t => t.text) ?? []
  await task([ed, { tool: 'Bash', command: 'npm test' }])
  await task([ed, { tool: 'Bash', command: 'rm -rf coverage && npm test' }, { tool: 'Read', file_path: '/repo/a.ts' }])
  await task([{ ...ed, file_path: '/repo/README.md' }])
  expect(tips()).toEqual([])
  // A scratch file removed or written by the shell, or an edit outside the repository, after the run changes nothing
  await task([ed, { tool: 'Bash', command: 'pytest tests/' }, { tool: 'Bash', command: 'rm /tmp/x' }, { tool: 'Write', file_path: '/tmp/notes.md', content: 'x' }])
  expect(tips()).toEqual([])
  // Code, its own test file, then the changelog: tested (the round 7 case)
  await task([ed, { tool: 'Bash', command: 'npx vitest run src/a.test.ts' }, { ...ed, file_path: '/repo/CHANGELOG.md' }])
  // One test of one file covers its own task, not the week
  await task([ed])
  await task([ed, { tool: 'Bash', command: 'pytest tests/test_a.py::test_one' }])
  expect(saved(disk).flows.map((f: any) => isTested(f))).toEqual([true, true, false, true, true, false, true])
  // Docs-only tasks and Cockpit's own notes are no changes
  for (const f of ['/repo/README.md', '/repo/docs/guide.md', '/repo/.gitignore']) await task([{ ...ed, file_path: f }])
  await task([{ tool: 'Write', file_path: '/repo/.cockpit/handoff.md', content: 'x' }])
  expect(tips()).toEqual([])
  for (let k = 0; k < 4; k++) await task([ed])
  expect(tips()[0]).toBe('Cockpit saw no passing test run after 5 of the last 10 changes')
  // Build output, vendored code and paths outside the repository are no changes either
  for (const f of ['/repo/node_modules/x/a.js', '/repo/dist/a.js', '/repo/../outside/a.ts', '../outside/b.ts']) await task([{ ...ed, file_path: f }])
  expect(tips()[0]).toBe('Cockpit saw no passing test run after 5 of the last 10 changes')
  // Hidden for this repository, in its history file, so the next session keeps it hidden
  const p = await $.ui.mount(pane('terminal', 60) as never)
  await p.press({ key: 'wk-hide-verify' })
  await new Promise(r => (globalThis as any).setTimeout(r, 100))
  expect(text(await p.drawn())).not.toContain('saw no passing test run')
  await p.unmount()
  expect(saved(disk).quiet).toEqual(['verify'])
  // and brought back, in the session and the file
  await $.command.run({ command: 'cockpit', args: 'tips on' } as never)
  expect(saved(disk).quiet).toBeUndefined()
  const q = await $.ui.mount(pane('terminal', 60) as never)
  expect(text(await q.drawn())).toContain('saw no passing test run')
  await q.unmount()
})

test('after the tip\'s own ask, the pane says what its turn saw, and the next prompt clears it', { timeoutMs: 20_000 }, async ($, on) => {
  on('tool.call', async (_: unknown, e: any) => (e.tool === 'Bash' ? { result: 'Error: 2 failed', isError: true } : { result: 'done' }) as never)
  on('prompt.submit', async (_: unknown, e: any) => ({ text: e.text }))
  on('turn.complete', async () => ({ text: '' }))
  on('model.complete', async () => ({ value: { isAnswered: false, reason: 'empty-reply' } }) as never)
  stand(on, JSON.stringify({ version: 1, flows: [flow('1', 3 * H, { edit: true }), flow('2', 2 * H, { edit: true }), flow('3', H, { edit: true })], agents: [], commits: [] }))
  await $.session.start({ source: 'startup', cwd: '/repo', surface: 'terminal', isInteractive: true } as never)
  const turn = async (t: string, calls: any[]) => {
    await $.prompt.submit({ text: t, command: null, isMeta: false, origin: { kind: 'composer' } } as never)
    await $.turn.start({ text: t, turnId: t } as never).catch(() => null)
    for (const c of calls) await $.tool.call({ tool_use_id: `${t}-${c.command}`, ...c } as never).catch(() => null)
    await $.turn.complete({ answer: 'ok', reason: 'answer', turnId: t, isAborted: false, durationMs: 5000 } as never)
  }
  const drawn = async () => {
    const p = await $.ui.mount(pane('terminal', 60) as never)
    const d = text(await p.drawn())
    await p.unmount()
    return d
  }
  await turn(TIP_ASKS.verify.prompt, [{ tool: 'Bash', command: 'npm test' }])
  expect(await drawn()).toContain('The tests failed: the tip stays until a run passes')
  await turn(TIP_ASKS.verify.prompt, [{ tool: 'Bash', command: 'ls' }])
  expect(await drawn()).toContain('Cockpit saw no test run it knows in that turn')
  await turn('fix the login', [])
  expect(await drawn()).not.toContain('Cockpit saw no test run')
})

test('two sessions open: the one that did not see the test run keeps the other\'s test marks when it saves', { timeoutMs: 20_000 }, async ($, on) => {
  quiet(on)
  const old = [flow('p1', 3 * H, { edit: true }), flow('p2', 2 * H, { edit: true })]
  const disk = stand(on, JSON.stringify({ version: 1, flows: old, agents: [], commits: [] }))
  await $.session.start({ source: 'startup', cwd: '/repo', surface: 'terminal', isInteractive: true } as never)
  // Meanwhile the other session ran the tests and saved its marks
  disk[HIST] = JSON.stringify({ version: 1, flows: old.map(f => ({ ...f, testAt: NOW })), agents: [], commits: [] })
  await turn($, 'fix the login')
  expect(saved(disk).flows.filter((f: any) => f.id.startsWith('p')).map((f: any) => f.testAt)).toEqual([NOW, NOW])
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
