// Zebra-style assignment puzzle with a solver that proves uniqueness.
import { type Generator, type Rng, mkRng, shuffle, int, FOOTER, normInt } from './common'

const CATS = [
  { key: 'name', label: 'name', plural: 'names', vals: ['Alice', 'Bruno', 'Carla', 'Dmitri', 'Elena', 'Farid', 'Greta', 'Hugo', 'Ines'], desc: (v: string) => v },
  { key: 'color', label: 'house colour', plural: 'house colours', vals: ['red', 'blue', 'green', 'yellow', 'white', 'black', 'orange', 'purple', 'pink'], desc: (v: string) => `the ${v}-house resident` },
  { key: 'pet', label: 'pet', plural: 'pets', vals: ['cat', 'dog', 'fish', 'owl', 'rabbit', 'horse', 'parrot', 'turtle', 'goat'], desc: (v: string) => `the ${v} owner` },
  { key: 'drink', label: 'drink', plural: 'drinks', vals: ['tea', 'coffee', 'milk', 'juice', 'water', 'cocoa', 'soda', 'cider', 'lemonade'], desc: (v: string) => `the ${v} drinker` },
  { key: 'job', label: 'job', plural: 'jobs', vals: ['baker', 'doctor', 'pilot', 'painter', 'farmer', 'lawyer', 'chef', 'nurse', 'tailor'], desc: (v: string) => `the ${v}` },
  { key: 'hobby', label: 'hobby', plural: 'hobbies', vals: ['chess', 'golf', 'surfing', 'knitting', 'reading', 'running', 'fishing', 'pottery', 'archery'], desc: (v: string) => `the ${v} enthusiast` }
] as const

type CType = 'same' | 'diff' | 'imm' | 'next' | 'left' | 'gap1' | 'at' | 'notat'
export interface Clue { t: CType, a: number, b: number } // for at/notat b = position (0-based)
const BINARY: CType[] = ['same', 'diff', 'imm', 'next', 'left', 'gap1']
const STRENGTH: Record<CType, number> = { at: 6, same: 5, imm: 4, gap1: 3, next: 3, left: 2, notat: 1, diff: 1 }

function rel(t: CType, p: number, q: number): boolean {
  switch (t) {
    case 'same': return p === q
    case 'diff': return p !== q
    case 'imm': return p + 1 === q
    case 'next': return Math.abs(p - q) === 1
    case 'left': return p < q
    case 'gap1': return Math.abs(p - q) === 2
    default: return true
  }
}

const popcount = (x: number) => {
  let c = 0
  while (x) {
    x &= x - 1
    c++
  }
  return c
}

/** Count solutions (up to `limit`). Domains are position bitmasks per (category, value). */
export function countSolutions(N: number, C: number, clues: Clue[], limit = 2, out?: number[][]): number {
  const V = N * C
  const full = (1 << N) - 1
  // precompute allowed masks per binary clue
  const bin = clues.filter(c => c.t !== 'at' && c.t !== 'notat').map((c) => {
    const ab: number[] = [], ba: number[] = []
    for (let p = 0; p < N; p++) {
      let m1 = 0, m2 = 0
      for (let q = 0; q < N; q++) {
        if (rel(c.t, p, q)) m1 |= 1 << q
        if (rel(c.t, q, p)) m2 |= 1 << q
      }
      ab.push(m1)
      ba.push(m2)
    }
    return { a: c.a, b: c.b, ab, ba }
  })
  const dom0 = new Int32Array(V).fill(full)
  for (const c of clues) {
    if (c.t === 'at') dom0[c.a]! &= 1 << c.b
    if (c.t === 'notat') dom0[c.a]! &= ~(1 << c.b)
  }
  function propagate(dom: Int32Array): boolean {
    let changed = true
    while (changed) {
      changed = false
      for (const c of bin) {
        const da = dom[c.a]!, db = dom[c.b]!
        let na = 0, nb = 0
        for (let p = 0; p < N; p++) {
          if ((da >> p) & 1 && (c.ab[p]! & db)) na |= 1 << p
          if ((db >> p) & 1 && (c.ba[p]! & da)) nb |= 1 << p
        }
        if (!na || !nb) return false
        if (na !== da) {
          dom[c.a] = na
          changed = true
        }
        if (nb !== db) {
          dom[c.b] = nb
          changed = true
        }
      }
      for (let cat = 0; cat < C; cat++) {
        const base = cat * N
        for (let v = 0; v < N; v++) {
          const d = dom[base + v]!
          if (!d) return false
          if ((d & (d - 1)) === 0) {
            for (let w = 0; w < N; w++) {
              if (w !== v && dom[base + w]! & d) {
                dom[base + w]! &= ~d
                changed = true
                if (!dom[base + w]) return false
              }
            }
          }
        }
        for (let p = 0; p < N; p++) {
          let cnt = 0, who = -1
          for (let v = 0; v < N; v++) if ((dom[base + v]! >> p) & 1) {
            cnt++
            who = v
          }
          if (cnt === 0) return false
          if (cnt === 1 && dom[base + who] !== 1 << p) {
            dom[base + who] = 1 << p
            changed = true
          }
        }
      }
    }
    return true
  }
  let found = 0
  function search(dom: Int32Array) {
    if (found >= limit) return
    if (!propagate(dom)) return
    let best = -1, bc = 99
    for (let v = 0; v < V; v++) {
      const pc = popcount(dom[v]!)
      if (pc > 1 && pc < bc) {
        bc = pc
        best = v
      }
    }
    if (best < 0) {
      found++
      if (out) out.push(Array.from(dom, d => 31 - Math.clz32(d)))
      return
    }
    for (let p = 0; p < N; p++) {
      if ((dom[best]! >> p) & 1) {
        const nd = dom.slice()
        nd[best] = 1 << p
        search(nd)
        if (found >= limit) return
      }
    }
  }
  search(dom0)
  return found
}

