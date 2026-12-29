// One gateway call wrapper: timeout, bounded retries, cost + token accounting, append-only ledger, cache.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { generateText, createGateway, experimental_evaluate as evaluate } from 'ai'
import { Agent, fetch as undiciFetch } from 'undici'
import pLimit, { type LimitFunction } from 'p-limit'
import type { CallRole, CallRow, Reasoning, Task } from '../shared/types'
import { MODEL_BY_ID } from './models'
import { parseAnswer } from './tasks/index'

export class StopError extends Error {
  constructor(public reason: 'budget' | 'sigint') { super(`stopped: ${reason}`) }
}

export interface CallSpec {
  task: Task
  model: string
  harness: string
  trial: number
  step: string
  role: CallRole
  reasoning: Reasoning
  instructions: string
  prompt: string
  /** true when the response should carry an ANSWER line that is scored */
  answers: boolean
  /** decision models only: one choice question over described options */
  decide?: { state: Record<string, unknown>, question: string, options: Record<string, string> }
}

export interface LedgerOpts { dir: string, capUsd: number, conc: { big: number, mid: number, small: number }, maxOutputTokens?: number, timeoutMs?: number, longCalls?: boolean }

const TEXT_CAP = 6000
/** Keep head and tail: the conclusion and the ANSWER line live at the end. Downstream harness steps always
 *  read this clipped text, so a resumed run builds exactly the same prompts as a live one. */
export function clip(text: string, cap = TEXT_CAP): string {
  if (text.length <= cap) return text
  const head = Math.floor(cap * 0.25), tail = cap - head - 100
  return `${text.slice(0, head)}\n...[${text.length - head - tail} chars omitted]...\n${text.slice(-tail)}`
}

/** A call that timed out twice is a final outcome ("no answer within the limit"), not something to retry on
 *  resume: the harness goes on with an empty response and the run is scored as it stands. */
export const TIMEOUT_FINAL = 'timeout-final'
export const isTerminal = (row: CallRow) => !row.ok && (row.error ?? '').startsWith(TIMEOUT_FINAL)

export const callKey = (s: Pick<CallSpec, 'model' | 'harness' | 'trial' | 'step'> & { task: { id: string } }) =>
  `${s.task.id}|${s.model}|${s.harness}|${s.trial}|${s.step}`

// Node's built-in fetch gives up after 300 s without response headers, and a non-streaming call sends none until
// it is done. Stretch calls can run longer, so they go through a gateway instance whose fetch has no such limit.
let longGateway: ReturnType<typeof createGateway> | null = null
function longModel(id: string) {
  if (!longGateway) {
    const dispatcher = new Agent({ headersTimeout: 0, bodyTimeout: 0 })
    longGateway = createGateway({ fetch: ((url: unknown, init?: Record<string, unknown>) => undiciFetch(url as never, { ...init, dispatcher } as never)) as unknown as typeof fetch })
  }
  return longGateway(id)
}

export class Ledger {
  calls = new Map<string, CallRow>() // ok rows only
  spend = 0
  doneCalls = 0 // calls finished in this process (ok or failed)
  errors = 0
  inFlight = 0
  stop: 'budget' | 'sigint' | null = null
  file: string
  private limits = new Map<string, LimitFunction>()
  private pending = new Map<string, Promise<CallRow>>()
  private reserved = 0
  private meanCost = new Map<string, { n: number, sum: number }>()
  private outTokens = new Map<string, number[]>() // per model|reasoning, successful calls, for timeout cost estimates

  constructor(public opts: LedgerOpts) {
    mkdirSync(opts.dir, { recursive: true })
    this.file = join(opts.dir, 'calls.jsonl')
    if (existsSync(this.file)) {
      for (const line of readFileSync(this.file, 'utf8').split('\n')) {
        if (!line.trim()) continue
        try {
          const row = JSON.parse(line) as CallRow
          this.spend += row.costUsd || 0
          if (row.ok) {
            this.calls.set(row.key, row)
            this.note(row)
          } else if (isTerminal(row)) this.calls.set(row.key, row)
        } catch { /* skip torn line */ }
      }
    }
  }

