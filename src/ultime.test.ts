import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { OrcaWorkerApi } from 'orca/worker'
import { ultime } from './ultime'

test('Last Opened lists recent Codex history by registered project and resumes the selected session', async () => {
  const workspaces = [
    { id: 'workspace-one', name: 'main', projectId: 'one', hostId: 'local' },
    { id: 'workspace-two', name: 'feature', projectId: 'two', hostId: 'local' }
  ]
  const projects = ['one', 'two'].map((id) => ({ id, name: 'Same name', hostId: 'local' }))
  const session = (n: number, workspaceId: string | null, agent = 'codex') => ({
    sessionId: 'native-' + n, title: 'Saved session ' + n, workspaceId, agent,
    hostId: 'local', createdAt: n, updatedAt: n + 100
  })
  const sessions = [
    session(9, 'workspace-one', 'hermes'), session(8, null), session(7, 'missing'),
    session(6, 'workspace-two'), session(5, 'workspace-one'), session(5, 'workspace-one'),
    session(4, 'workspace-one'), session(3, 'workspace-one'), session(2, 'workspace-one')
  ]
  const riprese: unknown[] = []
  const host = {
    host: { call: async (method: string, params: unknown) => {
      switch (method) {
        case 'agent.listSessions': return { sessions }
        case 'project.list': return { projects }
        case 'workspace.list': return { workspaces }
        case 'agent.resume':
          riprese.push(params)
          return { terminalId: 'resume-terminal', started: false }
        case 'terminal.focus': return { focused: true }
        default: assert.fail(method)
      }
    } }
  } as unknown as OrcaWorkerApi
  const recenti = ultime(host)
  const gruppi = await recenti.leggi()
  assert.deepEqual(gruppi.map(p => p.sessioni.map(s => s.titolo)), [
    ['Saved session 6'], ['Saved session 5', 'Saved session 4', 'Saved session 3']
  ])
  const selected = gruppi[1].sessioni[1]
  assert.equal(selected.quando, 104)
  assert.doesNotMatch(JSON.stringify(gruppi), /native-/)
  assert.deepEqual(await recenti.riprendi(selected.id, false), { aperto: false })
  assert.deepEqual(await recenti.riprendi(selected.id, true), { aperto: true })
  assert.deepEqual(riprese, [{ workspaceId: 'workspace-one', agent: 'codex', sessionId: 'native-4' }])
  workspaces.shift()
  assert.deepEqual(await recenti.riprendi(selected.id, true), { aperto: false })
  assert.equal(riprese.length, 1)
})
