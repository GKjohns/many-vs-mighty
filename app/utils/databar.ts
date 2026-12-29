// In-cell data bars (like pandas df.style.bar). Opt-in per column: only the one or two columns a reader
// compares down the table get a bar. One scale per column, computed over the visible rows.
export type ColType = 'text' | 'model' | 'pct' | 'usd' | 'ms' | 'int' | 'count' | 'ratio' | 'pts'

export interface Col {
  label: string
  type: ColType
  bar?: boolean // draw an in-cell bar for this column
  title?: string // header tooltip
}
export type CellValue = string | number | null
export interface TableData {
  columns: Col[]
  rows: CellValue[][]
}

export interface BarScale {
  kind: 'mag' | 'acc' | 'ratio'
  log: boolean
  min: number
  max: number
}

/** Columns that span orders of magnitude start on a log scale and can be flipped to linear. */
export const LOG_DEFAULT: Partial<Record<ColType, boolean>> = { usd: true, ms: true, int: true }
export const isNumeric = (t: ColType) => t !== 'text' && t !== 'model'

export function scaleFor(type: ColType, values: (number | null | undefined)[], log?: boolean): BarScale {
  const xs = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
  if (type === 'pct') return { kind: 'acc', log: false, min: 0, max: 1 }
  if (type === 'ratio') {
    // symmetric on log10 around 1x; at least half a decade each way so 1.1x does not fill the cell
    const m = Math.max(0.5, ...xs.filter(v => v > 0).map(v => Math.abs(Math.log10(v))))
    return { kind: 'ratio', log: true, min: -m, max: m }
  }
  const pos = xs.filter(v => v > 0)
  const useLog = (log ?? !!LOG_DEFAULT[type]) && pos.length > 0
  return { kind: 'mag', log: useLog, min: pos.length ? Math.min(...pos) : 0, max: xs.length ? Math.max(...xs) : 0 }
}

export function quantile(values: number[], q: number): number {
  const xs = values.filter(v => Number.isFinite(v)).sort((a, b) => a - b)
  if (!xs.length) return 0
  return xs[Math.min(xs.length - 1, Math.max(0, Math.round(q * (xs.length - 1))))]!
}

const MIN_VISIBLE = 0.05

/** Bar geometry as fractions of the cell width. Values beyond the scale are clamped. */
export function barGeom(v: number | null | undefined, s: BarScale): { left: number, width: number } | null {
  if (v == null || !Number.isFinite(v)) return null
  if (s.kind === 'acc') return { left: 0, width: Math.max(0, Math.min(1, v)) }
  if (s.kind === 'ratio') {
    if (!(v > 0)) return null
    const f = Math.max(-1, Math.min(1, Math.log10(v) / s.max)) * 0.5
    return f >= 0 ? { left: 0.5, width: Math.max(0.01, f) } : { left: 0.5 + f, width: Math.max(0.01, -f) }
  }
  if (!(v > 0) || !(s.max > 0)) return { left: 0, width: 0 }
  if (!s.log) return { left: 0, width: Math.max(MIN_VISIBLE, Math.min(1, v / s.max)) }
  if (s.max <= s.min) return { left: 0, width: 1 }
  const f = (Math.log10(v) - Math.log10(s.min)) / (Math.log10(s.max) - Math.log10(s.min))
  return { left: 0, width: MIN_VISIBLE + (1 - MIN_VISIBLE) * Math.max(0, Math.min(1, f)) }
}

export function fmtCell(v: CellValue, type: ColType): string {
  if (v == null) return '–'
  if (typeof v === 'string') return v
  switch (type) {
    case 'pct': return fmtPct(v, 1)
    case 'usd': return fmtUsd(v)
    case 'ms': return fmtMs(v)
    case 'int': return fmtInt(v)
    case 'ratio': return fmtRatio(v)
    case 'pts': return `${(v * 100).toFixed(1)} pts`
    default: return fmtNum(v)
  }
}
