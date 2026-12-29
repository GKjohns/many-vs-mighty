import type { Tier } from '../../shared/types'

export default defineEventHandler((event) => {
  const set = setOf(event)
  const tasks = getTasks(set)
  const runs = getRuns(set)
  // per task, per tier: mean correctness over configs (each config weighs the same)
  const acc = new Map<string, Map<string, { tier: Tier, n: number, ok: number }>>()
  for (const r of runs) {
    let m = acc.get(r.taskId)
    if (!m) acc.set(r.taskId, m = new Map())
    let c = m.get(r.config)
    if (!c) m.set(r.config, c = { tier: r.tier, n: 0, ok: 0 })
    c.n++
    if (r.correct) c.ok++
  }
  return tasks.map((t) => {
    const tiers: Record<Tier, { acc: number, configs: number, runs: number } | null> = { big: null, mid: null, small: null }
    const m = acc.get(t.id)
    if (m) {
      for (const tier of ['big', 'mid', 'small'] as Tier[]) {
        const cs = [...m.values()].filter(c => c.tier === tier)
        if (!cs.length) continue
        tiers[tier] = {
          acc: cs.reduce((s, c) => s + c.ok / c.n, 0) / cs.length,
          configs: cs.length,
          runs: cs.reduce((s, c) => s + c.n, 0)
        }
      }
    }
    return { id: t.id, family: t.family, level: t.level, answer: t.answer, promptChars: t.prompt.length, meta: t.meta ?? null, tiers }
  })
})
