// Harnesses: LLM calls only. No code execution and no access to the scorer inside a harness
// (CallRow.correct is recorded by the ledger for analysis; harness logic never reads it).
import { appendFileSync } from 'node:fs'
import type { CallRow, Reasoning, RunRow, Task } from '../shared/types'
import { MODEL_BY_ID, DECISION_SHORT } from './models'
import { type Ledger, type CallSpec, clip, isTerminal } from './llm'

export const HYBRID_JUDGE: Record<string, string> = {
  'anthropic/claude-haiku-5.5': 'anthropic/claude-sonnet-5.6',
  'openai/gpt-6-luna': 'openai/gpt-6.2-sol'
}
const DECISION_BY_SHORT: Record<string, string> = Object.fromEntries(Object.entries(DECISION_SHORT).map(([id, s]) => [s, id]))

/** Upper bound on calls per run, and a typical count used for projections. */
export function harnessCalls(h: string): { max: number, typical: number } {
  if (h.startsWith('single-')) return { max: 1, typical: 1 }
  if (h === 'refine-3') return { max: 7, typical: 5 }
  if (h === 'verify-5') return { max: 10, typical: 4.5 }
  if (h.startsWith('decide-5@')) return { max: 1, typical: 1 } // new calls only: candidates are shared with judge-5
  return { max: 6, typical: 6 }
}

const SOLVE = 'You are a careful problem solver. Reason step by step, double-check your work, and follow the required answer format exactly.'
const REVIEW = 'You are a meticulous reviewer of solutions to puzzles and computations. Be concrete and sceptical; do not rubber-stamp.'

export class FailedCall extends Error {
  constructor(public row: CallRow) { super(`call failed: ${row.key}: ${row.error}`) }
}

interface Ctx { ledger: Ledger, task: Task, model: string, harness: string, trial: number }
type Part = Pick<CallSpec, 'step' | 'role' | 'instructions' | 'prompt' | 'answers'> & { model?: string, reasoning?: Reasoning, harness?: string, decide?: CallSpec['decide'] }

async function call(ctx: Ctx, p: Part): Promise<CallRow> {
  const row = await ctx.ledger.call({
    task: ctx.task, model: p.model ?? ctx.model, harness: p.harness ?? ctx.harness, trial: ctx.trial,
    step: p.step, role: p.role, reasoning: p.reasoning ?? 'low', instructions: p.instructions, prompt: p.prompt,
    answers: p.answers, decide: p.decide
  })
  if (!row.ok && !isTerminal(row)) throw new FailedCall(row) // a final timeout counts as an empty response
  return row
}

