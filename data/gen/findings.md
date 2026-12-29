# Generations: what an upgrade buys

A second experiment on the same 60 tasks. The core run compared harnesses against a stronger call. This one compares a model with its own predecessors: when a vendor ships the next model in a product line, do accuracy, tokens per task, seconds per task and dollars per task all improve together?

Run on 2026-12-29. 20 older models in five product lines, one call per task, 1,380 runs, $35.55 including calibration. Every planned arm finished; the spend cap was not reached. Intervals in brackets are 95% bootstrap intervals over tasks. Tables come from `bench/gen_summary.ts` and `bench/gen_analysis.py`.

## How to read this

- **Current models were not re-run.** Haiku 5.5, Sonnet 5.6, Luna 6, Sol 6.2 and Flash 3.8 use their single-call rows from the core run, collected one to two days earlier, with every trial they have (60 to 900 runs).
- **Half set.** Nine expensive older models ran on 30 of the 60 tasks (instances 01 and 02 of every family and level). When a lineage contains one of them, every model in that lineage is compared on those same 30 tasks, the current one included. OpenAI small is the only lineage where every model ran all 60.
- **Arms.** `low` and `high` are the gateway's reasoning setting. GPT-4o, GPT-4o mini, GPT-4.1 and GPT-4.1 nano have no reasoning setting, so they ran one arm with the parameter left out, called `default`. Gemini Flash ran low only, because the current Flash has no high rows to compare with.
- **One trial per task** for the older models. Accuracy intervals at 30 tasks are about 15 to 17 points either side. Tokens, seconds and dollars are much steadier than accuracy.
- **Seconds** are reported as mean and median. Verdicts use the median, because a few calls hit the 300 second limit and are recorded at about 600 seconds.

## The short answer

**Mostly no. An upgrade that improved all four at once was the exception: 3 of 20.** Five more made things cheaper and faster with accuracy flat. The other 12 traded something away.

- The pattern depends on where the line is in its life. Early releases bought accuracy by thinking more, and cost went up. Later releases held accuracy and cut tokens, time and cost hard.
- The efficiency gain is concentrated. In the Sonnet line, half of the 4.4 times cost reduction came in one release (Sonnet 5 to 5.5). In the OpenAI mid line, 82% came in the last two (GPT-5.4 to Sol 6 to Sol 6.2).
- "Low reasoning" is not a fixed quantity. Sol 6.2 at low spends 462 reasoning tokens per task where GPT-5 at low spent 6,957, and scores the same or better. In the mid lines the newer model is better per token, not only thriftier.
- The small OpenAI line is the counterexample. Luna 6 is the cheapest model in its line and also less accurate than its two predecessors at both settings.
- A mid model from a year ago at low reasoning (Sonnet 4.5, Sonnet 4.6, GPT-5, GPT-5.2) is roughly matched on accuracy by today's small model in one call, at 23 to 37 times lower cost.

## 1. The tables

Accuracy is as scored: a missing answer counts as wrong. "Reasoning share" is reasoning tokens over output tokens. List prices are dollars per million tokens, input/output.

### Claude Haiku (shared 30 tasks)

| Model | Released | List price | Arm | Runs | Accuracy | Out tokens | Reasoning share | Sec mean / median | $ per task | $ per correct |
|---|---|---|---|---|---|---|---|---|---|---|
| Haiku 4.5 | 2025-10-14 | 1 / 5 | low | 30 | 40% [23, 57] | 5,935 | 85% | 47 / 45 | 0.0310 | 0.0774 |
| Haiku 4.5 | 2025-10-14 | 1 / 5 | high | 30 | 67% [50, 83] | 13,470 | 87% | 137 / 101 | 0.0731 | 0.110 |
| Haiku 5.5 (current) | 2026-10-06 | 0.10 / 0.50 | low | 300 | 80% [69, 91] | 5,140 | 86% | 20 / 12 | 0.0027 | 0.0034 |
| Haiku 5.5 (current) | 2026-10-06 | 0.10 / 0.50 | high | 65 | 80% [65, 90] | 8,475 | 91% | 32 / 16 | 0.0044 | 0.0055 |

On all 60 tasks Haiku 5.5 scores 83% [75, 90] at low and 86% [77, 92] at high.

### Claude Sonnet (shared 30 tasks)

| Model | Released | List price | Arm | Runs | Accuracy | Out tokens | Reasoning share | Sec mean / median | $ per task | $ per correct |
|---|---|---|---|---|---|---|---|---|---|---|
| Sonnet 4.5 | 2025-09-28 | 3 / 15 | low | 30 | 73% [57, 90] | 6,383 | 87% | 51 / 32 | 0.0996 | 0.136 |
| Sonnet 4.6 | 2026-02-16 | 3 / 15 | low | 30 | 83% [70, 97] | 5,168 | 85% | 104 / 35 | 0.0836 | 0.100 |
| Sonnet 5 | 2026-06-28 | 2 / 10 | low | 30 | 77% [60, 90] | 6,093 | 94% | 94 / 28 | 0.0663 | 0.0865 |
| Sonnet 5.5 | 2026-09-27 | 2 / 10 | low | 30 | 83% [70, 97] | 2,762 | 68% | 18 / 9 | 0.0308 | 0.0369 |
| Sonnet 5.5 | 2026-09-27 | 2 / 10 | high | 30 | 87% [73, 97] | 4,110 | 86% | 27 / 14 | 0.0442 | 0.0510 |
| Sonnet 5.6 (current) | 2026-12-20 | 2 / 10 | low | 90 | 90% [80, 100] | 1,949 | 76% | 12 / 8 | 0.0226 | 0.0251 |
| Sonnet 5.6 (current) | 2026-12-20 | 2 / 10 | high | 30 | 100% | 3,010 | 82% | 18 / 12 | 0.0333 | 0.0333 |

Sonnet 5.5 and 5.6 also ran all 60 tasks:

