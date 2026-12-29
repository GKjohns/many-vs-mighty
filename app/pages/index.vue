<script setup lang="ts">
import type { CallRow } from '~~/shared/types'
import type { OpenFilter } from '~/utils/encoding'
import type { BarScale } from '~/utils/databar'

useHead({ title: 'Live' })
const { set, sets, setExists, status, statusData, summary, models, live, hasData, tick } = useBench()
// the other set gets a one-line strip while its runner is active
const other = computed(() => sets.value?.[set.value === 'core' ? 'stretch' : 'core'] ?? null)
const openFilter = useState<OpenFilter>('open-filter', () => 'all')
const anyOpen = computed(() => models.value.some(m => m.open))

type FeedRow = Omit<CallRow, 'text'> & { textLen: number }
// The table shows the newest 40 calls. Bar scales come from the last 300 (5th to 95th percentile, log),
// so they stay put between polls instead of rescaling to whatever just arrived.
const recent = ref<FeedRow[]>([])
const feed = computed(() => recent.value.slice(0, 40))
function stableScale(pick: (c: FeedRow) => number): BarScale {
  const xs = recent.value.filter(c => c.ok).map(pick).filter(v => v > 0)
  return { kind: 'mag', log: true, min: quantile(xs, 0.05), max: quantile(xs, 0.95) }
}
const costScale = computed(() => stableScale(c => c.costUsd))
const latencyScale = computed(() => stableScale(c => c.latencyMs))
async function loadFeed() {
  try {
    recent.value = await $fetch<FeedRow[]>('/api/feed', { query: { limit: 300, set: set.value } })
  } catch { /* keep the last feed */ }
}
watch([tick, set], loadFeed)
onMounted(loadFeed)

const s = computed(() => status.value)
const progress = computed(() => s.value && s.value.plannedCalls > 0 ? s.value.doneCalls / s.value.plannedCalls : null)
const spendShare = computed(() => s.value && s.value.capUsd > 0 ? s.value.spendUsd / s.value.capUsd : null)
const elapsed = computed(() => s.value ? (live.value ? (statusData.value?.now ?? Date.now()) : s.value.updatedAt) - s.value.startedAt : null)

const frontier = computed(() => buildFrontier(summary.value, models.value, { slice: 'all', x: 'cost', open: openFilter.value }))
const cells = computed(() => (s.value?.cells ?? []).filter(c => passesOpenFilter(c.model, models.value, openFilter.value)))
const legendHarnesses = computed(() => [...new Set((summary.value?.configs ?? []).filter(c => c.kind === 'direct').map(c => c.harness))])
</script>

