// Contract between the bench runner (bench/) and the site (app/, server/). See bench/SPEC.md.

export type Tier = 'big' | 'mid' | 'small'
export type Family = 'logic' | 'induce' | 'trace' | 'optimize' | 'multihop'
export type Reasoning = 'low' | 'medium' | 'high'

export interface ModelDef {
  id: string // gateway id, e.g. 'anthropic/claude-haiku-5.5'
  label: string // short display name, e.g. 'Haiku 5.5'
  vendor: string // 'anthropic' | 'openai' | 'google' | 'deepseek' | 'zai' | 'alibaba' | ...
  open?: boolean // open-weights model (served by a hosted provider through the gateway)
  kind?: 'language' | 'decision' // decision = gateway 'evaluation' model: picks among options, cannot write an answer
  tier: Tier
  inPerM: number // USD per million input tokens
  outPerM: number
  maxOutputTokens?: number // only when the model's output limit is below the runner's 32k cap
}

export interface Task {
  id: string // e.g. 'logic-L2-03'
  family: Family
  level: 1 | 2 | 3 | 4 // 4 = stretch set (added after the core run: big models were at ceiling on 1-3)
  seed: number
  prompt: string
  answer: string // canonical, already normalised
  meta?: Record<string, unknown> // generator params (size, steps, hops...)
}

export type CallRole = 'solve' | 'critique' | 'revise' | 'verify' | 'aggregate' | 'judge' | 'decide'

export interface CallRow {
  key: string // deterministic: `${taskId}|${model}|${harness}|${trial}|${step}`
  ts: number // epoch ms when the call finished
  taskId: string
  model: string
  harness: string // harness id the call belongs to, e.g. 'single-low', 'verify-5'
  trial: number
  step: string // e.g. 'solve', 'p3', 'verify-2'
  role: CallRole
  reasoning: Reasoning
  inputTokens: number
  outputTokens: number // includes reasoning tokens
  reasoningTokens: number
  costUsd: number
  latencyMs: number
  ok: boolean
  error?: string
  answer: string | null // parsed + normalised ANSWER line, null if none
  correct: boolean | null // null when the call is not an answer-producing call
  text: string // response text, truncated to ~6000 chars
}

export interface RunRow {
  id: string // `${taskId}|${config}|${trial}`
  config: string // `${model}|${harness}`; for hybrid the small model is the primary
  ts: number
  taskId: string
  family: Family
  level: 1 | 2 | 3 | 4 // 4 = stretch set (added after the core run: big models were at ceiling on 1-3)
  model: string
  tier: Tier
  harness: string
  trial: number
  answer: string | null
  correct: boolean
  nCalls: number
  inputTokens: number
  outputTokens: number
  costUsd: number
  wallMs: number // critical path
  sumLatencyMs: number
  callKeys: string[]
}

export interface StatusCell {
  config: string
  model: string
  harness: string
  planned: number // runs planned
  done: number
  correct: number
  costUsd: number
}

export interface Status {
  phase: 'idle' | 'calibrating' | 'running' | 'paused' | 'done' | 'stopped-budget' | 'error'
  startedAt: number
  updatedAt: number
  plannedCalls: number // estimate
  doneCalls: number
  inFlight: number
  errors: number
  spendUsd: number
  capUsd: number
  cells: StatusCell[]
  note?: string
}
