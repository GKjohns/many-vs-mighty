// Pure aggregation: (tasks, runs) -> Summary. No I/O. Used by the server and by checks.
import type { Family, RunRow, Task, Tier } from './types'

export const FAMILIES: Family[] = ['logic', 'induce', 'trace', 'optimize', 'multihop']
export const LEVELS = [1, 2, 3] as const
export const VOTE_KS = [1, 3, 5, 9, 15, 25]
export const POOLS = ['low', 'high'] as const
export type Pool = typeof POOLS[number]

const BOOT_RESAMPLES = 400
const VOTE_DRAWS = 300
/** A break-even candidate must cover at least this share of the bar's tasks in the slice. */
export const MIN_COVERAGE = 0.8
export const SOFT_MARGIN = 0.05

export interface Stat {
  n: number // runs (direct) or pool samples (derived) behind the number
  nTasks: number // tasks contributing; each task weighs the same
  acc: number
  lo: number // 95% bootstrap CI over tasks
  hi: number
  cost: number // mean USD per task-run
  calls: number
  wallMs: number
  tokens: number // input + output
}

export type ConfigKind = 'direct' | 'vote' | 'oracle'

export interface ConfigSummary {
  config: string // `${model}|${harness}`
  model: string
  harness: string // direct id, or `vote-k5@low` / `oracle-k5@high`
  tier: Tier
  kind: ConfigKind
  k?: number
  pool?: Pool
  isBar: boolean // the one-call reference config of a big model
  slices: Record<string, Stat> // keys from sliceKey(); slices without data are absent
}

export interface BreakEvenMatch {
  config: string
  acc: number
  cost: number
  wallMs: number
  costRatio: number // candidate cost / bar cost
  wallRatio: number
}

export interface BreakEven {
  bar: string // bar config
  barModel: string
  slice: string // 'all' or `f:${family}`
  barAcc: number
  barCost: number
  barWallMs: number
  barTasks: number
  candidates: number // configs with enough coverage to be compared
  exact: BreakEvenMatch | null // cheapest with acc >= bar
  soft: BreakEvenMatch | null // cheapest with acc >= bar - 0.05
}

export interface Summary {
  generatedAt: number
  nTasks: number
  nRuns: number
  /** Families and levels present in this task set, in canonical order (unknown families appended). */
  families: string[]
  levels: number[]
  configs: ConfigSummary[]
  breakEven: BreakEven[]
}

export function sliceKey(family?: string | null, level?: number | null): string {
  if (family && level) return `f:${family}|l:${level}`
  if (family) return `f:${family}`
  if (level) return `l:${level}`
  return 'all'
}

// ---------- seeded RNG ----------

