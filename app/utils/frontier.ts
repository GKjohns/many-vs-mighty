// Turns the Summary into the marks the XY chart draws. Pure; shared by Live and Results.
import type { ModelDef } from '~~/shared/types'
import type { ConfigSummary, Pool, Stat, Summary } from '~~/shared/aggregate'
import type { OpenFilter, Shape } from './encoding'
import { fmtInt, fmtMs, fmtPct, fmtUsd, harnessLabel, harnessShape, isOpen, modelColor, passesOpenFilter } from './encoding'
import { modelShort, vendorOf } from './logos'
import type { TableData } from './databar'

export type { TableData } from './databar'

export interface XYPoint {
  id: string
  group: string // model id: hovering one mark emphasises its whole group
  x: number
  y: number
  lo?: number
  hi?: number
  color: string
  // how the mark is drawn: a vendor logo (a model's configuration), a small tick (a K step on a vote
  // curve), or a plain shape (charts where the panel already names the model)
  logo?: { vendor: string, open: boolean }
  tick?: boolean
  shape: Shape // with a logo: the small harness glyph beside it
  r?: number
  whisker?: boolean // always draw the CI; otherwise it shows on hover or when the chart is sparse
  label?: string // direct label, placed only if it fits without colliding
  labelPriority?: number // lower places first; undefined = label only in the tooltip
  title: string
  rows: [string, string][]
}
export interface XYLine {
  id: string
  group: string
  color: string
  points: { x: number, y: number }[]
  dashed?: boolean
  thin?: boolean
  label?: string // drawn at the last point
}
export interface XYBand {
  id: string
  group: string
  color: string
  points: { x: number, y0: number, y1: number }[]
  label?: string
}
export interface XYRef {
  id: string
  y: number
  label: string
  logo?: { vendor: string, open: boolean }
  color?: string
}
export function tipRows(s: Stat): [string, string][] {
  return [
    ['accuracy', `${fmtPct(s.acc, 1)}  (95% CI ${fmtPct(s.lo)}–${fmtPct(s.hi)})`],
    ['cost / task', fmtUsd(s.cost)],
    ['calls / task', s.calls.toFixed(s.calls % 1 ? 1 : 0)],
    ['wall clock', fmtMs(s.wallMs)],
    ['tokens / task', fmtInt(s.tokens)],
    ['tasks · samples', `${s.nTasks} · ${fmtInt(s.n)}`]
  ]
}

/** Harness as a short tag for labels: 'vote×5', 'judge-5', '@jev'. */
export function harnessTag(harness: string): string {
  const m = /^(vote|oracle)-k(\d+)@(low|high)$/.exec(harness)
  if (m) return `${m[1]}×${m[2]}${m[3] === 'high' ? ' hi' : ''}`
  return harnessLabel(harness).replace('decide-5 @', '@')
}

export function configLabel(c: { model: string, harness: string }, models: ModelDef[]): string {
  return `${modelShort(c.model, models)} · ${harnessTag(c.harness)}${isOpen(c.model, models) ? ' (open weights)' : ''}`
}

export function refOf(c: ConfigSummary, s: Stat, models: ModelDef[]): XYRef {
  return {
    id: c.config,
    y: s.acc,
    label: `${modelShort(c.model, models)} ${fmtPct(s.acc)}`,
    logo: { vendor: vendorOf(c.model, models), open: isOpen(c.model, models) },
    color: modelColor(c.model, models)
  }
}

export interface FrontierOpts {
  slice: string
  x: 'cost' | 'wallMs'
  pools?: Pool[] // which vote curves to draw; default both
  open?: OpenFilter
}

