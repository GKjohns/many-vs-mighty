// Model list for Many vs Mighty. Dependency-free on purpose: the site imports this file.
import type { ModelDef } from '../shared/types'
import { GENERATIONS } from './generations'

export const MODELS: ModelDef[] = [
  { id: 'anthropic/claude-fable-5.2', label: 'Fable 5.2', vendor: 'anthropic', tier: 'big', inPerM: 8, outPerM: 40 },
  { id: 'openai/gpt-6.3-astra', label: 'Astra 6.3', vendor: 'openai', tier: 'big', inPerM: 8, outPerM: 40 },
  { id: 'google/gemini-4-carbon', label: 'Gemini 4 Carbon', vendor: 'google', tier: 'big', inPerM: 4, outPerM: 20 },
  { id: 'anthropic/claude-opus-5.6', label: 'Opus 5.6', vendor: 'anthropic', tier: 'big', inPerM: 4, outPerM: 20 },
  { id: 'anthropic/claude-sonnet-5.6', label: 'Sonnet 5.6', vendor: 'anthropic', tier: 'mid', inPerM: 2, outPerM: 10 },
  { id: 'openai/gpt-6.2-sol', label: 'Sol 6.2', vendor: 'openai', tier: 'mid', inPerM: 2, outPerM: 10 },
  { id: 'anthropic/claude-haiku-5.5', label: 'Haiku 5.5', vendor: 'anthropic', tier: 'small', inPerM: 0.1, outPerM: 0.5 },
  { id: 'openai/gpt-6-luna', label: 'Luna 6', vendor: 'openai', tier: 'small', inPerM: 0.1, outPerM: 0.5 },
  { id: 'google/gemini-3.8-flash', label: 'Flash 3.8', vendor: 'google', tier: 'small', inPerM: 0.75, outPerM: 3.75 },
  // open weights, hosted prices through the gateway
  { id: 'deepseek/deepseek-v4-pro', label: 'DeepSeek V4 Pro', vendor: 'deepseek', open: true, tier: 'mid', inPerM: 1.32, outPerM: 3.96 },
  { id: 'zai/glm-5.3', label: 'GLM 5.3', vendor: 'zai', open: true, tier: 'mid', inPerM: 1.4, outPerM: 4.4 },
  { id: 'deepseek/deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash', vendor: 'deepseek', open: true, tier: 'small', inPerM: 0.3, outPerM: 1.2 },
  { id: 'openai/gpt-oss-120b', label: 'gpt-oss-120b', vendor: 'openai', open: true, tier: 'small', inPerM: 0.1, outPerM: 0.5 },
  { id: 'alibaba/qwen4-35b-a3b', label: 'Qwen4 35B', vendor: 'alibaba', open: true, tier: 'small', inPerM: 0.06, outPerM: 0.36 },
  // decision models (gateway type 'evaluation'): selector in decide-5 only
  { id: 'typesafe-ai/jev-1.16.0', label: 'Jev 1.16', vendor: 'typesafe-ai', kind: 'decision', tier: 'small', inPerM: 0.021, outPerM: 0 },
  { id: 'openai/gpt-6-luna-decisions', label: 'Luna Decisions', vendor: 'openai', kind: 'decision', tier: 'small', inPerM: 0.1, outPerM: 0 },
  { id: 'google/gemini-decision-2', label: 'Gemini Decision 2', vendor: 'google', kind: 'decision', tier: 'small', inPerM: 0.1, outPerM: 0 }
]

/** Short names used in the harness id `decide-5@<short>`. */
export const DECISION_SHORT: Record<string, string> = {
  'typesafe-ai/jev-1.16.0': 'jev',
  'openai/gpt-6-luna-decisions': 'luna-decisions',
  'google/gemini-decision-2': 'gemini-decision'
}

// lookups also cover the older generations of the gen set (bench/generations.ts); MODELS itself stays the core list
export const MODEL_BY_ID: Record<string, ModelDef> = Object.fromEntries([...GENERATIONS, ...MODELS].map(m => [m.id, m]))