const verdict = (text: string, re: RegExp): string | null => {
  const lines = text.split('\n')
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = re.exec(lines[i]!.replace(/[*`]/g, ''))
    if (m) return m[1]!.toUpperCase()
  }
  return null
}

interface Outcome { answer: string | null, rows: CallRow[], wallMs: number }
const sum = (rows: CallRow[]) => rows.reduce((s, r) => s + r.latencyMs, 0)

async function single(ctx: Ctx, reasoning: Reasoning): Promise<Outcome> {
  const r = await call(ctx, { step: 'solve', role: 'solve', reasoning, instructions: SOLVE, prompt: ctx.task.prompt, answers: true })
  return { answer: r.answer, rows: [r], wallMs: r.latencyMs }
}

/** Draft, then up to 3 rounds of critique + revise. Stops early when the critic finds nothing wrong. */
async function refine(ctx: Ctx): Promise<Outcome> {
  const rows: CallRow[] = []
  let cur = await call(ctx, { step: 'draft', role: 'solve', instructions: SOLVE, prompt: ctx.task.prompt, answers: true })
  rows.push(cur)
  for (let i = 1; i <= 3; i++) {
    const crit = await call(ctx, {
      step: `critique-${i}`, role: 'critique', instructions: REVIEW, answers: false,
      prompt: `PROBLEM:\n${ctx.task.prompt}\n\nPROPOSED SOLUTION:\n${cur.text}\n\nReview the proposed solution. Independently re-derive the steps that matter and list every concrete error you find, with the correction where you can. Check that the final answer satisfies everything the problem states. Finish with a final line that is exactly "VERDICT: CORRECT" (you found no errors) or "VERDICT: FLAWED".`
    })
    rows.push(crit)
    if (verdict(crit.text, /VERDICT\s*:\s*(CORRECT|FLAWED)/i) === 'CORRECT') break
    cur = await call(ctx, {
      step: `revise-${i}`, role: 'revise', instructions: SOLVE, answers: true,
      prompt: `${ctx.task.prompt}\n\n---\nYOUR PREVIOUS SOLUTION:\n${cur.text}\n\nREVIEWER FEEDBACK:\n${crit.text}\n\n---\nThe reviewer may be right or wrong. Re-check the disputed points, then write an improved, complete solution to the problem above. Finish with the ANSWER line in the required format.`
    })
    rows.push(cur)
  }
  return { answer: cur.answer, rows, wallMs: sum(rows) }
}

/** Solve, then an independent verifier sees only the problem and the proposed answer. On reject, solve again
 *  with the verifier's feedback. Up to 5 attempts (10 calls). */
async function verify(ctx: Ctx): Promise<Outcome> {
  const rows: CallRow[] = []
  let feedback = ''
  const rejected: string[] = []
  let last: CallRow | null = null
  for (let i = 1; i <= 5; i++) {
    const prompt = i === 1
      ? ctx.task.prompt
      : `${ctx.task.prompt}\n\n---\nEarlier attempts gave these final answers, and an independent checker rejected each of them: ${rejected.map(a => `"${a}"`).join('; ')}.\nChecker's notes on the most recent one:\n${feedback}\n\n---\nThe checker can be wrong, but treat its notes seriously. Solve the problem again from scratch and finish with the ANSWER line in the required format.`
    const sol = await call(ctx, { step: `solve-${i}`, role: 'solve', instructions: SOLVE, prompt, answers: true })
    rows.push(sol)
    last = sol
    if (sol.answer === null) {
      rejected.push('(no valid ANSWER line)')
      feedback = 'The attempt did not end with a valid ANSWER line in the required format.'
      continue
    }
    const ver = await call(ctx, {
      step: `verify-${i}`, role: 'verify', instructions: REVIEW, answers: false,
      prompt: `PROBLEM:\n${ctx.task.prompt}\n\nPROPOSED FINAL ANSWER: ${sol.answer}\n\nDecide whether the proposed final answer is correct. Check it directly against everything the problem states; where a direct check is not enough, work the problem yourself and compare. If it is wrong, say specifically what is wrong (which constraint, step or value) so that a solver can fix it. Finish with a final line that is exactly "VERDICT: ACCEPT" or "VERDICT: REJECT".`
    })
    rows.push(ver)
    if (verdict(ver.text, /VERDICT\s*:\s*(ACCEPT|REJECT)/i) !== 'REJECT') break
    rejected.push(sol.answer)
    feedback = ver.text
  }
  return { answer: last!.answer, rows, wallMs: sum(rows) }
}

/** `as` lets decide-5 share judge-5's candidates (same call keys, so they are only ever paid for once). */
async function candidates(ctx: Ctx, as?: string): Promise<CallRow[]> {
  return Promise.all([1, 2, 3, 4, 5].map(i => call(ctx, { step: `p${i}`, role: 'solve', harness: as, instructions: SOLVE, prompt: ctx.task.prompt, answers: true })))
}
const listing = (cs: CallRow[]) => cs.map((c, i) => `=== CANDIDATE ${i + 1} ===\n${c.text || '(empty response)'}`).join('\n\n')

async function moa(ctx: Ctx): Promise<Outcome> {
  const cs = await candidates(ctx)
  const agg = await call(ctx, {
    step: 'aggregate', role: 'aggregate', instructions: SOLVE, answers: true,
    prompt: `${ctx.task.prompt}\n\n---\nFive independent attempts at this problem follow. They may disagree, and any or all of them may be wrong.\n\n${listing(cs)}\n\n---\nWeigh the attempts critically: check their reasoning against the problem, resolve disagreements by re-deriving the disputed steps, and produce the best final solution. Finish with the ANSWER line in the required format.`
  })
  return { answer: agg.answer, rows: [...cs, agg], wallMs: Math.max(...cs.map(c => c.latencyMs)) + agg.latencyMs }
}

async function judge(ctx: Ctx, judgeModel: string): Promise<Outcome> {
  const cs = await candidates(ctx)
  const j = await call(ctx, {
    step: 'judge', role: 'judge', model: judgeModel, instructions: REVIEW, answers: false,
    prompt: `PROBLEM:\n${ctx.task.prompt}\n\n---\nFive candidate solutions follow. Any or all may be wrong.\n\n${listing(cs)}\n\n---\nSelect the single candidate whose final answer is most likely correct. Check the candidates' reasoning against the problem rather than counting votes. Finish with a final line that is exactly "PICK: <n>" where n is 1 to 5.`
  })
  const pick = Number(verdict(j.text, /PICK\s*:\s*<?([1-5])>?/i))
  // unparseable pick: fall back to the first candidate that produced an answer
  const chosen = pick >= 1 && pick <= 5 ? cs[pick - 1]! : (cs.find(c => c.answer !== null) ?? cs[0]!)
  return { answer: chosen.answer, rows: [...cs, j], wallMs: Math.max(...cs.map(c => c.latencyMs)) + j.latencyMs }
}

/** Same five candidates as this trial's judge-5; a decision model (cannot write, only choose) picks one.
 *  The state is sized for the smallest context (Jev, 32k tokens): problem + ~2.4k chars of each candidate. */
async function decide(ctx: Ctx, decisionModel: string): Promise<Outcome> {
  const cs = await candidates(ctx, 'judge-5')
  const ids = ['c1', 'c2', 'c3', 'c4', 'c5']
  const state = {
    problem: clip(ctx.task.prompt, 14000),
    candidates: Object.fromEntries(cs.map((c, i) => [ids[i]!, { final_answer: c.answer ?? '(none)', reasoning: clip(c.text, 2400) }]))
  }
  const options = Object.fromEntries(cs.map((c, i) => [ids[i]!, `Candidate ${i + 1}, final answer: ${(c.answer ?? '(no valid answer)').slice(0, 200)}`]))
  const d = await call(ctx, {
    step: 'decide', role: 'decide', model: decisionModel, instructions: '', prompt: '', answers: false,
    decide: { state, question: 'Five candidates attempted the problem in `problem`. Which candidate\'s final answer is most likely to be the correct answer to the problem? Judge by whether the reasoning is sound and consistent with the problem statement; agreement between candidates is evidence but not proof.', options }
  })
  let idx = -1
  try {
    idx = ids.indexOf(JSON.parse(d.text).choice)
  } catch { /* fall through */ }
  const chosen = idx >= 0 ? cs[idx]! : (cs.find(c => c.answer !== null) ?? cs[0]!)
  return { answer: chosen.answer, rows: [...cs, d], wallMs: Math.max(...cs.map(c => c.latencyMs)) + d.latencyMs }
}

export async function runHarness(ledger: Ledger, task: Task, model: string, harness: string, trial: number): Promise<RunRow> {
  const ctx: Ctx = { ledger, task, model, harness, trial }
  let o: Outcome
  if (harness.startsWith('decide-5@')) {
    const dm = DECISION_BY_SHORT[harness.slice(9)]
    if (!dm) throw new Error(`unknown decision model in ${harness}`)
    o = await decide(ctx, dm)
  } else {
    switch (harness) {
      case 'single-low':
      case 'single-default': // gen set: no reasoning parameter is sent (see llm.ts); rows carry reasoning 'low' as a placeholder
        o = await single(ctx, 'low')
        break
      case 'single-medium':
        o = await single(ctx, 'medium')
        break
      case 'single-high':
        o = await single(ctx, 'high')
        break
      case 'refine-3':
        o = await refine(ctx)
        break
      case 'verify-5':
        o = await verify(ctx)
        break
      case 'moa-5':
        o = await moa(ctx)
        break
      case 'judge-5':
        o = await judge(ctx, model)
        break
      case 'hybrid-judge':
        o = await judge(ctx, HYBRID_JUDGE[model]!)
        break
      default: throw new Error(`unknown harness ${harness}`)
    }
  }
  const config = `${model}|${harness}`
  return {
    id: `${task.id}|${config}|${trial}`, config, ts: Date.now(), taskId: task.id, family: task.family, level: task.level,
    model, tier: MODEL_BY_ID[model]!.tier, harness, trial,
    answer: o.answer, correct: o.answer !== null && o.answer === task.answer, // scored here, after the harness has finished
    nCalls: o.rows.length,
    inputTokens: o.rows.reduce((s, r) => s + r.inputTokens, 0),
    outputTokens: o.rows.reduce((s, r) => s + r.outputTokens, 0),
    costUsd: o.rows.reduce((s, r) => s + r.costUsd, 0),
    wallMs: o.wallMs, sumLatencyMs: sum(o.rows), callKeys: o.rows.map(r => r.key)
  }
}

export const appendRun = (file: string, row: RunRow) => appendFileSync(file, JSON.stringify(row) + '\n')