| Model | Arm | Runs | Accuracy | Out tokens | Sec mean / median | $ per task |
|---|---|---|---|---|---|---|
| Sonnet 5.5 | low | 60 | 75% [63, 87] | 2,328 | 15 / 9 | 0.0264 |
| Sonnet 5.5 | high | 60 | 90% [82, 97] | 3,561 | 23 / 14 | 0.0388 |
| Sonnet 5.6 | low | 180 | 94% [88, 99] | 1,872 | 12 / 8 | 0.0219 |
| Sonnet 5.6 | high | 60 | 100% | 2,840 | 17 / 13 | 0.0315 |

### OpenAI small: nano, then Luna (all 60 tasks)

| Model | Released | List price | Arm | Runs | Accuracy | Out tokens | Reasoning share | Sec mean / median | $ per task | $ per correct |
|---|---|---|---|---|---|---|---|---|---|---|
| GPT-4o mini | 2024-07-17 | 0.15 / 0.60 | default | 120 | 5% [2, 9] | 1,007 | 0% | 12 / 9 | 0.0007 | 0.0146 |
| GPT-4.1 nano | 2025-04-13 | 0.10 / 0.40 | default | 120 | 6% [2, 12] | 2,906 | 0% | 10 / 9 | 0.0012 | 0.0213 |
| GPT-5 nano | 2025-08-06 | 0.05 / 0.40 | low | 60 | 32% [20, 43] | 2,685 | 96% | 14 / 12 | 0.0011 | 0.0036 |
| GPT-5 nano | 2025-08-06 | 0.05 / 0.40 | high | 60 | 50% [37, 63] | 19,460 | 86% | 180 / 88 | 0.0089 | 0.0178 |
| GPT-5.4 nano | 2026-03-16 | 0.20 / 1.25 | low | 60 | 60% [48, 72] | 3,350 | 97% | 23 / 18 | 0.0044 | 0.0073 |
| GPT-5.4 nano | 2026-03-16 | 0.20 / 1.25 | high | 60 | 80% [70, 90] | 12,530 | 98% | 82 / 49 | 0.0159 | 0.0198 |
| Luna 5.6 | 2026-07-08 | 0.20 / 1.20 | low | 60 | 48% [37, 62] | 1,827 | 94% | 18 / 18 | 0.0024 | 0.0050 |
| Luna 5.6 | 2026-07-08 | 0.20 / 1.20 | high | 60 | 90% [82, 97] | 7,592 | 97% | 70 / 42 | 0.0093 | 0.0104 |
| Luna 6 (current) | 2026-09-21 | 0.10 / 0.50 | low | 900 | 39% [29, 49] | 1,419 | 96% | 15 / 10 | 0.0008 | 0.0020 |
| Luna 6 (current) | 2026-09-21 | 0.10 / 0.50 | high | 540 | 77% [68, 84] | 7,639 | 98% | 48 / 29 | 0.0039 | 0.0051 |

### OpenAI mid: GPT, then Sol (shared 30 tasks)

| Model | Released | List price | Arm | Runs | Accuracy | Out tokens | Reasoning share | Sec mean / median | $ per task | $ per correct |
|---|---|---|---|---|---|---|---|---|---|---|
| GPT-4o | 2024-05-12 | 2.50 / 10 | default | 30 | 3% [0, 10] | 904 | 0% | 7 / 6 | 0.0115 | 0.346 |
| GPT-4.1 | 2025-04-13 | 2 / 8 | default | 30 | 37% [20, 53] | 4,190 | 0% | 44 / 34 | 0.0355 | 0.0969 |
| GPT-5 | 2025-08-06 | 1.25 / 10 | low | 30 | 83% [70, 97] | 7,235 | 96% | 59 / 46 | 0.0736 | 0.0883 |
| GPT-5.2 | 2025-12-10 | 1.75 / 14 | low | 30 | 87% [73, 97] | 4,308 | 95% | 73 / 54 | 0.0621 | 0.0716 |
| GPT-5.4 | 2026-03-04 | 2.50 / 15 | low | 30 | 83% [70, 97] | 3,027 | 94% | 40 / 26 | 0.0479 | 0.0575 |
| Sol 6 | 2026-09-21 | 2 / 10 | low | 30 | 87% [73, 97] | 1,326 | 98% | 11 / 6 | 0.0155 | 0.0180 |
| Sol 6 | 2026-09-21 | 2 / 10 | high | 30 | 83% [70, 97] | 2,951 | 99% | 21 / 10 | 0.0318 | 0.0382 |
| Sol 6.2 (current) | 2026-11-16 | 2 / 10 | low | 150 | 89% [80, 97] | 552 | 84% | 8 / 4 | 0.0067 | 0.0075 |
| Sol 6.2 (current) | 2026-11-16 | 2 / 10 | high | 30 | 100% | 1,078 | 87% | 13 / 8 | 0.0131 | 0.0131 |

GPT-4o, Sol 6 and Sol 6.2 also ran all 60 tasks:

| Model | Arm | Runs | Accuracy | Out tokens | Sec mean / median | $ per task |
|---|---|---|---|---|---|---|
| GPT-4o | default | 60 | 5% [0, 12] | 884 | 7 / 6 | 0.0113 |
| Sol 6 | low | 60 | 82% [72, 90] | 1,223 | 11 / 7 | 0.0145 |
| Sol 6 | high | 60 | 92% [83, 98] | 2,753 | 20 / 11 | 0.0298 |
| Sol 6.2 | low | 300 | 86% [80, 92] | 578 | 9 / 5 | 0.0069 |
| Sol 6.2 | high | 60 | 100% | 1,091 | 13 / 9 | 0.0132 |

### Gemini Flash (shared 30 tasks, low only)

