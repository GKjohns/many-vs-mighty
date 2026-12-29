// One visual system for every chart:
//   model -> vendor logo + short name (see logos.ts), tier -> one of three colours (the only job colour has),
//   harness -> a small neutral glyph beside the logo and a tag in the label, open weights -> dashed underline / "open" badge.
import { symbol, symbolCircle, symbolCross, symbolDiamond, symbolSquare, symbolStar, symbolTriangle, symbolWye } from 'd3-shape'
import type { ModelDef, Tier } from '~~/shared/types'
import { parseDerived } from '~~/shared/aggregate'

export const TIERS: Tier[] = ['big', 'mid', 'small']
export const TIER_LABEL: Record<Tier, string> = { big: 'Big (the bar)', mid: 'Mid', small: 'Small' }
export type OpenFilter = 'all' | 'closed' | 'open'

// CSS custom properties are defined in assets/css/main.css with separate light and dark steps.
const TIER_COLOR: Record<Tier, string> = { big: 'var(--viz-big)', mid: 'var(--viz-mid)', small: 'var(--viz-small)' }

export function tierColor(tier: Tier): string {
  return TIER_COLOR[tier]
}

/** Models that answer tasks (decision models only ever act as selectors). */
export function languageModels(models: ModelDef[]): ModelDef[] {
  return models.filter(m => m.kind !== 'decision')
}

export function isOpen(modelId: string, models: ModelDef[]): boolean {
  return !!models.find(x => x.id === modelId)?.open
}

export function passesOpenFilter(modelId: string, models: ModelDef[], f: OpenFilter): boolean {
  const m = models.find(x => x.id === modelId)
  if (!m || m.tier === 'big' || f === 'all') return true
  return f === 'open' ? !!m.open : !m.open
}

/** Colour encodes the price tier only; identity comes from the logo and the name. */
export function modelColor(modelId: string, models: ModelDef[]): string {
  return TIER_COLOR[models.find(x => x.id === modelId)?.tier ?? 'small']
}

export function modelLabel(modelId: string, models: ModelDef[]): string {
  return models.find(x => x.id === modelId)?.label ?? modelId.split('/').pop() ?? modelId
}

export type Shape = 'circle' | 'plus' | 'square' | 'diamond' | 'triangle' | 'triangle-down' | 'star' | 'wye' | 'x' | 'hex'

export const HARNESS_ORDER = ['single-low', 'single-high', 'refine-3', 'verify-5', 'moa-5', 'judge-5', 'hybrid-judge', 'decide-5']

export const HARNESS_META: Record<string, { label: string, short: string, shape: Shape, blurb: string }> = {
  'single-low': { label: 'single call, low reasoning', short: 'single-low', shape: 'circle', blurb: 'One call, reasoning low. Sampled as a pool (small 25, mid 9).' },
  'single-high': { label: 'single call, high reasoning', short: 'single-high', shape: 'plus', blurb: 'One call, reasoning high. Pool of 5.' },
  'refine-3': { label: 'refine ×3', short: 'refine-3', shape: 'square', blurb: 'Draft, then 3 rounds of critique + revise, sequential. Up to 7 calls.' },
  'verify-5': { label: 'verify, ≤5 attempts', short: 'verify-5', shape: 'diamond', blurb: 'Solve, independent verifier checks; on reject retry with feedback. Up to 10 calls.' },
  'moa-5': { label: 'mixture of agents, 5', short: 'moa-5', shape: 'triangle', blurb: '5 parallel proposers, one aggregator reads all five. 6 calls.' },
  'judge-5': { label: 'judge picks 1 of 5', short: 'judge-5', shape: 'triangle-down', blurb: '5 parallel candidates, a judge (same model) selects one. 6 calls.' },
  'hybrid-judge': { label: 'small candidates, mid judge', short: 'hybrid', shape: 'star', blurb: '5 small-model candidates, mid-model judge. 6 calls.' },
  'decide-5': { label: 'decision model picks 1 of 5', short: 'decide-5', shape: 'wye', blurb: 'The same 5 candidates as judge-5, a decision model selects one. 6 calls.' }
}

/** 'decide-5@jev' -> 'decide-5'; anything else unchanged. */
export function harnessBase(harness: string): string {
  const at = harness.indexOf('@')
  return at > 0 && !parseDerived(harness).k ? harness.slice(0, at) : harness
}

