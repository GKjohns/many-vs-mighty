// Experiment runner CLI. See bench/SPEC.md.
//   npx tsx bench/run.ts --phase main --cap 55            run / resume the main matrix
//   npx tsx bench/run.ts --phase main --dry               print the matrix + projected cost, write idle status
//   npx tsx bench/run.ts --phase calibrate --models a,b --harness single-low --samples 3 --levels 1-6 [--families x,y] [--inst 3] --cap 8
//   npx tsx bench/run.ts --set gen --phase main --cap 39.5  model generations (bench/generations.ts) on the same 60 tasks
//   npx tsx bench/run.ts --set gen --phase calibrate --models a,b --harness single-low,single-high --tasks id1,id2,id3
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import pLimit from 'p-limit'
import type { CallRow, Family, Reasoning, RunRow, Status, StatusCell, Task } from '../shared/types'
import { MODELS, MODEL_BY_ID, DECISION_SHORT } from './models'
import { Ledger, StopError, isTerminal } from './llm'
import { appendRun, harnessCalls, runHarness, HYBRID_JUDGE } from './harnesses'
import { FAMILIES, GENERATORS, makeTask } from './tasks/index'
import { mainMatrix, SPEC, TRIMMED, STRETCH_PLAN, type ConfigPlan } from './matrix'
import { GENERATIONS, GEN_BY_ID, genMatrix } from './generations'

process.loadEnvFile('.env')

const argv = process.argv.slice(2)
const flag = (n: string) => argv.includes(`--${n}`)
const opt = (n: string, d?: string) => {
  const i = argv.indexOf(`--${n}`)
  return i >= 0 ? argv[i + 1] : d
}
const phase = opt('phase', 'main') as 'main' | 'calibrate'
// --set stretch: the level-4 task set. Separate data dir, separate gateway key, 64k output cap, hard budget caps.
const STRETCH = opt('set') === 'stretch'
if (STRETCH) {
  if (!process.env.AI_GATEWAY_API_KEY_STRETCH) throw new Error('AI_GATEWAY_API_KEY_STRETCH missing in .env')
  process.env.AI_GATEWAY_API_KEY = process.env.AI_GATEWAY_API_KEY_STRETCH
}
// --set gen: older generations of the same product lines on the core tasks (data/tasks.json). Own key, own data
// dir (data/gen), single-low / single-high only, $39.50 for calibration and main run together.
const GEN = opt('set') === 'gen'
if (GEN) {
  if (!process.env.AI_GATEWAY_API_KEY_GEN) throw new Error('AI_GATEWAY_API_KEY_GEN missing in .env')
  process.env.AI_GATEWAY_API_KEY = process.env.AI_GATEWAY_API_KEY_GEN
}
const BASE = STRETCH ? 'data/stretch' : GEN ? 'data/gen' : 'data'
const DIR = phase === 'calibrate' ? BASE + '/.calibration' : BASE
const CAL_DIR = BASE + '/.calibration'
const TASKS_FILE = GEN ? 'data/tasks.json' : join(BASE, 'tasks.json')
const only = opt('only')
const planName = opt('plan', 'trimmed')! // 'trimmed' (default, fits the budget) or 'spec' (the matrix as briefed)
const conc = { big: Number(opt('conc-big', '8')), mid: Number(opt('conc-mid', '8')), small: Number(opt('conc-small', '12')) }

const readJsonl = <T>(f: string): T[] => existsSync(f)
  ? readFileSync(f, 'utf8').split('\n').filter(l => l.trim()).flatMap((l) => {
      try {
        return [JSON.parse(l) as T]
      } catch {
        return []
      }
    })
  : []