type Weights = Record<CType, number>
const EASY: Weights = { at: 3, same: 5, imm: 2, next: 2, left: 1, gap1: 1, notat: 1, diff: 1 }
const MED: Weights = { at: 1, same: 3, imm: 2, next: 2, left: 2, gap1: 1, notat: 1, diff: 2 }
const HARD: Weights = { at: 0.3, same: 1.5, imm: 1.5, next: 2, left: 3, gap1: 1.5, notat: 2, diff: 3 }

export const LOGIC_LADDER: { N: number, C: number, w: Weights, strongFirst: boolean, count?: [number, number] }[] = [
  { N: 4, C: 3, w: EASY, strongFirst: false },
  { N: 4, C: 4, w: MED, strongFirst: false },
  { N: 5, C: 4, w: MED, strongFirst: true },
  { N: 5, C: 5, w: HARD, strongFirst: true },
  { N: 6, C: 5, w: HARD, strongFirst: true },
  { N: 7, C: 6, w: HARD, strongFirst: true },
  { N: 8, C: 6, w: HARD, strongFirst: true },
  { N: 9, C: 6, w: HARD, strongFirst: true },
  // counting levels (stretch set): the clues are NOT sufficient; the answer is the number of arrangements that
  // satisfy them, within the given band. Guess-and-check cannot answer this: it needs an exhaustive case split.
  { N: 4, C: 4, w: MED, strongFirst: false, count: [12, 30] },
  { N: 5, C: 4, w: MED, strongFirst: true, count: [20, 60] },
  { N: 5, C: 5, w: HARD, strongFirst: true, count: [40, 120] },
  { N: 6, C: 5, w: HARD, strongFirst: true, count: [60, 200] },
  { N: 6, C: 5, w: HARD, strongFirst: true, count: [1500, 6000] }
]

function describe(N: number, cats: number[], vals: string[][], v: number, cap: boolean): string {
  const c = Math.floor(v / N), i = v % N
  const s = CATS[cats[c]!]!.desc(vals[c]![i]!)
  return cap ? s[0]!.toUpperCase() + s.slice(1) : s
}

function render(N: number, cats: number[], vals: string[][], c: Clue): string {
  const A = describe(N, cats, vals, c.a, true)
  if (c.t === 'at') return `${A} lives in house ${c.b + 1}.`
  if (c.t === 'notat') return `${A} does not live in house ${c.b + 1}.`
  const B = describe(N, cats, vals, c.b, false)
  switch (c.t) {
    case 'same': return `${A} is ${B}.`
    case 'diff': return `${A} is not ${B}.`
    case 'imm': return `${A} lives immediately to the left of ${B}.`
    case 'next': return `${A} lives next to ${B}.`
    case 'left': return `${A} lives somewhere to the left of ${B}.`
    case 'gap1': return `There is exactly one house between ${A} and ${B}.`
  }
  return ''
}