export function harnessShape(harness: string): Shape {
  const d = parseDerived(harness)
  if (d.kind === 'vote') return d.pool === 'high' ? 'plus' : 'circle'
  if (d.kind === 'oracle') return 'x'
  return HARNESS_META[harnessBase(harness)]?.shape ?? 'hex' // unknown harness ids still get a mark
}

export function harnessLabel(harness: string): string {
  const d = parseDerived(harness)
  if (d.kind === 'vote') return `vote-k${d.k} (${d.pool})`
  if (d.kind === 'oracle') return `oracle-k${d.k} (${d.pool})`
  const base = harnessBase(harness)
  const short = HARNESS_META[base]?.short ?? base
  return base === harness ? short : `${short} @${harness.slice(base.length + 1)}`
}

export function harnessSort(a: string, b: string): number {
  const ia = HARNESS_ORDER.indexOf(harnessBase(a))
  const ib = HARNESS_ORDER.indexOf(harnessBase(b))
  return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b)
}

const SYMBOLS = { 'circle': symbolCircle, 'plus': symbolCross, 'x': symbolCross, 'square': symbolSquare, 'diamond': symbolDiamond, 'triangle': symbolTriangle, 'triangle-down': symbolTriangle, 'star': symbolStar, 'wye': symbolWye }

/** SVG path for a marker centred on 0,0. `r` is the radius of the equivalent circle. */
export function markerPath(shape: Shape, r: number): string {
  if (shape === 'hex') {
    const pts = [0, 1, 2, 3, 4, 5].map(i => `${(r * 1.1 * Math.cos(i * Math.PI / 3)).toFixed(2)},${(r * 1.1 * Math.sin(i * Math.PI / 3)).toFixed(2)}`)
    return `M${pts.join('L')}Z`
  }
  // equal-area symbols read as equal weight; pointy ones get a little extra so they do not look small
  const boost = ['star', 'plus', 'x', 'wye'].includes(shape) ? 1.4 : ['triangle', 'triangle-down', 'diamond'].includes(shape) ? 1.15 : 1
  return symbol(SYMBOLS[shape], Math.PI * r * r * boost)() ?? ''
}

export function markerTransform(shape: Shape): string {
  return shape === 'triangle-down' ? 'rotate(180)' : shape === 'x' ? 'rotate(45)' : ''
}

// ---------- formatters ----------

export function fmtPct(x: number | null | undefined, digits = 0): string {
  if (x == null || !Number.isFinite(x)) return '–'
  return `${(x * 100).toFixed(digits)}%`
}

export function fmtUsd(x: number | null | undefined): string {
  if (x == null || !Number.isFinite(x)) return '–'
  if (x === 0) return '$0'
  const a = Math.abs(x)
  if (a < 0.001) return `$${x.toFixed(5)}`
  if (a < 0.01) return `$${x.toFixed(4)}`
  if (a < 1) return `$${x.toFixed(3)}`
  if (a < 100) return `$${x.toFixed(2)}`
  return `$${Math.round(x).toLocaleString('en-US')}`
}

export function fmtMs(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return '–'
  if (ms < 1000) return `${Math.round(ms)} ms`
  const s = ms / 1000
  if (s < 60) return `${s.toFixed(s < 10 ? 1 : 0)} s`
  const m = s / 60
  if (m < 60) return `${m.toFixed(m < 10 ? 1 : 0)} min`
  return `${(m / 60).toFixed(1)} h`
}

export function fmtInt(x: number | null | undefined): string {
  if (x == null || !Number.isFinite(x)) return '–'
  return Math.round(x).toLocaleString('en-US')
}

export function fmtRatio(x: number | null | undefined): string {
  if (x == null || !Number.isFinite(x)) return '–'
  if (x >= 10) return `${x.toFixed(0)}×`
  if (x >= 1) return `${x.toFixed(1)}×`
  return `${x.toFixed(2)}×`
}

export function fmtNum(x: number, digits = 1): string {
  return Number.isInteger(x) ? String(x) : x.toFixed(digits)
}

/** Index 0..12 into the sequential ramp (--seq-N / --seq-fg-N). */
export function seqStep(acc: number): number {
  return Math.max(0, Math.min(12, Math.round(acc * 12)))
}
