// Per-lineage summary of the generations set (data/gen) for the blog export and the findings tables.
//   npx tsx bench/gen_summary.ts            prints the summary as JSON
// Older models: rows in data/gen. The current model of each lineage: its single-call rows in data/ (the core run),
// every trial it has. `armsHalf` restricts every model of a lineage to the shared 30 tasks (instances 01 and 02 of
// each family x level), so half-set models are compared like for like.
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { CallRow, RunRow } from '../shared/types'
import { GENERATIONS, type GenModel, type Lineage } from './generations'

const jsonl = <T>(f: string): T[] => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l) as T) : []
const r = (x: number, p = 4) => Number.isFinite(x) ? Number(x.toPrecision(p)) : null
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length
const median = (xs: number[]) => {
  const s = xs.slice().sort((a, b) => a - b)
  return s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2
}
export const inHalf = (taskId: string) => Number(taskId.split('-').pop()) <= 2

// deterministic bootstrap over tasks (mean of per-task accuracy), 95% interval
function interval(byTask: number[]): [number, number] {
  let seed = 12345
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const B = 4000, n = byTask.length, ms: number[] = []
  for (let b = 0; b < B; b++) {
    let s = 0
    for (let i = 0; i < n; i++) s += byTask[Math.floor(rnd() * n)]!
    ms.push(s / n)
  }
  ms.sort((a, b) => a - b)
  return [ms[Math.floor(B * 0.025)]!, ms[Math.floor(B * 0.975)]!]
}

export interface ArmStat { n: number, nTasks: number, acc: number | null, lo: number | null, hi: number | null, cost: number | null, sec: number | null, secMedian: number | null, outTok: number | null, reasonTok: number | null, answered: number | null, perCorrect: number | null }

function armStat(runs: RunRow[], reason: Map<string, number>): ArmStat | null {
  if (!runs.length) return null
  const byTask = new Map<string, number[]>()
  for (const x of runs) byTask.set(x.taskId, [...(byTask.get(x.taskId) ?? []), x.correct ? 1 : 0])
  const [lo, hi] = interval([...byTask.values()].map(mean))
  const right = runs.filter(x => x.correct).length
  const cost = runs.reduce((s, x) => s + x.costUsd, 0)
  return {
    n: runs.length, nTasks: byTask.size, acc: r(right / runs.length), lo: r(lo), hi: r(hi),
    cost: r(cost / runs.length), sec: r(mean(runs.map(x => x.wallMs)) / 1000, 3), secMedian: r(median(runs.map(x => x.wallMs)) / 1000, 3),
    outTok: r(mean(runs.map(x => x.outputTokens))), reasonTok: r(mean(runs.map(x => reason.get(x.callKeys[0]!) ?? 0))),
    answered: r(runs.filter(x => x.answer !== null).length / runs.length), perCorrect: right ? r(cost / right) : null
  }
}

const NAMES: Record<Lineage, string> = {
  'haiku': 'Claude Haiku', 'sonnet': 'Claude Sonnet', 'opus': 'Claude Opus', 'openai-small': 'OpenAI small (nano, then Luna)',
  'openai-mid': 'OpenAI mid (GPT, then Sol)', 'openai-flagship': 'OpenAI Astra', 'gemini-flash': 'Gemini Flash', 'gemini-pro': 'Gemini Pro'
}

export function genSummary() {
  const load = (dir: string) => {
    const reason = new Map(jsonl<CallRow>(`${dir}/calls.jsonl`).filter(c => c.ok || (c.error ?? '').startsWith('timeout-final')).map(c => [c.key, c.reasoningTokens]))
    return { runs: jsonl<RunRow>(`${dir}/runs.jsonl`).filter(x => x.harness.startsWith('single-')), reason }
  }
  const core = load('data'), gen = load('data/gen')
  const arms = (m: GenModel, half: boolean) => {
    const src = m.current ? core : gen
    const out: Record<string, ArmStat> = {}
    for (const a of ['low', 'high', 'default']) {
      const s = armStat(src.runs.filter(x => x.model === m.id && x.harness === `single-${a}` && (!half || inHalf(x.taskId))), src.reason)
      if (s) out[a] = s
    }
    return out
  }
  const lineages = (Object.keys(NAMES) as Lineage[]).map((id) => {
    const ms = GENERATIONS.filter(m => m.lineage === id && (m.current || m.arms.length)).sort((a, b) => a.released.localeCompare(b.released))
    const anyHalf = ms.some(m => m.half)
    return {
      id, name: NAMES[id], vendor: ms[0]?.vendor, tier: ms[0]?.tier,
      models: ms.map(m => ({
        id: m.id, name: m.label, released: m.released, source: m.dateSource, inPerM: m.inPerM, outPerM: m.outPerM,
        current: !!m.current, half: !!m.half, note: m.note ?? (m.reasoning ? null : 'no reasoning setting: one arm, parameter left out'),
        arms: arms(m, false), ...(anyHalf ? { armsHalf: arms(m, true) } : {})
      }))
    }
  }).filter(l => l.models.length > 1)
  const calSpend = jsonl<CallRow>('data/gen/.calibration/calls.jsonl').reduce((s, c) => s + (c.costUsd || 0), 0)
  const mainSpend = jsonl<CallRow>('data/gen/calls.jsonl').reduce((s, c) => s + (c.costUsd || 0), 0)
  return { nRuns: gen.runs.length, spendUsd: r(calSpend + mainSpend), halfTasks: 30, lineages }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(genSummary(), null, 1))
