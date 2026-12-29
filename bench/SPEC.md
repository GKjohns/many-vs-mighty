# Many vs Mighty: experiment spec

## Question

Can a harness built from many calls to a cheaper model match one call to a frontier model, for less money? We map
quality against dollars (and seconds) for every (model, harness) pair and look for cheap configurations that reach
the frontier model's line.

The framing that motivates the task mix: for some problems checking an answer is much easier than finding it
(NP-style), and there "more calls" should help most, because sampling plus selection can stand in for depth. For
problems where checking is as hard as solving, or where one insight is needed, more calls should help least.

## Models (all through the Vercel AI Gateway, `AI_GATEWAY_API_KEY` in `.env`)

| Tier | Model id | $/M in | $/M out |
|---|---|---|---|
| big | anthropic/claude-fable-5.2 | 8 | 40 |
| big | openai/gpt-6.3-astra | 8 | 40 |
| big | google/gemini-4-carbon | 4 | 20 |
| big | anthropic/claude-opus-5.6 | 4 | 20 |
| mid | anthropic/claude-sonnet-5.6 | 2 | 10 |
| mid | openai/gpt-6.2-sol | 2 | 10 |
| small | anthropic/claude-haiku-5.5 | 0.10 | 0.50 |
| small | openai/gpt-6-luna | 0.10 | 0.50 |
| small | google/gemini-3.8-flash | 0.75 | 3.75 |
| mid, open weights | deepseek/deepseek-v4-pro | 1.32 | 3.96 |
| mid, open weights | zai/glm-5.3 | 1.40 | 4.40 |
| small, open weights | deepseek/deepseek-v4.1-flash | 0.30 | 1.20 |
| small, open weights | openai/gpt-oss-120b | 0.10 | 0.50 |
| small, open weights | alibaba/qwen4-35b-a3b | 0.06 | 0.36 |
| decision | typesafe-ai/jev-1.16.0 | 0.021 | 0 |
| decision | openai/gpt-6-luna-decisions | 0.10 | 0 |
| decision | google/gemini-decision-2 | 0.10 | 0 |

