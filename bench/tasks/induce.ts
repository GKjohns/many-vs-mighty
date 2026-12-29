// Hidden rule = composition of list ops from a small DSL. Exhaustive search over all programs up to the
// stated length proves that every program consistent with the examples gives the same held-out outputs.
import { type Generator, mkRng, int, FOOTER } from './common'

type L = number[]
interface Op { name: string, f: (x: L) => L }
const mod = (a: number, k: number) => ((a % k) + k) % k

export const OPS: Op[] = [
  { name: 'reverse', f: x => x.slice().reverse() },
  { name: 'sort_asc', f: x => x.slice().sort((a, b) => a - b) },
  { name: 'sort_desc', f: x => x.slice().sort((a, b) => b - a) },
  ...[1, 2, 3, -1, -2].map(k => ({ name: `add(${k})`, f: (x: L) => x.map(v => v + k) })),
  ...[2, 3, -1].map(k => ({ name: `mul(${k})`, f: (x: L) => x.map(v => v * k) })),
  ...[2, 3].map(k => ({ name: `mod(${k})`, f: (x: L) => x.map(v => mod(v, k)) })),
  { name: 'keep_even', f: x => x.filter(v => mod(v, 2) === 0) },
  { name: 'keep_odd', f: x => x.filter(v => mod(v, 2) === 1) },
  { name: 'keep_positive', f: x => x.filter(v => v > 0) },
  { name: 'cumsum', f: (x) => {
    let s = 0
    return x.map(v => (s += v))
  } },
  { name: 'diffs', f: x => x.slice(1).map((v, i) => v - x[i]!) },
  ...[1, 2].map(k => ({ name: `drop_first(${k})`, f: (x: L) => x.slice(k) })),
  ...[1, 2].map(k => ({ name: `drop_last(${k})`, f: (x: L) => x.slice(0, Math.max(0, x.length - k)) })),
  { name: 'dedupe', f: x => x.filter((v, i) => x.indexOf(v) === i) },
  { name: 'rotate_left', f: x => (x.length ? [...x.slice(1), x[0]!] : []) },
  { name: 'swap_pairs', f: (x) => {
    const y = x.slice()
    for (let i = 0; i + 1 < y.length; i += 2) {
      [y[i], y[i + 1]] = [y[i + 1]!, y[i]!]
    }
    return y
  } },
  { name: 'abs', f: x => x.map(v => Math.abs(v)) },
  { name: 'odd_positions', f: x => x.filter((_, i) => i % 2 === 0) },
  { name: 'even_positions', f: x => x.filter((_, i) => i % 2 === 1) },
  { name: 'running_max', f: (x) => {
    let m = -Infinity
    return x.map(v => (m = Math.max(m, v)))
  } }
]

const DSL_DOC = `- reverse: reverse the list
- sort_asc / sort_desc: sort ascending / descending
- add(k), k in {1, 2, 3, -1, -2}: add k to every element
- mul(k), k in {2, 3, -1}: multiply every element by k
- mod(k), k in {2, 3}: replace every element by its non-negative remainder mod k (so -1 mod 3 = 2)
- keep_even / keep_odd: keep only the even / odd elements (by value), preserving order
- keep_positive: keep only elements greater than 0
- cumsum: running sum (element i becomes the sum of elements 1..i)
- diffs: adjacent differences (x2-x1, x3-x2, ...); the result is one shorter
- drop_first(k), k in {1, 2}: remove the first k elements
- drop_last(k), k in {1, 2}: remove the last k elements
- dedupe: remove repeated values, keeping the first occurrence of each
- rotate_left: move the first element to the end
- swap_pairs: swap elements 1 and 2, 3 and 4, and so on (a trailing unpaired element stays)
- abs: absolute value of every element
- odd_positions / even_positions: keep the 1st, 3rd, 5th, ... / the 2nd, 4th, 6th, ... elements
- running_max: element i becomes the maximum of elements 1..i`

const sig = (ls: L[]) => ls.map(l => l.join(',')).join('|')
const unsig = (s: string): L[] => s.split('|').map(p => (p === '' ? [] : p.split(',').map(Number)))

/** Exhaustive check. Returns the minimal depth at which the target example-signature is reachable and
 *  whether every program of length <= maxDepth matching the examples agrees on the held-out outputs. */
