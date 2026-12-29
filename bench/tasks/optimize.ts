// Knapsack with side constraints; optimum found by exhaustive branch and bound (exact).
import { type Generator, mkRng, int, FOOTER, normInt } from './common'

export const OPT_LADDER = [
  { n: 8, cats: 3, conflicts: 1, requires: 0, volume: false },
  { n: 11, cats: 3, conflicts: 2, requires: 1, volume: false },
  { n: 14, cats: 4, conflicts: 3, requires: 1, volume: false },
  { n: 17, cats: 4, conflicts: 4, requires: 2, volume: true },
  { n: 21, cats: 4, conflicts: 5, requires: 2, volume: true },
  { n: 26, cats: 5, conflicts: 6, requires: 3, volume: true },
  { n: 34, cats: 5, conflicts: 8, requires: 4, volume: true },
  { n: 44, cats: 5, conflicts: 10, requires: 5, volume: true },
  // counting levels (stretch set): how many feasible subsets reach at least a threshold value
  { n: 12, cats: 3, conflicts: 2, requires: 1, volume: false, count: [15, 40] },
  { n: 15, cats: 4, conflicts: 3, requires: 2, volume: true, count: [30, 80] },
  { n: 18, cats: 4, conflicts: 4, requires: 2, volume: true, count: [60, 160] },
  // exact asymmetric TSP on a random cost matrix (no geometry to lean on); optimum by Held-Karp
  { n: 11, cats: 0, conflicts: 0, requires: 0, volume: false, tsp: true },
  { n: 14, cats: 0, conflicts: 0, requires: 0, volume: false, tsp: true },
  { n: 17, cats: 0, conflicts: 0, requires: 0, volume: false, tsp: true },
  { n: 21, cats: 4, conflicts: 5, requires: 2, volume: true, count: [600, 2500] }
] as { n: number, cats: number, conflicts: number, requires: number, volume: boolean, count?: [number, number], tsp?: boolean }[]

export interface Inst {
  n: number
  w: number[]
  v: number[]
  vol: number[]
  cat: number[]
  capW: number
  capVol: number
  catMax: number[]
  conflicts: [number, number][]
  requires: [number, number][] // [a, b]: a requires b
}

export function solve(I0: Inst): { best: number, second: number } {
  // work in value-density order so the fractional-knapsack bound is tight; item ids are remapped
  const ord = [...Array(I0.n).keys()].sort((a, b) => I0.v[b]! / I0.w[b]! - I0.v[a]! / I0.w[a]!)
  const pos = new Array(I0.n)
  ord.forEach((o, i) => {
    pos[o] = i
  })
  const n = I0.n
  const w = ord.map(o => I0.w[o]!), v = ord.map(o => I0.v[o]!), vol = ord.map(o => I0.vol[o]!), cat = ord.map(o => I0.cat[o]!)
  const conf: number[][] = Array.from({ length: n }, () => []), req: number[][] = Array.from({ length: n }, () => [])
  for (const [a, b] of I0.conflicts) {
    conf[pos[a]]!.push(pos[b])
    conf[pos[b]]!.push(pos[a])
  }
  for (const [a, b] of I0.requires) req[pos[a]]!.push(pos[b])
  const taken = new Uint8Array(n)
  const catCnt = new Array(I0.catMax.length).fill(0)
  let best = -1, second = -1
  // upper bound: fractional knapsack on weight alone over the remaining items (ignores the other constraints)
  const bound = (i: number, room: number): number => {
    let b = 0
    for (let k = i; k < n && room > 0; k++) {
      if (w[k]! <= room) {
        b += v[k]!
        room -= w[k]!
      } else {
        b += v[k]! * room / w[k]!
        room = 0
      }
    }
    return Math.floor(b)
  }
  function rec(i: number, cw: number, cvol: number, val: number) {
    if (second >= 0 && val + bound(i, I0.capW - cw) <= second) return // cannot beat the runner-up
    if (i === n) {
      for (let a = 0; a < n; a++) if (taken[a]) for (const b of req[a]!) if (!taken[b]) return
      if (val > best) {
        second = best
        best = val
      } else if (val < best && val > second) second = val
      return
    }
    const c = cat[i]!
    if (cw + w[i]! <= I0.capW && cvol + vol[i]! <= I0.capVol && catCnt[c] < I0.catMax[c]! && !conf[i]!.some(o => taken[o])) {
      taken[i] = 1
      catCnt[c]++
      rec(i + 1, cw + w[i]!, cvol + vol[i]!, val + v[i]!)
      taken[i] = 0
      catCnt[c]--
    }
    rec(i + 1, cw, cvol, val)
  }
  rec(0, 0, 0, 0)
  return { best, second }
}

