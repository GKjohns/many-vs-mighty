<script setup lang="ts">
import type { Tier } from '~~/shared/types'
import { familiesOf } from '~~/shared/aggregate'
import type { Col } from '~/utils/databar'

useHead({ title: 'Explorer' })
const { tick, set, setExists } = useBench()

interface TaskRow {
  id: string
  family: string
  level: number
  answer: string
  promptChars: number
  tiers: Record<Tier, { acc: number, configs: number, runs: number } | null>
}
const rows = ref<TaskRow[]>([])
const loaded = ref(false)
async function load() {
  try {
    rows.value = await $fetch<TaskRow[]>('/api/tasks', { query: { set: set.value } })
  } catch { /* keep */ }
  loaded.value = true
}
onMounted(load)
watch(set, () => {
  family.value = 'all'
  load()
})
watch(tick, () => {
  if (tick.value % 5 === 0) load()
})

const family = ref<string>('all')
const shown = computed(() => rows.value.filter(t => family.value === 'all' || t.family === family.value))
// this table is about accuracy, so the three tier columns carry the bars; click a header to sort
const columns: Col[] = [
  { label: 'task', type: 'text' }, { label: 'family', type: 'text' }, { label: 'level', type: 'text' }, { label: 'answer', type: 'text' },
  { label: 'prompt chars', type: 'int' },
  ...TIERS.map((t): Col => ({ label: `${t} accuracy`, type: 'pct', bar: true, title: 'Mean over that tier\'s configurations for this task' })),
  { label: 'runs', type: 'count' }
]
const tableRows = computed(() => shown.value.map(t => [
  t.id, t.family, `L${t.level}`, t.answer.length > 36 ? `${t.answer.slice(0, 36)}…` : t.answer, t.promptChars,
  ...TIERS.map(tier => t.tiers[tier]?.acc ?? null),
  TIERS.reduce((n, tier) => n + (t.tiers[tier]?.runs ?? 0), 0)
]))
const familyItems = computed(() => [{ value: 'all', label: 'All' }, ...familiesOf(rows.value.map(t => t.family)).map(f => ({ value: f, label: f }))])
</script>

<template>
  <UContainer class="flex flex-col gap-4 py-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-xl font-semibold text-highlighted">
          Task explorer
        </h1>
        <p class="mt-0.5 max-w-3xl text-sm text-muted">
          Every generated task in the {{ set }} set ({{ rows.length }} tasks) with how each price tier did on it. Tier accuracy is the mean over that tier's configurations (each configuration weighs the same), so it mixes harnesses: open a task for the per-configuration answers and transcripts.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-4">
        <SegToggle
          v-model="family"
          label="Family"
          :items="familyItems"
        />
      </div>
    </div>

    <UAlert
      v-if="!setExists"
      color="neutral"
      variant="subtle"
      icon="i-lucide-hourglass"
      title="Stretch set not run yet"
      description="The harder level-4 tasks have not been generated or run. This view fills in as soon as data/stretch/ appears; switch Task set to Core for the finished run."
    />
    <DataTable
      v-if="shown.length"
      :columns="columns"
      :rows="tableRows"
      :row-link="r => `/tasks/${encodeURIComponent(String(r[0]))}${set === 'stretch' ? '?set=stretch' : ''}`"
      max-height-class="max-h-none"
      class="bg-default"
    />
    <div
      v-else-if="loaded"
      class="flex h-48 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-default bg-default text-center"
    >
      <UIcon
        name="i-lucide-hourglass"
        class="size-5 text-dimmed"
      />
      <p class="text-sm text-muted">
        No tasks yet. They appear once the runner writes <code class="font-mono text-xs">data/tasks.json</code>.
      </p>
    </div>
  </UContainer>
</template>
