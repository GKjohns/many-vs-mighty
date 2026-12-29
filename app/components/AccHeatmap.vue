<script setup lang="ts">
// Config × (family, level) accuracy. One hue, light to dark; the number is printed in every cell
// because this is a table first and a picture second.
import type { ModelDef } from '~~/shared/types'
import type { Stat } from '~~/shared/aggregate'
import type { Shape } from '~/utils/encoding'

export interface HeatRow {
  id: string
  group: string // tier heading
  model: string
  harness: string
  modelId: string
  shape: Shape
  cells: (Stat | null)[]
}

defineProps<{ rows: HeatRow[], columns: { key: string, top: string, label: string }[], models: ModelDef[] }>()

function style(s: Stat | null) {
  if (!s) return {}
  const i = seqStep(s.acc)
  return { background: `var(--seq-${i})`, color: `var(--seq-fg-${i})` }
}
</script>

<template>
  <div class="max-h-144 overflow-auto rounded-md border border-muted">
    <table class="w-full border-separate border-spacing-0 text-[11px] tabular-nums">
      <thead class="sticky top-0 z-20 bg-default">
        <tr>
          <th
            class="sticky left-0 z-30 bg-default px-2 pt-1.5 text-left font-medium text-muted"
            rowspan="2"
          >
            configuration
          </th>
          <template
            v-for="(c, i) in columns"
            :key="c.key"
          >
            <th
              v-if="i === 0 || columns[i - 1]!.top !== c.top"
              :colspan="columns.filter(x => x.top === c.top).length"
              class="border-l border-muted px-1 pt-1.5 text-center font-medium text-toned"
            >
              {{ c.top }}
            </th>
          </template>
        </tr>
        <tr>
          <th
            v-for="(c, i) in columns"
            :key="c.key"
            class="px-1 pb-1 text-center font-normal text-dimmed"
            :class="i === 0 || columns[i - 1]!.top !== c.top ? 'border-l border-muted' : ''"
          >
            {{ c.label }}
          </th>
        </tr>
      </thead>
      <tbody>
        <template
          v-for="(r, i) in rows"
          :key="r.id"
        >
          <tr v-if="i === 0 || rows[i - 1]!.group !== r.group">
            <td
              :colspan="columns.length + 1"
              class="sticky left-0 bg-elevated px-2 py-1 text-[10.5px] font-medium tracking-wide text-dimmed uppercase"
            >
              {{ r.group }}
            </td>
          </tr>
          <tr>
            <td class="sticky left-0 z-10 bg-default py-0.5 pr-3 pl-2 whitespace-nowrap text-toned">
              <span class="inline-flex items-center gap-1.5">
                <ModelChip
                  :model="r.modelId"
                  :models="models"
                  :size="12"
                  :tag="r.harness"
                />
                <ChartMarker
                  :shape="r.shape"
                  :size="10"
                />
              </span>
            </td>
            <td
              v-for="(s, j) in r.cells"
              :key="j"
              class="h-6 min-w-9 border border-default px-1 text-center"
              :style="style(s)"
              :title="s ? `${r.model} · ${r.harness} · ${columns[j]!.top} ${columns[j]!.label}: ${fmtPct(s.acc, 1)} (CI ${fmtPct(s.lo)}–${fmtPct(s.hi)}), ${s.nTasks} tasks, ${fmtUsd(s.cost)} per task` : 'no runs'"
            >
              {{ s ? Math.round(s.acc * 100) : '' }}
            </td>
          </tr>
        </template>
      </tbody>
    </table>
  </div>
</template>
