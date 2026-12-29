<script setup lang="ts">
import type { CallRow, ModelDef, RunRow, Task } from '~~/shared/types'

const route = useRoute()
const id = computed(() => String(route.params.id))
useHead({ title: () => id.value })

interface Payload { set: 'core' | 'stretch', task: Task, runs: RunRow[], calls: CallRow[], models: ModelDef[] }
const data = ref<Payload | null>(null)
const error = ref<string | null>(null)
async function load() {
  try {
    data.value = await $fetch<Payload>(`/api/task/${encodeURIComponent(id.value)}`, { query: { set: route.query.set === 'stretch' ? 'stretch' : 'core' } })
    error.value = null
  } catch (e) {
    error.value = (e as { statusMessage?: string })?.statusMessage ?? 'Could not load this task'
  }
}
onMounted(load)
watch(id, load)

const models = computed(() => data.value?.models ?? [])
const callByKey = computed(() => new Map((data.value?.calls ?? []).filter(c => c.ok).map(c => [c.key, c])))
const failedCalls = computed(() => (data.value?.calls ?? []).filter(c => !c.ok))

const configs = computed(() => {
  const m = new Map<string, { config: string, model: string, harness: string, tier: string, runs: RunRow[] }>()
  for (const r of data.value?.runs ?? []) {
    let c = m.get(r.config)
    if (!c) m.set(r.config, c = { config: r.config, model: r.model, harness: r.harness, tier: r.tier, runs: [] })
    c.runs.push(r)
  }
  const order = models.value.map(x => x.id)
  return [...m.values()].map((c) => {
    c.runs.sort((a, b) => a.trial - b.trial)
    const answers = new Map<string, { answer: string | null, n: number, correct: boolean }>()
    for (const r of c.runs) {
      const k = r.answer ?? '\u0000'
      const a = answers.get(k) ?? { answer: r.answer, n: 0, correct: r.correct }
      a.n++
      answers.set(k, a)
    }
    return {
      ...c,
      acc: c.runs.filter(r => r.correct).length / c.runs.length,
      cost: c.runs.reduce((s, r) => s + r.costUsd, 0) / c.runs.length,
      wall: c.runs.reduce((s, r) => s + r.wallMs, 0) / c.runs.length,
      answers: [...answers.values()].sort((a, b) => b.n - a.n)
    }
  }).sort((a, b) => TIERS.indexOf(a.tier as never) - TIERS.indexOf(b.tier as never) || order.indexOf(a.model) - order.indexOf(b.model) || harnessSort(a.harness, b.harness))
})

// bar scales: one per column across everything listed for this task, so rows compare across configurations
const cfgCostScale = computed(() => scaleFor('usd', configs.value.map(c => c.cost)))
const cfgWallScale = computed(() => scaleFor('ms', configs.value.map(c => c.wall)))
const runCostScale = computed(() => scaleFor('usd', (data.value?.runs ?? []).map(r => r.costUsd)))
const runWallScale = computed(() => scaleFor('ms', (data.value?.runs ?? []).map(r => r.wallMs)))

const open = ref<Set<string>>(new Set())
const openRun = ref<Set<string>>(new Set())
const openCall = ref<Set<string>>(new Set())
function toggle(which: 'config' | 'run' | 'call', k: string) {
  const set = which === 'config' ? open : which === 'run' ? openRun : openCall
  const s = new Set(set.value)
  if (s.has(k)) s.delete(k)
  else s.add(k)
  set.value = s
}
const callsOf = (r: RunRow) => r.callKeys.map(k => callByKey.value.get(k)).filter((c): c is CallRow => !!c)
</script>

