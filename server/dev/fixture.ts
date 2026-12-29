// Throwaway synthetic dataset for checking the site without spending money.
//   npx tsx server/dev/fixture.ts [outDir=data-fixture] [fraction=1]
// NOT real results. Never point this at data/.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { CallRole, CallRow, Family, ModelDef, RunRow, Status, StatusCell, Task } from '../../shared/types'
import { MODELS as BENCH_MODELS } from '../../bench/models'
import { mulberry32 } from '../../shared/aggregate'

// The fixture carries its own model table (written to models.json) so it can exercise open-weights and
// decision models even before bench/models.ts lists them.
const EXTRA: ModelDef[] = [
  { id: 'deepseek/deepseek-v4-pro', label: 'DeepSeek V4 Pro', vendor: 'deepseek', open: true, tier: 'mid', inPerM: 1.32, outPerM: 3.96 },
  { id: 'zai/glm-5.3', label: 'GLM 5.3', vendor: 'zai', open: true, tier: 'mid', inPerM: 1.4, outPerM: 4.4 },
  { id: 'deepseek/deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash', vendor: 'deepseek', open: true, tier: 'small', inPerM: 0.3, outPerM: 1.2 },
  { id: 'openai/gpt-oss-120b', label: 'gpt-oss 120b', vendor: 'openai', open: true, tier: 'small', inPerM: 0.1, outPerM: 0.5 },
  { id: 'alibaba/qwen4-35b-a3b', label: 'Qwen4 35b', vendor: 'alibaba', open: true, tier: 'small', inPerM: 0.06, outPerM: 0.36 },
  { id: 'typesafe-ai/jev-1.16.0', label: 'Jev 1.16', vendor: 'typesafe-ai', kind: 'decision', tier: 'small', inPerM: 0.021, outPerM: 0 },
  { id: 'openai/gpt-6-luna-decisions', label: 'Luna Decisions', vendor: 'openai', kind: 'decision', tier: 'small', inPerM: 0.1, outPerM: 0 },
  { id: 'google/gemini-decision-2', label: 'Gemini Decision 2', vendor: 'google', kind: 'decision', tier: 'small', inPerM: 0.1, outPerM: 0 }
]
const ALL: ModelDef[] = [...BENCH_MODELS, ...EXTRA.filter(e => !BENCH_MODELS.some(b => b.id === e.id))]
const MODELS = ALL.filter(m => m.kind !== 'decision')
const DECIDERS: [string, string, number][] = [['jev', 'typesafe-ai/jev-1.16.0', 0.25], ['luna-decisions', 'openai/gpt-6-luna-decisions', 0.1], ['gemini-decision', 'google/gemini-decision-2', 0.18]]

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const outArg = process.argv[2] || 'data-fixture'
const out = isAbsolute(outArg) ? outArg : resolve(root, outArg)
const fraction = Number(process.argv[3] || 1)
if (/(^|\/)data\/?$/.test(out)) throw new Error('refusing to write the fixture into data/')
mkdirSync(out, { recursive: true })

const rnd = mulberry32(42)
const pick = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)]!
const families: Family[] = ['logic', 'induce', 'trace', 'optimize', 'multihop']

const tasks: Task[] = []
const hardness = new Map<string, number>()
for (const family of families) {
  for (const level of [1, 2, 3] as const) {
    for (let i = 1; i <= 4; i++) {
      const id = `${family}-L${level}-${String(i).padStart(2, '0')}`
      tasks.push({ id, family, level, seed: Math.floor(rnd() * 1e6), prompt: `[fixture] ${family} puzzle at level ${level}, instance ${i}.\n\nFinish with a last line "ANSWER: <canonical>".`, answer: String(100 + Math.floor(rnd() * 900)), meta: { size: level * 3 } })
      hardness.set(id, (level - 1) * 0.9 + (rnd() - 0.5) * 0.8)
    }
  }
}

