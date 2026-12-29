// Hand-execute a small register program with loops and branches.
import { type Generator, type Rng, mkRng, int, pick, FOOTER, normInt } from './common'

const REGS = ['a', 'b', 'c', 'd'] as const
type Env = Record<string, number>
interface SetS { k: 'set', reg: string, text: string, ev: (e: Env) => number }
interface IfS { k: 'if', text: string, cond: (e: Env) => boolean, then: SetS, else: SetS }
interface LoopS { k: 'loop', v: string, n: number, body: Stmt[] }
type Stmt = SetS | IfS | LoopS

const PRIMES = [7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97, 101, 127, 151, 211, 307, 401, 503, 601, 701, 809, 907, 997, 2003, 4001, 6007, 9973]

export const TRACE_LADDER = [
  { outer: 4, inner: 0, body: 3, innerBody: 0, modMax: 31 },
  { outer: 8, inner: 0, body: 4, innerBody: 0, modMax: 47 },
  { outer: 6, inner: 3, body: 3, innerBody: 2, modMax: 97 },
  { outer: 8, inner: 4, body: 3, innerBody: 3, modMax: 97 },
  { outer: 10, inner: 5, body: 4, innerBody: 3, modMax: 211 },
  { outer: 14, inner: 6, body: 4, innerBody: 4, modMax: 997 },
  { outer: 20, inner: 8, body: 5, innerBody: 5, modMax: 997 },
  { outer: 30, inner: 10, body: 5, innerBody: 5, modMax: 9973 }
]

function mkSet(r: Rng, counters: string[], modMax: number, reg?: string): SetS {
  const x = reg ?? pick(r, REGS)
  const y = pick(r, REGS), z = pick(r, REGS.filter(q => q !== y))
  const m = pick(r, PRIMES.filter(p => p <= modMax && p >= Math.min(11, modMax)))
  const p = int(r, 2, 7), q = int(r, 1, 9)
  const form = int(r, 0, counters.length ? 3 : 2)
  if (form === 0) return { k: 'set', reg: x, text: `${x} = (${p} * ${y} + ${z}) mod ${m}`, ev: e => (p * e[y]! + e[z]!) % m }
  if (form === 1) return { k: 'set', reg: x, text: `${x} = (${y} * ${z} + ${q}) mod ${m}`, ev: e => (e[y]! * e[z]! + q) % m }
  if (form === 2) return { k: 'set', reg: x, text: `${x} = (${x} + ${p} * ${y} + ${q}) mod ${m}`, ev: e => (e[x]! + p * e[y]! + q) % m }
  const c = pick(r, counters)
  return { k: 'set', reg: x, text: `${x} = (${y} + ${p} * ${c} + ${z}) mod ${m}`, ev: e => (e[y]! + p * e[c]! + e[z]!) % m }
}

function mkIf(r: Rng, counters: string[], modMax: number): IfS {
  const y = pick(r, REGS), z = pick(r, REGS.filter(q => q !== y))
  const form = int(r, 0, counters.length ? 2 : 1)
  let text: string, cond: (e: Env) => boolean
  if (form === 0) {
    const k = pick(r, [2, 3]), rr = int(r, 0, k - 1)
    text = `${y} mod ${k} == ${rr}`
    cond = e => e[y]! % k === rr
  } else if (form === 1) {
    text = `${y} > ${z}`
    cond = e => e[y]! > e[z]!
  } else {
    const c = pick(r, counters)
    text = `(${y} + ${c}) mod 2 == 0`
    cond = e => (e[y]! + e[c]!) % 2 === 0
  }
  return { k: 'if', text, cond, then: mkSet(r, counters, modMax), else: mkSet(r, counters, modMax) }
}

function mkBody(r: Rng, n: number, counters: string[], modMax: number): Stmt[] {
  const out: Stmt[] = []
  const nIf = n >= 3 ? 1 + (n >= 4 && r() < 0.5 ? 1 : 0) : (r() < 0.5 ? 1 : 0)
  const ifAt = new Set<number>()
  while (ifAt.size < nIf) ifAt.add(int(r, 0, n - 1))
  for (let i = 0; i < n; i++) out.push(ifAt.has(i) ? mkIf(r, counters, modMax) : mkSet(r, counters, modMax))
  return out
}

function run(stmts: Stmt[], env: Env, counter: { steps: number }) {
  for (const s of stmts) {
    if (s.k === 'set') {
      env[s.reg] = s.ev(env)
      counter.steps++
    } else if (s.k === 'if') {
      const t = s.cond(env) ? s.then : s.else
      env[t.reg] = t.ev(env)
      counter.steps += 2
    } else for (let i = 1; i <= s.n; i++) {
      env[s.v] = i
      run(s.body, env, counter)
    }
  }
}

function render(stmts: Stmt[], ind: string, out: string[]) {
  for (const s of stmts) {
    if (s.k === 'set') out.push(ind + s.text)
    else if (s.k === 'if') out.push(`${ind}if ${s.text}:`, `${ind}    ${s.then.text}`, `${ind}else:`, `${ind}    ${s.else.text}`)
    else {
      out.push(`${ind}for ${s.v} = 1 to ${s.n}:`)
      render(s.body, ind + '    ', out)
    }
  }
}

export const trace: Generator = {
  family: 'trace',
  ladder: TRACE_LADDER.length,
  generate(level, seed) {
    const P = TRACE_LADDER[level - 1]!
    const r = mkRng(seed)
    for (let attempt = 0; attempt < 200; attempt++) {
      const init: Env = {}
      for (const g of REGS) init[g] = int(r, 1, 9)
      const body = mkBody(r, P.body, ['i'], P.modMax)
      if (P.inner) {
        const inner: LoopS = { k: 'loop', v: 'j', n: P.inner, body: mkBody(r, P.innerBody, ['i', 'j'], P.modMax) }
        body.splice(int(r, 1, body.length), 0, inner)
      }
      const prog: Stmt[] = [{ k: 'loop', v: 'i', n: P.outer, body }]
      const env = { ...init }
      const counter = { steps: 0 }
      run(prog, env, counter)
      // reject programs where a register is never written or the state collapses
      const written = new Set<string>()
      const walk = (ss: Stmt[]) => ss.forEach(s => s.k === 'set' ? written.add(s.reg) : s.k === 'if' ? (written.add(s.then.reg), written.add(s.else.reg)) : walk(s.body))
      walk(prog)
      if (written.size < 3) continue
      if (REGS.filter(g => env[g] === 0).length >= 2) continue
      const lines: string[] = [REGS.map(g => `${g} = ${init[g]}`).join('\n')]
      render(prog, '', lines)
      const sum = REGS.reduce((s, g) => s + env[g]!, 0)
      const prompt = [
        'Execute this program by hand, exactly. All variables are non-negative integers. "x mod m" is the remainder of x divided by m. "for i = 1 to n" runs its indented body n times with i = 1, 2, ..., n. Statements run in order, and each assignment uses the current values of the variables.',
        '',
        '```',
        ...lines,
        '```',
        '',
        'After the program finishes, what is a + b + c + d?'
      ].join('\n') + FOOTER('<integer>', '137')
      return { prompt, answer: String(sum), meta: { ladder: level, steps: counter.steps, final: REGS.map(g => env[g]), ...P } }
    }
    throw new Error('trace: no instance')
  },
  normalize: normInt
}