<template>
  <UContainer class="flex flex-col gap-4 py-5">
    <div>
      <UButton
        :to="{ path: '/tasks', query: data?.set === 'stretch' ? { set: 'stretch' } : {} }"
        color="neutral"
        variant="link"
        icon="i-lucide-arrow-left"
        label="All tasks"
        class="-ml-2.5"
      />
    </div>

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      :title="error"
    />

    <template v-if="data">
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 class="text-xl font-semibold text-highlighted">
          {{ data.task.id }}
        </h1>
        <span class="text-sm text-muted">{{ data.set }} set · {{ data.task.family }} · level {{ data.task.level }} · seed {{ data.task.seed }}</span>
        <span
          v-if="data.task.meta"
          class="font-mono text-xs text-dimmed"
        >{{ JSON.stringify(data.task.meta) }}</span>
      </div>

      <div class="grid gap-4 lg:grid-cols-3">
        <section class="rounded-lg border border-default bg-default p-4 lg:col-span-2">
          <h2 class="mb-2 text-xs font-medium tracking-wide text-muted uppercase">
            Prompt
          </h2>
          <pre class="max-h-112 overflow-auto font-mono text-xs/5 whitespace-pre-wrap text-toned">{{ data.task.prompt }}</pre>
        </section>
        <section class="rounded-lg border border-default bg-default p-4">
          <h2 class="mb-2 text-xs font-medium tracking-wide text-muted uppercase">
            Canonical answer
          </h2>
          <pre class="font-mono text-sm break-all whitespace-pre-wrap text-highlighted">{{ data.task.answer }}</pre>
          <p class="mt-3 text-xs text-muted">
            {{ data.runs.length }} runs across {{ configs.length }} configurations, {{ data.calls.length }} calls{{ failedCalls.length ? `, ${failedCalls.length} failed` : '' }}.
          </p>
        </section>
      </div>

      <section class="rounded-lg border border-default bg-default">
        <header class="border-b border-default px-4 py-3">
          <h2 class="text-sm font-semibold text-highlighted">
            Answers by configuration
          </h2>
          <p class="mt-0.5 text-xs text-muted">
            One row per (model, harness), with mean cost and wall-clock per run (bars on a log scale across the rows). The answer chips show every distinct final answer and how many runs gave it. Open a row for its runs, open a run for its call transcript.
          </p>
        </header>
        <p
          v-if="!configs.length"
          class="px-4 py-8 text-center text-sm text-muted"
        >
          No runs for this task yet.
        </p>
        <div
          v-for="c in configs"
          :key="c.config"
          class="border-b border-muted last:border-b-0"
        >
          <button
            type="button"
            class="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-left text-xs hover:bg-elevated/60"
            :aria-expanded="open.has(c.config)"
            @click="toggle('config', c.config)"
          >
            <UIcon
              :name="open.has(c.config) ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
              class="size-4 shrink-0 text-dimmed"
            />
            <span class="flex w-80 shrink-0 items-center gap-1.5 text-sm text-highlighted">
              <ModelChip
                :model="c.model"
                :models="models"
                :tag="harnessTag(c.harness)"
              />
              <ChartMarker
                :shape="harnessShape(c.harness)"
                :size="11"
              />
            </span>
            <span class="w-28 shrink-0 tabular-nums text-toned">{{ fmtPct(c.acc) }} of {{ c.runs.length }} run{{ c.runs.length === 1 ? '' : 's' }}</span>
            <span class="flex w-44 shrink-0 text-muted">
              <DataBarCell
                class="flex-1"
                :value="c.cost"
                :text="fmtUsd(c.cost)"
                :scale="cfgCostScale"
              />
              <DataBarCell
                class="flex-1"
                :value="c.wall"
                :text="fmtMs(c.wall)"
                :scale="cfgWallScale"
              />
            </span>
            <span class="flex min-w-0 flex-1 flex-wrap gap-1">
              <span
                v-for="a in c.answers.slice(0, 6)"
                :key="String(a.answer)"
                class="inline-flex max-w-56 items-center gap-1 rounded-sm border px-1.5 py-0.5 font-mono"
                :class="a.correct ? 'border-success/40 text-success' : 'border-error/40 text-error'"
              >
                <UIcon
                  :name="a.correct ? 'i-lucide-check' : 'i-lucide-x'"
                  class="size-3 shrink-0"
                />
                <span class="truncate">{{ a.answer ?? '(no answer)' }}</span>
                <span class="text-muted">×{{ a.n }}</span>
              </span>
              <span
                v-if="c.answers.length > 6"
                class="self-center text-dimmed"
              >+{{ c.answers.length - 6 }} more</span>
            </span>
          </button>

          <div
            v-if="open.has(c.config)"
            class="bg-muted/40 px-4 pt-1 pb-3"
          >
            <div
              v-for="r in c.runs"
              :key="r.id"
              class="mt-1.5 rounded-md border border-default bg-default"
            >
              <button
                type="button"
                class="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-3 py-1.5 text-left text-xs hover:bg-elevated/60"
                :aria-expanded="openRun.has(r.id)"
                @click="toggle('run', r.id)"
              >
                <UIcon
                  :name="openRun.has(r.id) ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
                  class="size-3.5 text-dimmed"
                />
                <span class="w-14 text-muted">trial {{ r.trial }}</span>
                <ResultMark :correct="r.correct" />
                <span class="max-w-72 truncate font-mono text-toned">{{ r.answer ?? '(no answer)' }}</span>
                <span class="ml-auto flex items-center text-muted tabular-nums">
                  <span class="pr-2">{{ r.nCalls }} call{{ r.nCalls === 1 ? '' : 's' }} · {{ fmtInt(r.inputTokens) }} in / {{ fmtInt(r.outputTokens) }} out</span>
                  <DataBarCell
                    class="w-22"
                    :value="r.costUsd"
                    :text="fmtUsd(r.costUsd)"
                    :scale="runCostScale"
                  />
                  <DataBarCell
                    class="w-22"
                    :value="r.wallMs"
                    :text="fmtMs(r.wallMs)"
                    :scale="runWallScale"
                  />
                </span>
              </button>
              <div
                v-if="openRun.has(r.id)"
                class="border-t border-muted px-3 py-2"
              >
                <p
                  v-if="!callsOf(r).length"
                  class="text-xs text-muted"
                >
                  No call rows found for this run's keys.
                </p>
                <div
                  v-for="call in callsOf(r)"
                  :key="call.key"
                  class="border-b border-muted py-1.5 last:border-b-0"
                >
                  <button
                    type="button"
                    class="flex w-full flex-wrap items-center gap-x-3 gap-y-1 text-left text-xs"
                    :aria-expanded="openCall.has(call.key)"
                    @click="toggle('call', call.key)"
                  >
                    <UIcon
                      :name="openCall.has(call.key) ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
                      class="size-3.5 text-dimmed"
                    />
                    <UBadge
                      size="sm"
                      color="neutral"
                      variant="subtle"
                      :label="call.role"
                    />
                    <span class="font-mono text-toned">{{ call.step }}</span>
                    <span class="text-muted">{{ modelLabel(call.model, models) }} · reasoning {{ call.reasoning }}</span>
                    <ResultMark
                      :ok="call.ok"
                      :correct="call.correct"
                      :error="call.error"
                    />
                    <span
                      v-if="call.answer != null"
                      class="max-w-56 truncate font-mono text-muted"
                    >{{ call.answer }}</span>
                    <span class="ml-auto text-muted tabular-nums">{{ fmtInt(call.inputTokens) }} in / {{ fmtInt(call.outputTokens) }} out ({{ fmtInt(call.reasoningTokens) }} reasoning) · {{ fmtUsd(call.costUsd) }} · {{ fmtMs(call.latencyMs) }}</span>
                  </button>
                  <pre
                    v-if="openCall.has(call.key)"
                    class="mt-1.5 max-h-96 overflow-auto rounded-md bg-elevated p-2.5 font-mono text-xs/5 whitespace-pre-wrap text-toned"
                  >{{ call.text || '(empty response text)' }}</pre>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        v-if="failedCalls.length"
        class="rounded-lg border border-default bg-default p-4"
      >
        <h2 class="text-sm font-semibold text-highlighted">
          Failed calls ({{ failedCalls.length }})
        </h2>
        <ul class="mt-2 flex flex-col gap-1 text-xs text-muted">
          <li
            v-for="c in failedCalls"
            :key="c.key + c.ts"
            class="font-mono"
          >
            {{ modelLabel(c.model, models) }} · {{ c.harness }} · {{ c.step }} · {{ c.error ?? 'unknown error' }}
          </li>
        </ul>
      </section>
    </template>
  </UContainer>
</template>
