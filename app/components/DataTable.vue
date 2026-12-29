<script setup lang="ts">
// Sortable table. Columns marked `bar` get an in-cell data bar, scaled per column over the rows shown.
import type { ModelDef } from '~~/shared/types'
import type { BarScale, CellValue, Col } from '~/utils/databar'

const props = withDefaults(defineProps<{
  columns: Col[]
  rows: CellValue[][]
  models?: ModelDef[]
  rowLink?: (row: CellValue[]) => string | null
  maxHeightClass?: string
}>(), { models: () => [], maxHeightClass: 'max-h-112' })

// model chips need the model table; fall back to the app-wide one so callers need not pass it
const shared = useState<{ models: ModelDef[] } | null>('bench-status', () => null)
const mdl = computed(() => props.models.length ? props.models : shared.value?.models ?? [])

const sortCol = ref<number | null>(null)
const sortDir = ref<1 | -1>(-1)
const logOverride = ref<Record<number, boolean>>({})

function clickSort(i: number) {
  const first: 1 | -1 = isNumeric(props.columns[i]!.type) ? -1 : 1
  if (sortCol.value !== i) {
    sortCol.value = i
    sortDir.value = first
  } else if (sortDir.value === first) {
    sortDir.value = first === 1 ? -1 : 1
  } else {
    sortCol.value = null // third click restores the original order
  }
}
const keyOf = (v: CellValue, type: Col['type']) => type === 'model' && typeof v === 'string' ? modelShort(v, mdl.value) : v
const sorted = computed(() => {
  const i = sortCol.value
  if (i == null) return props.rows
  const type = props.columns[i]!.type
  return [...props.rows].sort((a, b) => {
    const x = keyOf(a[i] ?? null, type)
    const y = keyOf(b[i] ?? null, type)
    if (x == null) return y == null ? 0 : 1 // missing values always last
    if (y == null) return -1
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })
    return c * sortDir.value
  })
})
const hasLogToggle = (c: Col) => !!c.bar && c.type in LOG_DEFAULT
const isLog = (i: number) => logOverride.value[i] ?? !!LOG_DEFAULT[props.columns[i]!.type]
const scales = computed<(BarScale | null)[]>(() => props.columns.map((c, i) => c.bar && isNumeric(c.type)
  ? scaleFor(c.type, props.rows.map(r => typeof r[i] === 'number' ? r[i] as number : null), isLog(i))
  : null))
</script>

<template>
  <div
    class="overflow-auto rounded-md border border-muted"
    :class="maxHeightClass"
  >
    <table class="w-full text-xs">
      <thead class="sticky top-0 z-10 bg-elevated text-muted">
        <tr>
          <th
            v-for="(c, i) in columns"
            :key="i"
            class="px-1.5 py-1.5 font-medium whitespace-nowrap select-none"
            :class="isNumeric(c.type) ? 'text-right' : 'text-left'"
            :title="c.title"
            :aria-sort="sortCol === i ? (sortDir === 1 ? 'ascending' : 'descending') : 'none'"
          >
            <span class="inline-flex items-center gap-1">
              <button
                v-if="hasLogToggle(c)"
                type="button"
                class="rounded-sm border border-default px-1 text-[10px]/4 font-normal text-dimmed hover:text-highlighted"
                :title="`Bars on a ${isLog(i) ? 'log' : 'linear'} scale. Click for ${isLog(i) ? 'linear' : 'log'}.`"
                @click="logOverride = { ...logOverride, [i]: !isLog(i) }"
              >
                {{ isLog(i) ? 'log' : 'lin' }}
              </button>
              <button
                type="button"
                class="inline-flex items-center gap-0.5 hover:text-highlighted"
                :class="sortCol === i ? 'text-highlighted' : ''"
                @click="clickSort(i)"
              >
                {{ c.label }}
                <UIcon
                  :name="sortCol === i ? (sortDir === 1 ? 'i-lucide-arrow-up' : 'i-lucide-arrow-down') : 'i-lucide-chevrons-up-down'"
                  class="size-3"
                  :class="sortCol === i ? '' : 'opacity-40'"
                />
              </button>
            </span>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="(r, ri) in sorted"
          :key="ri"
          class="border-t border-muted"
          :class="rowLink ? 'cursor-pointer hover:bg-elevated/60' : ''"
          @click="rowLink && rowLink(r) ? navigateTo(rowLink(r)!) : undefined"
        >
          <td
            v-for="(c, ci) in columns"
            :key="ci"
            class="whitespace-nowrap text-toned"
            :class="scales[ci] ? 'p-0' : 'px-1.5 py-1'"
          >
            <DataBarCell
              v-if="scales[ci] && typeof r[ci] === 'number'"
              :value="r[ci] as number"
              :text="fmtCell(r[ci] ?? null, c.type)"
              :scale="scales[ci]!"
            />
            <ModelChip
              v-else-if="c.type === 'model' && typeof r[ci] === 'string'"
              :model="r[ci] as string"
              :models="mdl"
              :size="12"
            />
            <NuxtLink
              v-else-if="ci === 0 && rowLink && rowLink(r)"
              :to="rowLink(r)!"
              class="font-medium text-highlighted hover:underline"
            >{{ r[ci] }}</NuxtLink>
            <span
              v-else
              class="block tabular-nums"
              :class="[isNumeric(c.type) ? 'text-right' : '', scales[ci] ? 'px-1.5' : '', r[ci] == null ? 'text-dimmed' : '']"
            >{{ fmtCell(r[ci] ?? null, c.type) }}</span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