const skill: Record<string, number> = {
  'anthropic/claude-fable-5.2': 3.2,
  'openai/gpt-6.3-astra': 3.0,
  'google/gemini-4-carbon': 2.6,
  'anthropic/claude-opus-5.6': 2.4,
  'anthropic/claude-sonnet-5.6': 1.6,
  'openai/gpt-6.2-sol': 1.4,
  'anthropic/claude-haiku-5.5': 0.3,
  'openai/gpt-6-luna': 0.1,
  'google/gemini-3.8-flash': 0.6,
  'deepseek/deepseek-v4-pro': 1.3,
  'zai/glm-5.3': 1.1,
  'deepseek/deepseek-v4.1-flash': 0.4,
  'openai/gpt-oss-120b': 0.2,
  'alibaba/qwen4-35b-a3b': -0.1
}
// how much a selection step helps per family (verify-easy vs verify-hard)
const verifyGain: Record<Family, number> = { logic: 1.2, induce: 1.0, trace: 0.1, optimize: 0.3, multihop: 0.6 }
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x))

const calls: CallRow[] = []
const runs: RunRow[] = []
let ts = Date.now() - 40 * 60_000

function call(task: Task, model: string, harness: string, trial: number, step: string, role: CallRole, reasoning: 'low' | 'high', p: number | null): CallRow {
  const m = ALL.find(x => x.id === model)!
  const inputTokens = Math.round(600 + task.level * 500 + rnd() * 300 + (role === 'aggregate' || role === 'judge' || role === 'decide' ? 3000 : 0))
  const reasoningTokens = m.kind === 'decision' ? 0 : Math.round((reasoning === 'high' ? 4000 : 600) * (0.5 + rnd()) * (m.tier === 'big' ? 1.6 : 1))
  const outputTokens = m.kind === 'decision' ? 0 : reasoningTokens + Math.round(200 + rnd() * 400)
  let answer: string | null = null
  let correct: boolean | null = null
  if (p != null) {
    const u = rnd()
    if (u < 0.03) {
      answer = null
      correct = false
    } else if (rnd() < p) {
      answer = task.answer
      correct = true
    } else {
      // one dominant distractor so a majority can lock onto the wrong answer
      answer = rnd() < 0.55 ? String(Number(task.answer) + 1) : String(Number(task.answer) + 2 + Math.floor(rnd() * 5))
      correct = false
    }
  }
  ts += Math.round(rnd() * 400)
  const row: CallRow = {
    key: `${task.id}|${model}|${harness}|${trial}|${step}`,
    ts,
    taskId: task.id,
    model,
    harness,
    trial,
    step,
    role,
    reasoning,
    inputTokens,
    outputTokens,
    reasoningTokens,
    costUsd: (inputTokens * m.inPerM + outputTokens * m.outPerM) / 1e6,
    latencyMs: Math.round(1500 + outputTokens * (m.tier === 'small' ? 6 : m.tier === 'mid' ? 10 : 14) * (0.7 + rnd() * 0.6)),
    ok: true,
    answer,
    correct,
    text: `[fixture transcript] ${role} step ${step}.\nSome reasoning here...\n${answer != null ? `ANSWER: ${answer}` : '(no answer line)'}`
  }
  calls.push(row)
  return row
}

