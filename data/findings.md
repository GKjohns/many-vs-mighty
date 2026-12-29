# Findings

Core run, 60 generated tasks, 45 configurations, 13,765 model calls, $68.03. Written from the run data on 2026-12-28 and updated on 2026-12-29 after a top-up run. Intervals in brackets are 95% bootstrap intervals over tasks.

## The short answer

**On these tasks, more calls did not beat a stronger call. Turning up reasoning on a mid-priced model did.**

- Every frontier model scored 60 of 60: Fable 5.2, Opus 5.6, GPT-6.3 Astra at high reasoning, and Gemini 4 Carbon at low.
- The cheapest configuration that also scored 60 of 60 was **one call to GPT-6.2 Sol at high reasoning: $0.013 per task, 13 seconds.** That is 31% of what Opus cost and 10% of what Fable cost, and it is slightly faster than both.
- No harness built on a small model reached 100%. The best, DeepSeek V4.1 Flash with solve-verify-retry, got to 96.7%. The best Haiku harness got to 94%.
- For the weakest models, a 15-sample majority vote was worse than one call to the same model with reasoning turned up. For Luna it also cost nearly three times as much.

One important limit on all of this: the frontier was at ceiling. We tried to build harder code-checkable tasks and Opus solved 20 of 20 of those too. So this run measures what it costs to reach a saturated bar. It cannot say whether a harness would close a gap on problems the frontier itself gets wrong.

## 1. The bar, and who reaches it

| Configuration | Accuracy | $ per task | Seconds |
|---|---|---|---|
| Fable 5.2, one call, high reasoning | 100% | 0.136 | 27 |
| Gemini 4 Carbon, one call, low reasoning | 100% | 0.129 | 77 |
| GPT-6.3 Astra, one call, high | 100% | 0.049 | 17 |
| Opus 5.6, one call, high | 100% | 0.042 | 15 |
| Opus 5.6, one call, low | 100% | 0.036 | 13 |
| Sonnet 5.6, solve-verify-retry | 100% | 0.059 | 33 |
| Sonnet 5.6, one call, high | 100% | 0.032 | 17 |
| **GPT-6.2 Sol, one call, high** | **100%** | **0.013** | **13** |

Two things stand out.

**The Sonnet-harness-versus-Opus question has a clear answer here.** Sonnet at low reasoning scores 93.9% [88, 99]. Wrapping it in solve-verify-retry gets it to 100%, but at $0.059 per task, which is 1.4 times the price of just calling Opus, and twice as slow. Asking Sonnet to reason harder in a single call also gets 100%, for $0.032. The harness works; it is just the expensive way to buy the same thing.

**Reasoning effort is a bigger lever than model tier.** Astra drops from 100% to 83.3% [73, 92] when reasoning goes from high to low, which puts the most expensive OpenAI model below Sol at low (86.3%) and level with Haiku at low (82.8%). Opus does not show this: it scores 100% at both settings.

## 2. Small models with harnesses: a real lift, then a wall

Haiku 5.5, the strongest small model (one call at low reasoning: 82.8% [76, 90], $0.0029):

| Harness | Accuracy | $ per task | Calls | Seconds |
|---|---|---|---|---|
| One call, high reasoning | 85.0% | 0.0046 | 1 | 34 |
| Majority vote of 5 | 89.6% | 0.0144 | 5 | 29 |
| Majority vote of 9 | 90.3% | 0.0260 | 9 | 32 |
| Five proposers, one aggregator | 92.5% | 0.0166 | 6 | 44 |
| Five candidates, LLM judge picks | 92.5% | 0.0155 | 6 | 37 |
| Critique and revise, 3 rounds | 94.2% | 0.0087 | 2.8 | 63 |
| Solve-verify-retry | 93.3% | 0.0109 | 3.0 | 83 |

Harnesses buy Haiku about ten points for three to six times the cost of one call. That is still a quarter of Opus's price. But it stops at 94%, and it takes 63 to 83 seconds against Opus's 15. Haiku harness rows are about two trials per task, and the differences between harnesses (92 versus 94) are still inside the noise; the gap to 100% is not.

One result from the top-up goes further. DeepSeek V4.1 Flash scores 86.7% in one call. Wrapped in solve-verify-retry it scored 96.7% [90, 100], which is 58 of 60 at one trial per task, for $0.031 per task, 2.3 calls and 88 seconds. That is the best small-model harness in the run and the only one above 95%. It is still short of 100%, it costs 2.4 times what one Sol call at high reasoning costs, and it takes six times as long as Opus.

