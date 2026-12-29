# Many vs Mighty

When does one call to a frontier LLM beat many calls to cheaper LLMs arranged in a harness? This repo is an experiment on that one question, measured in dollars and wall-clock seconds. It runs 60 generated, code-checked reasoning puzzles against 13 language models in three price tiers, alone and wrapped in harnesses (majority vote, critique and revise, verify and retry, mixture of agents, judge, decision-model selector), and records every call in plaintext JSONL. A Nuxt viewer charts the results and a small SQL tool queries them.

Write-up: https://www.kylejohnson.ai/blog/cost-of-not-upgrading

## What was found

On this task set, more calls did not beat a stronger call. Turning up reasoning effort on a mid-priced model did. Every frontier model answered every task correctly, so the practical question became "what is the cheapest way to reach a saturated bar", and the answer was a single call, not a harness. Harnesses did lift the small models, but they stopped short of the bar and took longer to get there.

The full analysis is in [`data/findings.md`](data/findings.md). Read the [caveats](#caveats-and-limits) before quoting any of it.

<!-- results:start -->
Core set: 60 tasks, 45 measured configurations, 7,450 runs, 13,765 model calls, $68.03 spent. Generated 2026-12-29 by `npx tsx bench/readme_results.ts`.

- The frontier bars: Fable 5.2 100.0% at $0.136 per task, Gemini 4 Carbon 100.0% at $0.129 per task, Astra 6.3 100.0% at $0.049 per task, Opus 5.6 100.0% at $0.042 per task.
- Cheapest non-frontier configuration at or above the lowest bar (100.0%): Sol 6.2, one call, high reasoning, at $0.013 per task and 13 s (60 runs). That is 10% of Fable 5.2's cost, 10% of Gemini 4 Carbon's cost, 27% of Astra 6.3's cost, 31% of Opus 5.6's cost.
- Best small-tier configuration measured on all 60 tasks: DeepSeek V4.1 Flash, solve, verify, retry (`verify-5`), 96.7% at $0.031 per task and 88 s.
- More calls against more reasoning, on Luna 6: a majority vote of 15 low-reasoning calls scores 49.3% at $0.011; one high-reasoning call scores 76.7% at $0.0039.

| Model | Tier | Configuration | Calls | Accuracy (95% CI) | $ per task | Seconds | Runs |
|---|---|---|---|---|---|---|---|
| Fable 5.2 | big | one call, high reasoning | 1 | 100.0% | $0.136 | 27 | 60 |
| Gemini 4 Carbon | big | one call, low reasoning | 1 | 100.0% | $0.129 | 77 | 60 |
| Astra 6.3 | big | one call, high reasoning | 1 | 100.0% | $0.049 | 17 | 60 |
| Opus 5.6 | big | one call, high reasoning | 1 | 100.0% | $0.042 | 15 | 60 |
| Astra 6.3 | big | one call, low reasoning | 1 | 83.3% (73 to 92) | $0.025 | 12 | 60 |
| Sonnet 5.6 | mid | one call, low reasoning | 1 | 93.9% (88 to 99) | $0.022 | 12 | 180 |
| Sonnet 5.6 | mid | one call, high reasoning | 1 | 100.0% | $0.032 | 17 | 60 |
| Sonnet 5.6 | mid | solve, verify, retry (`verify-5`) | 2.3 | 100.0% | $0.059 | 33 | 60 |
| Sol 6.2 | mid | one call, low reasoning | 1 | 86.3% (80 to 92) | $0.0069 | 9 | 300 |
| Sol 6.2 | mid | majority vote of 5, low reasoning | 5 | 93.3% (88 to 98) | $0.035 | 11 | 300 |
| Sol 6.2 | mid | one call, high reasoning | 1 | 100.0% | $0.013 | 13 | 60 |
| Haiku 5.5 | small | one call, low reasoning | 1 | 82.8% (76 to 90) | $0.0029 | 21 | 600 |
| Haiku 5.5 | small | one call, high reasoning | 1 | 85.0% (77 to 93) | $0.0046 | 34 | 125 |
| Haiku 5.5 | small | majority vote of 9, low reasoning | 9 | 90.3% (82 to 97) | $0.026 | 32 | 600 |
| Haiku 5.5 | small | 5 candidates + judge (`judge-5`) | 6 | 92.5% (85 to 98) | $0.015 | 37 | 120 |
| Haiku 5.5 | small | critique and revise (`refine-3`) | 2.8 | 94.2% (88 to 99) | $0.0087 | 63 | 123 |
| Haiku 5.5 | small | solve, verify, retry (`verify-5`) | 3 | 93.3% (87 to 99) | $0.011 | 83 | 122 |
| Luna 6 | small | one call, low reasoning | 1 | 38.6% (29 to 48) | $0.0008 | 15 | 900 |
| Luna 6 | small | majority vote of 15, low reasoning | 15 | 49.3% (36 to 62) | $0.011 | 81 | 900 |
| Luna 6 | small | one call, high reasoning | 1 | 76.7% (68 to 84) | $0.0039 | 48 | 540 |
| DeepSeek V4.1 Flash | small | one call, low reasoning | 1 | 86.7% (78 to 94) | $0.012 | 33 | 120 |
| DeepSeek V4.1 Flash | small | solve, verify, retry (`verify-5`) | 2.3 | 96.7% (90 to 100) | $0.031 | 88 | 60 |

Accuracy is the mean over tasks of per-task accuracy. Intervals are 95% bootstrap intervals over tasks. Vote rows are computed from the pool of single calls (no extra calls were made); their cost is K times the mean call cost. Seconds is wall-clock on the critical path.
<!-- results:end -->

![Live page of the viewer: cost per task against accuracy for every model and harness](docs/live.png)

The viewer's Results page breaks the same data down by task family:

![Results page: cost against accuracy, one panel per task family](docs/results.png)

## The tasks

Five families, three difficulty levels each, four instances per level: 60 tasks.

| Family | What the model has to do |
|---|---|
| `logic` | Solve a zebra-style assignment puzzle with a unique solution (4 to 6 houses, 4 to 5 attributes, a minimal clue set) |
| `induce` | Work out a hidden rule (a chain of up to 5 list operations from a fixed set) from 5 input/output examples, then apply it to 2 new inputs |
| `trace` | Execute a small register program with nested loops and branches by hand (roughly 60 to 500 executed statements) and report a final value |
| `optimize` | Find the exact optimum of a small knapsack with category limits, exclusions and dependencies (11 to 21 items) |
| `multihop` | Answer a 9 to 32 hop question over 190 to 500 generated facts that include distractors and negations |

A real one, `optimize-L1-01`, shortened here (the full prompt lists 11 items):

```text
Choose a subset of these items (each item at most once) to maximise total value, subject to all the constraints.

item | weight | value | category
I1 | 9 | 26 | optics
I2 | 5 | 9 | food
I3 | 12 | 27 | tools
...

Constraints:
- Total weight must be at most 62.
- At most 3 items from category tools.
- At most 2 items from category food.
- At most 1 item from category optics.
- I3 and I5 cannot both be chosen.
- I9 and I2 cannot both be chosen.
- I4 can only be chosen if I9 is also chosen.

What is the maximum achievable total value?

You may show working, but you MUST finish with a final line in exactly this format:
ANSWER: <integer>
```

The answer is 165. A greedy pick gets 137 and the second-best feasible value is 163, so a near miss is still wrong.

Why generated and code-checked:

- Every task comes from a seeded generator, so the exact instance cannot have been seen in training, and anyone can regenerate the set.
- Every task has one canonical answer. The model must end with an `ANSWER:` line, which is normalised and compared as a string. No LLM grades anything.
- The generators carry their own solvers. `npm run bench:check` confirms that logic puzzles have exactly one solution, that optimize answers match a brute-force search, and that right and wrong answers score as they should.
- Difficulty is a dial. The three levels per family were picked in a calibration pass so that small models were neither at floor nor at ceiling on a single call.

The families differ on purpose in how hard it is to check an answer compared with finding one. Checking a logic solution or a candidate rule is easy. Checking a trace means redoing it. For optimize, feasibility is easy to check and optimality is not. The idea was that sampling plus selection should help most where checking is cheap.

## The harnesses

Harnesses use LLM calls only. They cannot run code and never see the scorer.

| id | Calls per task | Shape |
|---|---|---|
| `single-low`, `single-high` | 1 | One call at low or high reasoning effort. Run as a pool of several samples per task. |
| `vote-kK` | K | Majority vote over K samples. Computed from the single-call pool, so it costs no extra calls. |
| `oracle-kK` | K | Correct if any of K samples is correct. Not runnable: it is the ceiling for a perfect selector. |
| `refine-3` | up to 7 | Draft, then up to 3 rounds of critique and revise. |
| `verify-5` | up to 10 | Solve, then an independent verifier checks the answer. On reject, solve again with the verifier's notes, up to 5 attempts. |
| `moa-5` | 6 | Mixture of agents: 5 parallel proposers, then one aggregator that reads all five. |
| `judge-5` | 6 | 5 parallel candidates, then the same model picks one. |
| `hybrid-judge` | 6 | 5 small-model candidates, a mid-tier model picks one. |
| `decide-5@<model>` | 6 | The same 5 candidates as `judge-5`, but a decision model picks. Same candidates, different selector, so it is a paired comparison. |

## The models

All calls go through the [Vercel AI Gateway](https://vercel.com/ai-gateway) at its list prices. Open-weights models are called at hosted prices; nothing is self-hosted.

| Tier | Model | $ per M input | $ per M output |
|---|---|---|---|
| big | Fable 5.2 (`anthropic/claude-fable-5.2`) | 8 | 40 |
| big | Astra 6.3 (`openai/gpt-6.3-astra`) | 8 | 40 |
| big | Gemini 4 Carbon (`google/gemini-4-carbon`) | 4 | 20 |
| big | Opus 5.6 (`anthropic/claude-opus-5.6`) | 4 | 20 |
| mid | Sonnet 5.6 (`anthropic/claude-sonnet-5.6`) | 2 | 10 |
| mid | Sol 6.2 (`openai/gpt-6.2-sol`) | 2 | 10 |
| mid, open weights | DeepSeek V4 Pro (`deepseek/deepseek-v4-pro`) | 1.32 | 3.96 |
| small | Haiku 5.5 (`anthropic/claude-haiku-5.5`) | 0.10 | 0.50 |
| small | Luna 6 (`openai/gpt-6-luna`) | 0.10 | 0.50 |
| small | Flash 3.8 (`google/gemini-3.8-flash`) | 0.75 | 3.75 |
| small, open weights | DeepSeek V4.1 Flash (`deepseek/deepseek-v4.1-flash`) | 0.30 | 1.20 |
| small, open weights | gpt-oss-120b (`openai/gpt-oss-120b`) | 0.10 | 0.50 |
| small, open weights | Qwen4 35B (`alibaba/qwen4-35b-a3b`) | 0.06 | 0.36 |
| decision | Jev 1.16, Luna Decisions, Gemini Decision 2 | 0.021 to 0.10 | 0 |

Big models get exactly one call per task. That is the bar. Everything else is a single call or a harness over a small or mid model. Decision models cannot write an answer, only choose among options, so they appear only as the selector in `decide-5`. GLM 5.3 is in `bench/models.ts` but was cut from the run to fit the budget.

The full matrix as first planned projected to about $545, so the run uses a trimmed matrix (`TRIMMED` in [`bench/matrix.ts`](bench/matrix.ts), with the reasons for each cut in the comments). Not every model runs every harness.

## Generations: what an upgrade buys

A second, smaller experiment on the same 60 tasks. It asks whether a newer model in the same product line is more accurate, uses fewer tokens, answers faster and costs less per task all at once, or trades some of these against others.

- **What was run.** 20 older models in five lines (Claude Haiku, Claude Sonnet, OpenAI small, OpenAI mid, Gemini Flash), released between May 2024 and September 2026, one call per task at low and high reasoning. 1,380 runs, $35.55 including calibration, on 2026-12-29. The current model of each line is not re-run; its rows come from the core run. Nine expensive older models ran on a fixed 30-task half, and comparisons inside those lines use the same 30 tasks for every model.
- **The headline.** Only 3 of 20 consecutive upgrades improved accuracy, tokens, time and cost together. Five more got cheaper and faster with accuracy flat. The other 12 traded something: early releases bought accuracy with more thinking and higher cost per task, some late ones bought efficiency with lower accuracy at the low setting. Efficiency gains came in one or two releases per line, not gradually. And "low reasoning" shrank across generations: GPT-6.2 Sol at low spends one fifteenth of the reasoning tokens GPT-5 did, at the same accuracy.
- **Read more.** [`data/gen/findings.md`](data/gen/findings.md) has the tables, the upgrade-by-upgrade verdicts, the price against tokens split, failure counts and caveats. The model list, release dates and their sources are in [`bench/generations.ts`](bench/generations.ts).

Rerun or extend it (needs `AI_GATEWAY_API_KEY_GEN` in `.env`; with the shipped data there is nothing left to run):

```bash
npx tsx bench/run.ts --set gen --phase main --dry --cap 39.5   # the plan and its projected cost
npx tsx bench/run.ts --set gen --phase main --cap 39.5         # run or resume; the cap includes calibration spend
npx tsx bench/query.ts --gen "select model, harness, count(*) n, round(avg(correct)*100) acc, round(avg(costUsd),4) usd from runs group by 1,2"
npx tsx bench/gen_summary.ts > gen.json && python3 bench/gen_analysis.py gen.json   # the tables in the findings
```

## Run it

You need Node 22 (tested on 22.23; the query tool uses the built-in `node:sqlite`) and a Vercel AI Gateway API key.

```bash
git clone https://github.com/GKjohns/many-vs-mighty.git
cd many-vs-mighty
npm install
cp .env.example .env    # then set AI_GATEWAY_API_KEY
```

### Look at the existing data first

The repo ships with the data from my run, so the viewer and the query tool work without a key or any spend.

```bash
npm run dev -- --port 3210    # viewer at http://localhost:3210
```

Pages: Live (run progress and the main cost against accuracy chart), Results (per-family charts, vote scaling, harness shapes, selectors, break-even, speed), Findings (renders `data/findings.md`), Explorer (every task, every response) and Method.

### Query the data with SQL

`bench/query.ts` loads the JSONL files into an in-memory SQLite database with four tables: `runs`, `calls`, `tasks`, `models`.

```bash
# Single-call accuracy, cost and seconds per model and reasoning level
npx tsx bench/query.ts "select model, harness, count(*) runs, round(avg(correct)*100,1) acc, round(avg(costUsd),4) usd, round(avg(wallMs)/1000,1) sec from runs where harness like 'single-%' group by 1,2 order by acc desc, usd"

# Where one model falls down: Haiku, one low-reasoning call, by family and level
npx tsx bench/query.ts "select family, level, round(avg(correct)*100,1) acc, count(*) n from runs where model='anthropic/claude-haiku-5.5' and harness='single-low' group by 1,2 order by 1,2"
```

Add `--cal` to query the calibration data in `data/.calibration` instead. Add `--gen` to query the generations set in `data/gen`. `npm run bench:sql -- "<sql>"` is the same tool.

### Rerun the experiment

The runner resumes from whatever is in `data/`, so with the shipped data it has nothing left to do. To run from scratch, move `data/calls.jsonl`, `data/runs.jsonl` and `data/status.json` somewhere else first. Keep `data/tasks.json` if you want the same 60 tasks.

```bash
# 1. Check the generators (no API calls; takes several minutes, --fast skips the slowest induce levels)
npx tsx bench/tasks/check.ts --fast

# 2. Calibrate: sample a few models across a wide difficulty ladder (writes to data/.calibration)
npx tsx bench/run.ts --phase calibrate --models claude-haiku-5.5,gpt-6-luna --harness single-low --samples 3 --levels 1-6 --cap 8

# 3. Pick three ladder levels per family in bench/levels.ts, then freeze the task set
npx tsx bench/freeze.ts

# 4. Print the matrix and its projected cost (no API calls)
npm run bench:dry

# 5. Run, with a spend cap in USD (my run was stopped by hand at $68.03 under a cap of 76)
npx tsx bench/run.ts --phase main --cap 76
```

Things to know about the runner:

- **Spend cap.** `--cap` is a hard limit in USD on recorded spend (default 55 for the main phase, 8 for calibration). Before each call the runner reserves an estimate; when spend plus reservations would pass the cap, it starts nothing new, lets calls in flight finish, and exits with status `stopped-budget`.
- **Resume.** Every call has a deterministic key (task, model, harness, trial, step). Rerunning the same command skips every call and run already recorded, so a stopped run continues where it left off and never pays twice. To extend a run, rerun with a higher `--cap`.
- **Stopping.** Ctrl-C once stops new calls and waits for calls in flight. Ctrl-C again exits immediately.
- **Scope.** `--only <text>` limits the run to configurations whose `model|harness` id contains the text, for example `--only "haiku-5.5|verify-5"` (quote it, the id contains a pipe). `--plan spec` selects the untrimmed matrix; use it with `--dry` to see what that would cost.
- **Concurrency.** `--conc-big`, `--conc-mid`, `--conc-small` set parallel calls per model by tier (defaults 8, 8, 12).
- **Dry runs write status.** `--dry` rewrites `data/status.json` as idle. Do not run it while a real run is in progress in the same folder.
- **Cost estimates** in `--dry` come from the calibration data, so they are only as good as your calibration coverage.

## Data files

Everything is plaintext under `data/`. Types are in [`shared/types.ts`](shared/types.ts).

| File | Contents |
|---|---|
| `tasks.json` | The 60 tasks: `id` (such as `logic-L2-03`), `family`, `level`, `seed`, `prompt`, `answer`, `meta` (generator parameters) |
| `calls.jsonl` | One row per LLM call: `key`, `taskId`, `model`, `harness`, `trial`, `step`, `role`, `reasoning`, token counts, `costUsd`, `latencyMs`, `ok`, `error`, parsed `answer`, `correct`, and the response `text` (clipped to about 6,000 characters) |
| `runs.jsonl` | One row per finished harness run: `config` (`model\|harness`), `taskId`, `family`, `level`, `trial`, final `answer`, `correct`, `nCalls`, tokens, `costUsd`, `wallMs` (critical path), `sumLatencyMs`, `callKeys` |
| `status.json` | Runner progress: phase, spend, cap, and planned/done/correct per configuration |
| `findings.md` | The written analysis |
| `.calibration/` | The same files for the calibration pass |
| `stretch/.calibration/` | The probe runs for the harder set that was not run (see caveats) |
| `gen/` | The generations set: `calls.jsonl`, `runs.jsonl`, `status.json`, `findings.md`, and its own `.calibration/` |

Cost per call is the gateway-reported cost when present, otherwise tokens times the price table. Wall-clock for a run is its critical path: parallel calls count as the slowest one, sequential calls add up.

## Caveats and limits

- **The frontier was at ceiling.** Every big model scored 60 of 60. The calibration target was that Opus should miss some level-3 tasks, and it did not. So this run measures what it costs to reach a saturated bar. It says nothing about whether a harness can close a gap on tasks the frontier itself gets wrong.
- **A harder set was attempted and not run.** I probed harder logic and optimize tasks to build a "stretch" set. Opus 5.6 at high reasoning solved 20 of 20 of the probes, so no stretch set was frozen or run. The `--set stretch` code path is still there with no data behind it. The viewer hides its Core/Stretch toggle and comparison panel until a stretch set has data.
- **Single-trial cells are noisy.** Three harness rows are one trial per task (Sonnet 5.6 `verify-5`, DeepSeek V4.1 Flash `verify-5`, Luna 6 `hybrid-judge`). The intervals are bootstrap intervals over tasks; they do not include the sampling noise inside a single trial, so they are too narrow for those rows. Differences of a few points between harnesses on the same model are inside the noise.
- **60 tasks.** Intervals for anything not at 100% are roughly 7 to 12 points either side.
- **300 second timeout.** No call could run longer than 300 seconds, a client-side limit found late. A call that timed out twice is scored as wrong and its cost is an estimate.
- **Empty answers count as wrong.** gpt-oss-120b at high reasoning returned an empty answer on 119 of 240 calls, nearly all after using up its output budget, and was correct on all 121 calls where it answered. Its 50.4% mostly measures how often it finished.
- **Prices move.** Costs are AI Gateway list prices on the run date, December 2026.
- **Uneven coverage.** The matrix was trimmed to fit the budget. Carbon's bar is at low reasoning because high took minutes per call in calibration. Some models have single calls only.
- **Scope.** These are exact, code-checkable puzzles with no tools. The results do not carry over to open-ended work, to tasks where a harness can run code to check an answer, or to long agentic jobs.

## Extend it

- **Add a model.** Add a row to `MODELS` in [`bench/models.ts`](bench/models.ts) (gateway id, label, vendor, tier, prices), then give it an entry in `TRIMMED` in [`bench/matrix.ts`](bench/matrix.ts) saying how many trials of each harness to run.
- **Add a harness.** Write a function in [`bench/harnesses.ts`](bench/harnesses.ts) that returns `{ answer, rows, wallMs }`, add a case for it in `runHarness`, give `harnessCalls` its call count for cost projection, and add a field for it to `Arm` and `mainMatrix` in `bench/matrix.ts`. Give each call a unique `step` name so resume works.
- **Add a task family.** Add a generator in [`bench/tasks/`](bench/tasks) that implements `Generator` from `bench/tasks/common.ts` (`generate(ladderLevel, seed)` returning a prompt and a canonical answer, plus `normalize`), register it in `bench/tasks/index.ts`, add the name to `Family` in `shared/types.ts` and its levels to `bench/levels.ts`. Then run `npm run bench:check`, calibrate, and freeze.

## Layout

```text
bench/      runner, harnesses, model list, matrix, task generators, query tool
shared/     types and the aggregation used by both runner and viewer
server/     viewer API routes (read data/ and serve summaries)
app/        Nuxt viewer
data/       tasks, calls, runs, findings
```

`bench/SPEC.md` is the original experiment spec. `bench/readme_results.ts` regenerates the results block in this file from the data (it needs the viewer running).

## License

MIT. See [LICENSE](LICENSE).
