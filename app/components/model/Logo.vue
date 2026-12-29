<script setup lang="ts">
// Vendor glyph as inline SVG, centred on 0,0. Use inside an <svg> (charts) or via ModelChip (HTML).
const props = withDefaults(defineProps<{ vendor: string, color?: string, size?: number, open?: boolean, halo?: boolean }>(), {
  color: 'currentColor',
  size: 14,
  halo: true
})
const d = computed(() => VENDOR_LOGO[props.vendor])
const mono = computed(() => vendorMonogram(props.vendor))
</script>

<template>
  <g>
    <!-- surface halo keeps the glyph legible where it crosses a line or another mark -->
    <rect
      v-if="halo"
      :x="-size / 2 - 1.5"
      :y="-size / 2 - 1.5"
      :width="size + 3"
      :height="size + 3"
      rx="3"
      fill="var(--ui-bg)"
      fill-opacity="0.82"
    />
    <path
      v-if="d"
      :d="d"
      :transform="`translate(${-size / 2},${-size / 2}) scale(${size / 24})`"
      :fill="color"
    />
    <g v-else>
      <rect
        :x="-size / 2 + 0.5"
        :y="-size / 2 + 0.5"
        :width="size - 1"
        :height="size - 1"
        rx="3"
        :fill="color"
      />
      <text
        y="0.5"
        text-anchor="middle"
        dominant-baseline="central"
        fill="var(--ui-bg)"
        :font-size="mono.length > 1 ? size * 0.5 : size * 0.68"
        font-weight="700"
      >
        {{ mono }}
      </text>
    </g>
    <!-- open weights: dashed underline -->
    <line
      v-if="open"
      :x1="-size / 2"
      :x2="size / 2"
      :y1="size / 2 + 2.5"
      :y2="size / 2 + 2.5"
      :stroke="color"
      stroke-width="1.5"
      stroke-dasharray="2.5 2"
    />
  </g>
</template>