// the gen main run and its calibration share one key: what calibration spent comes off the main run's cap
const genCalSpend = GEN && phase === 'main' ? readJsonl<CallRow>(join(CAL_DIR, 'calls.jsonl')).reduce((s, c) => s + (c.costUsd || 0), 0) : 0
const HARD_CAP = STRETCH ? (phase === 'calibrate' ? 6 : 17) : GEN ? (phase === 'calibrate' ? 4 : 39.5 - genCalSpend) : Infinity
const capUsd = Math.min(HARD_CAP, Number(opt('cap', STRETCH || GEN ? '1e9' : phase === 'calibrate' ? '8' : '55')) - genCalSpend)
if (GEN && !flag('dry')) {
  // data/gen/run.log: the gen set keeps its own log next to its data
  mkdirSync(BASE, { recursive: true })
  const log = console.log
  console.log = (...a: unknown[]) => {
    log(...a)
    appendFileSync(join(BASE, 'run.log'), a.join(' ') + '\n')
  }
}

interface Job { config: string, model: string, harness: string, task: Task, trial: number, late?: boolean }

// ---------- plans ----------
function interleaved(tasks: Task[]): Task[] {
  // instance first, then level, then family: the first 15 jobs of a config touch every family x level
  const inst = (t: Task) => Number(t.id.split('-').pop())
  return tasks.slice().sort((a, b) => inst(a) - inst(b) || a.level - b.level || FAMILIES.indexOf(a.family) - FAMILIES.indexOf(b.family))
}

function jobsFor(configs: ConfigPlan[], tasks: Task[]): Job[] {
  const order = interleaved(tasks)
  // per model: round-robin over its configs so that cheap pools and long harnesses advance together
  const byModel = new Map<string, Job[][]>()
  for (const c of configs) {
    const list: Job[] = []
    for (let trial = 0; trial < c.trials; trial++) for (const task of c.half ? order.filter(t => Number(t.id.split('-').pop()) <= 2) : order) list.push({ config: `${c.model}|${c.harness}`, model: c.model, harness: c.harness, task, trial, late: c.late })
    if (!byModel.has(c.model)) byModel.set(c.model, [])
    byModel.get(c.model)!.push(list)
  }
  const out: Job[] = []
  for (const lists of byModel.values()) {
    const maxLen = Math.max(...lists.map(l => l.length))
    for (let i = 0; i < maxLen; i++) for (const l of lists) if (l[i]) out.push(l[i]!)
  }
  return out
}

function calibrationPlan(): { configs: ConfigPlan[], tasks: Task[] } {
  const pool = GEN ? GENERATIONS : MODELS
  const models = (opt('models') ?? '').split(',').filter(Boolean).map((s) => {
    const m = pool.find(x => x.id === s) ?? pool.find(x => x.id.endsWith('/' + s)) ?? pool.find(x => x.id.includes(s))
    if (!m) throw new Error(`unknown model ${s}`)
    return m.id
  })
  const harnesses = (opt('harness', 'single-low')!).split(',')
  const samples = Number(opt('samples', '1'))
  if (GEN) {
    // gen calibration runs on a few of the frozen core tasks themselves (--tasks), so its rows compare one to one
    // with the rows the current models already have in data/
    const ids = (opt('tasks') ?? '').split(',').filter(Boolean)
    const frozen: Task[] = JSON.parse(readFileSync(TASKS_FILE, 'utf8'))
    const tasks = ids.map((id) => {
      const t = frozen.find(x => x.id === id)
      if (!t) throw new Error(`unknown task ${id}`)
      return t
    })
    return { configs: models.flatMap(model => harnesses.map(harness => ({ model, harness, trials: samples }))), tasks }
  }
  const [lo, hi] = (opt('levels', '1-6')!).split('-').map(Number) as [number, number]
  const fams = (opt('families') ?? FAMILIES.join(',')).split(',') as Family[]
  const nInst = Number(opt('inst', '3'))
  // a merged task file sits next to the calibration rows; a task already in it is reused verbatim, so a
  // later generator change can never put two different prompts under one id
  const tf = join(DIR, 'tasks.json')
  const known: Task[] = existsSync(tf) ? JSON.parse(readFileSync(tf, 'utf8')) : []
  const byId = new Map(known.map(t => [t.id, t]))
  const tasks: Task[] = []
  // --pick "logic:2,3,5;trace:3,4,6" selects explicit ladder levels per family (overrides --levels/--families)
  const pick = new Map((opt('pick') ?? '').split(';').filter(Boolean).map((p) => {
    const [f, l] = p.split(':')
    return [f as Family, l!.split(',').map(Number)]
  }))
  for (const f of pick.size ? [...pick.keys()] : fams) {
    for (let lv = pick.size ? 1 : lo; lv <= (pick.size ? GENERATORS[f].ladder : (hi ?? lo)); lv++) {
      if (lv > GENERATORS[f].ladder || (pick.size && !pick.get(f)!.includes(lv))) continue
      for (let i = 0; i < nInst; i++) {
        const id = `${f}-K${lv}-${String(i).padStart(2, '0')}`
        tasks.push(byId.get(id) ?? makeTask(f, lv, 100 + i, 'calib', id, lv as 1))
      }
    }
  }
  const configs = models.flatMap(model => harnesses.map(harness => ({ model, harness, trials: samples })))
  mkdirSync(DIR, { recursive: true })
  writeFileSync(tf, JSON.stringify([...known, ...tasks.filter(t => !byId.has(t.id))], null, 1))
  return { configs, tasks }
}

