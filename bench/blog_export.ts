// Export the numbers the blog post's figures read: npx tsx bench/blog_export.ts <out.json>
// Needs the viewer running (npm run dev) for /api/summary; reads data/tasks.json and data/runs.jsonl directly.
// `generations` (the gen set, data/gen) is added as its own top-level key; see bench/gen_summary.ts.
import { readFileSync, writeFileSync } from 'node:fs'
import { genSummary } from './gen_summary'

const out = process.argv[2]
if (!out) {
  console.log('usage: npx tsx bench/blog_export.ts <out.json>')
  process.exit(1)
}
const base = process.env.MVM_URL ?? 'http://localhost:3210'

const SHORT: Record<string, string> = {
  'anthropic/claude-fable-5.2': 'Fable 5.2',
  'openai/gpt-6.3-astra': 'Astra 6.3',
  'google/gemini-4-carbon': 'Carbon 4',
  'anthropic/claude-opus-5.6': 'Opus 5.6',
  'anthropic/claude-sonnet-5.6': 'Sonnet 5.6',
  'openai/gpt-6.2-sol': 'Sol 6.2',
  'anthropic/claude-haiku-5.5': 'Haiku 5.5',
  'openai/gpt-6-luna': 'Luna 6',
  'google/gemini-3.8-flash': 'Flash 3.8',
  'deepseek/deepseek-v4-pro': 'DeepSeek V4 Pro',
  'deepseek/deepseek-v4.1-flash': 'DeepSeek V4.1 Flash',
  'openai/gpt-oss-120b': 'gpt-oss-120b',
  'alibaba/qwen4-35b-a3b': 'Qwen4 35B'
}
const r = (x: number, p = 4) => Number(x.toPrecision(p))

type Slice = { n: number, nTasks: number, acc: number, lo: number, hi: number, cost: number, calls: number, wallMs: number }
type Config = { model: string, harness: string, tier: string, kind: string, slices: Record<string, Slice> }
type Run = { taskId: string, model: string, harness: string, correct: boolean }

const res = await fetch(`${base}/api/summary?set=core`)
const s = await res.json() as { summary: { configs: Config[], families: string[] }, models: { id: string, vendor: string, tier: string, open?: boolean, kind?: string, inPerM: number, outPerM: number }[] }
const tasks = JSON.parse(readFileSync('data/tasks.json', 'utf8')) as { id: string, family: string, level: number, prompt: string, answer: string, meta: Record<string, unknown> }[]
const runs = readFileSync('data/runs.jsonl', 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l) as Run)

const used = new Set(s.summary.configs.map(c => c.model))
const models = s.models.filter(m => used.has(m.id) && m.kind !== 'decision').map(m => ({ id: m.id, name: SHORT[m.id] ?? m.id, vendor: m.vendor, tier: m.tier, open: !!m.open, inPerM: m.inPerM, outPerM: m.outPerM }))

// one row per (model, harness) measured on all 60 tasks
const configs = s.summary.configs.filter(c => c.slices.all && c.slices.all.nTasks === 60).map((c) => {
  const a = c.slices.all!
  const fam = Object.fromEntries(s.summary.families.map(f => [f, c.slices[`f:${f}`] ? r(c.slices[`f:${f}`]!.acc, 3) : null]))
  const lvl = Object.fromEntries([1, 2, 3].map(l => [l, c.slices[`l:${l}`] ? r(c.slices[`l:${l}`]!.acc, 3) : null]))
  return { model: c.model, harness: c.harness, kind: c.kind, acc: r(a.acc, 4), lo: r(a.lo, 4), hi: r(a.hi, 4), cost: r(a.cost), sec: r(a.wallMs / 1000, 3), calls: r(a.calls, 3), n: a.n, fam, lvl }
})

// one example task per family, with how often each model's plain low-reasoning call got it
const PICK = ['logic-L3-01', 'induce-L2-01', 'trace-L3-01', 'optimize-L3-01', 'multihop-L1-01']
const examples = PICK.map((id) => {
  const t = tasks.find(x => x.id === id)!
  const solved = models.map((m) => {
    const rate = (h: string) => {
      const rs = runs.filter(x => x.taskId === id && x.model === m.id && x.harness === h)
      return rs.length ? { n: rs.length, right: rs.filter(x => x.correct).length } : null
    }
    return { model: m.id, low: rate('single-low'), high: rate('single-high') }
  })
  return { id, family: t.family, level: t.level, prompt: t.prompt, answer: t.answer, meta: t.meta, solved }
})

// tasks a model never got right in any plain low-reasoning sample
const never = models.map((m) => {
  const by = new Map<string, boolean>()
  for (const x of runs) if (x.model === m.id && x.harness === 'single-low') by.set(x.taskId, (by.get(x.taskId) ?? false) || x.correct)
  return { model: m.id, tasks: by.size, never: [...by.values()].filter(v => !v).length }
})

const status = JSON.parse(readFileSync('data/status.json', 'utf8')) as { spendUsd?: number, spend?: number }
writeFileSync(out, JSON.stringify({ exported: new Date().toISOString().slice(0, 10), nTasks: tasks.length, nRuns: runs.length, spendUsd: status.spendUsd ?? status.spend ?? null, families: s.summary.families, models, configs, examples, never, generations: genSummary() }, null, 1))
console.log(`wrote ${out}: ${configs.length} configs, ${examples.length} example tasks`)