| Model | Released | List price | Runs | Accuracy | Out tokens | Reasoning share | Sec mean / median | $ per task | $ per correct |
|---|---|---|---|---|---|---|---|---|---|
| Flash 2.5 | 2025-03-19 | 0.30 / 2.50 | 30 | 27% [13, 43] | 14,390 | 6% | 51 / 34 | 0.0363 | 0.136 |
| Flash 3 | 2025-12-16 | 0.50 / 3 | 30 | 47% [30, 63] | 2,840 | 46% | 29 / 20 | 0.0091 | 0.0195 |
| Flash 3.6 | 2026-07-20 | 0.75 / 3.75 | 30 | 73% [57, 87] | 7,551 | 92% | 39 / 24 | 0.0292 | 0.0398 |
| Flash 3.7 | 2026-08-12 | 0.75 / 3.75 | 30 | 80% [63, 93] | 4,911 | 94% | 36 / 26 | 0.0193 | 0.0241 |
| Flash 3.8 (current) | 2026-09-01 | 0.75 / 3.75 | 30 | 90% [77, 100] | 4,867 | 90% | 39 / 34 | 0.0191 | 0.0212 |

Flash 3 to 3.8 on all 60 tasks: 47% [35, 58], 75% [63, 85], 85% [75, 93], 90% [82, 97], at $0.0114, $0.0277, $0.0194, $0.0202 per task.

## 2. Does an upgrade improve all four at once?

Each consecutive pair, on the low arm (or `default` for models with no reasoning setting), on the like-for-like task set. Thresholds: accuracy counts as better or worse at 5 points or more; tokens, median seconds and dollars at 10% or more; otherwise flat. The last column is the paired accuracy difference with its bootstrap interval, which says whether the accuracy change can be told apart from noise.

| Upgrade | Months | Accuracy | Out tokens | Median seconds | $ per task | Verdict | Accuracy change [95%] |
|---|---|---|---|---|---|---|---|
| Haiku 4.5 to 5.5 | 11.7 | 40 to 80 (better) | 5,935 to 5,140 (better) | 45 to 12 (better) | 0.0310 to 0.0027 (better) | clean sweep | +40 [+24, +57] |
| Sonnet 4.5 to 4.6 | 4.6 | 73 to 83 (better) | 6,383 to 5,168 (better) | 32 to 35 (flat) | 0.0996 to 0.0836 (better) | no regression | +10 [-3, +23] |
| Sonnet 4.6 to 5 | 4.3 | 83 to 77 (worse) | 5,168 to 6,093 (worse) | 35 to 28 (better) | 0.0836 to 0.0663 (better) | trade | -7 [-20, +7] |
| Sonnet 5 to 5.5 | 3.0 | 77 to 83 (better) | 6,093 to 2,762 (better) | 28 to 9 (better) | 0.0663 to 0.0308 (better) | clean sweep | +7 [-7, +23] |
| Sonnet 5.5 to 5.6 | 2.8 | 83 to 90 (better) | 2,762 to 1,949 (better) | 9 to 8 (flat) | 0.0308 to 0.0226 (better) | no regression | +7 [-7, +20] |
| GPT-4o mini to 4.1 nano | 8.9 | 5 to 6 (flat) | 1,007 to 2,906 (worse) | 9 to 9 (flat) | 0.0007 to 0.0012 (worse) | trade | +1 [-6, +8] |
| GPT-4.1 nano to 5 nano | 3.8 | 6 to 32 (better) | 2,906 to 2,685 (flat) | 9 to 12 (worse) | 0.0012 to 0.0011 (flat) | trade | +26 [+14, +38] |
| GPT-5 nano to 5.4 nano | 7.3 | 32 to 60 (better) | 2,685 to 3,350 (worse) | 12 to 18 (worse) | 0.0011 to 0.0044 (worse) | trade | +28 [+17, +40] |
| GPT-5.4 nano to Luna 5.6 | 3.7 | 60 to 48 (worse) | 3,350 to 1,827 (better) | 18 to 18 (flat) | 0.0044 to 0.0024 (better) | trade | -12 [-25, +2] |
| Luna 5.6 to Luna 6 | 2.5 | 48 to 39 (worse) | 1,827 to 1,419 (better) | 18 to 10 (better) | 0.0024 to 0.0008 (better) | trade | -10 [-19, -1] |
| GPT-4o to 4.1 | 11.0 | 3 to 37 (better) | 904 to 4,190 (worse) | 6 to 34 (worse) | 0.0115 to 0.0355 (worse) | trade | +33 [+13, +53] |
| GPT-4.1 to 5 | 3.8 | 37 to 83 (better) | 4,190 to 7,235 (worse) | 34 to 46 (worse) | 0.0355 to 0.0736 (worse) | trade | +47 [+30, +67] |
| GPT-5 to 5.2 | 4.1 | 83 to 87 (flat) | 7,235 to 4,308 (better) | 46 to 54 (worse) | 0.0736 to 0.0621 (better) | trade | +3 [0, +10] |
| GPT-5.2 to 5.4 | 2.8 | 87 to 83 (flat) | 4,308 to 3,027 (better) | 54 to 26 (better) | 0.0621 to 0.0479 (better) | no regression | -3 [-17, +7] |
| GPT-5.4 to Sol 6 | 6.6 | 83 to 87 (flat) | 3,027 to 1,326 (better) | 26 to 6 (better) | 0.0479 to 0.0155 (better) | no regression | +3 [-7, +17] |
| Sol 6 to Sol 6.2 | 1.8 | 87 to 89 (flat) | 1,326 to 552 (better) | 6 to 4 (better) | 0.0155 to 0.0067 (better) | no regression | +3 [-6, +13] |
| Flash 2.5 to 3 | 8.9 | 27 to 47 (better) | 14,390 to 2,840 (better) | 34 to 20 (better) | 0.0363 to 0.0091 (better) | clean sweep | +20 [+7, +37] |
| Flash 3 to 3.6 | 7.1 | 47 to 73 (better) | 2,840 to 7,551 (worse) | 20 to 24 (worse) | 0.0091 to 0.0292 (worse) | trade | +28 [+15, +42] (60 tasks) |
| Flash 3.6 to 3.7 | 0.8 | 73 to 80 (better) | 7,551 to 4,911 (better) | 24 to 26 (worse) | 0.0292 to 0.0193 (better) | trade | +10 [+2, +18] (60 tasks) |
| Flash 3.7 to 3.8 | 0.7 | 80 to 90 (better) | 4,911 to 4,867 (flat) | 26 to 34 (worse) | 0.0193 to 0.0191 (flat) | trade | +5 [-3, +13] (60 tasks) |