// ---------- cost projection from calibration rows ----------
interface Stat { n: number, cost: number, lat: number, inp: number, out: number }
function buildEstimator() {
  const calTasks = new Map<string, Task>((existsSync(join(CAL_DIR, 'tasks.json')) ? JSON.parse(readFileSync(join(CAL_DIR, 'tasks.json'), 'utf8')) as Task[] : []).map(t => [t.id, t]))
  const stats = new Map<string, Stat>()
  const k = (m: string, r: string, f: string, l: unknown) => `${m}|${r}|${f}|${l}`
  for (const c of readJsonl<CallRow>(join(CAL_DIR, 'calls.jsonl'))) {
    const t = calTasks.get(c.taskId)
    if (!c.ok || !t || c.role !== 'solve' || !c.harness.startsWith('single-')) continue
    const key = k(c.model, c.reasoning, t.family, t.meta?.ladder)
    const s = stats.get(key) ?? { n: 0, cost: 0, lat: 0, inp: 0, out: 0 }
    s.n++
    s.cost += c.costUsd
    s.lat += c.latencyMs
    s.inp += c.inputTokens
    s.out += c.outputTokens
    stats.set(key, s)
  }
  const price = (m: string, s: Stat) => (s.inp * MODEL_BY_ID[m]!.inPerM + s.out * MODEL_BY_ID[m]!.outPerM) / 1e6 / s.n
  const REASON_FACTOR: Record<Reasoning, number> = { low: 1, medium: 1.7, high: 2.8 }
  function est(model: string, reasoning: Reasoning, family: string, ladder: unknown): { cost: number, lat: number, src: string } {
    const d = stats.get(k(model, reasoning, family, ladder))
    if (d) return { cost: d.cost / d.n, lat: d.lat / d.n, src: 'measured' }
    // same model, other reasoning level on this cell
    for (const r2 of ['high', 'medium', 'low'] as Reasoning[]) {
      const s = stats.get(k(model, r2, family, ladder))
      if (s) return { cost: (s.cost / s.n) * REASON_FACTOR[reasoning] / REASON_FACTOR[r2], lat: (s.lat / s.n) * REASON_FACTOR[reasoning] / REASON_FACTOR[r2], src: 'scaled-reasoning' }
    }
    // proxy model on this cell, corrected by the target/proxy ratio where both were measured
    const me = MODEL_BY_ID[model]!
    const proxies = MODELS.filter(p => p.id !== model && p.kind !== 'decision').sort((a, b) => Number(b.tier === me.tier) - Number(a.tier === me.tier) || Number(b.vendor === me.vendor) - Number(a.vendor === me.vendor))
    for (const r2 of [reasoning, 'high', 'medium', 'low'] as Reasoning[]) {
      for (const p of proxies) {
        const s = stats.get(k(p.id, r2, family, ladder))
        if (!s) continue
        let num = 0, den = 0, ln = 0, ld = 0
        for (const [key, ts] of stats) {
          const [m, r, f, l] = key.split('|')
          if (m !== model) continue
          const ps = stats.get(k(p.id, r2, f!, l))
          if (!ps) continue
          const adj = REASON_FACTOR[r as Reasoning] / REASON_FACTOR[r2]
          num += ts.cost / ts.n
          den += price(model, ps) * adj
          ln += ts.lat / ts.n
          ld += (ps.lat / ps.n) * adj
        }
        const ratio = den > 0 ? num / den : 1, lr = ld > 0 ? ln / ld : 1
        const adj = REASON_FACTOR[reasoning] / REASON_FACTOR[r2]
        return { cost: price(model, s) * adj * ratio, lat: (s.lat / s.n) * adj * lr, src: `proxy:${p.label}` }
      }
    }
    return { cost: (3000 * me.inPerM + 5000 * REASON_FACTOR[reasoning] * me.outPerM) / 1e6, lat: 30000, src: 'guess' }
  }
  return est
}

