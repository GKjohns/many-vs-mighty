// Rewrite the results block of README.md (between the results:start / results:end markers) from the run data.
//   npx tsx bench/readme_results.ts
// Needs the viewer running (npm run dev -- --port 3210) for /api/summary; reads data/calls.jsonl for call count and spend.
import { readFileSync, writeFileSync } from 'node:fs'
import { MODEL_BY_ID } from './models'

const base = process.env.MVM_URL ?? 'http://localhost:3210'
const START = '<!-- results:start -->', END = '<!-- results:end -->'

type Stat = { n: number, nTasks: number, acc: number, lo: number, hi: number, cost: number, calls: number, wallMs: number }
type Config = { config: string, model: string, harness: string, tier: string, kind: 'direct' | 'vote' | 'oracle', isBar: boolean, slices: Record<string, Stat> }

const res = await fetch(`${base}/api/summary?set=core`)
const { summary } = await res.json() as { summary: { nTasks: number, nRuns: number, configs: Config[] } }
const calls = readFileSync('data/calls.jsonl', 'utf8').split('\n').filter(l => l.trim()).flatMap((l) => {
  try {
    return [JSON.parse(l) as { costUsd?: number }]
  } catch {
    return [] // torn last line while a run is appending
  }
})
const spend = calls.reduce((s, c) => s + (c.costUsd || 0), 0)

const all = summary.configs.filter(c => c.slices.all).map(c => ({ ...c, s: c.slices.all! }))
const by = new Map(all.map(c => [c.config, c]))
const full = all.filter(c => c.s.nTasks === summary.nTasks)
const name = (c: Config) => MODEL_BY_ID[c.model]?.label ?? c.model
const HARNESS: Record<string, string> = {
  'single-low': 'one call, low reasoning', 'single-high': 'one call, high reasoning', 'refine-3': 'critique and revise (`refine-3`)',
  'verify-5': 'solve, verify, retry (`verify-5`)', 'moa-5': '5 proposers + aggregator (`moa-5`)', 'judge-5': '5 candidates + judge (`judge-5`)',
  'hybrid-judge': '5 candidates + mid-tier judge (`hybrid-judge`)'
}
const shape = (c: Config) => HARNESS[c.harness] ?? (c.kind === 'vote' ? `majority vote of ${c.harness.match(/k(\d+)/)![1]}, ${c.harness.split('@')[1]} reasoning` : `\`${c.harness}\``)
const pct = (x: number) => `${(x * 100).toFixed(1)}%`
const usd = (x: number) => `$${x < 0.01 ? x.toFixed(4) : x.toFixed(3)}`
const sec = (c: { s: Stat }) => `${Math.round(c.s.wallMs / 1000)} s`

// Fixed row list, in display order. A row is skipped if that configuration has no data.
const ROWS = [
  'anthropic/claude-fable-5.2|single-high', 'google/gemini-4-carbon|single-low', 'openai/gpt-6.3-astra|single-high', 'anthropic/claude-opus-5.6|single-high',
  'openai/gpt-6.3-astra|single-low',
  'anthropic/claude-sonnet-5.6|single-low', 'anthropic/claude-sonnet-5.6|single-high', 'anthropic/claude-sonnet-5.6|verify-5',
  'openai/gpt-6.2-sol|single-low', 'openai/gpt-6.2-sol|vote-k5@low', 'openai/gpt-6.2-sol|single-high',
  'anthropic/claude-haiku-5.5|single-low', 'anthropic/claude-haiku-5.5|single-high', 'anthropic/claude-haiku-5.5|vote-k9@low',
  'anthropic/claude-haiku-5.5|judge-5', 'anthropic/claude-haiku-5.5|refine-3', 'anthropic/claude-haiku-5.5|verify-5',
  'openai/gpt-6-luna|single-low', 'openai/gpt-6-luna|vote-k15@low', 'openai/gpt-6-luna|single-high',
  'deepseek/deepseek-v4.1-flash|single-low', 'deepseek/deepseek-v4.1-flash|verify-5'
]
const table = [
  '| Model | Tier | Configuration | Calls | Accuracy (95% CI) | $ per task | Seconds | Runs |',
  '|---|---|---|---|---|---|---|---|',
  ...ROWS.flatMap((id) => {
    const c = by.get(id)
    if (!c) return []
    const ci = c.s.lo === c.s.hi ? '' : ` (${(c.s.lo * 100).toFixed(0)} to ${(c.s.hi * 100).toFixed(0)})`
    return [`| ${name(c)} | ${c.tier} | ${shape(c)} | ${Number(c.s.calls.toFixed(1))} | ${pct(c.s.acc)}${ci} | ${usd(c.s.cost)} | ${sec(c).replace(' s', '')} | ${c.s.n}${c.s.nTasks < summary.nTasks ? ` (${c.s.nTasks} tasks)` : ''} |`]
  })
]

