import type { Dipendenze } from './fonti'
import type { Quadro } from './protocol'

type Accounts = NonNullable<Quadro['account']>
type Target = { activeAccountId: string | null; accounts: { id: string; email?: string }[]; systemDefault?: { email?: string } }
type Terminal = { handle: string; ptyId: string; incarnationId: string; tabId: string; leafId: string }
type Pane = { provider: string; paneKey: string; incarnationId: string; accountId: string | null }
const providers: Record<string, string> = { codex: 'codex', 'claude code': 'claude', claude: 'claude', agy: 'antigravity', antigravity: 'antigravity', opencode: 'opencode', devin: 'devin', hermes: 'hermes', zcode: 'zcode' }

// The snapshot alone can contain a previous login or an already closed pane.
export function paneAccounts(snapshot: string, journal: string): Map<string, Pane> {
  const { version, generation, panes } = JSON.parse(snapshot)
  if (version !== 1 || !generation || !panes) throw Error('Unknown pane account format')
  const current = new Map<string, Pane>(Object.entries(panes))
  for (const line of journal.split('\n')) {
    if (!line.trim()) continue
    const [id, changes] = JSON.parse(line)
    if (id !== generation) continue
    for (const [key, value] of changes) {
      if (value) current.set(key, value)
      else current.delete(key)
    }
  }
  return current
}

export function accountMonitor(dip: Dipendenze) {
  let next = 0
  let last = new Map<string, { target: string | null; pending: boolean }>()
  let result: Accounts = {}
  return async (q: Quadro, exe: string, refresh: boolean) => {
    const root = dip.profiloOrca
    if (!root) return
    const now = dip.adesso()
    if (refresh || now >= next) {
      next = now + 30_000
      const cli = async (cmd: string) => {
        const reply = JSON.parse(await dip.lancia(exe, [cmd, 'list', '--json'], 8000))
        if (!reply.ok) throw Error('Account scan unavailable')
        return reply.result
      }
      try {
        const [accounts, terminals, panes] = await Promise.all([
          cli('account') as Promise<Record<string, Target>>,
          cli('terminal').then(r => r.terminals as Terminal[]),
          Promise.all(['json', 'jsonl'].map(ext => dip.leggiFile(root + 'terminal-pane-accounts.' + ext)))
            .then(([snapshot, journal]) => paneAccounts(snapshot, journal)).catch(() => new Map<string, Pane>())
        ])
        const byHandle = new Map(terminals.map(t => [t.handle, t]))
        const seen: typeof last = new Map()
        const updated = new Map<string, Accounts[string]>()
        for (const project of q.progetti) for (const agent of project.agenti) {
          const handle = agent.terminale
          if (agent.server || !handle) continue
          const provider = providers[agent.agente.toLowerCase()]
          const target = accounts[provider]
          if (!target || !Array.isArray(target.accounts) || target.activeAccountId === undefined) continue
          const id = target.activeAccountId
          if (id !== null && typeof id !== 'string') continue
          const email = (key: string | null) => key === null ? target.systemDefault?.email : target.accounts.find(a => a.id === key)?.email
          const terminal = byHandle.get(handle)
          const pane = terminal && panes.get(terminal.ptyId)
          const actual = pane && (typeof pane.accountId === 'string' || pane.accountId === null) && pane.provider === provider && terminal?.incarnationId && terminal.incarnationId === pane.incarnationId &&
            pane.paneKey === terminal.tabId + ':' + terminal.leafId ? pane.accountId : undefined
          const key = provider + ':' + handle
          const prev = last.get(key)
          const changed = prev && prev.target !== id
          const pending = Boolean(changed || prev?.pending)
          const status = actual === id ? undefined : changed ? 'switching' : actual !== undefined ? 'mismatch' : pending ? 'unknown' : undefined
          if (status === 'switching') next = now + 5000
          seen.set(key, { target: id, pending: !!status })
          const currentEmail = actual === undefined ? undefined : email(actual)
          const targetEmail = email(id)
          const entry: Accounts[string] = {}
          if (typeof currentEmail === 'string') entry.email = currentEmail
          if (typeof targetEmail === 'string') entry.target = targetEmail
          if (status) entry.status = status
          updated.set(handle, entry)
        }
        last = seen
        // Orca's panel bridge requires plain JSON objects with no undefined fields.
        result = Object.fromEntries(updated)
      } catch {
        // A failed rescan cannot clear an outstanding warning or verify the old account.
        result = Object.fromEntries(Object.entries(result).filter(([, entry]) => entry.status)
          .map(([handle]) => [handle, { status: 'unknown' as const }]))
        next = now + 5000
      }
    }
    q.account = result
  }
}