export function buildLogic(level: number, seed: number) {
  const P = LOGIC_LADDER[level - 1]!
  const { N, C } = P
  const r: Rng = mkRng(seed)
  // choose categories (name always included) and N values of each
  const cats = [0, ...shuffle(r, [1, 2, 3, 4, 5]).slice(0, C - 1)]
  const vals = cats.map(ci => shuffle(r, CATS[ci]!.vals).slice(0, N))
  const V = N * C
  const pos: number[] = []
  for (let c = 0; c < C; c++) pos.push(...shuffle(r, [...Array(N).keys()]))
  // all true clues
  const pool: Clue[] = []
  for (let a = 0; a < V; a++) {
    for (let p = 0; p < N; p++) pool.push({ t: p === pos[a] ? 'at' : 'notat', a, b: p })
    for (let b = 0; b < V; b++) {
      if (a === b) continue
      const sameCat = Math.floor(a / N) === Math.floor(b / N)
      for (const t of BINARY) {
        if ((t === 'same' || t === 'diff') && (sameCat || a > b)) continue
        if ((t === 'next' || t === 'gap1') && a > b) continue
        if (rel(t, pos[a]!, pos[b]!)) pool.push({ t, a, b })
      }
    }
  }
  const keyed = pool.filter(c => P.w[c.t] > 0).map(c => ({ c, k: -Math.log(1 - r()) / P.w[c.t] })).sort((x, y) => x.k - y.k).map(x => x.c)
  let clues: Clue[] = []
  let idx = 0
  const step = Math.max(2, Math.floor(V / 4))
  while (true) {
    for (let i = 0; i < step && idx < keyed.length; i++) clues.push(keyed[idx++]!)
    if (countSolutions(N, C, clues) === 1) break
    if (idx >= keyed.length) throw new Error('logic: could not reach uniqueness')
  }
  // minimise
  const order = P.strongFirst
    ? clues.slice().sort((x, y) => STRENGTH[y.t] - STRENGTH[x.t] || r() - 0.5)
    : shuffle(r, clues)
  for (const c of order) {
    const trial = clues.filter(x => x !== c)
    if (countSolutions(N, C, trial) === 1) clues = trial
  }
  let nSolutions = 1
  if (P.count) {
    // drop clues one at a time until the number of consistent arrangements lands in the band
    const [lo, hi] = P.count
    for (let guard = 0; guard < 400 && nSolutions < lo; guard++) {
      const c = clues[int(r, 0, clues.length - 1)]!
      const trial = clues.filter(x => x !== c)
      const n = countSolutions(N, C, trial, hi + 1)
      if (n <= hi) {
        clues = trial
        nSolutions = n
      }
    }
    if (nSolutions < lo) throw new Error('logic: count band not reached')
  }
  clues = shuffle(r, clues)
  const target = int(r, 0, C - 1)
  const inv: string[] = Array(N)
  for (let v = 0; v < N; v++) inv[pos[target * N + v]!] = vals[target]![v]!.toLowerCase()
  const answer = inv.join(',')
  return { N, C, cats, vals, pos, clues, target, answer, r, nSolutions, counting: !!P.count }
}

export const logic: Generator = {
  family: 'logic',
  ladder: LOGIC_LADDER.length,
  generate(level, seed) {
    const built = (() => {
      for (let k = 0; ; k++) {
        try {
          return buildLogic(level, seed + k * 7919)
        } catch (e) {
          if (k > 40) throw e
        }
      }
    })()
    const { N, C, cats, vals, clues, target, answer, r } = built
    if (built.counting) {
      const lines = [
        `There are ${N} houses in a row, numbered 1 to ${N} from left to right. Each house has exactly one resident. Every resident has a different value for each of these attributes:`,
        ...cats.map((ci, c) => `- ${CATS[ci]!.label}: ${shuffle(r, vals[c]!).join(', ')}`),
        '',
        '"Next to" means in an adjacent house. "Immediately to the left of" means in the adjacent house with the lower number. "Somewhere to the left of" means in any house with a lower number.',
        '',
        'Clues:',
        ...clues.map((c, i) => `${i + 1}. ${render(N, cats, vals, c)}`),
        '',
        `The clues do NOT determine a single arrangement. An arrangement assigns every value of every attribute to a house (each house gets exactly one value of each attribute). Two arrangements are different if any house differs in any attribute. Exactly how many different complete arrangements satisfy all the clues?`
      ]
      return {
        prompt: lines.join('\n') + FOOTER('<integer>', '17'),
        answer: String(built.nSolutions),
        meta: { ladder: level, kind: 'count', houses: N, categories: C, clues: clues.length, solutions: built.nSolutions }
      }
    }
    const tc = CATS[cats[target]!]!
    let ex = shuffle(r, vals[target]!).map(s => s.toLowerCase())
    if (ex.join(',') === answer) ex = [...ex.slice(1), ex[0]!]
    const lines = [
      `There are ${N} houses in a row, numbered 1 to ${N} from left to right. Each house has exactly one resident. Every resident has a different value for each of these attributes:`,
      ...cats.map((ci, c) => `- ${CATS[ci]!.label}: ${shuffle(r, vals[c]!).join(', ')}`),
      '',
      '"Next to" means in an adjacent house. "Immediately to the left of" means in the adjacent house with the lower number. "Somewhere to the left of" means in any house with a lower number.',
      '',
      'Clues:',
      ...clues.map((c, i) => `${i + 1}. ${render(N, cats, vals, c)}`),
      '',
      `The clues are all true and determine exactly one arrangement. List the ${tc.plural} for houses 1 to ${N}, in house order.`
    ]
    return {
      prompt: lines.join('\n') + FOOTER(`<${tc.label} for house 1>,<house 2>,...,<house ${N}> (lowercase, comma-separated, no spaces)`, ex.join(',')),
      answer,
      meta: { ladder: level, houses: N, categories: C, clues: clues.length, clueTypes: clues.reduce((m, c) => {
        m[c.t] = (m[c.t] ?? 0) + 1
        return m
      }, {} as Record<string, number>) }
    }
  },
  normalize(raw) {
    if (!raw.includes(',') && /\d/.test(raw)) return normInt(raw) // counting levels answer with an integer
    const parts = raw.toLowerCase().replace(/[.\s"'[\]()]/g, '').split(',').filter(Boolean)
    return parts.length >= 2 ? parts.join(',') : null
  }
}