**Count: 3 clean sweeps, 5 with no regression, 12 trades, out of 20.**

What was traded, in the 12:

- **Accuracy bought with more thinking (5).** GPT-4o to 4.1, GPT-4.1 to 5, GPT-5 nano to 5.4 nano, Flash 3 to 3.6, and GPT-4.1 nano to 5 nano (accuracy up, a little slower, cost flat). In the first four, accuracy rose 27 to 47 points and cost per task rose 2 to 4 times. These are the releases where reasoning arrived or was turned up.
- **Efficiency bought with accuracy (3).** GPT-5.4 nano to Luna 5.6, Luna 5.6 to Luna 6, Sonnet 4.6 to 5. The model got cheaper per task and scored lower at low reasoning. Only the Luna 5.6 to Luna 6 drop is distinguishable from noise at this sample size.
- **Speed only (3).** GPT-5 to 5.2, Flash 3.6 to 3.7 and Flash 3.7 to 3.8 improved or held everything except median seconds, which rose 11 to 27%.
- **Nothing gained (1).** GPT-4o mini to 4.1 nano: same accuracy, more tokens, higher cost per task despite a lower list price.

On the high arm, where both generations have it: Haiku 4.5 to 5.5 is a clean sweep by the thresholds (67 to 80, 13,470 to 8,475 tokens, median 101 to 16 seconds, $0.0731 to $0.0044), though the accuracy gain alone is +12 [-3, +27]. Sonnet 5.5 to 5.6 on 60 tasks is a clean sweep (90 to 100, accuracy change +10 [+3, +18]). Sol 6 to Sol 6.2 on 60 tasks is a clean sweep (92 to 100, +8 [+2, +17], tokens 2,753 to 1,091). GPT-5 nano to 5.4 nano gained 30 points and cut tokens by a third but cost 1.8 times as much. Luna 5.6 to Luna 6 lost 13 points [-19, -8] at the same token count and 42% of the cost.

Two cautions on the count. First, the three "no regression" upgrades in the Sonnet and Sol lines would be clean sweeps on a larger sample if their accuracy gains are real: Sonnet 5.5 to 5.6 at low is +7 on 30 tasks but +19 [+8, +29] on all 60. Second, the verdict depends on the reasoning setting. At high, the late upgrades look better than they do at low.

## 3. The shape over time

Low arm, like-for-like set. "Per year" is the total factor from the oldest reasoning-capable model to the current one, annualised.

| Lineage | Span | Accuracy | Tokens per task | Median seconds | $ per task | $ per correct |
|---|---|---|---|---|---|---|
| Haiku 4.5 to 5.5 | 11.7 months | 40 to 80 | 1.2x fewer | 3.7x faster | 11.4x cheaper | 22.8x cheaper |
| Sonnet 4.5 to 5.6 | 14.7 months | 73 to 90 | 3.3x fewer | 3.9x faster | 4.4x cheaper | 5.4x cheaper |
| GPT-5 to Sol 6.2 | 15.3 months | 83 to 89 | 13.1x fewer | 10.2x faster | 11.0x cheaper | 11.8x cheaper |
| GPT-5 nano to Luna 6 | 13.5 months | 32 to 39 | 1.9x fewer | 1.2x faster | 1.5x cheaper | 1.8x cheaper |
| Flash 2.5 to 3.8 | 17.4 months | 27 to 90 | 3.0x fewer | no change | 1.9x cheaper | 6.4x cheaper |

Per year, where a rate is a fair description:

- **Sonnet:** about 3.3x cheaper, 2.6x fewer tokens and 3.0x faster per year, with accuracy up 17 points [+3, +30].
- **OpenAI mid from GPT-5:** about 6.5x cheaper, 7.5x fewer tokens and 6.1x faster per year, with accuracy flat (+6 [-7, +20]).
- **Haiku:** 12x cheaper per year, but that is one release and almost all list price (section 5). There is no curve to fit to two points.
- **OpenAI small and Gemini Flash:** a per-year rate is not a fair summary. Neither line is monotonic. GPT-5.4 nano cost 4 times what GPT-5 nano did; Flash 3.6 cost 3.2 times what Flash 3 did. The endpoints hide that.

The gains are concentrated, not gradual:

- **Sonnet.** Cost fell 1.19x, 1.26x, 2.16x, 1.36x across the four releases. Sonnet 5 to 5.5 is 52% of the total change (in log terms) and nearly all of the speed gain: median seconds went 32, 35, 28, then 9 and 8. Tokens per task did not fall at all across the first three models (6,383, 5,168, 6,093).
- **OpenAI mid.** From GPT-5, cost fell 1.19x, 1.30x, 3.08x, 2.33x. The last two releases, GPT-5.4 to Sol 6 and Sol 6 to Sol 6.2, are 82% of the change. Tokens fell at every step (1.7x, 1.4x, 2.3x, 2.4x), so this line was steadier on tokens than on dollars, because list price rose from GPT-5 to GPT-5.4 while tokens fell.
- **Before reasoning.** Going further back, the mid line has a hump. GPT-4o cost $0.0115 per task and solved 3%. GPT-4.1 cost 3.1 times that and solved 37%. GPT-5 cost 6.4 times GPT-4o and solved 83%. Cost per task only returned below GPT-4o's level with Sol 6.2, 30 months later, at 89%. Cost per correct answer fell the whole way: $0.346, $0.097, $0.088, $0.072, $0.058, $0.018, $0.0075.
- **Flash.** Accuracy rose at every release (27, 47, 73, 80, 90). Cost did not follow a line: $0.036, $0.009, $0.029, $0.019, $0.019. Median seconds ended where they started.

## 4. Is "low reasoning" the same thing across generations?

No. Reasoning tokens per task at the low setting, like-for-like set:

| Lineage | Reasoning tokens at low, oldest to newest |
|---|---|
| Haiku | 5,056, 4,432 |
| Sonnet | 5,551, 4,368, 5,724, 1,881, 1,490 |
| OpenAI small | 2,582 (GPT-5 nano), 3,248, 1,720, 1,359 |
| OpenAI mid | 6,957 (GPT-5), 4,082, 2,851, 1,299, 462 |
| Gemini Flash | 811, 1,317, 6,944, 4,615, 4,384 |

