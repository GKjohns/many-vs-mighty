<script setup lang="ts">
// Frame around every chart: title, a one-line "how to read this", a placeholder until data exists,
// and a table twin of the plotted values.
import type { TableData } from '~/utils/databar'

const props = defineProps<{
  title: string
  caption: string
  ready: boolean
  table?: TableData
  placeholderHeight?: number
  waiting?: string
}>()

const showTable = ref(false)
const hasTable = computed(() => !!props.table && props.table.rows.length > 0)
</script>

<template>
  <section class="rounded-lg border border-default bg-default">
    <header class="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-4 pt-3.5">
      <div class="min-w-0">
        <h3 class="text-sm font-semibold text-highlighted">
          {{ title }}
        </h3>
        <p class="mt-0.5 max-w-4xl text-xs/5 text-muted">
          <span class="font-medium text-toned">How to read this:</span> {{ caption }}
        </p>
      </div>
      <div class="flex items-center gap-2">
        <slot name="controls" />
        <UButton
          v-if="hasTable"
          size="xs"
          color="neutral"
          variant="ghost"
          :icon="showTable ? 'i-lucide-chart-scatter' : 'i-lucide-table'"
          :label="showTable ? 'Chart' : 'Table'"
          @click="showTable = !showTable"
        />
      </div>
    </header>
    <div class="p-4">
      <template v-if="ready">
        <DataTable
          v-if="showTable && table"
          :columns="table.columns"
          :rows="table.rows"
        />
        <slot v-else />
      </template>
      <div
        v-else
        class="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-default bg-elevated/40 text-center"
        :style="{ height: `${placeholderHeight ?? 220}px` }"
      >
        <UIcon
          name="i-lucide-hourglass"
          class="size-5 text-dimmed"
        />
        <p class="text-sm text-muted">
          {{ waiting ?? 'No runs for this view yet. The chart fills in as the runner writes data.' }}
        </p>
      </div>
    </div>
  </section>
</template>
