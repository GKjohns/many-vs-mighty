<script setup lang="ts">
// A number over a horizontal bar whose length is the value on its column's scale.
// Magnitude: muted neutral bar. Accuracy: one-hue tint, stronger = higher. Ratio: grows right (>1x)
// or left (<1x) from a centre tick.
import type { BarScale } from '~/utils/databar'

const props = defineProps<{ value: number | null | undefined, text: string, scale: BarScale }>()
const g = computed(() => barGeom(props.value, props.scale))
const style = computed(() => {
  if (!g.value) return {}
  const base = { left: `${g.value.left * 100}%`, width: `${g.value.width * 100}%` }
  // one hue, strength follows the value; kept translucent so the number stays readable in both modes
  if (props.scale.kind === 'acc') return { ...base, background: 'var(--seq-7)', opacity: 0.14 + 0.36 * Math.max(0, Math.min(1, props.value ?? 0)) }
  return base
})
</script>

<template>
  <!-- outer padding keeps a gutter between neighbouring bar cells so two full bars never touch -->
  <div class="px-2">
    <!-- side margin keeps bars in neighbouring columns from running into each other -->
    <div class="relative mx-1.5 min-w-16 px-1.5 py-0.5 text-right tabular-nums">
      <div
        v-if="g"
        class="absolute inset-y-0.5 rounded-xs transition-[width] duration-300"
        :class="scale.kind === 'acc' ? '' : 'bg-inverted/12'"
        :style="style"
      />
      <div
        v-if="scale.kind === 'ratio'"
        class="absolute inset-y-0 left-1/2 w-px bg-accented"
      />
      <span class="relative">{{ text }}</span>
    </div>
  </div>
</template>