Sol 6.2 at low thinks 15 times less than GPT-5 at low. Sonnet 5.6 thinks 3.7 times less than Sonnet 4.5. Gemini Flash went the other way: Flash 3.6 and later think 3 to 9 times more at low than Flash 2.5 and 3 did. So "accuracy at low" compares different amounts of work, and the fair picture is accuracy against tokens spent.

Every arm as a point, like-for-like set:

| Model | Arm | Out tokens | $ per task | Accuracy | Correct answers per 1,000 output tokens | Correct answers per dollar |
|---|---|---|---|---|---|---|
| Sonnet 4.5 | low | 6,383 | 0.0996 | 73% | 0.11 | 7 |
| Sonnet 4.6 | low | 5,168 | 0.0836 | 83% | 0.16 | 10 |
| Sonnet 5 | low | 6,093 | 0.0663 | 77% | 0.13 | 12 |
| Sonnet 5.5 | low | 2,762 | 0.0308 | 83% | 0.30 | 27 |
| Sonnet 5.5 | high | 4,110 | 0.0442 | 87% | 0.21 | 20 |
| Sonnet 5.6 | low | 1,949 | 0.0226 | 90% | 0.46 | 40 |
| Sonnet 5.6 | high | 3,010 | 0.0333 | 100% | 0.33 | 30 |
| GPT-5 | low | 7,235 | 0.0736 | 83% | 0.12 | 11 |
| GPT-5.2 | low | 4,308 | 0.0621 | 87% | 0.20 | 14 |
| GPT-5.4 | low | 3,027 | 0.0479 | 83% | 0.28 | 17 |
| Sol 6 | low | 1,326 | 0.0155 | 87% | 0.65 | 56 |
| Sol 6 | high | 2,951 | 0.0318 | 83% | 0.28 | 26 |
| Sol 6.2 | low | 552 | 0.0067 | 89% | 1.62 | 134 |
| Sol 6.2 | high | 1,078 | 0.0131 | 100% | 0.93 | 77 |
| Haiku 4.5 | low | 5,935 | 0.0310 | 40% | 0.07 | 13 |
| Haiku 4.5 | high | 13,470 | 0.0731 | 67% | 0.05 | 9 |
| Haiku 5.5 | low | 5,140 | 0.0027 | 80% | 0.16 | 295 |
| Haiku 5.5 | high | 8,475 | 0.0044 | 80% | 0.09 | 182 |
| GPT-5 nano | low | 2,685 | 0.0011 | 32% | 0.12 | 282 |
| GPT-5 nano | high | 19,460 | 0.0089 | 50% | 0.03 | 56 |
| GPT-5.4 nano | low | 3,350 | 0.0044 | 60% | 0.18 | 137 |
| GPT-5.4 nano | high | 12,530 | 0.0159 | 80% | 0.06 | 50 |
| Luna 5.6 | low | 1,827 | 0.0024 | 48% | 0.26 | 200 |
| Luna 5.6 | high | 7,592 | 0.0093 | 90% | 0.12 | 96 |
| Luna 6 | low | 1,419 | 0.0008 | 39% | 0.27 | 504 |
| Luna 6 | high | 7,639 | 0.0039 | 77% | 0.10 | 198 |
| Flash 2.5 | low | 14,390 | 0.0363 | 27% | 0.02 | 7 |
| Flash 3 | low | 2,840 | 0.0091 | 47% | 0.16 | 51 |
| Flash 3.6 | low | 7,551 | 0.0292 | 73% | 0.10 | 25 |
| Flash 3.7 | low | 4,911 | 0.0193 | 80% | 0.16 | 42 |
| Flash 3.8 | low | 4,867 | 0.0191 | 90% | 0.18 | 47 |

What this shows:

- **Mid lines: better per token.** Sol 6.2 at high uses 1,078 tokens and scores 100%. GPT-5 at low used 7,235 and scored 83%. Sonnet 5.6 at high uses 3,010 and scores 100%; Sonnet 4.5 at low used 6,383 and scored 73%. The newer model reaches a higher score on fewer tokens, so the gain is in the model, not in the default setting.
- **Haiku: better at the same thinking.** Haiku 4.5 and 5.5 spend nearly the same tokens at low (5,935 and 5,140) and the newer one scores 40 points higher. Haiku 5.5 at low beats Haiku 4.5 at high, which used 2.6 times the tokens.
- **OpenAI small: thriftier, not better.** Luna 5.6 and Luna 6 at high spend the same tokens (7,592 and 7,639) and Luna 6 scores 13 points lower [-19, -8]. At low, Luna 6 thinks less than GPT-5.4 nano and scores 21 points lower [-32, -11]. Luna 6 is cheaper per correct answer than either ($0.0051 at high against $0.0104 and $0.0198), and that comes from list price, not from capability.
- **Flash: bought with thinking.** The jump from Flash 3 to 3.6 (47% to 73%) came with 2.7 times the tokens. Correct answers per 1,000 tokens went from 0.16 down to 0.10, then back up to 0.18 by Flash 3.8. Flash 3.8 is about as token-efficient as Flash 3 was and much more accurate.

## 5. Price or tokens?

The change in dollars per task at low, split into a list-price factor (the old model's tokens at the new model's prices) and a token factor (the rest). Factors multiply; below 1 means cheaper.

