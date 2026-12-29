// Unit checks for the generators: npx tsx bench/tasks/check.ts
import { FAMILIES, GENERATORS, makeTask, scoreText, seedFor } from './index'
import { buildLogic, countSolutions, type Clue } from './logic'
import { bruteForce, feasibleValues, type Inst } from './optimize'

/** Independent count for the counting levels: plain permutation search per category, no domain propagation. */
function naiveCount(N: number, C: number, clues: Clue[]): number {
  const perms: number[][] = []
  const rec = (cur: number[], used: number) => {
    if (cur.length === N) {
      perms.push(cur.slice())
      return
    }
    for (let p = 0; p < N; p++) if (!((used >> p) & 1)) {
      cur.push(p)
      rec(cur, used | (1 << p))
      cur.pop()
    }
  }
  rec([], 0)
  const holds = (c: Clue, pos: number[]) => {
    const p = pos[c.a]!
    if (c.t === 'at') return p === c.b
    if (c.t === 'notat') return p !== c.b
    const q = pos[c.b]!
    return c.t === 'same' ? p === q : c.t === 'diff' ? p !== q : c.t === 'imm' ? p + 1 === q : c.t === 'next' ? Math.abs(p - q) === 1 : c.t === 'left' ? p < q : Math.abs(p - q) === 2
  }
  const catOf = (c: Clue) => Math.max(Math.floor(c.a / N), c.t === 'at' || c.t === 'notat' ? 0 : Math.floor(c.b / N))
  const byCat: Clue[][] = Array.from({ length: C }, () => [])
  for (const c of clues) byCat[catOf(c)]!.push(c)
  const pos: number[] = new Array(N * C).fill(-1)
  let total = 0
  const go = (cat: number) => {
    if (cat === C) {
      total++
      return
    }
    for (const perm of perms) {
      for (let v = 0; v < N; v++) pos[cat * N + v] = perm[v]!
      if (byCat[cat]!.every(c => holds(c, pos))) go(cat + 1)
    }
  }
  go(0)
  return total
}

let fail = 0
const assert = (c: boolean, msg: string) => {
  if (!c) {
    fail++
    console.log('FAIL', msg)
  }
}
for (const fam of FAMILIES) {
  const g = GENERATORS[fam]
  for (let lv = 1; lv <= g.ladder; lv++) {
    if (process.argv.includes('--fast') && fam === 'induce' && lv >= 5) continue
    const t0 = Date.now()
    const metas: string[] = []
    for (let i = 0; i < 3; i++) {
      const t = makeTask(fam, lv, i, 'check', `${fam}-K${lv}-${i}`, 1)
      const again = makeTask(fam, lv, i, 'check', t.id, 1)
      assert(t.prompt === again.prompt && t.answer === again.answer, `${t.id} deterministic`)
      assert(g.normalize(t.answer) === t.answer, `${t.id} normaliser round-trips (${t.answer} -> ${g.normalize(t.answer)})`)
      assert(scoreText(t, `work...\n**ANSWER: ${t.answer}**`).correct, `${t.id} right answer scores true`)
      const wrong = /^\d+$/.test(t.answer) ? String(Number(t.answer) + 1) : fam === 'induce' ? '[[0],[0]]' : fam === 'logic' ? t.answer.split(',').reverse().join(',') : 'zzz'
      assert(!scoreText(t, `ANSWER: ${wrong}`).correct, `${t.id} wrong answer scores false`)
      assert(!scoreText(t, 'no answer line').correct, `${t.id} missing answer scores false`)
      assert(/ANSWER: /.test(t.prompt.split('\n').slice(-2).join('\n')), `${t.id} footer`)
      if (fam === 'logic' && t.meta?.kind === 'count') {
        const b = buildLogic(lv, t.seed)
        assert(String(countSolutions(b.N, b.C, b.clues, 100000)) === t.answer && Number(t.answer) > 1, t.id + ' recount agrees')
        assert(String(naiveCount(b.N, b.C, b.clues)) === t.answer, t.id + ' independent permutation count agrees')
      } else if (fam === 'logic') {
        const b = buildLogic(lv, t.seed)
        const sols: number[][] = []
        assert(countSolutions(b.N, b.C, b.clues, 3, sols) === 1, `${t.id} unique`)
        assert(sols[0]!.every((p, v) => p === b.pos[v]), `${t.id} solver agrees with construction`)
        assert(countSolutions(b.N, b.C, b.clues.slice(1), 2) === 2, `${t.id} minimal (dropping a clue breaks uniqueness)`)
      }
      if (fam === 'optimize' && t.meta?.kind === 'count') {
        const I = g.generate(lv, seedFor(fam, lv, i, 'check')).inst as Inst
        assert(String(feasibleValues(I).filter(x => x >= (t.meta!.threshold as number)).length) === t.answer, t.id + ' recount agrees')
      }
      if (fam === 'optimize' && lv <= 5) assert(String(bruteForce(g.generate(lv, seedFor(fam, lv, i, 'check')).inst as Inst)) === t.answer, `${t.id} brute force agrees with branch and bound`)
      metas.push(JSON.stringify({ ...t.meta, len: t.prompt.length }))
    }
    console.log(`${fam} K${lv} ${Date.now() - t0}ms`, metas[0])
  }
}
console.log(fail ? `${fail} FAILURES` : 'all checks passed')
process.exit(fail ? 1 : 0)
