// Generated fact base with distractors, either/or facts resolved by negations, and inverse lookups.
// The answer is resolved by code from the rendered facts themselves, which proves it is determined.
import { type Generator, type Rng, mkRng, int, pick, shuffle, FOOTER } from './common'

const RELS = ['manager', 'mentor', 'landlord', 'doctor', 'tutor', 'sponsor'] as const
const ATTRS = { hometown: ['Arden', 'Brill', 'Corvo', 'Dunmere', 'Eastwick', 'Farrow', 'Glenholt', 'Harrow', 'Ingle', 'Jarrow', 'Kessel', 'Lowick'], instrument: ['cello', 'flute', 'harp', 'oboe', 'piano', 'viola', 'banjo', 'tuba', 'lute', 'sitar', 'organ', 'fiddle'] } as const

export const HOP_LADDER = [
  { hops: 3, people: 24, facts: 70, either: 0, inverse: 0 },
  { hops: 5, people: 32, facts: 110, either: 1, inverse: 1 },
  { hops: 7, people: 40, facts: 150, either: 2, inverse: 2 },
  { hops: 9, people: 48, facts: 190, either: 3, inverse: 3 },
  { hops: 12, people: 56, facts: 240, either: 4, inverse: 4 },
  { hops: 16, people: 64, facts: 300, either: 6, inverse: 6 },
  { hops: 24, people: 80, facts: 400, either: 9, inverse: 9 },
  { hops: 32, people: 96, facts: 500, either: 12, inverse: 12 },
  // count levels: the question asks how many people share the final person's attribute value
  { hops: 12, people: 72, facts: 330, either: 4, inverse: 4, count: true },
  { hops: 20, people: 110, facts: 520, either: 7, inverse: 7, count: true }
] as { hops: number, people: number, facts: number, either: number, inverse: number, count?: boolean }[]

function names(r: Rng, n: number): string[] {
  const on = ['B', 'D', 'F', 'G', 'K', 'L', 'M', 'N', 'R', 'S', 'T', 'V'], vow = ['a', 'e', 'i', 'o'], mid = ['l', 'r', 'n', 'm', 'v', 's'], end = ['n', 'r', 's', 'l', 'k', '']
  const out = new Set<string>()
  // clusters of near-identical names make lookups error-prone
  while (out.size < n) {
    const stem = pick(r, on) + pick(r, vow) + pick(r, mid)
    for (let k = 0; k < 3 && out.size < n; k++) out.add(stem + pick(r, vow) + pick(r, end))
  }
  return shuffle(r, [...out])
}

type Fact
  = | { k: 'is', p: number, rel: string, q: number }
    | { k: 'either', p: number, rel: string, q: number, q2: number }
    | { k: 'not', p: number, rel: string, q: number }
    | { k: 'attr', p: number, attr: string, val: string }

type Hop = { dir: 'fwd' | 'inv', rel: string }

/** Resolve the query from facts alone. Returns null if anything is undetermined or ambiguous. */
export function resolve(facts: Fact[], nPeople: number, start: number, hops: Hop[], attr: string): string | null {
  const relOf = (p: number, rel: string): number | null => {
    const def = facts.filter(f => f.k === 'is' && f.p === p && f.rel === rel) as Extract<Fact, { k: 'is' }>[]
    const eit = facts.filter(f => f.k === 'either' && f.p === p && f.rel === rel) as Extract<Fact, { k: 'either' }>[]
    const nots = new Set(facts.filter(f => f.k === 'not' && f.p === p && f.rel === rel).map(f => (f as { q: number }).q))
    const cands = new Set<number>()
    for (const d of def) cands.add(d.q)
    for (const e of eit) {
      const live = [e.q, e.q2].filter(x => !nots.has(x))
      if (live.length !== 1) return -1
      cands.add(live[0]!)
    }
    if (cands.size === 0) return null
    if (cands.size > 1) return -1
    return [...cands][0]!
  }
  let cur = start
  for (const h of hops) {
    if (h.dir === 'fwd') {
      const q = relOf(cur, h.rel)
      if (q === null || q < 0) return null
      cur = q
    } else {
      const who: number[] = []
      for (let p = 0; p < nPeople; p++) {
        const q = relOf(p, h.rel)
        if (q === -1) return null
        if (q === cur) who.push(p)
      }
      if (who.length !== 1) return null
      cur = who[0]!
    }
  }
  const a = facts.filter(f => f.k === 'attr' && f.p === cur && f.attr === attr) as Extract<Fact, { k: 'attr' }>[]
  return a.length === 1 ? a[0]!.val : null
}

