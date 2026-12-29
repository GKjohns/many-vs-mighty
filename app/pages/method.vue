<script setup lang="ts">
useHead({ title: 'Method' })
const { models, statusData } = useBench()

const families = [
  { id: 'logic', what: 'Zebra-style assignment puzzle with a unique solution', verify: 'checking is easy' },
  { id: 'induce', what: 'Hidden rule = composition of list ops from a small DSL; 5 I/O examples, predict 2 held-out outputs', verify: 'checking a candidate rule is easy' },
  { id: 'trace', what: 'Hand-execute a small register program with loops and branches; report the final value', verify: 'checking = redoing; errors compound' },
  { id: 'optimize', what: 'Small exact optimisation (knapsack with side constraints or similar); report the optimal value', verify: 'feasibility easy, optimality hard' },
  { id: 'multihop', what: '~150 generated facts with distractors and negations; answer a 4 to 8 hop query', verify: 'checking is moderate' }
]
const derived = [
  { id: 'vote-kK', shape: 'circle' as const, calls: 'K', blurb: 'Derived from the single-call pool, no new calls: expected accuracy of a plurality vote over K samples drawn without replacement. Ties split evenly among tied answers; a missing answer never wins a tie.' },
  { id: 'oracle-kK', shape: 'x' as const, calls: 'K', blurb: 'Derived: probability at least one of K samples is correct. The ceiling for a perfect selector; not something you can run.' }
]
const groups = computed(() => [
  ...TIERS.map(t => ({ title: TIER_LABEL[t], models: languageModels(models.value).filter(m => m.tier === t) })),
  { title: 'Decision models (selectors only)', models: models.value.filter(m => m.kind === 'decision') }
].filter(g => g.models.length))
</script>

