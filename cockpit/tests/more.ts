// Every tab but its first lines sits behind one More fold (fold-more, fold-more-git, …): opens the one on screen, and
// gives back its key, or nothing when no closed More is drawn
export const openMore = async (ui: any): Promise<string | undefined> => {
  const key: string | undefined = (await ui.find({ type: 'Button', text: /› More/ }))?.key
  if (key) await ui.press({ key })
  return key
}

// What Cockpit itself drew at a site. The band above the prompt is one row per plugin, so the engine's stand-in row
// sits beside Cockpit's, each tagged with its plugin; a site drawn whole by one plugin carries no tag and is its own part
export const cockpitParts = (tree: unknown): unknown[] => {
  const found: unknown[] = []
  let tagged = false
  const walk = (n: unknown) => {
    if (!n || typeof n !== 'object') return
    const el = n as { part?: { plugin?: string }; children?: unknown[] }
    if (el.part) {
      tagged = true
      if (el.part.plugin === 'cockpit') found.push(n)
      return
    }
    for (const k of Array.isArray(el.children) ? el.children : []) walk(k)
  }
  walk(tree)
  return tagged ? found : [tree]
}

// A process that ran: what `process.run` answers with
export const ok = (stdout = '', exitCode = 0) => ({ value: { exitCode, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } })

// The test adapter of the Run seam: a git that answers the snapshot plan's commands, recording each with the env it ran in
export function fakeGit(hasHead: boolean, fail = '') {
  const ran: { argv: string; env: Record<string, string> }[] = []
  const run = async (argv: string[], env: Record<string, string>) => {
    const cmd = argv.join(' ')
    ran.push({ argv: cmd, env })
    if (fail && cmd.startsWith(fail)) return { exitCode: 128, stdout: '', stderr: 'fatal: broken\nmore' }
    if (cmd === 'git rev-parse --git-path cockpit-index') return { exitCode: 0, stdout: '.git/cockpit-index\n' }
    if (cmd === 'git rev-parse --verify -q HEAD') return hasHead ? { exitCode: 0, stdout: 'aaa111\n' } : { exitCode: 1, stdout: '' }
    if (cmd === 'git write-tree') return { exitCode: 0, stdout: 'tree222\n' }
    if (cmd.startsWith('git commit-tree')) return { exitCode: 0, stdout: 'commit333\n' }
    return { exitCode: 0, stdout: '' }
  }
  return { ran, run }
}

// A repository at /repo as the engine's process answers about it: its top folder, and a status or file list when the test
// gives one; undefined for any other command, so a stand-in layers its own answers after it
export const repoGit = (cmd: string, o: { status?: string; tracked?: string } = {}) =>
  cmd === 'git rev-parse --show-toplevel' ? ok('/repo\n') : o.status !== undefined && cmd.startsWith('git status') ? ok(o.status) : o.tracked !== undefined && cmd.startsWith('git ls-files') ? ok(o.tracked) : undefined

// The engine hands fs hooks native paths (C:\repo\a on Windows); the stand-ins match them as POSIX
export const posix = (p: unknown) => String(p).replace(/^[A-Za-z]:/, '').replace(/\\/g, '/')

// Cockpit's pane docked on the desktop, tall enough to draw a tab whole
export const deskPane = { plugin: 'cockpit', surface: 'desktop', component: 'Pane', requestId: 'cockpit', props: { title: 'Cockpit', isFocused: true, bodyColumns: 90, placement: 'dock', scroll: { offset: 0, bodyRows: 200 }, view: {} } }
