<script setup lang="ts">
import type { Shape } from '~/utils/encoding'

withDefaults(defineProps<{ shape?: Shape, color?: string, size?: number }>(), {
  shape: 'circle',
  color: 'var(--viz-ink-2)',
  size: 14
})
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="-7 -7 14 14"
    class="shrink-0"
    aria-hidden="true"
  >
    <path
      :d="markerPath(shape, 4.5)"
      :transform="markerTransform(shape)"
      :fill="color"
    />
  </svg>
</template>
