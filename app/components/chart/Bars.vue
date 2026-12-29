<script setup lang="ts">
// Accuracy bars on one baseline with CI whiskers and the big-model reference lines.
import { scaleBand, scaleLinear } from 'd3-scale'
import type { XYRef } from '~/utils/frontier'
import type { Shape } from '~/utils/encoding'

export interface Bar {
  id: string
  label: string // x tick
  sub?: string // second tick line (cost)
  y: number | null // null = not run for this model
  lo?: number
  hi?: number
  color: string
  ceiling?: boolean // not runnable (oracle): drawn as a faint dashed bar
  shape: Shape
  title: string
  rows: [string, string][]
}

const props = withDefaults(defineProps<{ bars: Bar[], refs?: XYRef[], height?: number }>(), { refs: () => [], height: 260 })

const root = ref<HTMLElement | null>(null)
const width = ref(0)
let ro: ResizeObserver | null = null
onMounted(() => {
  if (!root.value) return
  width.value = root.value.clientWidth
  ro = new ResizeObserver((entries) => {
    const w = entries[0]?.contentRect.width
    if (w && Math.abs(w - width.value) > 1) width.value = w
  })
  ro.observe(root.value)
})
onBeforeUnmount(() => ro?.disconnect())

const refLabelW = computed(() => props.refs.length ? Math.min(170, Math.max(...props.refs.map(r => r.label.length * 6.1 + (r.logo ? 18 : 0))) + 16) : 0)
// rotated tick labels need a taller bottom band; decided from the outer width so there is no feedback loop
const rotate = computed(() => (width.value - 40 - Math.max(10, refLabelW.value)) / Math.max(1, props.bars.length) < 70)
const m = computed(() => ({ top: 18, right: Math.max(10, refLabelW.value), bottom: rotate.value ? 92 : 62, left: 40 }))
const iw = computed(() => Math.max(40, width.value - m.value.left - m.value.right))
const ih = computed(() => Math.max(40, props.height - m.value.top - m.value.bottom))
const x = computed(() => scaleBand<string>().domain(props.bars.map(b => b.id)).range([0, iw.value]).paddingInner(0.3).paddingOuter(0.2))
const y = computed(() => scaleLinear().domain([0, 1]).range([ih.value, 0]))
const bw = computed(() => Math.min(24, x.value.bandwidth()))
const cx = (id: string) => (x.value(id) ?? 0) + x.value.bandwidth() / 2

/** Rounded data end, square at the baseline. */
function barPath(b: Bar): string {
  const inset = b.ceiling ? 0.75 : 0
  const h = Math.max(0, ih.value - y.value(b.y ?? 0) - inset)
  const w = bw.value - inset * 2
  const x0 = cx(b.id) - w / 2
  const r = Math.min(4, h, w / 2)
  const top = ih.value - h
  return `M${x0},${ih.value}V${top + r}Q${x0},${top} ${x0 + r},${top}H${x0 + w - r}Q${x0 + w},${top} ${x0 + w},${top + r}V${ih.value}Z`
}

const refLabels = computed(() => {
  const gap = 15
  const items = props.refs.map(r => ({ ...r, py: y.value(r.y), ly: y.value(r.y) })).sort((a, b) => a.py - b.py)
  for (let i = 1; i < items.length; i++) items[i]!.ly = Math.max(items[i]!.ly, items[i - 1]!.ly + gap)
  const over = items.length ? items[items.length - 1]!.ly - ih.value : 0
  if (over > 0) {
    items[items.length - 1]!.ly -= over
    for (let i = items.length - 2; i >= 0; i--) items[i]!.ly = Math.min(items[i]!.ly, items[i + 1]!.ly - gap)
  }
  return items
})

const hoverId = ref<string | null>(null)
const hovered = computed(() => props.bars.find(b => b.id === hoverId.value && b.y != null) ?? null)
const tipStyle = computed(() => {
  const b = hovered.value
  if (!b) return {}
  const px = cx(b.id) + m.value.left
  const right = px > width.value * 0.55
  return { left: right ? undefined : `${px + 18}px`, right: right ? `${width.value - px + 18}px` : undefined, top: '8px' }
})
</script>

