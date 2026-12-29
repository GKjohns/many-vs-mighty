// Model generations experiment (`--set gen`): older models of the same product lines, on the same 60 tasks, one
// call per task at reasoning low and high. Dependency-free on purpose (bench/models.ts imports this file).
//
// Release dates and prices: the gateway's own model list, field `released` (unix seconds) and `pricing`, read
// 2026-12-29 from GATEWAY. Who succeeded whom: the model descriptions in that list, plus the vendors' deprecation
// pages (ANTHROPIC_DEPR, OPENAI_DEPR, GOOGLE_MODELS), which name the replacement for each retired model.
// `current: true` rows are not run again: their results are the rows already in data/runs.jsonl (2026-12-28/29).
import type { ModelDef, Reasoning } from '../shared/types'

export const GATEWAY = 'https://ai-gateway.vercel.sh/v1/models'
export const ANTHROPIC_DEPR = 'https://platform.claude.com/docs/en/about-claude/model-deprecations'
export const OPENAI_DEPR = 'https://developers.openai.com/api/docs/deprecations'
export const GOOGLE_MODELS = 'https://aistudio.google.com/docs/models'

export type Lineage = 'haiku' | 'sonnet' | 'opus' | 'openai-small' | 'openai-mid' | 'openai-flagship' | 'gemini-flash' | 'gemini-pro'

export interface GenModel extends ModelDef {
  lineage: Lineage
  released: string // ISO date
  dateSource: string // URL the date was read from
  /** false = the model has no reasoning setting: it runs one arm, `single-default`, with the parameter left out */
  reasoning: boolean
  current?: boolean // newest of its lineage, already measured in data/ (not re-run)
  /** arms in the main run; empty = listed for the record only (see `note`) */
  arms: (Reasoning | 'default')[]
  /** arms that start only after every other run has finished, so a budget stop cuts them first */
  late?: (Reasoning | 'default')[]
  /** true = runs on half of the task set: instances 01 and 02 of every family x level (30 tasks) */
  half?: boolean
  trials: number
  note?: string
}

type Row = [id: string, label: string, released: string, inPerM: number, outPerM: number, extra?: Partial<GenModel>]
const line = (lineage: Lineage, vendor: string, tier: ModelDef['tier'], rows: Row[]): GenModel[] => rows.map(([id, label, released, inPerM, outPerM, extra]) => ({
  id: `${vendor}/${id}`, label, vendor, tier, inPerM, outPerM, lineage, released, dateSource: GATEWAY, reasoning: true, arms: ['low', 'high'], trials: 1, ...extra
}))
const CUR: Partial<GenModel> = { current: true, arms: [] }
// Plan after calibration (data/gen/.calibration, 3 tasks x low/high, 2026-12-29). The budget is $39.50 with calibration.
const LOW: Partial<GenModel> = { arms: ['low'] }
const HALF_LOW: Partial<GenModel> = { arms: ['low'], half: true } // projected above $4 on 60 tasks
// the reasoning parameter is accepted and ignored (no reasoning tokens, same output at low and high): one arm
const DEFAULT: Partial<GenModel> = { reasoning: false, arms: ['default'] }
const CUT = (note: string): Partial<GenModel> => ({ arms: [], note })
const FLAGSHIP = CUT('not calibrated, not run: the mid and small lines alone project past the budget')