Voting flattens quickly: 82.8 → 86.7 → 89.6 → 90.3 at 1, 3, 5, 9 votes. The curve from 5 to 9 is nearly flat while cost almost doubles.

## 3. The weak models: more calls barely move them

GPT-6 Luna and gpt-oss-120b do very little hidden reasoning at the low setting and start at 38.6% and 30.1%.

| | Luna | gpt-oss-120b |
|---|---|---|
| One call, low | 38.6% at $0.0008 | 30.1% at $0.0006 |
| Vote of 15, low | 49.3% at $0.0115 | 38.9% at $0.0090 |
| Best all-same-model harness | 50.0% (verify) | 45.0% (aggregator) |
| Five candidates, Sol judges | 56.7% at $0.0115 | not run |
| **One call, high** | **76.7% at $0.0039** | **50.4% at $0.0110** |
| Vote of 3, high | 81.7% at $0.0116 | 50.0% at $0.0331 |

For Luna, one high-reasoning call beats fifteen low-reasoning calls by 27 points at about a third of the cost. This is the cleanest result in the run against the "orders of magnitude more calls" idea. Voting on top of high reasoning does help Luna: a vote of 9 at high reaches 87.5%. But that costs $0.035 per task, more than twice the price of one Sol call at high reasoning, for a lower score.

The reason shows up per task. Across 15 samples each, Luna never produced the right answer on 18 of 60 tasks, and gpt-oss on 25 of 60. On level-3 tasks Luna's single-call accuracy is 4%. A vote cannot elect an answer nobody proposed.

gpt-oss-120b at high reasoning fails in a specific way. On 119 of its 240 high-reasoning calls (49.6%) it returned an empty answer, 116 of them after using up its whole output budget on reasoning. On the 121 calls where it did answer, it was correct every time. So its 50.4% mostly counts how often it finished, and voting cannot help with that: a vote of 3 at high scored 50.0%.

## 4. Where harnesses lose it: selection, and systematic errors

**Selection.** "Any of K correct" is the ceiling for a perfect selector over the same samples.

| Model, 5 samples at low | Majority vote | Any-of-5 correct | Left on the table |
|---|---|---|---|
| Haiku 5.5 | 89.6% | 95.3% | 5.7 pts |
| GPT-6.2 Sol | 93.3% | 96.7% | 3.4 pts |
| Luna | 45.8% | 59.9% | 14.1 pts |
| gpt-oss-120b | 35.1% | 48.5% | 13.4 pts |

For weak models the right answer is often in the pool as a minority. But even a perfect selector over 15 Luna samples would reach only 70%, below a single high-reasoning call.

**Random slips versus wrong ideas.** Haiku by family, one call → vote of 9 → any-of-9:

| Family | One call | Vote of 9 | Any of 9 |
|---|---|---|---|
| trace (hand-execute a program) | 75% | 100% | 100% |
| optimize | 70% | 76% | 99% |
| induce (find the hidden rule) | 74% | 75% | 90% |
| logic, multihop | 97 to 98% | 100% | 100% |

On trace, errors are independent slips and voting removes all of them. On induce and optimize, the model tends to land on the same wrong answer repeatedly, so the vote confirms it. Optimize is the interesting one: the right answer is almost always somewhere in nine samples (99%) but the majority is wrong a quarter of the time.

I set these families up expecting "easy to check" families to benefit most from verification. The data does not support that at this sample size: verify-retry took Haiku to 83% on both induce and optimize and 100% on trace, which looks more like plain resampling than checking.

## 5. Verifiers are good at saying no, bad at producing a yes

In solve-verify-retry, when the verifier accepted the first answer, that answer was usually right:

| Model | Runs accepted on first try | Accuracy of those | Base single-call accuracy | Wrong first answer rejected, run ended correct |
|---|---|---|---|---|
| Sonnet 5.6 | 56 of 60 | 100% | 94% | 4 of 4 |
| DeepSeek V4.1 Flash | 54 of 60 | 100% | 87% | 2 of 4 |
| Sol 6.2 | 97 of 120 | 99% | 86% | 8 of 11 |
| Haiku 5.5 | 99 of 122 | 97% | 83% | 14 of 18 |
| gpt-oss-120b | 23 of 120 | 91% | 30% | 14 of 80 |
| Luna | 43 of 120 | 79% | 39% | 17 of 65 |