export function checkUnique(inputs: L[], nEx: number, targetOut: L[], maxDepth: number): { minDepth: number, unique: boolean } {
  const tEx = sig(targetOut.slice(0, nEx))
  const tAll = sig(targetOut)
  const exPrefix = (s: string) => {
    let n = 0, i = -1
    while (n < nEx) {
      i = s.indexOf('|', i + 1)
      if (i < 0) return s
      n++
    }
    return s.slice(0, i)
  }
  let frontier = [sig(inputs)]
  const seen = new Set<string>(frontier)
  let minDepth = -1
  let unique = true
  for (let d = 1; d <= maxDepth; d++) {
    const next: string[] = []
    const last = d === maxDepth
    for (const s of frontier) {
      const ls = unsig(s)
      for (const op of OPS) {
        const ns = sig(ls.map(op.f))
        if (!last) {
          if (seen.has(ns)) continue
          seen.add(ns)
          next.push(ns)
        }
        if (exPrefix(ns) === tEx) {
          if (minDepth < 0) minDepth = d
          if (ns !== tAll) unique = false
        }
      }
    }
    if (!unique) return { minDepth, unique }
    frontier = next
  }
  return { minDepth, unique }
}

export const INDUCE_LADDER = [1, 2, 3, 4, 5]
const N_EX = 5, N_HELD = 2

export const induce: Generator = {
  family: 'induce',
  ladder: INDUCE_LADDER.length,
  generate(level, seed) {
    const depth = INDUCE_LADDER[level - 1]!
    const r = mkRng(seed)
    for (let attempt = 0; attempt < 400; attempt++) {
      const prog = Array.from({ length: depth }, () => OPS[int(r, 0, OPS.length - 1)]!)
      const inputs = Array.from({ length: N_EX + N_HELD }, () => {
        const n = int(r, 6, 8)
        const base = Array.from({ length: n }, () => int(r, -6, 9))
        if (r() < 0.6) base[int(r, 0, n - 1)] = base[int(r, 0, n - 1)]! // encourage a duplicate
        return base
      })
      const outs = inputs.map(x => prog.reduce((acc, op) => op.f(acc), x))
      // reject degenerate rules
      if (outs.filter(o => o.length < 2).length > 1) continue
      if (outs.slice(N_EX).some(o => o.length < 2)) continue
      if (new Set(outs.flat()).size < 5) continue
      if (sig(outs) === sig(inputs)) continue
      const { minDepth, unique } = checkUnique(inputs, N_EX, outs, depth)
      if (minDepth !== depth || !unique) continue
      const fmt = (l: L) => `[${l.join(', ')}]`
      const prompt = [
        `A hidden rule transforms a list of integers into another list. The rule is a sequence of between 1 and ${depth} operations, applied left to right, each chosen from this fixed set (repeats allowed):`,
        DSL_DOC,
        '',
        'Examples of the rule:',
        ...inputs.slice(0, N_EX).map((x, i) => `${fmt(x)} -> ${fmt(outs[i]!)}`),
        '',
        'Apply the same rule to these two inputs:',
        `A: ${fmt(inputs[N_EX]!)}`,
        `B: ${fmt(inputs[N_EX + 1]!)}`
      ].join('\n') + FOOTER('[[<output for A>],[<output for B>]] (a JSON array of two integer arrays)', '[[3,1,4],[1,5]]')
      return {
        prompt,
        answer: JSON.stringify(outs.slice(N_EX)),
        meta: { ladder: level, depth, program: prog.map(p => p.name), attempts: attempt + 1 }
      }
    }
    throw new Error(`induce: no instance for level ${level} seed ${seed}`)
  },
  normalize(raw) {
    const groups = raw.match(/\[[^[\]]*\]/g)
    if (!groups || groups.length !== 2) return null
    const lists: number[][] = []
    for (const g of groups) {
      const inner = g.slice(1, -1).trim()
      const nums = inner === '' ? [] : inner.split(/[,\s]+/).filter(Boolean).map(Number)
      if (nums.some(n => !Number.isInteger(n))) return null
      lists.push(nums.map(n => n + 0))
    }
    return JSON.stringify(lists)
  }
}