  private note(row: CallRow) {
    const k = `${row.model}|${row.reasoning}`
    const m = this.meanCost.get(k) ?? { n: 0, sum: 0 }
    m.n++
    m.sum += row.costUsd
    this.meanCost.set(k, m)
    if (!this.outTokens.has(k)) this.outTokens.set(k, [])
    this.outTokens.get(k)!.push(row.outputTokens)
  }

  private estimate(model: string, reasoning: Reasoning): number {
    const m = this.meanCost.get(`${model}|${reasoning}`)
    if (m && m.n >= 3) return (m.sum / m.n) * 1.5
    const def = MODEL_BY_ID[model]!
    return (3000 * def.inPerM + (reasoning === 'high' ? 12000 : 4000) * def.outPerM) / 1e6
  }

  private limiter(model: string): LimitFunction {
    let l = this.limits.get(model)
    if (!l) {
      l = pLimit(this.opts.conc[MODEL_BY_ID[model]!.tier])
      this.limits.set(model, l)
    }
    return l
  }

  /** Returns the cached row if this call already succeeded; otherwise calls the gateway. A failed call
   *  (after retries) returns a row with ok=false. Throws StopError when the cap is reached or on SIGINT. */
  call(spec: CallSpec): Promise<CallRow> {
    const key = callKey(spec)
    const hit = this.calls.get(key)
    if (hit) return Promise.resolve(hit)
    const running = this.pending.get(key) // two harnesses sharing a call (judge-5 / decide-5 candidates)
    if (running) return running
    const p = this.limiter(spec.model)(async () => {
      if (this.stop) throw new StopError(this.stop)
      const est = this.estimate(spec.model, spec.reasoning)
      if (this.spend + this.reserved + est > this.opts.capUsd) {
        this.stop = 'budget' // nothing new starts; calls already in flight finish and are recorded
        throw new StopError('budget')
      }
      this.reserved += est
      this.inFlight++
      try {
        const row = await this.execute(spec, key)
        appendFileSync(this.file, JSON.stringify(row) + '\n')
        this.spend += row.costUsd
        this.doneCalls++
        if (row.ok) {
          this.calls.set(key, row)
          this.note(row)
        } else {
          this.errors++
          if (isTerminal(row)) this.calls.set(key, row)
        }
        return row
      } finally {
        this.reserved -= est
        this.inFlight--
      }
    }).finally(() => this.pending.delete(key))
    this.pending.set(key, p)
    return p
  }