/** Plain enumeration, for cross-checking the branch and bound on small instances. */
export function bruteForce(I: Inst): number {
  let best = -1
  for (let m = 0; m < 1 << I.n; m++) {
    let w = 0, vol = 0, val = 0
    const cc = new Array(I.catMax.length).fill(0)
    for (let i = 0; i < I.n; i++) if ((m >> i) & 1) {
      w += I.w[i]!
      vol += I.vol[i]!
      val += I.v[i]!
      cc[I.cat[i]!]++
    }
    if (w > I.capW || vol > I.capVol || cc.some((c, k) => c > I.catMax[k]!)) continue
    if (I.conflicts.some(([a, b]) => (m >> a) & 1 && (m >> b) & 1)) continue
    if (I.requires.some(([a, b]) => (m >> a) & 1 && !((m >> b) & 1))) continue
    if (val > best) best = val
  }
  return best
}

/** Total value of every feasible subset (plain enumeration; n <= 22). */
export function feasibleValues(I: Inst): number[] {
  const out: number[] = []
  for (let m = 0; m < 1 << I.n; m++) {
    let w = 0, vol = 0, val = 0
    const cc = new Array(I.catMax.length).fill(0)
    let ok = true
    for (let i = 0; i < I.n && ok; i++) if ((m >> i) & 1) {
      w += I.w[i]!
      vol += I.vol[i]!
      val += I.v[i]!
      if (++cc[I.cat[i]!] > I.catMax[I.cat[i]!]! || w > I.capW || vol > I.capVol) ok = false
    }
    if (!ok) continue
    if (I.conflicts.some(([a, b]) => (m >> a) & 1 && (m >> b) & 1)) continue
    if (I.requires.some(([a, b]) => (m >> a) & 1 && !((m >> b) & 1))) continue
    out.push(val)
  }
  return out
}

function greedy(I: Inst): number {
  const order = [...Array(I.n).keys()].sort((a, b) => I.v[b]! / I.w[b]! - I.v[a]! / I.w[a]!)
  let mask = 0, w = 0, vol = 0, val = 0
  const catCnt = new Array(I.catMax.length).fill(0)
  for (const i of order) {
    if (w + I.w[i]! > I.capW || vol + I.vol[i]! > I.capVol || catCnt[I.cat[i]!] >= I.catMax[I.cat[i]!]!) continue
    if (I.conflicts.some(([a, b]) => (a === i && (mask >> b) & 1) || (b === i && (mask >> a) & 1))) continue
    if (I.requires.some(([a, b]) => a === i && !((mask >> b) & 1))) continue
    mask |= 1 << i
    w += I.w[i]!
    vol += I.vol[i]!
    val += I.v[i]!
    catCnt[I.cat[i]!]++
  }
  return val
}

/** Held-Karp: exact minimum cost of a closed tour through all cities. */
export function heldKarp(d: number[][]): number {
  const n = d.length, full = 1 << (n - 1)
  const dp = new Float64Array(full * (n - 1)).fill(Infinity) // dp[mask][j]: start at city 0, visit mask (cities 1..n-1), end at j+1
  for (let j = 0; j < n - 1; j++) dp[(1 << j) * (n - 1) + j] = d[0]![j + 1]!
  for (let mask = 1; mask < full; mask++) {
    for (let j = 0; j < n - 1; j++) {
      const cur = dp[mask * (n - 1) + j]!
      if (!((mask >> j) & 1) || cur === Infinity) continue
      for (let k = 0; k < n - 1; k++) {
        if ((mask >> k) & 1) continue
        const nm = mask | (1 << k), v = cur + d[j + 1]![k + 1]!
        if (v < dp[nm * (n - 1) + k]!) dp[nm * (n - 1) + k] = v
      }
    }
  }
  let best = Infinity
  for (let j = 0; j < n - 1; j++) best = Math.min(best, dp[(full - 1) * (n - 1) + j]! + d[j + 1]![0]!)
  return best
}

function nearestNeighbour(d: number[][]): number {
  const n = d.length, seen = new Set([0])
  let cur = 0, tot = 0
  while (seen.size < n) {
    let b = -1
    for (let j = 0; j < n; j++) if (!seen.has(j) && (b < 0 || d[cur]![j]! < d[cur]![b]!)) b = j
    tot += d[cur]![b]!
    cur = b
    seen.add(b)
  }
  return tot + d[cur]![0]!
}

const CAT_NAMES = ['tools', 'food', 'optics', 'medical', 'comms']