export function hashStr(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---------- per-task aggregates ----------

interface TaskAgg {
  n: number
  acc: number
  cost: number
  calls: number
  wallMs: number
  tokens: number
}

function mean(xs: number[]): number {
  if (!xs.length) return 0
  let s = 0
  for (const x of xs) s += x
  return s / xs.length
}

function directAgg(runs: RunRow[]): TaskAgg {
  return {
    n: runs.length,
    acc: mean(runs.map(r => r.correct ? 1 : 0)),
    cost: mean(runs.map(r => r.costUsd)),
    calls: mean(runs.map(r => r.nCalls)),
    wallMs: mean(runs.map(r => r.wallMs)),
    tokens: mean(runs.map(r => r.inputTokens + r.outputTokens))
  }
}

/**
 * P(correct) of a plurality vote over the given sample indices, with the tie-break taken in
 * expectation (uniform among tied answers) instead of sampled. A null answer is its own class
 * but only wins when it strictly beats every non-null answer.
 */
function voteProb(idx: ArrayLike<number>, k: number, cls: Int32Array, clsCorrect: Uint8Array, counts: Int32Array): number {
  // cls: answer class per sample, 0 = null. counts is scratch, length = nClasses.
  counts.fill(0)
  for (let i = 0; i < k; i++) counts[cls[idx[i]!]!]!++
  let top = 0
  for (let c = 1; c < counts.length; c++) if (counts[c]! > top) top = counts[c]!
  if (top === 0 || counts[0]! > top) return 0
  let tied = 0
  let tiedCorrect = 0
  for (let c = 1; c < counts.length; c++) {
    if (counts[c] === top) {
      tied++
      if (clsCorrect[c]) tiedCorrect++
    }
  }
  return tiedCorrect / tied
}

/** 1 - C(N-c, K) / C(N, K): chance at least one of K draws without replacement is correct. */
export function oracleProb(n: number, nCorrect: number, k: number): number {
  const wrong = n - nCorrect
  if (k > n) return NaN
  if (wrong < k) return 1
  let p = 1
  for (let i = 0; i < k; i++) p *= (wrong - i) / (n - i)
  return 1 - p
}

interface PoolDerived {
  vote: Map<number, TaskAgg>
  oracle: Map<number, TaskAgg>
}

function derivePool(runs: RunRow[], seedKey: string): PoolDerived {
  const n = runs.length
  const out: PoolDerived = { vote: new Map(), oracle: new Map() }
  if (!n) return out
  const classIds = new Map<string, number>()
  const cls = new Int32Array(n)
  const correctByClass: number[] = [0]
  let nCorrect = 0
  runs.forEach((r, i) => {
    if (r.correct) nCorrect++
    if (r.answer == null) {
      cls[i] = 0
      return
    }
    let id = classIds.get(r.answer)
    if (id === undefined) {
      id = classIds.size + 1
      classIds.set(r.answer, id)
      correctByClass[id] = 0
    }
    cls[i] = id
    if (r.correct) correctByClass[id] = 1
  })
  const clsCorrect = Uint8Array.from(correctByClass)
  const counts = new Int32Array(clsCorrect.length)
  const meanCost = mean(runs.map(r => r.costUsd))
  const meanTokens = mean(runs.map(r => r.inputTokens + r.outputTokens))
  const meanWall = mean(runs.map(r => r.wallMs))
  const walls = runs.map(r => r.wallMs)
  const idx = new Int32Array(n)

  for (const k of VOTE_KS) {
    if (k > n) continue
    let acc: number
    let wall: number
    if (k === 1) {
      // exact: a vote of one is the pool mean (a null answer is never correct)
      acc = nCorrect / n
      wall = meanWall
    } else if (k === n) {
      for (let i = 0; i < n; i++) idx[i] = i
      acc = voteProb(idx, n, cls, clsCorrect, counts)
      wall = Math.max(...walls)
    } else {
      const rnd = mulberry32(hashStr(`${seedKey}|k${k}`))
      let sAcc = 0
      let sWall = 0
      for (let i = 0; i < n; i++) idx[i] = i
      for (let d = 0; d < VOTE_DRAWS; d++) {
        let mx = 0
        for (let i = 0; i < k; i++) { // partial Fisher-Yates; idx stays a permutation
          const j = i + Math.floor(rnd() * (n - i))
          const t = idx[i]!
          idx[i] = idx[j]!
          idx[j] = t
          const w = walls[idx[i]!]!
          if (w > mx) mx = w
        }
        sAcc += voteProb(idx, k, cls, clsCorrect, counts)
        sWall += mx
      }
      acc = sAcc / VOTE_DRAWS
      wall = sWall / VOTE_DRAWS
    }
    const base = { n, cost: k * meanCost, calls: k, wallMs: wall, tokens: k * meanTokens }
    out.vote.set(k, { ...base, acc })
    out.oracle.set(k, { ...base, acc: oracleProb(n, nCorrect, k) })
  }
  return out
}

// ---------- slices + bootstrap ----------

function statOf(aggs: TaskAgg[], seedKey: string): Stat {
  const m = aggs.length
  const accs = aggs.map(a => a.acc)
  const acc = mean(accs)
  let lo = acc
  let hi = acc
  if (m > 1) {
    const rnd = mulberry32(hashStr(seedKey))
    const boots = new Float64Array(BOOT_RESAMPLES)
    for (let b = 0; b < BOOT_RESAMPLES; b++) {
      let s = 0
      for (let i = 0; i < m; i++) s += accs[Math.floor(rnd() * m)]!
      boots[b] = s / m
    }
    boots.sort()
    lo = boots[Math.floor(0.025 * (BOOT_RESAMPLES - 1))]!
    hi = boots[Math.ceil(0.975 * (BOOT_RESAMPLES - 1))]!
  }
  let n = 0
  for (const a of aggs) n += a.n
  return {
    n,
    nTasks: m,
    acc,
    lo,
    hi,
    cost: mean(aggs.map(a => a.cost)),
    calls: mean(aggs.map(a => a.calls)),
    wallMs: mean(aggs.map(a => a.wallMs)),
    tokens: mean(aggs.map(a => a.tokens))
  }
}

function slicesOf(perTask: Map<string, TaskAgg>, taskInfo: Map<string, { family: Family, level: number }>, config: string): Record<string, Stat> {
  const groups = new Map<string, TaskAgg[]>()
  const push = (k: string, a: TaskAgg) => {
    const g = groups.get(k)
    if (g) g.push(a)
    else groups.set(k, [a])
  }
  // sorted task ids keep the bootstrap deterministic regardless of row order
  for (const taskId of [...perTask.keys()].sort()) {
    const info = taskInfo.get(taskId)
    if (!info) continue
    const a = perTask.get(taskId)!
    push('all', a)
    push(sliceKey(info.family), a)
    push(sliceKey(null, info.level), a)
    push(sliceKey(info.family, info.level), a)
  }
  const out: Record<string, Stat> = {}
  for (const [k, aggs] of groups) out[k] = statOf(aggs, `${config}|${k}`)
  return out
}

// ---------- main ----------

const BAR_PREFERENCE = ['bar', 'single-high', 'single-medium', 'single-low']

export function parseDerived(harness: string): { kind: ConfigKind, k?: number, pool?: Pool } {
  const m = /^(vote|oracle)-k(\d+)@(low|high)$/.exec(harness)
  if (!m) return { kind: 'direct' }
  return { kind: m[1] as ConfigKind, k: Number(m[2]), pool: m[3] as Pool }
}

export function aggregate(tasks: Task[], runs: RunRow[]): Summary {
  const taskInfo = new Map<string, { family: Family, level: number }>()
  for (const t of tasks) taskInfo.set(t.id, { family: t.family, level: t.level })
  // Tolerate runs arriving before tasks.json: the run row carries family and level itself.
  for (const r of runs) if (!taskInfo.has(r.taskId)) taskInfo.set(r.taskId, { family: r.family, level: r.level })

  // config -> task -> runs
  const byConfig = new Map<string, { model: string, harness: string, tier: Tier, tasks: Map<string, RunRow[]> }>()
  for (const r of runs) {
    let c = byConfig.get(r.config)
    if (!c) {
      c = { model: r.model, harness: r.harness, tier: r.tier, tasks: new Map() }
      byConfig.set(r.config, c)
    }
    const g = c.tasks.get(r.taskId)
    if (g) g.push(r)
    else c.tasks.set(r.taskId, [r])
  }

  // pick each big model's bar config
  const barOf = new Map<string, string>()
  for (const [config, c] of byConfig) {
    if (c.tier !== 'big') continue
    const cur = barOf.get(c.model)
    if (!cur) {
      barOf.set(c.model, config)
      continue
    }
    const rank = (cfg: string) => {
      const h = byConfig.get(cfg)!.harness
      const i = BAR_PREFERENCE.indexOf(h)
      return i < 0 ? 99 : i
    }
    const size = (cfg: string) => byConfig.get(cfg)!.tasks.size
    if (rank(config) < rank(cur) || (rank(config) === rank(cur) && size(config) > size(cur))) barOf.set(c.model, config)
  }

  const configs: ConfigSummary[] = []
  for (const [config, c] of byConfig) {
    const perTask = new Map<string, TaskAgg>()
    for (const [taskId, rs] of c.tasks) perTask.set(taskId, directAgg(rs))
    configs.push({
      config,
      model: c.model,
      harness: c.harness,
      tier: c.tier,
      kind: 'direct',
      isBar: barOf.get(c.model) === config,
      slices: slicesOf(perTask, taskInfo, config)
    })

    const pool: Pool | null = c.tier === 'big' ? null : c.harness === 'single-low' ? 'low' : c.harness === 'single-high' ? 'high' : null
    if (!pool) continue
    const vote = new Map<number, Map<string, TaskAgg>>()
    const oracle = new Map<number, Map<string, TaskAgg>>()
    for (const [taskId, rs] of c.tasks) {
      // stable order so the Monte Carlo draw does not depend on arrival order
      const sorted = [...rs].sort((a, b) => a.trial - b.trial)
      const d = derivePool(sorted, `${config}|${taskId}`)
      for (const [k, a] of d.vote) {
        if (!vote.has(k)) vote.set(k, new Map())
        vote.get(k)!.set(taskId, a)
      }
      for (const [k, a] of d.oracle) {
        if (!oracle.has(k)) oracle.set(k, new Map())
        oracle.get(k)!.set(taskId, a)
      }
    }
    for (const [kind, src] of [['vote', vote], ['oracle', oracle]] as const) {
      for (const k of VOTE_KS) {
        const pt = src.get(k)
        if (!pt || !pt.size) continue
        const harness = `${kind}-k${k}@${pool}`
        const cfg = `${c.model}|${harness}`
        configs.push({
          config: cfg,
          model: c.model,
          harness,
          tier: c.tier,
          kind,
          k,
          pool,
          isBar: false,
          slices: slicesOf(pt, taskInfo, cfg)
        })
      }
    }
  }

  const families = familiesOf(tasks.map(t => t.family))
  const levels = [...new Set(tasks.map(t => t.level as number))].sort((a, b) => a - b)
  return {
    generatedAt: Date.now(),
    nTasks: tasks.length,
    nRuns: runs.length,
    families,
    levels,
    configs,
    breakEven: breakEven(configs, families)
  }
}

/** Canonical family order first, then anything new in the data. */
export function familiesOf(present: string[]): string[] {
  const set = new Set(present)
  return [...(FAMILIES as string[]).filter(f => set.has(f)), ...[...set].filter(f => !(FAMILIES as string[]).includes(f)).sort()]
}

export function breakEven(configs: ConfigSummary[], families: string[] = FAMILIES): BreakEven[] {
  const out: BreakEven[] = []
  const bars = configs.filter(c => c.isBar)
  // Oracle is a ceiling, not something you can run, so it is never a candidate.
  const cands = configs.filter(c => c.tier !== 'big' && c.kind !== 'oracle')
  const slices = ['all', ...families.map(f => sliceKey(f))]
  for (const bar of bars) {
    for (const slice of slices) {
      const b = bar.slices[slice]
      if (!b) continue
      const eligible = cands
        .map(c => ({ c, s: c.slices[slice] }))
        .filter((x): x is { c: ConfigSummary, s: Stat } => !!x.s && x.s.nTasks >= MIN_COVERAGE * b.nTasks)
      const pick = (threshold: number): BreakEvenMatch | null => {
        let best: { c: ConfigSummary, s: Stat } | null = null
        for (const x of eligible) {
          if (x.s.acc + 1e-9 < threshold) continue
          if (!best || x.s.cost < best.s.cost) best = x
        }
        if (!best) return null
        return {
          config: best.c.config,
          acc: best.s.acc,
          cost: best.s.cost,
          wallMs: best.s.wallMs,
          costRatio: b.cost > 0 ? best.s.cost / b.cost : NaN,
          wallRatio: b.wallMs > 0 ? best.s.wallMs / b.wallMs : NaN
        }
      }
      out.push({
        bar: bar.config,
        barModel: bar.model,
        slice,
        barAcc: b.acc,
        barCost: b.cost,
        barWallMs: b.wallMs,
        barTasks: b.nTasks,
        candidates: eligible.length,
        exact: pick(b.acc),
        soft: pick(b.acc - SOFT_MARGIN)
      })
    }
  }
  return out
}
