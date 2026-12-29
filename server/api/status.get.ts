import type { Status, StatusCell } from '../../shared/types'
import type { DataSet } from '../utils/data'

function statusOf(set: DataSet, now: number) {
  const calls = getCalls(set)
  const runs = getRuns(set)
  let status: Status | null = getStatus(set)
  let synthesized = false

  // calls/min over the last 60 s, measured against the newest of (now, last call) so a finished run reads 0
  let recent = 0
  for (let i = calls.length - 1; i >= 0; i--) {
    const ts = calls[i]!.ts
    if (ts > now) continue
    if (ts >= now - 60_000) recent++
    else if (ts < now - 120_000) break // rows are appended roughly in time order
  }
  let spendCalls = 0
  let callErrors = 0
  for (const c of calls) {
    spendCalls += c.costUsd || 0
    if (!c.ok) callErrors++
  }

  if (!status && runs.length) {
    // Runner has not written status.json: rebuild the matrix from finished runs.
    const cells = new Map<string, StatusCell>()
    for (const r of runs) {
      let c = cells.get(r.config)
      if (!c) {
        c = { config: r.config, model: r.model, harness: r.harness, planned: 0, done: 0, correct: 0, costUsd: 0 }
        cells.set(r.config, c)
      }
      c.planned++
      c.done++
      if (r.correct) c.correct++
      c.costUsd += r.costUsd
    }
    synthesized = true
    status = {
      phase: 'idle',
      startedAt: calls[0]?.ts ?? runs[0]!.ts,
      updatedAt: calls[calls.length - 1]?.ts ?? runs[runs.length - 1]!.ts,
      plannedCalls: calls.length,
      doneCalls: calls.length,
      inFlight: 0,
      errors: callErrors,
      spendUsd: spendCalls,
      capUsd: 0,
      cells: [...cells.values()],
      note: 'status.json missing: matrix rebuilt from runs.jsonl'
    }
  }

  const live = !!status && (status.phase === 'running' || status.phase === 'calibrating')
  const remaining = status ? Math.max(0, status.plannedCalls - status.doneCalls) : 0
  const etaMs = live && recent > 0 && remaining > 0 ? (remaining / recent) * 60_000 : null

  return {
    set,
    exists: setExists(set),
    status,
    synthesized,
    live,
    stale: live && now - status!.updatedAt > 20_000, // says running but the runner stopped writing
    callsPerMin: recent,
    etaMs,
    nCalls: calls.length,
    nRuns: runs.length,
    nTasks: getTasks(set).length,
    spendCallsUsd: spendCalls,
    callErrors,
    version: dataVersion(set)
  }
}

export default defineEventHandler((event) => {
  const now = Date.now()
  const sets = { core: statusOf('core', now), stretch: statusOf('stretch', now) }
  // the requested set is also spread at the top level; `sets` always carries both
  return { ...sets[setOf(event)], now, hasFindings: getFindings() != null, models: getModels(), sets }
})