<template>
  <UContainer class="flex flex-col gap-4 py-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-xl font-semibold text-highlighted">
          Can many cheap calls match one mighty call?
        </h1>
        <p class="mt-0.5 max-w-3xl text-sm text-muted">
          Every (model, harness) pair on the {{ statusData?.nTasks || '' }} generated {{ set === 'stretch' ? 'stretch (level 4)' : 'core' }} tasks: accuracy against dollars per task.
          The dashed lines are the frontier models answering once. Anything at or above a line, to its left, is a cheaper way to the same quality.
        </p>
      </div>
      <SegToggle
        v-if="anyOpen"
        v-model="openFilter"
        label="Weights"
        :items="[{ value: 'all', label: 'All' }, { value: 'closed', label: 'Closed' }, { value: 'open', label: 'Open' }]"
      />
    </div>

    <UAlert
      v-if="!setExists"
      color="neutral"
      variant="subtle"
      icon="i-lucide-hourglass"
      title="Stretch set not run yet"
      description="The harder level-4 tasks have not been generated or run. This view fills in as soon as data/stretch/ appears; switch Task set to Core for the finished run."
    />
    <NuxtLink
      v-if="other?.live && other.status"
      :to="{ query: other.set === 'stretch' ? { set: 'stretch' } : {} }"
      class="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-default bg-default px-3.5 py-2 text-xs text-muted hover:bg-elevated/60"
    >
      <span class="font-medium text-highlighted">{{ SET_LABEL[other.set] }} set is also running</span>
      <PhaseBadge
        :phase="other.status.phase"
        :stale="other.stale"
        pulse
      />
      <span class="tabular-nums">{{ fmtInt(other.status.doneCalls) }} of ~{{ fmtInt(other.status.plannedCalls) }} calls ({{ fmtPct(other.status.plannedCalls ? other.status.doneCalls / other.status.plannedCalls : null) }})</span>
      <span class="relative h-1.5 w-40 overflow-hidden rounded-full bg-elevated"><span
        class="absolute inset-y-0 left-0 rounded-full bg-inverted/50"
        :style="{ width: `${Math.min(100, 100 * other.status.doneCalls / Math.max(1, other.status.plannedCalls))}%` }"
      /></span>
      <span class="tabular-nums">{{ fmtUsd(other.status.spendUsd) }} spent</span>
      <span class="tabular-nums">{{ fmtInt(other.callsPerMin) }} calls / min</span>
      <span class="ml-auto text-toned">view →</span>
    </NuxtLink>
    <UAlert
      v-if="s?.note"
      color="neutral"
      variant="subtle"
      icon="i-lucide-info"
      :title="s.note"
    />

    <!-- top strip -->
    <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-7">
      <div class="flex min-w-0 flex-col justify-between rounded-lg border border-default bg-default px-3.5 py-2.5">
        <div class="text-xs text-muted">
          Phase
        </div>
        <div class="mt-1">
          <PhaseBadge
            :phase="s?.phase ?? null"
            :stale="!!statusData?.stale"
            :pulse="live"
          />
        </div>
        <div class="mt-1 truncate text-[11px] text-dimmed">
          {{ elapsed != null ? `${fmtMs(elapsed)} elapsed` : 'no status.json yet' }}
        </div>
      </div>
      <StatTile
        label="Calls done"
        :value="s ? fmtInt(s.doneCalls) : '–'"
        :sub="s ? `of ~${fmtInt(s.plannedCalls)} planned (${fmtPct(progress)})` : undefined"
        :meter="progress"
      />
      <StatTile
        label="Spend"
        :value="s ? fmtUsd(s.spendUsd) : '–'"
        :sub="s && s.capUsd ? `cap ${fmtUsd(s.capUsd)} (${fmtPct(spendShare)})` : 'no cap reported'"
        :meter="spendShare"
        :severity="spendShare != null && spendShare > 0.95 ? 'bad' : spendShare != null && spendShare > 0.8 ? 'warn' : 'ok'"
      />
      <StatTile
        label="Calls / min"
        :value="statusData ? fmtInt(statusData.callsPerMin) : '–'"
        sub="finished in the last 60 s"
      />
      <StatTile
        label="In flight"
        :value="s ? fmtInt(s.inFlight) : '–'"
        sub="calls awaiting a response"
      />
      <StatTile
        label="Errors"
        :value="s ? fmtInt(s.errors) : '–'"
        :sub="s && s.doneCalls ? `${fmtPct(s.errors / Math.max(1, s.doneCalls), 1)} of calls` : undefined"
      />
      <StatTile
        label="ETA"
        :value="statusData?.etaMs != null ? fmtMs(statusData.etaMs) : (s?.phase === 'done' ? 'finished' : '–')"
        :sub="statusData?.etaMs != null ? 'at the current rate' : (live ? 'needs a call rate' : 'runner not live')"
      />
    </div>

    <!-- headline -->
    <ChartCard
      title="Cost per task vs accuracy, all tasks"
      caption="Each logo is one configuration of that vendor's model, tinted by price tier; the small glyph at its shoulder is the harness. Left is cheaper (log scale), up is more accurate. A line is one model's majority vote over K samples (dots at K = 3, 5, 9, 15, 25). Dashed lines are the big models answering once. Named by default: each model's best point, the end of its vote curve and its single-call baseline, where the label fits; hover any mark for the rest and to isolate that model. Whiskers (95% CI over tasks) show for the big models and the hovered model."
      :ready="hasData && frontier.points.length > 0"
      :table="frontier.table"
      :placeholder-height="420"
      waiting="Waiting for the first finished runs. Marks appear here as runs.jsonl grows."
    >
      <ChartXYChart
        :points="frontier.points"
        :lines="frontier.lines"
        :refs="frontier.refs"
        x-label="cost per task (USD, log scale)"
        :height="440"
      />
      <ChartLegend
        :models="models.filter(m => passesOpenFilter(m.id, models, openFilter))"
        :harnesses="legendHarnesses"
        class="mt-3"
      />
    </ChartCard>

    <!-- progress matrix -->
    <section class="rounded-lg border border-default bg-default p-4">
      <h3 class="text-sm font-semibold text-highlighted">
        Progress by model and harness
      </h3>
      <p class="mt-0.5 mb-3 text-xs text-muted">
        <span class="font-medium text-toned">How to read this:</span>
        rows are models grouped by price tier, columns are harnesses. Darker blue is higher accuracy so far; vote and oracle are derived from the single-call pools and need no cell.
      </p>
      <ProgressMatrix
        v-if="cells.length"
        :cells="cells"
        :models="models"
      />
      <div
        v-else
        class="flex h-40 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-default bg-elevated/40 text-center"
      >
        <UIcon
          name="i-lucide-hourglass"
          class="size-5 text-dimmed"
        />
        <p class="text-sm text-muted">
          Waiting for the runner. The planned matrix appears once <code class="font-mono text-xs">data/status.json</code> exists.
        </p>
      </div>
    </section>

    <!-- feed -->
    <section class="rounded-lg border border-default bg-default p-4">
      <div class="mb-2 flex items-baseline justify-between">
        <h3 class="text-sm font-semibold text-highlighted">
          Latest calls
        </h3>
        <span class="text-xs text-dimmed">{{ statusData ? `${fmtInt(statusData.nCalls)} calls · ${fmtInt(statusData.nRuns)} runs on disk` : '' }}</span>
      </div>
      <div
        v-if="feed.length"
        class="max-h-96 overflow-auto"
      >
        <table class="w-full text-xs tabular-nums">
          <thead class="sticky top-0 bg-default text-left text-muted">
            <tr>
              <th class="py-1 pr-3 font-medium">
                time
              </th>
              <th class="py-1 pr-3 font-medium">
                model
              </th>
              <th class="py-1 pr-3 font-medium">
                harness · step
              </th>
              <th class="py-1 pr-3 font-medium">
                task
              </th>
              <th class="py-1 pr-3 font-medium">
                result
              </th>
              <th class="py-1 pr-3 text-right font-medium">
                tokens out
              </th>
              <th
                class="px-1.5 py-1 text-right font-medium"
                title="Bar: log scale from the 5th to the 95th percentile of the last 300 calls"
              >
                cost <span class="font-normal text-dimmed">log</span>
              </th>
              <th
                class="px-1.5 py-1 text-right font-medium"
                title="Bar: log scale from the 5th to the 95th percentile of the last 300 calls"
              >
                latency <span class="font-normal text-dimmed">log</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="c in feed"
              :key="c.key + c.ts"
              class="border-t border-muted"
            >
              <td class="py-1 pr-3 whitespace-nowrap text-dimmed">
                {{ new Date(c.ts).toLocaleTimeString('en-US', { hour12: false }) }}
              </td>
              <td class="py-1 pr-3 whitespace-nowrap text-toned">
                <ModelChip
                  :model="c.model"
                  :models="models"
                  :size="12"
                />
              </td>
              <td class="py-1 pr-3 whitespace-nowrap text-muted">
                {{ harnessLabel(c.harness) }} · {{ c.step }}
              </td>
              <td class="py-1 pr-3 whitespace-nowrap">
                <NuxtLink
                  :to="`/tasks/${encodeURIComponent(c.taskId)}`"
                  class="text-toned hover:underline"
                >{{ c.taskId }}</NuxtLink>
              </td>
              <td class="py-1 pr-3 whitespace-nowrap">
                <ResultMark
                  :ok="c.ok"
                  :correct="c.correct"
                  :error="c.error"
                />
              </td>
              <td class="py-1 pr-3 text-right text-muted">
                {{ fmtInt(c.outputTokens) }}
              </td>
              <td class="w-28 p-0 text-toned">
                <DataBarCell
                  :value="c.costUsd"
                  :text="fmtUsd(c.costUsd)"
                  :scale="costScale"
                />
              </td>
              <td class="w-28 p-0 text-toned">
                <DataBarCell
                  :value="c.latencyMs"
                  :text="fmtMs(c.latencyMs)"
                  :scale="latencyScale"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p
        v-else
        class="py-6 text-center text-sm text-muted"
      >
        No calls recorded yet.
      </p>
    </section>

    <p class="text-xs text-muted">
      Models, prices, task families and harness shapes are on the <NuxtLink
        to="/method"
        class="text-primary underline underline-offset-2"
      >Method</NuxtLink> page.
    </p>
  </UContainer>
</template>
