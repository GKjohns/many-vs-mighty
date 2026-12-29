<script setup lang="ts">
// Paired dot plot: one row per configuration run on both task sets. The tick is accuracy on the core set,
// the dot is accuracy on the stretch set (thin line through it = its 95% interval), the bar between them is the drop.
import type { ModelDef, Tier } from '~~/shared/types'
import type { Stat } from '~~/shared/aggregate'

export interface CompareRow {
  id: string
  modelId: string
  tag: string
  tier: Tier
  isBar: boolean
  core: Stat
  stretch: Stat
}
const props = defineProps<{ rows: CompareRow[], models: ModelDef[] }>()

const groups = computed(() => TIERS.map(tier => ({
  tier,
  rows: props.rows.filter(r => r.tier === tier).sort((a, b) => Number(b.isBar) - Number(a.isBar) || b.stretch.acc - a.stretch.acc || b.core.acc - a.core.acc)
})).filter(g => g.rows.length))
const pct = (v: number) => `${Math.max(0, Math.min(1, v)) * 100}%`
const GRID = [0, 0.25, 0.5, 0.75, 1]
</script>

<template>
  <div>
    <div class="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
      <span class="inline-flex items-center gap-1.5"><span
        class="inline-block h-3 w-0.5"
        style="background: var(--viz-ink-2)"
      />core accuracy</span>
      <span class="inline-flex items-center gap-1.5"><span
        class="inline-block size-2.5 rounded-full"
        style="background: var(--viz-ink-2)"
      />stretch accuracy, coloured by price tier, with its 95% interval</span>
      <span>bold rows = the big models answering once (the bars)</span>
    </div>
    <div class="gap-x-8 xl:columns-2">
      <div
        v-for="g in groups"
        :key="g.tier"
        class="mb-3"
      >
        <div class="mb-1 grid break-inside-avoid grid-cols-[13rem_1fr_7.5rem] items-end gap-x-2 text-[11px] text-dimmed">
          <span class="font-medium tracking-wide text-muted uppercase">{{ TIER_LABEL[g.tier] }}</span>
          <span class="relative block h-3.5">
            <span
              v-for="t in GRID"
              :key="t"
              class="absolute -translate-x-1/2 tabular-nums"
              :style="{ left: pct(t) }"
            >{{ t * 100 }}%</span>
          </span>
          <span class="text-right">core → stretch</span>
        </div>
        <div
          v-for="r in g.rows"
          :key="r.id"
          class="grid break-inside-avoid grid-cols-[13rem_1fr_7.5rem] items-center gap-x-2 py-0.5 text-xs"
          :title="`${r.id}: core ${fmtPct(r.core.acc, 1)} on ${r.core.nTasks} tasks, stretch ${fmtPct(r.stretch.acc, 1)} (95% CI ${fmtPct(r.stretch.lo)} to ${fmtPct(r.stretch.hi)}) on ${r.stretch.nTasks} tasks`"
        >
          <span
            class="flex min-w-0 items-center gap-1.5 truncate"
            :class="r.isBar ? 'font-semibold text-highlighted' : 'text-toned'"
          >
            <ModelChip
              :model="r.modelId"
              :models="models"
              :size="12"
            />
            <span class="truncate font-normal text-muted">{{ r.tag }}</span>
          </span>
          <span class="relative block h-4">
            <span
              v-for="t in GRID"
              :key="t"
              class="absolute inset-y-0 w-px"
              :style="{ left: pct(t), background: 'var(--viz-grid)' }"
            />
            <span
              class="absolute top-1/2 h-px -translate-y-1/2 opacity-60"
              :style="{ left: pct(r.stretch.lo), width: pct(r.stretch.hi - r.stretch.lo), background: 'var(--viz-ink-2)' }"
            />
            <span
              class="absolute top-1/2 -translate-y-1/2 rounded-full"
              :class="r.isBar ? 'h-1' : 'h-0.5'"
              :style="{ left: pct(Math.min(r.core.acc, r.stretch.acc)), width: pct(Math.abs(r.core.acc - r.stretch.acc)), background: 'var(--viz-ink-2)' }"
            />
            <span
              class="absolute top-1/2 h-3 w-0.5 -translate-1/2"
              :style="{ left: pct(r.core.acc), background: 'var(--viz-ink-2)' }"
            />
            <span
              class="absolute top-1/2 -translate-1/2 rounded-full ring-2 ring-default"
              :class="r.isBar ? 'size-3' : 'size-2.5'"
              :style="{ left: pct(r.stretch.acc), background: tierColor(r.tier) }"
            />
          </span>
          <span
            class="text-right tabular-nums"
            :class="r.isBar ? 'font-semibold text-highlighted' : 'text-toned'"
          >{{ fmtPct(r.core.acc) }} → {{ fmtPct(r.stretch.acc) }}</span>
        </div>
      </div>
    </div>
  </div>
</template>
