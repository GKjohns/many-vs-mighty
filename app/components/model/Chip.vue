<script setup lang="ts">
// The one way a model is shown outside a plot: vendor logo (tinted by price tier) + short name (+ "open").
import type { ModelDef } from '~~/shared/types'

const props = withDefaults(defineProps<{ model: string, models: ModelDef[], size?: number, tag?: string, badge?: boolean }>(), { size: 14, badge: true })
const def = computed(() => props.models.find(m => m.id === props.model))
</script>

<template>
  <span class="inline-flex items-center gap-1.5 whitespace-nowrap">
    <svg
      :width="size + 2"
      :height="size + 6"
      :viewBox="`${-size / 2 - 1} ${-size / 2 - 2} ${size + 2} ${size + 6}`"
      class="shrink-0"
      aria-hidden="true"
    >
      <ModelLogo
        :vendor="vendorOf(model, models)"
        :color="modelColor(model, models)"
        :size="size"
        :open="!!def?.open"
        :halo="false"
      />
    </svg>
    <span>{{ modelShort(model, models) }}</span>
    <span
      v-if="tag"
      class="text-muted"
    >· {{ tag }}</span>
    <span
      v-if="badge && def?.open"
      class="rounded-sm border border-dashed border-accented px-1 text-[10px]/4 text-muted"
    >open</span>
  </span>
</template>
