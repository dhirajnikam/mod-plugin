import type { $ } from './core'
import { look, set } from './core'

// The branch a `git status --porcelain -b` header names: "## main...origin/main [ahead 1]", "## No commits yet on main"
export const branchOf = (head: string) => head.replace(/^## (No commits yet on )?/, '').split('...')[0] ?? ''

// With several repos found, each one's branch and changed-file count for the picker
export async function repoInfo($: $) {
  const repos = (await look($)).repos
  if (repos.length < 2) return
  const info = await Promise.all(
    repos.map(async r => {
      const o = await (await gitRun($, r.dir))(['git', 'status', '--porcelain=v1', '-b'], {})
      const [head = '', ...rest] = o.stdout.split('\n')
      return { ...r, branch: branchOf(head), changed: rest.filter(Boolean).length }
    }),
  )
  await set($, { repos: info })
}

// Folders no walk goes into
export const SKIP = (n: string) => n.startsWith('.') || n === 'node_modules'
// The git repos one or two levels under a folder that is not itself in one (a folder with a .git directory or file)
// ponytail: two levels and 20 repos; deeper layouts pick by hand or open the session in the repo. Under a repository
// (below) the same walk finds the repos it holds: submodules and nested clones
async function findRepos($: $, cwd: string) {
  const out: string[] = []
  const isRepo = (d: string) => $.fs.exists(`${d}/.git`).catch(() => false)
  const dirs = async (d: string) => (await $.fs.list(d).catch(() => [])).filter(e => e.kind === 'dir' && !SKIP(e.name)).map(e => `${d}/${e.name}`)
  for (const a of await dirs(cwd)) {
    if (out.length >= 20) break
    if (await isRepo(a)) out.push(a)
    else for (const b of await dirs(a)) if (out.length < 20 && (await isRepo(b))) out.push(b)
  }
  return out
}

// The repository's top folder, per session folder: git names changed files from there, so a session working in a
// subfolder (cockpit/) must run git there too, or `git add cockpit/x` looks for cockpit/cockpit/x
const roots = new Map<string, { top: string; repos: string[] }>()
// What was found is forgotten, so the next reading looks again: after a git init, and on Refresh (a clone made
// meanwhile, a repository deleted)
export function rediscover() {
  roots.clear()
}
// A path's place in the repository (or the session folder, outside one), from its root; null when it is outside. Reads
// only what is already known (the root found for this folder, else the folder itself), so it never starts a git call
// The repository's top folder as already known (else the session folder); never starts a git call
export async function knownRoot($: $) {
  const cwd = (await $.session.cwd().catch(() => '')).replace(/\\/g, '/')
  return roots.get(cwd)?.top || cwd
}
export async function repoPath($: $, path: string | undefined): Promise<string | null> {
  if (!path || path.startsWith('~')) return null
  // A Windows path (C:\\x or C:/x) is absolute; its slashes are read as /
  if (/^[A-Za-z]:[\\/]/.test(path) || path.includes('\\')) path = path.replace(/\\/g, '/')
  const cwd = (await $.session.cwd().catch(() => '')).replace(/\\/g, '/')
  const root = roots.get(cwd)?.top || cwd
  if (!root) return null
  // Resolved against the session folder, `..` taken out, so ../outside and /repo/../x are outside
  const parts: string[] = []
  const abs = path.startsWith('/') || /^[A-Za-z]:\//.test(path)
  for (const seg of (abs ? path : `${cwd}/${path}`).split('/')) {
    if (seg === '..') parts.pop()
    else if (seg && seg !== '.') parts.push(seg)
  }
  const full = /^[A-Za-z]:$/.test(parts[0] ?? '') ? parts.join('/') : `/${parts.join('/')}`
  const top = root.endsWith('/') ? root : `${root}/`
  return full.startsWith(top) ? full.slice(top.length) : null
}

export async function repoRoot($: $) {
  const cwd = await $.session.cwd().catch(() => '')
  let k = roots.get(cwd)
  const fresh = k === undefined
  if (k === undefined) {
    // cwd '': the session's folder, with no discovery (this is the discovery), and a short timeout so it cannot hang
    const r = await (await gitRun($, '', 10_000))(['git', 'rev-parse', '--show-toplevel'], {})
    const inRepo = r.exitCode === 0 && /^([A-Za-z]:)?[\\/]/.test(r.stdout.trim())
    const top = inRepo ? r.stdout.trim() : cwd
    // The repos under it: a folder of repos, or a repository that holds others, itself first
    const under = top ? await findRepos($, top) : []
    k = { top, repos: inRepo ? (under.length ? [top, ...under] : []) : under }
    roots.set(cwd, k)
  }
  const found = k
  if (!found.repos.length) {
    // One repository, or none: a picker left from before a git init or a Refresh goes
    if (fresh && (await look($)).repos.length) await set($, { repos: [], repoDir: '' })
    return found.top
  }
  const s = await look($)
  if (!fresh && s.repoDir && found.repos.includes(s.repoDir)) return s.repoDir
  const saved = await $.store.get(`repo:${cwd}`).catch(() => undefined)
  const dir = found.repos.find(d => d === s.repoDir) ?? found.repos.find(d => d === saved) ?? found.repos[0] ?? cwd
  const name = (d: string) => (d === found.top ? d.replace(/^.*[\\/]/, '') : d.slice(found.top.length + 1))
  await set($, st => ({ repoDir: dir, repos: found.repos.map(d => st.repos.find(r => r.dir === d) ?? { dir: d, name: name(d), branch: '', changed: 0 }) }))
  return dir
}
// The one seam git is run through: an argv (starting with 'git'), the env it adds, and any stdin, answered as the engine's
// process answers. Production runs it with gitRun(); the tests answer it with a fake
export type Run = (argv: string[], env: Record<string, string>, stdin?: string) => Promise<{ exitCode: number; stdout: string; stderr?: string }>

// Runs git in the repository's top folder, or in `cwd` (an agent's worktree; '' is the session's folder, and skips
// finding the repository, which repoRoot itself needs). It never throws: a git that cannot start
// or outlives the timeout answers as a failed command, exit 1
// ponytail: 30 s a command, so a git that hangs (a lock, a huge add) fails a snapshot instead of holding every turn
export async function gitRun($: $, cwd?: string, timeoutMs = 30_000): Promise<Run> {
  cwd ??= await repoRoot($)
  return (argv, env, stdin) => $.process.run(argv, { ...(cwd ? { cwd } : {}), env, timeoutMs, ...(stdin !== undefined ? { stdin } : {}) }).catch(e => ({ exitCode: 1, stdout: '', stderr: String(e) }))
}
// gitRun in the repository's top folder, or '.' when there is none: for the snapshots and worktrees, which ran there
// before (the session's folder under another name, and a plan that fails in it rather than runs somewhere else)
export async function repoRun($: $, cwd?: string) {
  return gitRun($, cwd ?? ((await repoRoot($)) || '.'))
}
// One git command in the repository
export async function git($: $, args: string[]) {
  // ponytail: 10 min, so a push or pull over a slow link is not cut off
  const r = await (await gitRun($, undefined, 600_000))(['git', ...args], {})
  return { ...r, stderr: r.stderr ?? '' }
}
export async function prefsKey($: $) {
  return `git:${await repoRoot($)}`
}
// Settings saved under a session folder inside the repository (before they were kept per repository) move to it
export async function moveSaved($: $, kind: 'git' | 'account') {
  const cwd = await $.session.cwd().catch(() => '')
  const root = await repoRoot($)
  // A folder of repos: the chosen repo is below the session folder, not its parent
  if (!cwd || cwd === root || root.startsWith(`${cwd}/`)) return
  const old = await $.store.get(`${kind}:${cwd}`)
  if (old === undefined || old === null) return
  await $.store.set(`${kind}:${root}`, old)
  await $.store.set(`${kind}:${cwd}`, null)
}

// Cockpit's folder in the repository, kept out of git (and so out of every commit) by its own .gitignore
export async function cockpitDir($: $) {
  const root = await repoRoot($)
  if (!root) return ''
  const dir = `${root}/.cockpit`
  if (!(await $.fs.exists(`${dir}/.gitignore`).catch(() => true))) await $.fs.write(`${dir}/.gitignore`, '# Cockpit keeps its history and codebase memory here, out of git\n*\n').catch(() => null)
  return dir
}
