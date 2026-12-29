// The main-run matrix: runs per task for every (model, harness). Two tables:
//   SPEC    = the matrix as written in the brief (projected far over the $55 budget, see `--plan spec --dry`)
//   TRIMMED = what `--phase main` runs by default, cut to fit the budget using calibration costs
// Numbers are trials per task; 0 or missing = not run. `single` is the big-model bar at BIG_BAR reasoning.
import type { Reasoning } from '../shared/types'
import { MODELS, DECISION_SHORT } from './models'

export const BIG_BAR: Reasoning = 'high'

export interface Arm { barAt?: Reasoning, late?: boolean, low?: number, high?: number, bar?: number, refine?: number, verify?: number, moa?: number, judge?: number, hybrid?: number, decide?: number }

const A = 'anthropic/', O = 'openai/', G = 'google/'

export const SPEC: Record<string, Arm> = {
  [A + 'claude-fable-5.2']: { bar: 1, low: 1 },
  [O + 'gpt-6.3-astra']: { bar: 1, low: 1 },
  [G + 'gemini-4-carbon']: { bar: 1, low: 1 },
  [A + 'claude-opus-5.6']: { bar: 1, low: 1 },
  [A + 'claude-sonnet-5.6']: { low: 9, high: 5, refine: 2, verify: 2, moa: 2 },
  [O + 'gpt-6.2-sol']: { low: 9, high: 5, refine: 2, verify: 2, moa: 2 },
  [A + 'claude-haiku-5.5']: { low: 25, high: 5, refine: 3, verify: 3, moa: 3, judge: 3, hybrid: 3, decide: 3 },
  [O + 'gpt-6-luna']: { low: 25, high: 5, refine: 3, verify: 3, moa: 3, judge: 3, hybrid: 3, decide: 3 },
  [G + 'gemini-3.8-flash']: { low: 25, high: 5, refine: 3, verify: 3, moa: 3, judge: 3 },
  'deepseek/deepseek-v4-pro': { low: 7, high: 3, verify: 2 },
  'zai/glm-5.3': { low: 7, high: 3, verify: 2 },
  'deepseek/deepseek-v4.1-flash': { low: 15, high: 5, refine: 2, verify: 2, moa: 2, judge: 2 },
  [O + 'gpt-oss-120b']: { low: 15, high: 5, refine: 2, verify: 2, moa: 2, judge: 2, decide: 2 },
  'alibaba/qwen4-35b-a3b': { low: 15, high: 5, refine: 2, verify: 2, moa: 2, judge: 2 }
}

// Trims (the briefed matrix projects to ~$545; see `--plan spec --dry`):
//  1. big tier: Fable, Astra, Opus run the bar at 'high'. Opus and Astra also run single-low x1 (reasoning-level
//     contrast). Carbon runs single-low x1 only: at 'high' it cost ~$0.37 and 220-260 s per hard task and timed out
//  2. mid tier (the "can a Sonnet harness reach Opus" question): Sonnet pool 3, high 1, verify 1;
//     Sol pool 5, high 1, verify 1. No moa-5
//  3. Luna and gpt-oss (cheap, little hidden reasoning, far from the bar): every harness at 2 trials, pool 15
//  4. Haiku: pool 25 -> 10, harnesses at 1 trial, no hybrid-judge
//  5. models that spend 5-30k reasoning tokens per call whatever `reasoning` says (DeepSeek Flash, Qwen): pool 2
//  6. GLM 5.3 dropped. Gemini Flash and DeepSeek V4 Pro: pool 1, `late`
//  7. Extension (second key, after the core run): Haiku pool 20 and 3 trials per harness, Luna/gpt-oss larger
//     high-reasoning pools, Sol verify x2, DeepSeek Flash verify x1
//  `late` models start only when everything else has finished, so a budget stop cuts them first.
export const TRIMMED: Record<string, Arm> = {
  [A + 'claude-fable-5.2']: { bar: 1 },
  [O + 'gpt-6.3-astra']: { bar: 1, low: 1 },
  [G + 'gemini-4-carbon']: { low: 1 },
  [A + 'claude-opus-5.6']: { bar: 1, low: 1 },
  [A + 'claude-sonnet-5.6']: { low: 3, high: 1, verify: 1 },
  [O + 'gpt-6.2-sol']: { low: 5, high: 1, verify: 2 },
  [A + 'claude-haiku-5.5']: { low: 15, high: 5, refine: 3, verify: 3, moa: 2, judge: 2, decide: 2 },
  [O + 'gpt-6-luna']: { low: 15, high: 9, refine: 2, verify: 2, moa: 2, judge: 2, hybrid: 1, decide: 2 },
  [O + 'gpt-oss-120b']: { low: 15, high: 4, refine: 2, verify: 2, moa: 2, judge: 2, decide: 2 },
  'deepseek/deepseek-v4.1-flash': { low: 2, verify: 1 },
  'alibaba/qwen4-35b-a3b': { low: 2 },
  [G + 'gemini-3.8-flash']: { low: 1 },
  'deepseek/deepseek-v4-pro': { low: 1 }
}

// Stretch set (level 4, data/stretch): bars first, then the mid/small harness arms. `late` = lowest priority.
export const STRETCH_PLAN: Record<string, Arm> = {
  [A + 'claude-fable-5.2']: { bar: 1 },
  [A + 'claude-opus-5.6']: { bar: 1, low: 1 },
  [O + 'gpt-6.3-astra']: { bar: 1 },
  [A + 'claude-sonnet-5.6']: { low: 5, high: 2, verify: 2, refine: 1, moa: 1 },
  [A + 'claude-haiku-5.5']: { low: 10, high: 3, verify: 2, refine: 2, moa: 2, judge: 2, decide: 2 },
  [O + 'gpt-6.2-sol']: { low: 5, high: 2, verify: 1 },
  'deepseek/deepseek-v4.1-flash': { low: 3, late: true },
  [G + 'gemini-4-carbon']: { low: 1, late: true }
}

/** `half` (gen set only): instances 01 and 02 of every family x level instead of all four */
export interface ConfigPlan { model: string, harness: string, trials: number, late?: boolean, half?: boolean }

export function mainMatrix(plan: Record<string, Arm> = TRIMMED): ConfigPlan[] {
  const out: ConfigPlan[] = []
  for (const m of MODELS) {
    const a = plan[m.id]
    if (!a || m.kind === 'decision') continue
    const add = (harness: string, trials?: number) => {
      if (trials && trials > 0) out.push({ model: m.id, harness, trials, late: a.late })
    }
    const bar = a.barAt ?? BIG_BAR
    add(`single-${bar}`, a.bar)
    if (!(a.bar && bar === 'low')) add('single-low', a.low)
    if (!(a.bar && bar === 'high')) add('single-high', a.high)
    add('refine-3', a.refine)
    add('verify-5', a.verify)
    add('moa-5', a.moa)
    add('judge-5', a.judge)
    add('hybrid-judge', a.hybrid)
    // decide-5 shares judge-5's candidates, so it can never have more trials than judge-5
    for (const d of Object.values(DECISION_SHORT)) add(`decide-5@${d}`, Math.min(a.decide ?? 0, a.judge ?? 0))
  }
  return out
}