export const optimize: Generator = {
  family: 'optimize',
  ladder: OPT_LADDER.length,
  generate(level, seed) {
    const P = OPT_LADDER[level - 1]!
    const r = mkRng(seed)
    if (P.tsp) {
      for (let attempt = 0; attempt < 200; attempt++) {
        const n = P.n
        const d = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 0 : int(r, 10, 99))))
        const best = heldKarp(d), nn = nearestNeighbour(d)
        if (nn - best < 25) continue // nearest-neighbour must be clearly suboptimal
        const name = (i: number) => 'C' + (i + 1)
        const prompt = [
          `There are ${n} cities, ${name(0)} to ${name(n - 1)}. Travel costs are one-way and not symmetric: the table gives the cost of going FROM the row city TO the column city.`,
          '',
          'from\\to | ' + d.map((_, j) => name(j)).join(' | '),
          ...d.map((row, i) => name(i) + ' | ' + row.map((x, j) => (i === j ? '-' : String(x))).join(' | ')),
          '',
          `A tour starts at ${name(0)}, visits every other city exactly once, and returns to ${name(0)}. What is the minimum possible total cost of a tour?`
        ].join('\n') + FOOTER('<integer>', '412')
        return { prompt, answer: String(best), meta: { ladder: level, kind: 'tsp', cities: n, optimum: best, nearestNeighbour: nn } }
      }
      throw new Error('optimize: no tsp instance')
    }
    for (let attempt = 0; attempt < 500; attempt++) {
      const n = P.n
      const w = Array.from({ length: n }, () => int(r, 3, 24))
      // value loosely correlated with weight so that density ordering is not decisive
      const v = w.map(x => Math.max(4, Math.round(x * (1.6 + r() * 1.2) + int(r, -4, 6))))
      const vol = Array.from({ length: n }, () => (P.volume ? int(r, 2, 15) : 0))
      const cat = Array.from({ length: n }, () => int(r, 0, P.cats - 1))
      const capW = Math.round(w.reduce((s, x) => s + x, 0) * (0.36 + r() * 0.1))
      const capVol = P.volume ? Math.round(vol.reduce((s, x) => s + x, 0) * (0.4 + r() * 0.1)) : 1e9
      const catMax = Array.from({ length: P.cats }, (_, c) => Math.max(1, Math.ceil(cat.filter(x => x === c).length * 0.5)))
      const pairs = new Set<string>()
      const mk = (cnt: number): [number, number][] => {
        const out: [number, number][] = []
        while (out.length < cnt) {
          const a = int(r, 0, n - 1), b = int(r, 0, n - 1)
          if (a === b || pairs.has(`${Math.min(a, b)}-${Math.max(a, b)}`)) continue
          pairs.add(`${Math.min(a, b)}-${Math.max(a, b)}`)
          out.push([a, b])
        }
        return out
      }
      const conflicts = mk(P.conflicts), requires = mk(P.requires)
      const I: Inst = { n, w, v, vol, cat, capW, capVol, catMax, conflicts, requires }
      const { best, second } = solve(I)
      let threshold = 0, nAtLeast = 0
      if (P.count) {
        const vals = feasibleValues(I).sort((a, b) => b - a)
        const k = int(r, P.count[0], P.count[1])
        if (vals.length <= k) continue
        threshold = vals[k - 1]!
        nAtLeast = vals.filter(x => x >= threshold).length
        if (nAtLeast > P.count[1] * 1.15) continue
      }
      if (best <= 0 || greedy(I) === best) continue
      if (second < 0 || best - second > 6) continue // a near-miss runner-up exists
      const id = (i: number) => `I${i + 1}`
      const rows = w.map((_, i) => `${id(i)} | ${w[i]} | ${P.volume ? vol[i] + ' | ' : ''}${v[i]} | ${CAT_NAMES[cat[i]!]}`)
      const cons = [
        `- Total weight must be at most ${capW}.`,
        ...(P.volume ? [`- Total volume must be at most ${capVol}.`] : []),
        ...catMax.map((m, c) => `- At most ${m} item${m > 1 ? 's' : ''} from category ${CAT_NAMES[c]}.`),
        ...conflicts.map(([a, b]) => `- ${id(a)} and ${id(b)} cannot both be chosen.`),
        ...requires.map(([a, b]) => `- ${id(a)} can only be chosen if ${id(b)} is also chosen.`)
      ]
      const prompt = [
        'Choose a subset of these items (each item at most once) to maximise total value, subject to all the constraints.',
        '',
        `item | weight | ${P.volume ? 'volume | ' : ''}value | category`,
        ...rows,
        '',
        'Constraints:',
        ...cons,
        '',
        P.count
          ? `A subset is feasible if it satisfies every constraint above. Exactly how many different feasible subsets have a total value of at least ${threshold}?`
          : 'What is the maximum achievable total value?'
      ].join('\n').replace(P.count ? 'Choose a subset of these items (each item at most once) to maximise total value, subject to all the constraints.' : '\u0000', 'Consider subsets of these items (each item at most once), subject to all the constraints below.') + FOOTER('<integer>', P.count ? '23' : '214')
      if (P.count) return { prompt, answer: String(nAtLeast), inst: I, meta: { ladder: level, kind: 'count', items: n, threshold, optimum: best, count: nAtLeast, volume: P.volume } }
      return { prompt, answer: String(best), inst: I, meta: { ladder: level, items: n, optimum: best, runnerUp: second, greedy: greedy(I), volume: P.volume } }
    }
    throw new Error('optimize: no instance')
  },
  normalize: normInt
}