// gen set: a model's mean cost on the calibration tasks, times (60-task mean / mean on those same tasks) of the
// newest model of its lineage, which data/runs.jsonl already has on all 60. No reference rows: the plain mean.
function genEstimator() {
  const cal = readJsonl<CallRow>(join(CAL_DIR, 'calls.jsonl')).filter(c => c.ok || isTerminal(c))
  const core = readJsonl<RunRow>('data/runs.jsonl')
  const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / (xs.length || 1)
  return (model: string, arm: string): { cost: number, secs: number } => {
    const def = GEN_BY_ID[model]!
    const harness = arm === 'single-default' ? 'single-low' : arm // calibrated with the (ignored) parameter set to low
    const mine = cal.filter(c => c.model === model && c.harness === harness)
    if (!mine.length) return { cost: (2000 * def.inPerM + 8000 * def.outPerM) / 1e6, secs: 60 }
    const ids = new Set(mine.map(c => c.taskId))
    const cur = GENERATIONS.find(g => g.current && g.lineage === def.lineage)!.id
    let ref = core.filter(r => r.model === cur && r.harness === harness)
    if (!ref.length) ref = core.filter(r => r.model === cur && r.harness.startsWith('single-'))
    if (def.half) ref = ref.filter(r => Number(r.taskId.split('-').pop()) <= 2)
    const on = ref.filter(r => ids.has(r.taskId))
    const k = on.length ? { cost: mean(ref.map(r => r.costUsd)) / mean(on.map(r => r.costUsd)), secs: mean(ref.map(r => r.wallMs)) / mean(on.map(r => r.wallMs)) } : { cost: 1, secs: 1 }
    return { cost: mean(mine.map(c => c.costUsd)) * k.cost, secs: mean(mine.map(c => c.latencyMs)) / 1000 * k.secs }
  }
}

function projectRun(est: ReturnType<typeof buildEstimator>, j: Job): { cost: number, calls: number, secs: number } {
  const lad = j.task.meta?.ladder, f = j.task.family
  const h = j.harness
  // no calibration basis for Carbon at low (only two 'high' calls finished): assume a flat $0.06 and 60 s per call
  if (j.model === 'google/gemini-4-carbon' && h === 'single-low') return { cost: 0.06, calls: 1, secs: 60 }
  if (h.startsWith('single-')) {
    const e = est(j.model, h.slice(7) as Reasoning, f, lad)
    return { cost: e.cost, calls: 1, secs: e.lat / 1000 }
  }
  const low = est(j.model, 'low', f, lad)
  if (h.startsWith('decide-5@')) {
    const dm = MODEL_BY_ID[Object.keys(DECISION_SHORT).find(id => DECISION_SHORT[id] === h.slice(9))!]!
    return { cost: 9000 * dm.inPerM / 1e6, calls: 1, secs: 2 }
  }
  const n = harnessCalls(h).typical
  // follow-up calls re-read earlier responses, so they cost more input than a bare solve
  let cost = low.cost * n * 1.3
  if (h === 'hybrid-judge') cost = low.cost * 5 + est(HYBRID_JUDGE[j.model]!, 'low', f, lad).cost * 1.5
  return { cost, calls: n, secs: low.lat / 1000 * n }
}