export const GENERATIONS: GenModel[] = [
  ...line('haiku', 'anthropic', 'small', [
    ['claude-haiku-4.5', 'Haiku 4.5', '2025-10-14', 1, 5, { ...HALF_LOW, arms: ['low', 'high'], late: ['high'] }],
    ['claude-haiku-5.5', 'Haiku 5.5', '2026-10-06', 0.1, 0.5, CUR]
  ]),
  ...line('sonnet', 'anthropic', 'mid', [
    ['claude-sonnet-4.5', 'Sonnet 4.5', '2025-09-28', 3, 15, HALF_LOW],
    ['claude-sonnet-4.6', 'Sonnet 4.6', '2026-02-16', 3, 15, { ...HALF_LOW, late: ['low'] }],
    ['claude-sonnet-5', 'Sonnet 5', '2026-06-28', 2, 10, HALF_LOW],
    ['claude-sonnet-5.5', 'Sonnet 5.5', '2026-09-27', 2, 10],
    ['claude-sonnet-5.6', 'Sonnet 5.6', '2026-12-20', 2, 10, CUR]
  ]),
  ...line('opus', 'anthropic', 'big', [
    ['claude-opus-4.5', 'Opus 4.5', '2025-11-23', 5, 25, FLAGSHIP],
    ['claude-opus-4.6', 'Opus 4.6', '2026-02-04', 5, 25, FLAGSHIP],
    ['claude-opus-4.7', 'Opus 4.7', '2026-04-15', 5, 25, FLAGSHIP],
    ['claude-opus-4.8', 'Opus 4.8', '2026-05-27', 5, 25, FLAGSHIP],
    ['claude-opus-5', 'Opus 5', '2026-07-23', 5, 25, FLAGSHIP],
    ['claude-opus-5.5', 'Opus 5.5', '2026-09-21', 4, 20, FLAGSHIP],
    ['claude-opus-5.6', 'Opus 5.6', '2026-12-20', 4, 20, CUR]
  ]),
  // nano, then Luna: OPENAI_DEPR names gpt-5.6-luna / gpt-6-luna as the replacement for each nano (and for 4o-mini).
  // GPT-5 nano at high spent the whole 32k output cap on reasoning on two of three calibration tasks (~290 s each)
  ...line('openai-small', 'openai', 'small', [
    ['gpt-4o-mini', 'GPT-4o mini', '2024-07-17', 0.15, 0.6, { ...DEFAULT, maxOutputTokens: 16384, trials: 2 }],
    ['gpt-4.1-nano', 'GPT-4.1 nano', '2025-04-13', 0.1, 0.4, { ...DEFAULT, trials: 2 }],
    ['gpt-5-nano', 'GPT-5 nano', '2025-08-06', 0.05, 0.4],
    ['gpt-5.4-nano', 'GPT-5.4 nano', '2026-03-16', 0.2, 1.25],
    ['gpt-5.6-luna', 'Luna 5.6', '2026-07-08', 0.2, 1.2],
    ['gpt-6-luna', 'Luna 6', '2026-09-21', 0.1, 0.5, CUR]
  ]),
  // the unsuffixed GPT model, then Sol: OPENAI_DEPR names gpt-6.2-sol as the replacement for gpt-5 and gpt-5.1
  ...line('openai-mid', 'openai', 'mid', [
    ['gpt-4o', 'GPT-4o', '2024-05-12', 2.5, 10, { ...DEFAULT, maxOutputTokens: 16384 }],
    ['gpt-4.1', 'GPT-4.1', '2025-04-13', 2, 8, { ...DEFAULT, half: true }],
    ['gpt-5', 'GPT-5', '2025-08-06', 1.25, 10, HALF_LOW],
    ['gpt-5.2', 'GPT-5.2', '2025-12-10', 1.75, 14, { ...HALF_LOW, late: ['low'] }],
    ['gpt-5.4', 'GPT-5.4', '2026-03-04', 2.5, 15, HALF_LOW],
    ['gpt-5.5', 'GPT-5.5', '2026-04-23', 5, 30, CUT('not calibrated, not run: $5/$30, between GPT-5.4 and Sol 6')],
    ['gpt-5.6-sol', 'Sol 5.6', '2026-07-08', 5, 30, CUT('not calibrated, not run: $5/$30, between GPT-5.4 and Sol 6')],
    ['gpt-6-sol', 'Sol 6', '2026-09-21', 2, 10],
    ['gpt-6.2-sol', 'Sol 6.2', '2026-11-16', 2, 10, CUR]
  ]),
  ...line('openai-flagship', 'openai', 'big', [
    ['gpt-6-astra', 'Astra 6', '2026-09-03', 10, 50, FLAGSHIP],
    ['gpt-6.2-astra', 'Astra 6.2', '2026-11-16', 8, 40, FLAGSHIP],
    ['gpt-6.3-astra', 'Astra 6.3', '2026-12-10', 8, 40, CUR]
  ]),
  // low only: the current model (Flash 3.8) has no single-high rows in data/ to compare with
  ...line('gemini-flash', 'google', 'small', [
    ['gemini-2.5-flash', 'Flash 2.5', '2025-03-19', 0.3, 2.5, HALF_LOW],
    ['gemini-3-flash', 'Flash 3', '2025-12-16', 0.5, 3, LOW],
    ['gemini-3.5-flash', 'Flash 3.5', '2026-05-18', 1.5, 9, CUT('not calibrated, not run: $1.50/$9, twice the price of its neighbours')],
    ['gemini-3.6-flash', 'Flash 3.6', '2026-07-20', 0.75, 3.75, LOW],
    ['gemini-3.7-flash', 'Flash 3.7', '2026-08-12', 0.75, 3.75, { ...LOW, late: ['low'] }],
    ['gemini-3.8-flash', 'Flash 3.8', '2026-09-01', 0.75, 3.75, CUR]
  ]),
  // GOOGLE_MODELS: gemini-4-argon is deprecated and reroutes to gemini-4-carbon
  ...line('gemini-pro', 'google', 'big', [
    ['gemini-2.5-pro', 'Gemini 2.5 Pro', '2025-03-19', 1.25, 10, FLAGSHIP],
    ['gemini-3.1-pro-preview', 'Gemini 3.1 Pro', '2026-02-18', 2, 12, FLAGSHIP],
    ['gemini-4-argon', 'Gemini 4 Argon', '2026-10-12', 4, 20, FLAGSHIP],
    ['gemini-4-carbon', 'Gemini 4 Carbon', '2026-11-09', 4, 20, CUR]
  ])
]

export const GEN_BY_ID: Record<string, GenModel> = Object.fromEntries(GENERATIONS.map(m => [m.id, m]))

/** The main-run matrix of the gen set: `single-<arm>` x trials for every older model that has arms. */
export function genMatrix(): { model: string, harness: string, trials: number, late?: boolean, half?: boolean }[] {
  return GENERATIONS.filter(m => !m.current).flatMap(m => m.arms.map(a => ({ model: m.id, harness: `single-${a}`, trials: m.trials, late: m.late?.includes(a), half: m.half })))
}