Even a weak model recognises a wrong answer far better than it can find a right one, which is the "checking is easier than solving" intuition holding up. For the stronger models a rejected wrong answer was usually fixed on a retry: Haiku recovered 14 of 18 and Sol 8 of 11. For the weak models the retry loop does not convert rejection into accuracy. Luna recovered 17 of 65 and gpt-oss 14 of 80, and gpt-oss used all five attempts on 77 of 120 runs and was right on 12% of them. For a weak model, the practical use of a cheap verifier is knowing when to escalate, not fixing the answer itself.

Critique-and-revise also breaks things on weak models: it turned 6 correct Luna drafts and 7 correct gpt-oss drafts into wrong answers. On Haiku it broke none of 99 correct drafts.

## 6. Decision models as selectors: fast, nearly free, and worse than a vote

Same five candidates, different selector:

| Proposer | LLM judge (same model) | Jev 1.16 | Luna Decisions | Gemini Decision 2 | Majority vote of 5 |
|---|---|---|---|---|---|
| Haiku 5.5 | 92.5% | 81.7% | 80.8% | 82.5% | 89.6% |
| Luna | 43.3% | 35.8% | 36.7% | 32.5% | 45.8% |
| gpt-oss-120b | 38.3% | 33.3% | 36.7% | 36.7% | 35.1% |

On Haiku's candidates the decision models did no better than a single Haiku call (82.8%), and well below a plain majority vote. They cost a fraction of a cent and answer in under half a second, but picking the right worked solution to a hard puzzle is itself a reasoning task, and these models are not built for it. Candidate reasoning was truncated to fit their context, which may have hurt them. They were not tested in the roles they are designed for.

## 7. Open weights: cheap tokens, not cheap answers

| Model | Accuracy, one call | $ per task | Seconds | Output tokens per call |
|---|---|---|---|---|
| DeepSeek V4 Pro | 85.0% | 0.054 | 91 | ~13,000 |
| DeepSeek V4.1 Flash | 86.7% | 0.0123 | 33 | ~10,000 |
| Qwen4 35B | 65.8% | 0.0049 | 69 | ~14,000 |
| gpt-oss-120b (low) | 30.1% | 0.0006 | 4 | ~1,000 |
| For comparison: Sol 6.2, high | 100% | 0.0132 | 13 | ~1,100 |
| For comparison: Haiku 5.5, low | 82.8% | 0.0029 | 21 | ~5,500 |

The list-price advantage mostly disappears per task. DeepSeek and Qwen spend ten times the output tokens of Sol to get a worse answer more slowly; DeepSeek V4.1 Flash costs almost exactly what Sol-high costs and is 13 points behind. DeepSeek V4 Pro cost more per task than Opus ($0.054 against $0.042) and scored 85.0% [75, 93]. Both DeepSeek models and Qwen ignored the reasoning setting. Apart from gpt-oss, the only open-weights harness run is DeepSeek V4.1 Flash with solve-verify-retry (section 2), which took it from 86.7% to 96.7% at $0.031 per task. Qwen and DeepSeek V4 Pro got single calls only.

## 8. Speed

Every 100% configuration is a single call or close to it, and finishes in 13 to 33 seconds (Carbon: 77). The small-model harnesses that get into the 90s take 32 to 88 seconds. Parallel shapes (vote, judge, aggregator) cost about the latency of their slowest member; sequential shapes (critique, verify) cost the sum. In this run, the cheap route was also the slow route, and the cheapest perfect route was also the fastest.

## What this does and does not show

- **Does:** on exact, code-checkable reasoning tasks at this difficulty, the efficient frontier is "the cheapest model that can do it, with reasoning turned up". Harnesses sit inside that frontier: they cost more and take longer for the same or lower accuracy.
- **Does not:** say anything about tasks the frontier fails, open-ended work with no single right answer, tasks where tools or code execution are allowed (a harness that can run code to check an answer is a different animal), or long agentic work where a harness is the only way to fit the job.
- **Sample size:** 60 tasks. Intervals are roughly ±7 to ±12 points for anything not at 100%. Three harness rows are still one trial per task: Sonnet with solve-verify-retry, DeepSeek V4.1 Flash with solve-verify-retry, and Luna with a Sol judge.
- **Coverage:** every configuration now covers all 60 tasks. The top-up completed Gemini 3.8 Flash (90.0% [82, 97], $0.020 per task, 40 seconds) and DeepSeek V4 Pro; both are single-call only.
- **Empty answers:** gpt-oss-120b at high reasoning returned no answer on 49.6% of calls (section 3). Those are scored as wrong.
- **Timeouts:** no call could run longer than 300 seconds (a client limit found late). Five Luna calls hit it and are scored as wrong.
- **Bar settings:** Carbon's bar is at low reasoning (high took 4 to 7 minutes per call in calibration); the others are at high.