function run(task: Task, model: string, harness: string, trial: number, cs: CallRow[], final: { answer: string | null, correct: boolean | null }, wallMs: number) {
  const m = MODELS.find(x => x.id === model)!
  runs.push({
    id: `${task.id}|${model}|${harness}|${trial}`,
    config: `${model}|${harness}`,
    ts,
    taskId: task.id,
    family: task.family,
    level: task.level,
    model,
    tier: m.tier,
    harness,
    trial,
    answer: final.answer,
    correct: !!final.correct,
    nCalls: cs.length,
    inputTokens: cs.reduce((s, c) => s + c.inputTokens, 0),
    outputTokens: cs.reduce((s, c) => s + c.outputTokens, 0),
    costUsd: cs.reduce((s, c) => s + c.costUsd, 0),
    wallMs,
    sumLatencyMs: cs.reduce((s, c) => s + c.latencyMs, 0),
    callKeys: cs.map(c => c.key)
  })
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const planned = new Map<string, StatusCell>()
const plan = (model: string, harness: string, n: number) => planned.set(`${model}|${harness}`, { config: `${model}|${harness}`, model, harness, planned: n, done: 0, correct: 0, costUsd: 0 })

for (const m of MODELS) {
  if (m.tier === 'big') {
    plan(m.id, 'single-high', 60)
    continue
  }
  plan(m.id, 'single-low', 60 * (m.tier === 'small' ? 25 : 9))
  plan(m.id, 'single-high', 60 * 5)
  for (const h of ['refine-3', 'verify-5', 'moa-5', 'judge-5', ...DECIDERS.map(d => `decide-5@${d[0]}`)]) plan(m.id, h, 60)
}
plan('anthropic/claude-haiku-5.5', 'hybrid-judge', 60)
plan('openai/gpt-6-luna', 'hybrid-judge', 60)

for (const task of tasks) {
  if (rnd() > fraction) continue
  const h = hardness.get(task.id)!
  for (const m of MODELS) {
    const pLow = sigmoid(skill[m.id]! - h * 1.6 - 0.4)
    const pHigh = sigmoid(skill[m.id]! - h * 1.6 + 0.3)
    if (m.tier === 'big') {
      const c = call(task, m.id, 'single-high', 0, 'solve', 'solve', 'high', pHigh)
      run(task, m.id, 'single-high', 0, [c], c, c.latencyMs)
      continue
    }
    const nLow = m.tier === 'small' ? 25 : 9
    for (let t = 0; t < nLow; t++) {
      const c = call(task, m.id, 'single-low', t, 'solve', 'solve', 'low', pLow)
      run(task, m.id, 'single-low', t, [c], c, c.latencyMs)
    }
    for (let t = 0; t < 5; t++) {
      const c = call(task, m.id, 'single-high', t, 'solve', 'solve', 'high', pHigh)
      run(task, m.id, 'single-high', t, [c], c, c.latencyMs)
    }
    const g = verifyGain[task.family]
    { // refine-3
      const cs = [call(task, m.id, 'refine-3', 0, 'draft', 'solve', 'low', pLow)]
      let last = cs[0]!
      for (let r = 1; r <= 3; r++) {
        cs.push(call(task, m.id, 'refine-3', 0, `critique-${r}`, 'critique', 'low', null))
        last = call(task, m.id, 'refine-3', 0, `revise-${r}`, 'revise', 'low', sigmoid(skill[m.id]! - h * 1.6 - 0.4 + 0.15 * r * g))
        cs.push(last)
      }
      run(task, m.id, 'refine-3', 0, cs, last, sum(cs.map(c => c.latencyMs)))
    }
    { // verify-5
      const cs: CallRow[] = []
      let last: CallRow | null = null
      for (let a = 1; a <= 5; a++) {
        last = call(task, m.id, 'verify-5', 0, `solve-${a}`, 'solve', 'low', pLow)
        cs.push(last)
        cs.push(call(task, m.id, 'verify-5', 0, `verify-${a}`, 'verify', 'low', null))
        const accept = last.correct ? rnd() < 0.9 : rnd() < 1 - 0.75 * g / 1.2
        if (accept) break
      }
      run(task, m.id, 'verify-5', 0, cs, last!, sum(cs.map(c => c.latencyMs)))
    }
    for (const hn of ['moa-5', 'judge-5', 'hybrid-judge']) {
      if (hn === 'hybrid-judge' && !['anthropic/claude-haiku-5.5', 'openai/gpt-6-luna'].includes(m.id)) continue
      const ps = [1, 2, 3, 4, 5].map(i => call(task, m.id, hn, 0, `p${i}`, 'solve', 'low', pLow))
      const anyRight = ps.some(p => p.correct)
      const judgeModel = hn === 'hybrid-judge' ? (m.id.includes('haiku') ? 'anthropic/claude-sonnet-5.6' : 'openai/gpt-6.2-sol') : m.id
      const pickRight = anyRight ? Math.min(0.97, 0.35 + 0.4 * g + (hn === 'hybrid-judge' ? 0.15 : 0)) : (hn === 'moa-5' ? 0.08 : 0)
      const role: CallRole = hn === 'moa-5' ? 'aggregate' : 'judge'
      const j = call(task, judgeModel, hn, 0, role, role, 'low', null)
      j.key = `${task.id}|${m.id}|${hn}|0|${j.step}`
      const ok = rnd() < pickRight
      j.answer = ok ? task.answer : pick(ps.filter(p => !p.correct).map(p => p.answer).concat([String(Number(task.answer) + 1)]))
      j.correct = ok
      const cs = [...ps, j]
      run(task, m.id, hn, 0, cs, j, Math.max(...ps.map(p => p.latencyMs)) + j.latencyMs)
      if (hn === 'judge-5') {
        // decision models choose among the SAME five candidates (paired with judge-5)
        for (const [name, did, bonus] of DECIDERS) {
          const dh = `decide-5@${name}`
          const d = call(task, did, dh, 0, 'decide', 'decide', 'low', null)
          d.key = `${task.id}|${m.id}|${dh}|0|decide`
          d.latencyMs = Math.round(300 + rnd() * 500)
          const dok = anyRight && rnd() < Math.min(0.97, 0.3 + 0.4 * g + bonus)
          d.answer = dok ? task.answer : pick(ps.filter(p => !p.correct).map(p => p.answer).concat([String(Number(task.answer) + 1)]))
          d.correct = dok
          run(task, m.id, dh, 0, [...ps, d], d, Math.max(...ps.map(p => p.latencyMs)) + d.latencyMs)
        }
      }
    }
  }
}

for (const r of runs) {
  const c = planned.get(r.config)!
  c.done++
  if (r.correct) c.correct++
  c.costUsd += r.costUsd
}
// a few failed calls so the error paths render
for (let i = 0; i < 6; i++) {
  const c = pick(calls)
  calls.push({ ...c, key: c.key + '#err', ok: false, error: 'timeout after 120000 ms', answer: null, correct: null, text: '', costUsd: 0, ts: c.ts + 5 })
}
calls.sort((a, b) => a.ts - b.ts)
const spend = sum(calls.map(c => c.costUsd))
const plannedCalls = Math.round(calls.length / Math.max(fraction, 0.01))
const status: Status = {
  phase: fraction >= 1 ? 'done' : 'running',
  startedAt: calls[0]!.ts,
  updatedAt: Date.now(),
  plannedCalls,
  doneCalls: calls.length,
  inFlight: fraction >= 1 ? 0 : 12,
  errors: 6,
  spendUsd: spend,
  capUsd: Math.max(50, Math.ceil(spend * 1.5)),
  cells: [...planned.values()],
  note: 'SYNTHETIC FIXTURE'
}
writeFileSync(resolve(out, 'models.json'), JSON.stringify(ALL))
writeFileSync(resolve(out, 'tasks.json'), JSON.stringify(tasks, null, 1))
// trailing partial line on purpose: the reader must tolerate a mid-append file
writeFileSync(resolve(out, 'calls.jsonl'), calls.map(c => JSON.stringify(c)).join('\n') + '\n{"key":"trunc')
writeFileSync(resolve(out, 'runs.jsonl'), runs.map(r => JSON.stringify(r)).join('\n') + '\n')
writeFileSync(resolve(out, 'status.json'), JSON.stringify(status))
console.log(`fixture: ${tasks.length} tasks, ${runs.length} runs, ${calls.length} calls, $${spend.toFixed(2)} -> ${out}`)