Open-weights models are called at hosted prices through the gateway (nothing is self-hosted); they run the same
harnesses as their price tier. Decision models (the gateway's `evaluation` type) cannot write an answer, only choose
among options, so they appear in one role: the selector in `decide-5`.

Big models get exactly one call per task at a fixed reasoning level (the bar). Everything else is a harness over
small or mid models.

## Tasks

Procedurally generated from a seed (so nothing is memorised), each with one canonical answer checked by code.
Five families, three difficulty levels each, four instances per level = 60 tasks.

| Family | What it is | Verify vs solve |
|---|---|---|
| logic | Zebra-style assignment puzzle with a unique solution (generator includes a solver) | checking is easy |
| induce | Hidden rule = composition of list ops from a small DSL; 5 I/O examples, predict 2 held-out outputs | checking a candidate rule is easy |
| trace | Hand-execute a small register program with loops and branches; report the final value | checking = redoing; errors compound |
| optimize | Small exact optimisation (knapsack with side constraints or similar); report the optimal value | feasibility easy, optimality hard |
| multihop | ~150 generated facts with distractors and negations; answer a 4 to 8 hop query | checking is moderate |

Every prompt ends with the same instruction: finish with a last line `ANSWER: <canonical>`. The canonical form per
family must be something a majority vote can compare as a string after normalisation.

Calibration rule (learned on Harness Bench): pick the three levels per family from a wider ladder so that the small
models' single-call accuracy sits roughly 15 to 60 percent and Opus is not at 100 percent on level 3. A task set at
ceiling or floor tells us nothing.

## Harnesses

| id | Calls | Shape |
|---|---|---|
| `single-low` | 1 | One call, reasoning low. Run as a pool of N samples per task (small: 25, mid: 9). |
| `single-high` | 1 | One call, reasoning high. Pool of 5 (small and mid). |
| `vote-kK` | K | Derived from the pool: majority vote over K samples (bootstrap over the pool, no new calls). |
| `oracle-kK` | K | Derived: correct if any of K samples is correct. The ceiling for a perfect selector. |
| `refine-3` | up to 7 | Draft, then 3 rounds of critique + revise, sequential. |
| `verify-5` | up to 10 | Solve, then an independent verifier call checks the answer against the problem; on reject, retry with the verifier's feedback, up to 5 attempts. |
| `moa-5` | 6 | 5 parallel proposers, then one aggregator that reads all five full responses. |
| `judge-5` | 6 | 5 parallel candidates, then a judge picks one (selection, not majority). |
| `hybrid-judge` | 6 | 5 small-model candidates, mid-model judge (haiku→sonnet, luna→sol). |
| `decide-5@<decision model>` | 6 | The same 5 candidates as that trial's `judge-5`, but a decision model picks the winner. Same candidates, different selector, so judge vs decide is a paired comparison. |

Harnesses use only LLM calls: no code execution, no access to the scorer.

## Measurements

Per call: tokens (input, output, reasoning), cost in USD (gateway-reported cost when present, else price table),
latency. Per run: accuracy, total cost, call count, wall clock on the critical path (parallel calls count as the
max, sequential as the sum).

## Files (the contract between runner and site; types in `shared/types.ts`)

- `data/tasks.json`: Task[]
- `data/calls.jsonl`: one CallRow per LLM call, appended as calls finish
- `data/runs.jsonl`: one RunRow per finished harness run
- `data/status.json`: Status, rewritten every couple of seconds while the runner is alive
- `data/findings.md`: the written analysis (added after the run)

The runner is resumable and idempotent: every call has a deterministic key (task, model, harness, trial, step) and a
rerun never repeats a call that already succeeded. Every gateway call has a timeout and bounded retries. The runner
stops itself when recorded spend reaches its cap.

## Generations set (`--set gen`, added 2026-12-29)

A second question on the same 60 tasks: when a vendor ships a newer model in the same product line, do accuracy,
tokens per task, seconds per task and dollars per task all improve together?

- **Models.** `bench/generations.ts` lists five lineages (Claude Haiku, Claude Sonnet, OpenAI small, OpenAI mid,
  Gemini Flash) with every older generation that was run, its release date, the URL the date came from, list
  prices, and whether the model has a reasoning setting. Flagship lines (Opus, Astra, Gemini Pro) are listed for
  the record and not run. Release dates and prices are the gateway's (`GET /v1/models`, fields `released` and
  `pricing`).
- **The current model of each lineage is not re-run.** Its rows are the single-call rows already in
  `data/runs.jsonl` from the core run, collected one to two days earlier.
- **Harnesses.** `single-low` and `single-high` only, one trial per task. Models with no reasoning setting run one
  arm, `single-default`, with the parameter left out (two trials for the two cheapest). Gemini Flash runs low only,
  because the current Flash has no `single-high` rows.
- **Half set.** Models projected above about $4 for 60 tasks run on 30: instances 01 and 02 of every
  family x level (`half: true`). Any comparison inside a lineage that has a half-set model uses those same 30 tasks
  for every model in it, the current one included.
- **Late arms.** Arms marked `late` start only after every other run has finished, so the spend cap cuts them
  first.
- **Budget.** Its own gateway key (`AI_GATEWAY_API_KEY_GEN`). Hard cap $39.50 for calibration and main run
  together; calibration spend is subtracted from the main run's cap.
- **Files.** `data/gen/calls.jsonl`, `runs.jsonl`, `status.json`, `run.log`, `findings.md`, and
  `data/gen/.calibration/` (three frozen tasks per model). Same row types as the core set.
- **Summary.** `bench/gen_summary.ts` computes the per-lineage table; `bench/blog_export.ts` writes it under the
  `generations` key.