export function buildFrontier(summary: Summary | null, models: ModelDef[], opts: FrontierOpts) {
  const points: XYPoint[] = []
  const lines: XYLine[] = []
  const refs: XYRef[] = []
  // bars only on the two columns this chart is about: accuracy and its x measure
  const table: TableData = {
    columns: [
      { label: 'model', type: 'model' }, { label: 'tier', type: 'text' }, { label: 'weights', type: 'text' }, { label: 'harness', type: 'text' },
      { label: 'accuracy', type: 'pct', bar: true }, { label: 'CI low', type: 'pct' }, { label: 'CI high', type: 'pct' },
      { label: 'cost / task', type: 'usd', bar: opts.x === 'cost' }, { label: 'calls', type: 'count' },
      { label: 'wall', type: 'ms', bar: opts.x === 'wallMs' }, { label: 'tasks', type: 'count' }
    ],
    rows: []
  }
  if (!summary) return { points, lines, refs, table }
  const pools = opts.pools ?? ['low', 'high']
  const xOf = (s: Stat) => opts.x === 'cost' ? s.cost : s.wallMs

  const curves = new Map<string, { c: ConfigSummary, s: Stat }[]>()
  const byModel = new Map<string, XYPoint[]>()
  for (const c of summary.configs) {
    const s = c.slices[opts.slice]
    if (!s || c.kind === 'oracle') continue
    if (!passesOpenFilter(c.model, models, opts.open ?? 'all')) continue
    if (!(xOf(s) > 0)) continue
    if (c.kind === 'vote') {
      if (!pools.includes(c.pool!)) continue
      const key = `${c.model}|${c.pool}`
      if (!curves.has(key)) curves.set(key, [])
      curves.get(key)!.push({ c, s })
      if (c.k === 1) continue // identical to the single-call point, which is drawn below
    }
    const open = isOpen(c.model, models)
    const p: XYPoint = {
      id: c.config,
      group: c.model,
      x: xOf(s),
      y: s.acc,
      lo: s.lo,
      hi: s.hi,
      color: modelColor(c.model, models),
      logo: { vendor: vendorOf(c.model, models), open },
      tick: c.kind === 'vote', // promoted to a logo below if it is the end of its curve
      shape: harnessShape(c.harness),
      r: 4.5,
      whisker: c.isBar,
      label: `${modelShort(c.model, models)} · ${harnessTag(c.harness)}`,
      title: configLabel(c, models),
      rows: tipRows(s)
    }
    points.push(p)
    if (!byModel.has(c.model)) byModel.set(c.model, [])
    byModel.get(c.model)!.push(p)
    table.rows.push([c.model, c.tier, open ? 'open' : 'closed', harnessLabel(c.harness), s.acc, s.lo, s.hi, s.cost, s.calls, s.wallMs, s.nTasks])
    if (c.isBar) refs.push(refOf(c, s, models))
  }
  const byId = new Map(points.map(p => [p.id, p]))
  for (const [key, arr] of curves) {
    arr.sort((a, b) => a.c.k! - b.c.k!)
    if (arr.length < 2) continue
    const c0 = arr[0]!.c
    lines.push({
      id: `curve|${key}`,
      group: c0.model,
      color: modelColor(c0.model, models),
      thin: c0.pool === 'high',
      points: arr.map(a => ({ x: xOf(a.s), y: a.s.acc }))
    })
    // the end of the low-pool curve carries the model's logo and name; the K steps before it are ticks
    const end = byId.get(arr[arr.length - 1]!.c.config)
    if (end && c0.pool === 'low') {
      end.tick = false
      end.labelPriority = 2
    }
  }
  // Default labels: per model its best point, the end of its vote curve and its single-call baseline.
  // Big models are labelled on their reference line instead.
  for (const [model, ps] of byModel) {
    if (models.find(m => m.id === model)?.tier === 'big') continue
    const best = ps.reduce((a, b) => b.y > a.y ? b : a)
    best.tick = false
    best.labelPriority = 1
    const base = ps.find(p => p.id === `${model}|single-low`)
    if (base && base.labelPriority == null) base.labelPriority = 3
  }
  return { points, lines, refs, table }
}

export function barConfigs(summary: Summary | null): ConfigSummary[] {
  return summary ? summary.configs.filter(c => c.isBar) : []
}