<template>
  <UContainer class="flex max-w-5xl flex-col gap-5 py-5">
    <div>
      <h1 class="text-xl font-semibold text-highlighted">
        Method
      </h1>
      <p class="mt-1 max-w-3xl text-sm/6 text-muted">
        The question: can a harness built from many calls to a cheaper model match one call to a frontier model, for less money?
        Every (model, harness) pair is scored on the same 60 generated tasks and placed on accuracy against dollars and seconds.
        The task mix follows an NP-style hunch: where checking an answer is much easier than finding it, sampling plus selection should stand in for depth; where checking is as hard as solving, it should not.
      </p>
    </div>

    <section class="rounded-lg border border-default bg-default p-4">
      <h2 class="text-sm font-semibold text-highlighted">
        Models
      </h2>
      <p class="mt-0.5 mb-3 text-xs text-muted">
        All through one gateway at hosted list prices (open-weights models included: nothing is self-hosted). Big models get exactly one call per task: that is the bar.
      </p>
      <p
        v-if="!statusData"
        class="text-sm text-muted"
      >
        Loading…
      </p>
      <table
        v-else
        class="w-full text-sm tabular-nums"
      >
        <thead class="text-left text-xs text-muted">
          <tr>
            <th class="py-1 font-medium">
              model
            </th>
            <th class="py-1 font-medium">
              gateway id
            </th>
            <th class="py-1 font-medium">
              weights
            </th>
            <th class="py-1 text-right font-medium">
              $/M in
            </th>
            <th class="py-1 text-right font-medium">
              $/M out
            </th>
          </tr>
        </thead>
        <tbody
          v-for="g in groups"
          :key="g.title"
        >
          <tr>
            <td
              colspan="5"
              class="pt-3 pb-1 text-[11px] font-medium tracking-wide text-dimmed uppercase"
            >
              {{ g.title }}
            </td>
          </tr>
          <tr
            v-for="m in g.models"
            :key="m.id"
            class="border-t border-muted"
          >
            <td class="py-1.5 text-highlighted">
              <span class="inline-flex items-center gap-2">
                <ModelChip
                  :model="m.id"
                  :models="models"
                  :badge="false"
                />
                <span
                  v-if="modelShort(m.id, models) !== m.label"
                  class="text-xs text-dimmed"
                >{{ m.label }}</span>
              </span>
            </td>
            <td class="py-1.5 font-mono text-xs text-muted">
              {{ m.id }}
            </td>
            <td class="py-1.5 text-muted">
              {{ m.open ? 'open' : 'closed' }}
            </td>
            <td class="py-1.5 text-right text-toned">
              {{ m.inPerM }}
            </td>
            <td class="py-1.5 text-right text-toned">
              {{ m.outPerM }}
            </td>
          </tr>
        </tbody>
      </table>
    </section>

    <section class="rounded-lg border border-default bg-default p-4">
      <h2 class="text-sm font-semibold text-highlighted">
        Tasks
      </h2>
      <p class="mt-0.5 mb-3 text-xs text-muted">
        Generated from a seed so nothing is memorised; one canonical answer each, checked by code. 5 families × 3 levels × 4 instances = 60. Levels are calibrated so small models are neither at floor nor ceiling on a single call.
      </p>
      <p class="mb-3 text-xs text-muted">
        A harder stretch set (level 4) was attempted after the core run, because every frontier model scored 60 of 60. Opus 5.6 at high reasoning solved 20 of 20 harder logic and optimize probe tasks, so no stretch set was frozen or run. The core results therefore measure the cost of reaching a saturated bar, not whether a harness can close a gap on tasks the frontier gets wrong.
      </p>
      <table class="w-full text-sm">
        <thead class="text-left text-xs text-muted">
          <tr>
            <th class="py-1 font-medium">
              family
            </th>
            <th class="py-1 font-medium">
              what it is
            </th>
            <th class="py-1 font-medium">
              verify vs solve
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="f in families"
            :key="f.id"
            class="border-t border-muted align-top"
          >
            <td class="py-1.5 pr-4 font-medium text-highlighted">
              {{ f.id }}
            </td>
            <td class="py-1.5 pr-4 text-toned">
              {{ f.what }}
            </td>
            <td class="py-1.5 text-muted">
              {{ f.verify }}
            </td>
          </tr>
        </tbody>
      </table>
    </section>

    <section class="rounded-lg border border-default bg-default p-4">
      <h2 class="text-sm font-semibold text-highlighted">
        Harnesses
      </h2>
      <p class="mt-0.5 mb-3 text-xs text-muted">
        LLM calls only: no code execution, no access to the scorer. The marker is the one used for that harness on every chart.
      </p>
      <ul class="flex flex-col">
        <li
          v-for="h in HARNESS_ORDER"
          :key="h"
          class="flex items-start gap-3 border-t border-muted py-2 text-sm"
        >
          <ChartMarker
            :shape="HARNESS_META[h]!.shape"
            class="mt-1"
          />
          <span class="w-28 shrink-0 font-mono text-xs/6 text-highlighted">{{ h === 'decide-5' ? 'decide-5@…' : h }}</span>
          <span class="text-toned">{{ HARNESS_META[h]!.blurb }}</span>
        </li>
        <li
          v-for="h in derived"
          :key="h.id"
          class="flex items-start gap-3 border-t border-muted py-2 text-sm"
        >
          <ChartMarker
            :shape="h.shape"
            class="mt-1"
          />
          <span class="w-28 shrink-0 font-mono text-xs/6 text-highlighted">{{ h.id }}</span>
          <span class="text-toned">{{ h.blurb }}</span>
        </li>
      </ul>
    </section>

    <section class="rounded-lg border border-default bg-default p-4">
      <h2 class="text-sm font-semibold text-highlighted">
        How the numbers are computed
      </h2>
      <ul class="mt-2 list-disc space-y-1.5 pl-5 text-sm/6 text-toned">
        <li><span class="font-medium text-highlighted">Accuracy</span> is the mean over tasks of per-task accuracy, so a task with 25 samples weighs the same as a task with one.</li>
        <li><span class="font-medium text-highlighted">Intervals</span> are 95% percentile bootstrap over tasks (400 resamples, seeded). They reflect which tasks were drawn, not the sampling noise inside a single-trial harness, so they are a little too narrow for one-trial cells.</li>
        <li><span class="font-medium text-highlighted">Cost</span> is USD per task-run (gateway-reported when present, else the price table). A vote of K costs K times the task's mean sample cost.</li>
        <li><span class="font-medium text-highlighted">Wall-clock</span> is the critical path: parallel calls count as the slowest one, sequential calls add up. For a vote of K it is the expected slowest of K samples.</li>
        <li><span class="font-medium text-highlighted">Break-even</span> is the cheapest small or mid configuration whose accuracy is at least the big model's (or within 5 points), counted only if it covers at least 80% of the tasks the bar has run. Oracle is never a candidate.</li>
      </ul>
    </section>
  </UContainer>
</template>
