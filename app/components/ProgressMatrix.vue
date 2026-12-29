<script setup lang="ts">
// Models × harnesses. Each cell fills as runs complete and is tinted by its accuracy so far.
import type { ModelDef, StatusCell } from '~~/shared/types'

const props = defineProps<{ cells: StatusCell[], models: ModelDef[] }>()

const harnesses = computed(() => [...new Set(props.cells.map(c => c.harness))].sort(harnessSort))
const byKey = computed(() => new Map(props.cells.map(c => [`${c.model}|${c.harness}`, c])))
const groups = computed(() => {
  const present = new Set(props.cells.map(c => c.model))
  const known = props.models.filter(m => present.has(m.id))
  return TIERS.map(tier => ({ tier, models: known.filter(m => m.tier === tier) })).filter(g => g.models.length)
})
const cell = (model: string, harness: string) => byKey.value.get(`${model}|${harness}`)
const acc = (c: StatusCell) => c.done ? c.correct / c.done : null

function cellStyle(c: StatusCell) {
  const a = acc(c)
  if (a == null) return {}
  const i = seqStep(a)
  return { background: `var(--seq-${i})`, color: `var(--seq-fg-${i})` }
}
function tip(c: StatusCell, m: ModelDef) {
  const a = acc(c)
  return `${m.label} · ${harnessLabel(c.harness)}: ${c.done}/${c.planned} runs, ${a == null ? 'no accuracy yet' : `${fmtPct(a, 1)} correct`}, ${fmtUsd(c.costUsd)} spent`
}
</script>

<template>
  <div class="overflow-x-auto">
    <table class="w-full border-separate border-spacing-0.5 text-xs tabular-nums">
      <thead>
        <tr>
          <th class="sticky left-0 z-10 bg-default px-2 py-1 text-left font-medium text-muted">
            model
          </th>
          <th
            v-for="h in harnesses"
            :key="h"
            class="px-1 py-1 text-center align-bottom font-medium whitespace-nowrap text-muted"
          >
            <span class="inline-flex items-center gap-1">
              <ChartMarker
                :shape="harnessShape(h)"
                :size="11"
              />
              {{ harnessLabel(h).split(' @')[0] }}
            </span>
            <div
              v-if="harnessLabel(h).includes(' @')"
              class="text-[10px] font-normal text-dimmed"
            >
              @{{ harnessLabel(h).split(' @')[1] }}
            </div>
          </th>
        </tr>
      </thead>
      <tbody
        v-for="g in groups"
        :key="g.tier"
      >
        <tr>
          <td
            :colspan="harnesses.length + 1"
            class="px-2 pt-2 pb-0.5 text-[11px] font-medium tracking-wide text-dimmed uppercase"
          >
            {{ TIER_LABEL[g.tier] }}
          </td>
        </tr>
        <tr
          v-for="m in g.models"
          :key="m.id"
        >
          <td class="sticky left-0 z-10 bg-default px-2 py-1 whitespace-nowrap text-toned">
            <ModelChip
              :model="m.id"
              :models="models"
            />
          </td>
          <td
            v-for="h in harnesses"
            :key="h"
            class="h-10 min-w-18 p-0"
          >
            <div
              v-if="cell(m.id, h)"
              class="relative flex h-full flex-col items-center justify-center overflow-hidden rounded-sm bg-elevated text-muted"
              :style="cellStyle(cell(m.id, h)!)"
              :title="tip(cell(m.id, h)!, m)"
            >
              <span class="text-[13px]/4 font-semibold">{{ acc(cell(m.id, h)!) == null ? '·' : fmtPct(acc(cell(m.id, h)!)) }}</span>
              <span class="text-[10px]/3 opacity-80">{{ cell(m.id, h)!.done }}/{{ cell(m.id, h)!.planned }}</span>
              <span
                v-if="cell(m.id, h)!.done < cell(m.id, h)!.planned"
                class="absolute bottom-0 left-0 h-0.5 bg-current opacity-70"
                :style="{ width: `${cell(m.id, h)!.planned ? 100 * cell(m.id, h)!.done / cell(m.id, h)!.planned : 0}%` }"
              />
            </div>
          </td>
        </tr>
      </tbody>
    </table>
    <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
      <span>Cell = accuracy so far (runs done / planned); the thin bar is progress.</span>
      <span class="flex items-center gap-1">
        0%
        <span
          v-for="i in 13"
          :key="i"
          class="inline-block h-2.5 w-3"
          :style="{ background: `var(--seq-${i - 1})` }"
        />
        100%
      </span>
    </div>
  </div>
</template>