| From | To (current) | $ per task | Total | Price factor | Token factor |
|---|---|---|---|---|---|
| Haiku 4.5 | Haiku 5.5 | 0.0310 to 0.0027 | 0.088x | 0.100x | 0.88x |
| Sonnet 4.5 | Sonnet 5.6 | 0.0996 to 0.0226 | 0.23x | 0.67x | 0.34x |
| Sonnet 5 | Sonnet 5.6 | 0.0663 to 0.0226 | 0.34x | 1.00x | 0.35x |
| GPT-5 nano | Luna 6 | 0.0011 to 0.0008 | 0.68x | 1.28x | 0.56x |
| GPT-5.4 nano | Luna 6 | 0.0044 to 0.0008 | 0.17x | 0.41x | 0.46x |
| Luna 5.6 | Luna 6 | 0.0024 to 0.0008 | 0.32x | 0.42x | 0.80x |
| GPT-5 | Sol 6.2 | 0.0736 to 0.0067 | 0.091x | 1.01x | 0.10x |
| GPT-5.4 | Sol 6.2 | 0.0479 to 0.0067 | 0.14x | 0.67x | 0.23x |
| Flash 2.5 | Flash 3.8 | 0.0363 to 0.0191 | 0.53x | 1.51x | 0.35x |
| Flash 3 | Flash 3.8 | 0.0091 to 0.0191 | 2.10x | 1.27x | 1.66x |

The five lines got cheaper in different ways.

- **Haiku: almost all price.** List price fell 10 times; tokens fell 12%.
- **OpenAI mid: all tokens.** The list price of Sol 6.2 is the same as GPT-5's for this token mix (1.01x). The model does the task on one tenth of the tokens.
- **Sonnet: mostly tokens.** One price cut of a third (at Sonnet 5) and a 2.9 times drop in tokens.
- **Flash: price went up, tokens went down.** Flash 3.8 lists at 2.5 times Flash 2.5's input price and 1.5 times its output price. It is cheaper per task only because Flash 2.5 wrote 14,390 tokens of visible working per task. Against Flash 3, the current model costs twice as much per task.
- **OpenAI small: mostly price, from a high point.** Luna 6 is cheaper than GPT-5.4 nano by 2.5x on price and 2.2x on tokens, but GPT-5.4 nano had itself been a price rise of about 3 to 4 times over GPT-5 nano.

One footnote on the current models: their recorded cost is 5% (Luna 6) and 11% (Sol 6.2) below tokens times list price, which is consistent with the core run repeating each prompt many times and input being billed at the cached rate. The older models ran each prompt once or twice and show no such discount. That makes the current OpenAI models look slightly cheaper than a one-off call would be.

## 6. The harness question

The core run's conclusion was that turning up reasoning on a better model beat wrapping a weaker one in a harness. The generations data can test a related claim: when the next model ships, can you drop the extra effort you were paying for on the old one?

This run has no harness rows for older models. "Old model at high reasoning" stands in for "old model with extra effort spent on it".

**Old model at high against new model at low:**

| Old, high | New, low | Tasks | Accuracy | $ per task | Median seconds | Accuracy change [95%] | New at low wins? |
|---|---|---|---|---|---|---|---|
| Haiku 4.5 | Haiku 5.5 | 30 | 67 to 80 | 0.0731 to 0.0027 | 101 to 12 | +14 [0, +30] | Yes. 27x cheaper, 8x faster, at least as accurate |
| GPT-5 nano | GPT-5.4 nano | 60 | 50 to 60 | 0.0089 to 0.0044 | 88 to 18 | +10 [-3, +23] | Yes. Half the cost, 5x faster, at least as accurate |
| Sonnet 5.5 | Sonnet 5.6 | 60 | 90 to 94 | 0.0388 to 0.0219 | 14 to 8 | +4 [-5, +13] | Yes. 44% cheaper, faster, at least as accurate |
| Sol 6 | Sol 6.2 | 60 | 92 to 86 | 0.0298 to 0.0069 | 11 to 5 | -5 [-15, +5] | On cost and time (4.3x cheaper). Accuracy is within noise, leaning lower |
| GPT-5.4 nano | Luna 5.6 | 60 | 80 to 48 | 0.0159 to 0.0024 | 49 to 18 | -32 [-45, -18] | No |
| Luna 5.6 | Luna 6 | 60 | 90 to 39 | 0.0093 to 0.0008 | 42 to 10 | -51 [-61, -41] | No |

In four of six cases the new model at low matches the old one at high for a fraction of the cost. The two failures are both in the OpenAI small line, where low reasoning on the newer model means very little thinking (1,359 to 1,720 tokens) and the score collapses. In that line you have to keep the effort setting when you upgrade: Luna 6 at high (77%, $0.0039) is 2.4 times cheaper than Luna 5.6 at high (90%, $0.0093) and 13 points worse.

Gemini Flash has no high arm in this run, so the question cannot be asked of it.

**Older mid models at low against the current small model in its best harness.** Shared 30 tasks. The comparison rows are from the core run.

| Configuration | Accuracy | $ per task | Seconds (mean) | Calls |
|---|---|---|---|---|
| Haiku 5.5, one call, low | 80% | 0.0027 | 20 | 1 |
| Haiku 5.5, critique and revise (`refine-3`) | 92% | 0.0092 | 66 | 2.8 |
| Haiku 5.5, solve-verify-retry (`verify-5`) | 95% | 0.0103 | 80 | 2.9 |
| Sonnet 4.5, low | 73% | 0.0996 | 51 | 1 |
| Sonnet 4.6, low | 83% | 0.0836 | 104 | 1 |
| Sonnet 5, low | 77% | 0.0663 | 94 | 1 |
| Sonnet 5.5, low | 83% | 0.0308 | 18 | 1 |
| GPT-5, low | 83% | 0.0736 | 59 | 1 |
| GPT-5.2, low | 87% | 0.0621 | 73 | 1 |
| GPT-5.4, low | 83% | 0.0479 | 40 | 1 |
| Sol 6, low | 87% | 0.0155 | 11 | 1 |
| Sonnet 5.6, low (current) | 90% | 0.0226 | 12 | 1 |
| Sol 6.2, low (current) | 89% | 0.0067 | 8 | 1 |
| Sol 6.2, high (current) | 100% | 0.0131 | 13 | 1 |

On all 60 tasks the Haiku harness rows are 94% at $0.0085 and 61 seconds (`refine-3`) and 94% at $0.0100 and 76 seconds (`verify-5`).

