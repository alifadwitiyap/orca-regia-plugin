import { createHash } from 'node:crypto'
import type { OrcaWorkerApi } from 'orca/worker'
import type { UltimoProgetto } from './protocol'

const MASSIMO_PER_PROGETTO = 3

export function ultime(orca: OrcaWorkerApi) {
  const riprese = new Set<string>()

  async function disponibili() {
    const [{ sessions }, { projects }, { workspaces }] = await Promise.all([
      orca.host.call('agent.listSessions', { limit: 200 }),
      orca.host.call('project.list'),
      orca.host.call('workspace.list')
    ])
    const spazi = new Map(workspaces.map((w) => [w.id, w]))
    const visti = new Set<string>()
    return sessions.flatMap((s) => {
      if (s.agent !== 'codex' || !s.workspaceId || !s.sessionId) return []
      const workspace = spazi.get(s.workspaceId)
      const progetto = workspace && projects.find((p) =>
        p.id === workspace.projectId && (p.hostId ?? 'local') === (workspace.hostId ?? 'local'))
      if (!workspace || !progetto) return []
      const id = createHash('sha256').update(JSON.stringify([workspace.id, s.hostId, s.sessionId])).digest('hex')
      if (visti.has(id)) return []
      visti.add(id)
      return [{ id, s, workspace, progetto }]
    })
  }

  async function leggi(): Promise<UltimoProgetto[]> {
    const gruppi = new Map<string, UltimoProgetto>()
    for (const { id, s, workspace, progetto } of await disponibili()) {
      const gruppo = gruppi.get(progetto.id) ?? { nome: progetto.name, sessioni: [] }
      if (gruppo.sessioni.length >= MASSIMO_PER_PROGETTO) continue
      gruppo.sessioni.push({
        id, titolo: s.title.slice(0, 140), workspace: workspace.name, quando: s.updatedAt ?? s.createdAt
      })
      gruppi.set(progetto.id, gruppo)
    }
    return [...gruppi.values()]
  }

  async function riprendi(id: string, confermato: boolean) {
    if (confermato !== true || riprese.has(id)) return { aperto: false }
    riprese.add(id)
    try {
      const scelta = (await disponibili()).find((r) => r.id === id)
      if (!scelta) return { aperto: false }
      const { s, workspace } = scelta
      const { terminalId, started } = await orca.host.call('agent.resume', { workspaceId: workspace.id, agent: 'codex', sessionId: s.sessionId })
      const { focused } = await orca.host.call('terminal.focus', { terminalId }).catch(() => ({ focused: false }))
      return { aperto: started || focused, ...(started && !focused ? { motivo: 'The session resumed, but Orca could not focus its terminal.' } : {}) }
    } finally {
      riprese.delete(id)
    }
  }

  return { leggi, riprendi }
}