export const multihop: Generator = {
  family: 'multihop',
  ladder: HOP_LADDER.length,
  generate(level, seed) {
    const P = HOP_LADDER[level - 1]!
    const r = mkRng(seed)
    for (let attempt = 0; attempt < 300; attempt++) {
      const nm = names(r, P.people)
      const N = P.people
      const facts: Fact[] = []
      const has = new Set<string>() // `${p}|${rel}` already defined
      const targetUsed = new Set<string>() // `${rel}|${q}`: someone has rel -> q (definite, either-option, or reserved)
      const chain = shuffle(r, [...Array(N).keys()]).slice(0, P.hops + 1) // distinct people along the path
      const kinds = shuffle(r, [...Array(P.hops).keys()])
      const invAt = new Set(kinds.slice(0, P.inverse)), eitherAt = new Set(kinds.slice(P.inverse, P.inverse + P.either))
      const hops: Hop[] = []
      let ok = true
      for (let h = 0; h < P.hops && ok; h++) {
        const from = chain[h]!, to = chain[h + 1]!
        const rel = pick(r, RELS)
        if (invAt.has(h)) {
          // "the person whose rel is `from`" = to; so fact: to's rel is from, and nobody else may have rel -> from
          if (has.has(`${to}|${rel}`) || targetUsed.has(`${rel}|${from}`)) {
            ok = false
            break
          }
          facts.push({ k: 'is', p: to, rel, q: from })
          has.add(`${to}|${rel}`)
          targetUsed.add(`${rel}|${from}`)
          hops.push({ dir: 'inv', rel })
        } else {
          if (has.has(`${from}|${rel}`)) {
            ok = false
            break
          }
          has.add(`${from}|${rel}`)
          if (eitherAt.has(h)) {
            const decoy = pick(r, [...Array(N).keys()].filter(x => x !== to && x !== from))
            const [q, q2] = r() < 0.5 ? [to, decoy] : [decoy, to]
            facts.push({ k: 'either', p: from, rel, q, q2 }, { k: 'not', p: from, rel, q: decoy })
            targetUsed.add(`${rel}|${decoy}`)
          } else facts.push({ k: 'is', p: from, rel, q: to })
          targetUsed.add(`${rel}|${to}`)
          hops.push({ dir: 'fwd', rel })
        }
      }
      if (!ok) continue
      // inverse-hop targets must stay unique: block them for distractors
      const blocked = new Set<string>()
      hops.forEach((h, i) => {
        if (h.dir === 'inv') blocked.add(`${h.rel}|${chain[i]}`)
      })
      const attr = pick(r, Object.keys(ATTRS) as (keyof typeof ATTRS)[])
      // attributes for everybody (both kinds), so the final lookup has many near neighbours
      for (let p = 0; p < N; p++) for (const a of Object.keys(ATTRS) as (keyof typeof ATTRS)[]) facts.push({ k: 'attr', p, attr: a, val: pick(r, ATTRS[a]) })
      // distractors
      let guard = 0
      while (facts.length < P.facts && guard++ < 5000) {
        const p = int(r, 0, N - 1), rel = pick(r, RELS)
        const q = int(r, 0, N - 1)
        if (q === p) continue
        const roll = r()
        if (roll < 0.22) {
          // negation distractor consistent with everything: p's rel is not q (only if q is not p's actual/possible rel)
          const clash = facts.some(f => (f.k === 'is' || f.k === 'either') && f.p === p && f.rel === rel && (f.q === q || (f.k === 'either' && f.q2 === q)))
          if (!clash) facts.push({ k: 'not', p, rel, q })
          continue
        }
        if (has.has(`${p}|${rel}`) || blocked.has(`${rel}|${q}`)) continue
        has.add(`${p}|${rel}`)
        if (roll < 0.34) {
          const q2 = int(r, 0, N - 1)
          if (q2 === p || q2 === q || blocked.has(`${rel}|${q2}`)) {
            has.delete(`${p}|${rel}`)
            continue
          }
          facts.push({ k: 'either', p, rel, q, q2 }, { k: 'not', p, rel, q: q2 })
        } else facts.push({ k: 'is', p, rel, q })
      }
      const start = chain[0]!
      const ans = resolve(facts, N, start, hops, attr)
      if (ans === null) continue
      // truth check: resolver must agree with the constructed chain
      const truth = (facts.find(f => f.k === 'attr' && f.p === chain[P.hops] && f.attr === attr) as { val: string }).val
      if (ans !== truth) throw new Error('multihop: resolver disagrees with construction')
      const rf = (f: Fact) => f.k === 'is'
        ? `${nm[f.p]}'s ${f.rel} is ${nm[f.q]}.`
        : f.k === 'either'
          ? `${nm[f.p]}'s ${f.rel} is either ${nm[f.q]} or ${nm[f.q2]}.`
          : f.k === 'not'
            ? `${nm[f.p]}'s ${f.rel} is not ${nm[f.q]}.`
            : `${nm[f.p]}'s ${f.attr} is ${f.val}.`
      let phrase = nm[start]!
      for (const h of hops) phrase = h.dir === 'fwd' ? `the ${h.rel} of ${phrase}` : `the person whose ${h.rel} is ${phrase}`
      const count = P.count ? facts.filter(f => f.k === 'attr' && f.attr === attr && f.val === ans).length : 0
      const prompt = [
        'Below is a list of facts about a group of people. Each person has at most one manager, mentor, landlord, doctor, tutor and sponsor. The list is complete: if a relationship is not stated, it does not exist. An "either ... or ..." fact is always settled by a "not" fact elsewhere in the list. Several names are deliberately similar; read them exactly.',
        '',
        'Facts:',
        ...shuffle(r, facts).map(rf),
        '',
        P.count
          ? `Question: let X be ${phrase}. How many people in the list (including X) have the same ${attr} as X?`
          : `Question: what is the ${attr} of ${phrase}?`
      ].join('\n') + (P.count ? FOOTER('<integer>', '4') : FOOTER(`<${attr}> (one lowercase word)`, attr === 'hometown' ? 'ostwald' : 'trumpet'))
      return { prompt, answer: P.count ? String(count) : ans.toLowerCase(), meta: { count: !!P.count, ladder: level, hops: P.hops, facts: facts.length, people: N, inverse: P.inverse, either: P.either, path: chain.map(c => nm[c]) } }
    }
    throw new Error('multihop: no instance')
  },
  normalize(raw) {
    const d = /\d+/.exec(raw)
    if (d) return String(Number(d[0]))
    const m = /[a-z]+/.exec(raw.toLowerCase().replace(/^(the|is)\s+/, ''))
    return m ? m[0] : null
  }
}