- **Today's small model in a harness beats every older mid model at low on accuracy and on cost.** Haiku 5.5 with `refine-3` is 5 to 18 points ahead of each of the eight older mid models and 1.7 to 11 times cheaper. The lead is clear of noise against Sonnet 4.5 (+18 [+7, +32]) and Sonnet 5 (+15 [+3, +30]); against the others it is +5 to +8 with intervals that touch zero. The harness is slower than the two most recent older models (66 seconds against 18 for Sonnet 5.5 and 11 for Sol 6) and about level with the rest.
- **Today's small model in one plain call is already level with them.** Haiku 5.5 at low scores 80% for $0.0027. That is within noise of seven of the eight older mid models at low (differences of -6 to +7 points; only GPT-5.2 is clearly ahead, by 6 [1, 12]) at 6 to 37 times lower cost. A year-old mid-tier call and a current small-tier call are now roughly the same product on these tasks, at very different prices.
- **And the current mid model at high makes the harness unnecessary.** Sol 6.2 at high scores 100% for $0.0131 in 13 seconds. The Haiku harness gets 92 to 95% for $0.009 to $0.010 in 66 to 80 seconds. For 30 to 40% more money the single call is five times faster and does not miss.

So the claim "when a better model ships you can often delete the harness" holds here in a specific form: the extra effort you were buying on the old model (high reasoning, or a harness around a small model) is usually matched by one plain call to the newer model in the same line or one tier up, at lower cost and in less time. It fails where the new model's default effort is much lower than the old one's. Check the effort setting before deleting anything.

What this run cannot say: whether a harness around an old model would itself have beaten the new model's single call. No older model was run in a harness.

## 7. Failures that are not reasoning

Counts per arm. "Declined" means the reply had no `ANSWER:` line; "empty at cap" means the model spent all 32,000 output tokens on reasoning and returned no text; "cut off" means visible text ran into the cap; "timeout" means no response within 300 seconds, twice.

| Model | Arm | Runs | Answered | No ANSWER line | Cut off at cap | Empty at cap | Timeout | Other | Accuracy as scored | Accuracy among answered |
|---|---|---|---|---|---|---|---|---|---|---|
| Haiku 4.5 | low | 30 | 30 | 0 | 0 | 0 | 0 | 0 | 40% | 40% |
| Haiku 4.5 | high | 30 | 28 | 0 | 0 | 0 | 2 | 0 | 67% | 71% |
| Haiku 5.5 (current) | low | 600 | 594 | 0 | 0 | 6 | 0 | 0 | 83% | 84% |
| Haiku 5.5 (current) | high | 125 | 119 | 0 | 1 | 5 | 0 | 0 | 86% | 90% |
| Sonnet 4.5 | low | 30 | 30 | 0 | 0 | 0 | 0 | 0 | 73% | 73% |
| Sonnet 4.6 | low | 30 | 28 | 0 | 0 | 0 | 2 | 0 | 83% | 89% |
| Sonnet 5 | low | 30 | 28 | 0 | 0 | 0 | 2 | 0 | 77% | 82% |
| Sonnet 5.5 | low | 60 | 58 | 0 | 0 | 0 | 0 | 2 | 75% | 78% |
| Sonnet 5.5 | high | 60 | 60 | 0 | 0 | 0 | 0 | 0 | 90% | 90% |
| Sonnet 5.6 (current) | low | 180 | 180 | 0 | 0 | 0 | 0 | 0 | 94% | 94% |
| Sonnet 5.6 (current) | high | 60 | 60 | 0 | 0 | 0 | 0 | 0 | 100% | 100% |
| GPT-4o mini | default | 120 | 120 | 0 | 0 | 0 | 0 | 0 | 5% | 5% |
| GPT-4.1 nano | default | 120 | 120 | 0 | 0 | 0 | 0 | 0 | 6% | 6% |
| GPT-5 nano | low | 60 | 45 | 15 | 0 | 0 | 0 | 0 | 32% | 42% |
| GPT-5 nano | high | 60 | 38 | 3 | 0 | 10 | 9 | 0 | 50% | 79% |
| GPT-5.4 nano | low | 60 | 56 | 4 | 0 | 0 | 0 | 0 | 60% | 64% |
| GPT-5.4 nano | high | 60 | 50 | 0 | 0 | 10 | 0 | 0 | 80% | 96% |
| Luna 5.6 | low | 60 | 55 | 5 | 0 | 0 | 0 | 0 | 48% | 53% |
| Luna 5.6 | high | 60 | 60 | 0 | 0 | 0 | 0 | 0 | 90% | 90% |
| Luna 6 (current) | low | 900 | 751 | 144 | 0 | 0 | 5 | 0 | 39% | 46% |
| Luna 6 (current) | high | 540 | 509 | 12 | 1 | 18 | 0 | 0 | 77% | 81% |
| GPT-4o | default | 60 | 59 | 1 | 0 | 0 | 0 | 0 | 5% | 5% |
| GPT-4.1 | default | 30 | 30 | 0 | 0 | 0 | 0 | 0 | 37% | 37% |
| GPT-5 | low | 30 | 30 | 0 | 0 | 0 | 0 | 0 | 83% | 83% |
| GPT-5.2 | low | 30 | 30 | 0 | 0 | 0 | 0 | 0 | 87% | 87% |
| GPT-5.4 | low | 30 | 30 | 0 | 0 | 0 | 0 | 0 | 83% | 83% |
| Sol 6 | low | 60 | 58 | 2 | 0 | 0 | 0 | 0 | 82% | 84% |
| Sol 6 | high | 60 | 59 | 1 | 0 | 0 | 0 | 0 | 92% | 93% |
| Sol 6.2 (current) | low | 300 | 298 | 2 | 0 | 0 | 0 | 0 | 86% | 87% |
| Sol 6.2 (current) | high | 60 | 60 | 0 | 0 | 0 | 0 | 0 | 100% | 100% |
| Flash 2.5 | low | 30 | 19 | 7 | 4 | 0 | 0 | 0 | 27% | 42% |
| Flash 3 | low | 60 | 60 | 0 | 0 | 0 | 0 | 0 | 47% | 47% |
| Flash 3.6 | low | 60 | 59 | 0 | 1 | 0 | 0 | 0 | 75% | 76% |
| Flash 3.7 | low | 60 | 60 | 0 | 0 | 0 | 0 | 0 | 85% | 85% |
| Flash 3.8 (current) | low | 60 | 60 | 0 | 0 | 0 | 0 | 0 | 90% | 90% |