// Headline facts, all computed. "Runnable" excludes oracle rows (a perfect selector that cannot be run).
const bars = full.filter(c => c.isBar).sort((x, y) => y.s.cost - x.s.cost)
const barFloor = Math.min(...bars.map(c => c.s.acc))
const runnable = full.filter(c => c.kind !== 'oracle' && c.tier !== 'big')
const cheapest = runnable.filter(c => c.s.acc >= barFloor).sort((a, b) => a.s.cost - b.s.cost)[0]
const bestSmall = runnable.filter(c => c.tier === 'small').sort((a, b) => b.s.acc - a.s.acc || a.s.cost - b.s.cost)[0]
const lunaVote = by.get('openai/gpt-6-luna|vote-k15@low'), lunaHigh = by.get('openai/gpt-6-luna|single-high')

const lines = [
  `Core set: ${summary.nTasks} tasks, ${all.filter(c => c.kind === 'direct').length} measured configurations, ${summary.nRuns.toLocaleString('en-US')} runs, ${calls.length.toLocaleString('en-US')} model calls, $${spend.toFixed(2)} spent. Generated ${new Date().toISOString().slice(0, 10)} by \`npx tsx bench/readme_results.ts\`.`,
  '',
  `- The frontier bars: ${bars.map(c => `${name(c)} ${pct(c.s.acc)} at ${usd(c.s.cost)} per task`).join(', ')}.`,
  ...(cheapest ? [`- Cheapest non-frontier configuration at or above the lowest bar (${pct(barFloor)}): ${name(cheapest)}, ${shape(cheapest)}, at ${usd(cheapest.s.cost)} per task and ${sec(cheapest)} (${cheapest.s.n} runs). That is ${bars.map(c => `${Math.round(cheapest.s.cost / c.s.cost * 100)}% of ${name(c)}'s cost`).join(', ')}.`] : ['- No non-frontier configuration reached the lowest bar.']),
  ...(bestSmall ? [`- Best small-tier configuration measured on all ${summary.nTasks} tasks: ${name(bestSmall)}, ${shape(bestSmall)}, ${pct(bestSmall.s.acc)} at ${usd(bestSmall.s.cost)} per task and ${sec(bestSmall)}.`] : []),
  ...(lunaVote && lunaHigh ? [`- More calls against more reasoning, on ${name(lunaHigh)}: a majority vote of 15 low-reasoning calls scores ${pct(lunaVote.s.acc)} at ${usd(lunaVote.s.cost)}; one high-reasoning call scores ${pct(lunaHigh.s.acc)} at ${usd(lunaHigh.s.cost)}.`] : []),
  '',
  ...table,
  '',
  'Accuracy is the mean over tasks of per-task accuracy. Intervals are 95% bootstrap intervals over tasks. Vote rows are computed from the pool of single calls (no extra calls were made); their cost is K times the mean call cost. Seconds is wall-clock on the critical path.'
]

const readme = readFileSync('README.md', 'utf8')
const a = readme.indexOf(START), b = readme.indexOf(END)
if (a < 0 || b < a) {
  console.error('README.md: results markers not found')
  process.exit(1)
}
writeFileSync('README.md', readme.slice(0, a + START.length) + '\n' + lines.join('\n') + '\n' + readme.slice(b))
console.log(`README.md results block rewritten: ${table.length - 2} rows, ${calls.length} calls, $${spend.toFixed(2)}`)
