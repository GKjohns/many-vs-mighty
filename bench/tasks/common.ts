import type { Family } from '../../shared/types'

export type Rng = () => number

export function mkRng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const int = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1))
export const pick = <T>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!
export function shuffle<T>(r: Rng, xs: readonly T[]): T[] {
  const a = xs.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}
export function hashSeed(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export interface Generated {
  prompt: string
  answer: string // canonical
  meta: Record<string, unknown>
  inst?: unknown // generator internals for unit checks; never written to tasks.json
}

export interface Generator {
  family: Family
  ladder: number // number of ladder levels (1..ladder)
  generate(ladderLevel: number, seed: number): Generated
  /** Normalise the raw text after "ANSWER:" into canonical form, or null if unparseable. */
  normalize(raw: string): string | null
}

/** Pull the raw content of the last `ANSWER:` line from a model response. */
export function extractAnswerLine(text: string): string | null {
  const lines = text.split(/\r?\n/)
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = /ANSWER\s*:\s*(.*)$/i.exec(lines[i]!)
    if (m) {
      const raw = m[1]!.replace(/[*`]/g, '').trim()
      if (raw) return raw
    }
  }
  return null
}

export const normInt = (raw: string): string | null => {
  const tail = raw.includes('=') ? raw.slice(raw.lastIndexOf('=') + 1) : raw
  const m = /-?\d[\d,_]*/.exec(tail.replace(/\s/g, ''))
  if (!m) return null
  const n = Number(m[0].replace(/[,_]/g, ''))
  return Number.isSafeInteger(n) ? String(n) : null
}

export const FOOTER = (formatLine: string, example: string) =>
  `\n\nYou may show working, but you MUST finish with a final line in exactly this format:\nANSWER: ${formatLine}\nFormat example (not the real answer): ANSWER: ${example}`