  private async execute(spec: CallSpec, key: string): Promise<CallRow> {
    const def = MODEL_BY_ID[spec.model]!
    // 300 s for every generation call: at 120 s the small "thinking" models (Haiku, DeepSeek, Qwen, Flash) timed
    // out on the hard levels even at reasoning low
    const timeoutMs = spec.decide ? 60_000 : (this.opts.timeoutMs ?? 300_000)
    const base = {
      key, taskId: spec.task.id, model: spec.model, harness: spec.harness, trial: spec.trial, step: spec.step,
      role: spec.role, reasoning: spec.reasoning
    }
    let lastErr = ''
    let timeouts = 0
    const t0 = Date.now()
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) await new Promise(r => setTimeout(r, (attempt === 1 ? 3000 : 12000) + Math.random() * 2000))
      const t = Date.now()
      try {
        let text = '', finish = 'stop'
        let usage: { inputTokens?: number, outputTokens?: number, outputTokenDetails?: { reasoningTokens?: number } }
        let meta: unknown
        if (spec.decide) {
          const r = await evaluate({
            model: spec.model, state: spec.decide.state as never, // plain JSON object (runtime accepts it; the type is narrower)
            questions: { pick: { type: 'choice', instructions: spec.decide.question, criteria: spec.decide.options } },
            maxRetries: 0, abortSignal: AbortSignal.timeout(timeoutMs)
          })
          const a = r.answers.pick as { choice: string, probabilities?: Record<string, number> }
          text = JSON.stringify({ choice: a.choice, probabilities: a.probabilities })
          usage = r.usage
          meta = r.providerMetadata
        } else {
          // No temperature (Claude 5 / GPT-6 reject it). maxOutputTokens is generous: reasoning counts against it.
          const r = await generateText({
            model: this.opts.longCalls ? longModel(spec.model) : spec.model, instructions: spec.instructions, prompt: spec.prompt,
            // `single-default` (gen set, models without a reasoning setting): the parameter is left out
            ...(spec.harness === 'single-default' ? {} : { reasoning: spec.reasoning }),
            maxOutputTokens: Math.min(this.opts.maxOutputTokens ?? 32000, def.maxOutputTokens ?? Infinity), maxRetries: 0, abortSignal: AbortSignal.timeout(timeoutMs)
          })
          text = r.text ?? ''
          finish = r.finishReason
          usage = r.usage
          meta = r.providerMetadata
        }
        const latencyMs = Date.now() - t
        const inputTokens = usage.inputTokens ?? 0
        const outputTokens = usage.outputTokens ?? 0
        const reasoningTokens = usage.outputTokenDetails?.reasoningTokens ?? 0
        const gw = (meta as Record<string, Record<string, unknown>> | undefined)?.gateway
        const reported = Number(gw?.cost)
        const costUsd = Number.isFinite(reported) && reported > 0
          ? reported
          : (inputTokens * def.inPerM + outputTokens * def.outPerM) / 1e6
        const answer = spec.answers ? parseAnswer(spec.task.family, text) : null
        const row: CallRow = {
          ...base, ts: Date.now(), inputTokens, outputTokens, reasoningTokens, costUsd, latencyMs, ok: true,
          answer, correct: spec.answers ? answer !== null && answer === spec.task.answer : null, text: clip(text)
        }
        if (!text.trim()) row.error = `empty-text:${finish}`
        else if (finish !== 'stop') row.error = `finish:${finish}`
        return row
      } catch (e) {
        const err = e as Error & { statusCode?: number }
        lastErr = `${err.name}: ${String(err.message).slice(0, 300)}`.replace(/vck_\w+/g, '[key]')
        // 4xx other than 408/429 will not get better on retry
        const sc = err.statusCode
        if (sc && sc >= 400 && sc < 500 && sc !== 408 && sc !== 429) break
        // a timed-out call was still billed by the provider, so give it one more try only
        if (err.name === 'TimeoutError' || err.name === 'AbortError' || err.name === 'GatewayTimeoutError') {
          if (++timeouts >= 2) {
            lastErr = `${TIMEOUT_FINAL}: no response within ${timeoutMs / 1000}s, twice`
            break
          }
        }
      }
    }
    // A timed-out call is billed by the provider but returns no usage. Record an estimate so the cap is not blind
    // to it: prompt size as input, and this model's median output on successful calls as output, per attempt.
    let estIn = 0, estOut = 0, estCost = 0
    if (lastErr.startsWith(TIMEOUT_FINAL)) {
      const outs = (this.outTokens.get(`${spec.model}|${spec.reasoning}`) ?? []).slice().sort((a, b) => a - b)
      estIn = Math.round((spec.instructions.length + spec.prompt.length) / 3.5)
      estOut = outs.length ? outs[Math.floor(outs.length / 2)]! : 8000
      estCost = timeouts * (estIn * def.inPerM + estOut * def.outPerM) / 1e6
      lastErr = `${TIMEOUT_FINAL} est-cost: no response within ${timeoutMs / 1000}s, ${timeouts} attempts; cost and tokens are estimates`
    }
    return {
      ...base, ts: Date.now(), inputTokens: estIn, outputTokens: estOut, reasoningTokens: 0, costUsd: estCost,
      latencyMs: Date.now() - t0, ok: false, error: lastErr, answer: null, correct: spec.answers ? false : null, text: ''
    }
  }
}