// ---------- main ----------
async function main() {
  let configs: ConfigPlan[], tasks: Task[]
  if (phase === 'calibrate') ({ configs, tasks } = calibrationPlan())
  else {
    if (!existsSync(TASKS_FILE)) throw new Error(TASKS_FILE + ' missing: run npx tsx bench/freeze.ts')
    tasks = JSON.parse(readFileSync(TASKS_FILE, 'utf8'))
    configs = GEN ? genMatrix() : mainMatrix(STRETCH ? STRETCH_PLAN : planName === 'spec' ? SPEC : TRIMMED)
  }
  if (only) configs = configs.filter(c => `${c.model}|${c.harness}`.includes(only))
  const jobs = jobsFor(configs, tasks)
  const runsFile = join(DIR, 'runs.jsonl')
  const doneRuns = new Map<string, RunRow>(readJsonl<RunRow>(runsFile).map(r => [r.id, r]))
  const ledger = new Ledger({ dir: DIR, capUsd, conc, ...(STRETCH ? { maxOutputTokens: 64000, timeoutMs: 900_000, longCalls: true } : {}) })
  const est = buildEstimator()
  const genEst = genEstimator()

  const cells = new Map<string, StatusCell>()
  for (const c of configs) cells.set(`${c.model}|${c.harness}`, { config: `${c.model}|${c.harness}`, model: c.model, harness: c.harness, planned: jobs.filter(j => j.config === `${c.model}|${c.harness}`).length, done: 0, correct: 0, costUsd: 0 })
  const jobIds = new Set(jobs.map(j => `${j.task.id}|${j.config}|${j.trial}`))
  for (const r of doneRuns.values()) {
    const c = cells.get(r.config)
    if (c && jobIds.has(r.id)) {
      c.done++
      c.correct += r.correct ? 1 : 0
      c.costUsd += r.costUsd
    }
  }
  const todo = jobs.filter(j => !doneRuns.has(`${j.task.id}|${j.config}|${j.trial}`))
  const proj = new Map<string, { cost: number, calls: number, secs: number, runs: number }>()
  let plannedCalls = 0
  for (const j of jobs) {
    const p = GEN ? { ...genEst(j.model, j.harness), calls: 1 } : projectRun(est, j)
    const a = proj.get(j.config) ?? { cost: 0, calls: 0, secs: 0, runs: 0 }
    a.cost += p.cost
    a.calls += p.calls
    a.secs += p.secs
    a.runs++
    proj.set(j.config, a)
    plannedCalls += p.calls
  }

  const startedAt = Date.now()
  let statusPhase: Status['phase'] = flag('dry') ? 'idle' : phase === 'calibrate' ? 'calibrating' : 'running'
  let runErrors = 0
  let note: string | undefined
  const writeStatus = () => {
    const s: Status = {
      phase: statusPhase, startedAt, updatedAt: Date.now(), plannedCalls: Math.round(plannedCalls),
      doneCalls: ledger.calls.size, inFlight: ledger.inFlight, errors: ledger.errors + runErrors,
      spendUsd: ledger.spend, capUsd, cells: [...cells.values()], note
    }
    const f = join(DIR, 'status.json')
    writeFileSync(f + '.tmp', JSON.stringify(s, null, 1))
    renameSync(f + '.tmp', f)
  }

  if (flag('dry')) {
    const tierOf = (cfg: string) => {
      const m = MODEL_BY_ID[cfg.split('|')[0]!]!
      return `${m.tier}${m.open ? '-open' : ''}`
    }
    const rows = [...proj.entries()].map(([config, p]) => ({ 'tier': tierOf(config), config, 'runs': p.runs, 'calls': Math.round(p.calls), 'est $': p.cost.toFixed(2), 'serial min': (p.secs / 60).toFixed(0) }))
    console.table(rows)
    const byTier = new Map<string, number>(), byModel = new Map<string, { cost: number, secs: number }>()
    for (const [config, p] of proj) {
      byTier.set(tierOf(config), (byTier.get(tierOf(config)) ?? 0) + p.cost)
      const m = config.split('|')[0]!
      const a = byModel.get(m) ?? { cost: 0, secs: 0 }
      a.cost += p.cost
      a.secs += p.secs
      byModel.set(m, a)
    }
    console.table([...byModel.entries()].map(([model, a]) => ({ model, 'est $': a.cost.toFixed(2), 'est wall min': (a.secs / 60 / conc[MODEL_BY_ID[model]!.tier]).toFixed(0) })))
    console.table([...byTier.entries()].map(([tier, cost]) => ({ tier, 'est $': cost.toFixed(2) })))
    const total = [...proj.values()].reduce((s, p) => s + p.cost, 0)
    console.log(`tasks ${tasks.length}  configs ${configs.length}  runs ${jobs.length} (${todo.length} to do)  calls ~${Math.round(plannedCalls)}  projected $${total.toFixed(2)}  spent so far in ${DIR}: $${ledger.spend.toFixed(2)}  cap $${capUsd}`)
    note = `planned: ${jobs.length} runs, ~${Math.round(plannedCalls)} calls, projected $${total.toFixed(2)}`
    if (!only && planName !== 'spec') writeStatus()
    return
  }

  if (phase === 'main') console.log('plan: ' + (GEN ? 'gen' : planName) + '  cap $' + capUsd + '  runs to do ' + todo.length + '/' + jobs.length)
  const timer = setInterval(writeStatus, 2000)
  let sigints = 0
  process.on('SIGINT', () => {
    if (++sigints > 1) {
      statusPhase = 'paused'
      writeStatus()
      process.exit(130)
    }
    console.log('\nSIGINT: no new calls; waiting for calls in flight (Ctrl-C again to exit now)')
    ledger.stop ??= 'sigint'
  })

  // job concurrency per primary model = call concurrency of its tier
  const jobLimits = new Map<string, ReturnType<typeof pLimit>>()
  const jl = (m: string) => {
    if (!jobLimits.has(m)) jobLimits.set(m, pLimit(conc[MODEL_BY_ID[m]!.tier]))
    return jobLimits.get(m)!
  }
  let finished = 0
  const lastLog = { t: 0 }
  // `late` configs wait until every other run has finished (they are the ones a budget stop should cut)
  const runJobs = (list: Job[]) => Promise.all(list.map(j => jl(j.model)(async () => {
    if (ledger.stop) return
    try {
      const row = await runHarness(ledger, j.task, j.model, j.harness, j.trial)
      appendRun(runsFile, row)
      const c = cells.get(j.config)!
      c.done++
      c.correct += row.correct ? 1 : 0
      c.costUsd += row.costUsd
    } catch (e) {
      if (e instanceof StopError) return
      runErrors++
      if (runErrors <= 30) console.log(`run failed ${j.task.id}|${j.config}|${j.trial}: ${(e as Error).message.slice(0, 200)}`)
    }
    finished++
    if (Date.now() - lastLog.t > 15000) {
      lastLog.t = Date.now()
      console.log(`[${new Date().toISOString().slice(11, 19)}] runs ${finished}/${todo.length}  spend $${ledger.spend.toFixed(3)}  in flight ${ledger.inFlight}  errors ${ledger.errors}`)
    }
  })))
  await runJobs(todo.filter(j => !j.late))
  await runJobs(todo.filter(j => j.late))
  clearInterval(timer)
  const left = jobs.length - [...cells.values()].reduce((s, c) => s + c.done, 0)
  statusPhase = ledger.stop === 'budget' ? 'stopped-budget' : ledger.stop === 'sigint' ? 'paused' : left > 0 ? 'error' : 'done'
  if (left > 0) note = `${left} runs unfinished; rerun the same command to resume`
  writeStatus()
  console.log(`${statusPhase}: runs done ${jobs.length - left}/${jobs.length}, new calls ${ledger.doneCalls}, errors ${ledger.errors}, spend $${ledger.spend.toFixed(3)} (cap $${capUsd})`)
  process.exit(0)
}

main().catch((e) => {
  console.error(String(e?.stack ?? e).replace(/vck_\w+/g, '[key]'))
  process.exit(1)
})