Across the 1,380 new runs: 1,300 answered, 38 with no `ANSWER:` line, 20 empty at the output cap, 5 cut off at the cap, 15 timeouts, 2 stopped by a content filter.

What the raw responses show:

- **The pre-reasoning OpenAI models answer and are wrong.** GPT-4o, GPT-4o mini and GPT-4.1 nano give a well-formed `ANSWER:` line on 299 of 300 runs and score 5 to 6%. They write 900 to 2,900 tokens of plausible working with arithmetic or bookkeeping slips. Their scores are about reasoning, not format.
- **Gemini 2.5 Flash is partly a format failure.** On 7 of 30 tasks it ended with `The final answer is $\boxed{...}$` and no `ANSWER:` line, and 4 of those 7 had the right value. Scored leniently it gets 12 of 30 (40%), not 8 of 30 (27%). Another 4 ran into the output cap while still writing. It puts its working in visible text (6% reasoning share), which is why it uses 14,390 tokens per task.
- **The small OpenAI reasoning models decline.** GPT-5 nano at low gave no answer on 15 of 60 tasks, and 13 of those say it cannot determine the answer or ask the user a question back ("Do you want me to proceed and show the reasoning?"). Luna 6 at low gave no `ANSWER:` line on 144 of 900 runs (16%), most of them statements such as "I can't reliably complete the remaining iterations by hand". These are abstentions on hard items, so accuracy among answered (46% for Luna 6 at low) is not a fair replacement either. They are the model choosing not to guess.
- **High reasoning on small models runs out of room.** GPT-5 nano at high answered only 38 of 60: 10 runs spent the whole output cap on reasoning, 9 timed out. Where it answered, it was right 79% of the time. GPT-5.4 nano at high lost 10 of 60 to the cap and was right on 96% of the rest. Their scored accuracy (50% and 80%) measures finishing as much as reasoning. A larger output cap would raise both.
- **Timeouts on older Claude models.** Sonnet 4.6, Sonnet 5 and Haiku 4.5 (high) each timed out twice in 30, all on the level-3 induction or logic tasks. Their costs for those runs are estimates.
- **Content filter.** Sonnet 5.5 at low stopped twice with finish reason `content-filter`, both on list-induction tasks, mid-working. There is nothing sensitive in the prompt. Scored as wrong.
- **No policy refusals** in any of the no-answer responses read.

## 8. Caveats

- **Sample size.** Older models ran once per task, 30 or 60 tasks. Accuracy differences under about 15 points on 30 tasks, or 10 on 60, are mostly inside the noise; the paired intervals in section 2 say which are not. Tokens, seconds and dollars are means over the same runs and are far more stable.
- **Half set.** The 30-task half is instances 01 and 02 of each cell, not a random draw. Current models score 3 to 4 points differently on the half than on all 60 (Haiku 80 against 83, Sonnet 90 against 94, Sol 89 against 86). Every lineage table above says which set it uses.
- **Reused rows.** The current models' rows are from the core run one to two days earlier, with many trials per task. Their latency reflects those days' load, and their recorded cost includes a small cached-input discount (section 5).
- **Deprecated models served by partner clouds.** One probe call per model showed Sonnet 4.5 answered by Amazon Bedrock; GPT-5, GPT-5 nano and GPT-4.1 nano by Azure; Gemini 2.5 Flash and 3.7 Flash by Vertex AI with no other provider available. Sonnet 4.5 is retired on its vendor's own API and GPT-5 and GPT-5 nano are past their listed shutdown date there. Everything else was answered by the vendor's own API at probe time (Flash 3 and 3.8 by Vertex with the vendor API as fallback). Seconds for the partner-served models describe that cloud's serving speed, not the model as it was at launch. Their token counts and accuracy are not affected. Routing was probed once per model, not recorded per call.
- **Throughput differs by model.** Median output tokens per second ranges from 59 (GPT-5.2) and 65 (Sol 6.2) to 254 (Haiku 5.5) and 277 (Flash 2.5). Newer models are faster mostly because they write fewer tokens, not because tokens arrive faster: Sol 6.2 streams at about half the rate of GPT-5 (65 against 117 tokens per second) and still finishes ten times sooner.
- **300 second limit and 32,000 token output cap.** Both are client-side choices carried over from the core run. They bind on the older models at high reasoning and on GPT-5 nano in particular.
- **Reasoning parameter.** GPT-4o, GPT-4o mini, GPT-4.1 and GPT-4.1 nano accept the setting and ignore it (checked in calibration for three of the four; GPT-4.1 produced no reasoning tokens). Sonnet 4.5 and Haiku 4.5 have no effort setting of their own, only a thinking budget; the gateway maps low and high onto it. So "low" on those two is the gateway's choice of budget.
- **Lineage is a judgement.** The OpenAI lines join differently named models. The small line follows the vendor's stated replacements (nano to Luna). The mid line follows the unsuffixed GPT model into Sol, which the vendor names as GPT-5's replacement; the steps between GPT-5.2 and Sol 6 are inferred from names and prices. GPT-5.5 and Sol 5.6, both listed at $5 / $30, sit inside that gap and were not run, so the "GPT-5.4 to Sol 6" step spans two skipped releases and 6.6 months.
- **Not run.** Opus, Astra and Gemini Pro lines, Flash 3.5, GPT-5.1, Sol 6.1. No older model at high in the Sonnet line before 5.5 or in the OpenAI mid line before Sol 6. No harness on any older model.
- **Dates and prices** are the gateway's on 2026-12-29. Its release date can differ from a vendor announcement by a few days.
- **Estimated cost.** 15 timed-out runs carry estimated cost, $0.67 in total.
- **Scope.** Same as the core run: exact, code-checked puzzles, no tools. The current mid models are at or near ceiling at high reasoning, so this set cannot show further gains above them.