<template>
  <div
    ref="root"
    class="relative w-full select-none"
    :style="{ height: `${height}px` }"
    @pointerleave="hoverId = null"
  >
    <svg
      v-if="width > 0"
      :width="width"
      :height="height"
      role="img"
      aria-label="accuracy by harness"
      class="block"
    >
      <g :transform="`translate(${m.left},${m.top})`">
        <line
          v-for="t in [0, 0.25, 0.5, 0.75, 1]"
          :key="t"
          x1="0"
          :x2="iw"
          :y1="y(t)"
          :y2="y(t)"
          :stroke="t === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'"
          stroke-width="1"
        />
        <text
          v-for="t in [0, 0.25, 0.5, 0.75, 1]"
          :key="`t${t}`"
          x="-8"
          :y="y(t)"
          dy="0.32em"
          text-anchor="end"
          class="viz-tick"
        >{{ Math.round(t * 100) }}%</text>

        <g
          v-for="b in bars"
          :key="b.id"
        >
          <template v-if="b.y != null">
            <path
              :d="barPath(b)"
              :fill="b.color"
              :fill-opacity="b.ceiling ? 0.25 : 1"
              :stroke="b.ceiling ? b.color : 'none'"
              :stroke-dasharray="b.ceiling ? '4 3' : undefined"
              stroke-width="1.5"
              :opacity="hoverId && hoverId !== b.id ? 0.45 : 1"
              class="viz-fade"
            />
            <line
              v-if="b.lo != null && b.hi != null"
              :x1="cx(b.id)"
              :x2="cx(b.id)"
              :y1="y(b.lo)"
              :y2="y(b.hi)"
              stroke="var(--ui-text-highlighted)"
              stroke-width="1"
              opacity="0.7"
            />
          </template>
          <text
            v-else
            :x="cx(b.id)"
            :y="ih - 6"
            text-anchor="middle"
            class="viz-tick"
          >n/a</text>
          <g :transform="`translate(${cx(b.id)},${ih + 11})`">
            <path
              :d="markerPath(b.shape, 3.6)"
              :transform="markerTransform(b.shape)"
              fill="var(--viz-ink-2)"
            />
          </g>
          <text
            :transform="rotate ? `translate(${cx(b.id) + 3},${ih + 22}) rotate(-38)` : `translate(${cx(b.id)},${ih + 28})`"
            :text-anchor="rotate ? 'end' : 'middle'"
            class="viz-tick"
          >{{ b.label }}</text>
          <text
            v-if="b.sub && !rotate"
            :x="cx(b.id)"
            :y="ih + 41"
            text-anchor="middle"
            class="viz-tick"
            opacity="0.8"
          >{{ b.sub }}</text>
        </g>

        <g
          v-for="r in refLabels"
          :key="r.id"
        >
          <line
            x1="0"
            :x2="iw"
            :y1="r.py"
            :y2="r.py"
            stroke="var(--viz-ink-2)"
            stroke-width="1.5"
            stroke-dasharray="6 4"
            opacity="0.85"
          />
          <line
            v-if="Math.abs(r.ly - r.py) > 1"
            :x1="iw"
            :x2="iw + 6"
            :y1="r.py"
            :y2="r.ly"
            stroke="var(--viz-ink-2)"
            stroke-width="1"
          />
          <g
            v-if="r.logo"
            :transform="`translate(${iw + 15},${r.ly})`"
          >
            <ModelLogo
              :vendor="r.logo.vendor"
              :color="r.color"
              :size="12"
              :halo="false"
            />
          </g>
          <text
            :x="iw + (r.logo ? 25 : 8)"
            :y="r.ly"
            dy="0.32em"
            class="viz-ref-label"
          >{{ r.label }}</text>
        </g>

        <g
          v-for="b in bars"
          :key="`v${b.id}`"
        >
          <text
            v-if="b.y != null"
            :x="cx(b.id)"
            :y="y(b.hi ?? b.y) - 5"
            text-anchor="middle"
            class="viz-value"
          >{{ Math.round(b.y * 100) }}</text>
          <!-- hit target is the whole band, not just the painted bar -->
          <rect
            :x="x(b.id)"
            y="0"
            :width="x.bandwidth()"
            :height="ih + m.bottom - 4"
            fill="transparent"
            @pointerenter="hoverId = b.id"
          />
        </g>
      </g>
    </svg>
    <div
      v-if="hovered"
      class="pointer-events-none absolute z-10 min-w-52 rounded-md border border-default bg-default px-3 py-2 shadow-lg"
      :style="tipStyle"
    >
      <div class="mb-1 text-xs font-medium text-highlighted">
        {{ hovered.title }}
      </div>
      <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
        <template
          v-for="row in hovered.rows"
          :key="row[0]"
        >
          <dt class="text-muted">
            {{ row[0] }}
          </dt>
          <dd class="text-right font-medium text-highlighted tabular-nums">
            {{ row[1] }}
          </dd>
        </template>
      </dl>
    </div>
  </div>
</template>
