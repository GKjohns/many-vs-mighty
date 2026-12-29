<script setup lang="ts">
// Hand-rolled SVG scatter/line chart: log x, linear y in [0,1], CI whiskers, reference lines,
// bands, nearest-point hover. A model's configuration is drawn as its vendor logo (tinted by tier)
// with a small neutral harness glyph; labels are placed only where they fit.
import { scaleLinear, scaleLog } from 'd3-scale'
import { area, line } from 'd3-shape'
import type { XYBand, XYLine, XYPoint, XYRef } from '~/utils/frontier'

const props = withDefaults(defineProps<{
  points?: XYPoint[]
  lines?: XYLine[]
  bands?: XYBand[]
  refs?: XYRef[]
  xLabel: string
  yLabel?: string
  xFormat?: 'usd' | 'ms' | 'k'
  xTicks?: number[]
  height?: number
  compact?: boolean // small-multiple panel: tighter margins
}>(), {
  points: () => [],
  lines: () => [],
  bands: () => [],
  refs: () => [],
  yLabel: 'accuracy',
  xFormat: 'usd',
  height: 360
})

const CHAR = 6.1 // px per character at 11px, good enough for collision tests

const LOGO = computed(() => props.compact ? 11 : 14)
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

const refLabelW = computed(() => props.refs.length ? Math.min(170, Math.max(...props.refs.map(r => r.label.length * CHAR + (r.logo ? 18 : 0))) + 16) : 0)
const m = computed(() => ({ top: 14, right: Math.max(14, refLabelW.value), bottom: 42, left: 46 }))
const iw = computed(() => Math.max(40, width.value - m.value.left - m.value.right))
const ih = computed(() => Math.max(40, props.height - m.value.top - m.value.bottom))

const xExtent = computed<[number, number]>(() => {
  const xs: number[] = []
  for (const p of props.points) xs.push(p.x)
  for (const l of props.lines) for (const p of l.points) xs.push(p.x)
  for (const b of props.bands) for (const p of b.points) xs.push(p.x)
  if (props.xTicks?.length) xs.push(...props.xTicks)
  const pos = xs.filter(v => v > 0 && Number.isFinite(v))
  if (!pos.length) return [1, 10]
  const lo = Math.min(...pos)
  const hi = Math.max(...pos)
  const pad = props.xTicks?.length ? 1.12 : 1.45
  return lo === hi ? [lo / 3, hi * 3] : [lo / pad, hi * pad]
})
const x = computed(() => scaleLog().domain(xExtent.value).range([0, iw.value]))
const y = computed(() => scaleLinear().domain([0, 1]).range([ih.value, 0]))

function fmtX(v: number): string {
  if (props.xFormat === 'k') return String(v)
  if (props.xFormat === 'ms') return fmtMs(v)
  if (v >= 1) return `$${v >= 10 ? Math.round(v) : +v.toFixed(1)}`
  return `$${+v.toPrecision(1)}`
}
const xTickVals = computed(() => {
  if (props.xTicks?.length) return props.xTicks
  const [lo, hi] = xExtent.value
  const all = x.value.ticks(8).filter(t => t >= lo && t <= hi)
  const mant = (t: number) => Math.round(t / 10 ** Math.floor(Math.log10(t) + 1e-9))
  const decades = all.filter(t => mant(t) === 1)
  const max = Math.max(2, Math.floor(iw.value / (props.xFormat === 'ms' ? 64 : 58)))
  let ticks = decades.length >= 3 ? decades : all.filter(t => [1, 2, 5].includes(mant(t)))
  if (ticks.length < 2) ticks = all
  while (ticks.length > max) ticks = ticks.filter((_, i) => i % 2 === 0)
  return ticks
})
const yTickVals = [0, 0.25, 0.5, 0.75, 1]

const linePath = (l: XYLine) => line<{ x: number, y: number }>().x(p => x.value(p.x)).y(p => y.value(p.y))(l.points) ?? ''
const bandPath = (b: XYBand) => area<{ x: number, y0: number, y1: number }>().x(p => x.value(p.x)).y0(p => y.value(p.y0)).y1(p => y.value(p.y1))(b.points) ?? ''

// reference-line labels in the right margin, pushed apart so they never overlap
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

// draw order: ticks under logos, so a logo is never hidden by a K step
const drawn = computed(() => [...props.points].sort((a, b) => Number(!!a.logo && !a.tick) - Number(!!b.logo && !b.tick)))
const isLogo = (p: XYPoint) => !!p.logo && !p.tick

// ---------- direct labels: greedy, highest priority first, dropped when they would collide ----------
interface Box { x0: number, y0: number, x1: number, y1: number }
const hit = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0
const placedLabels = computed(() => {
  const h = LOGO.value / 2
  const logos: (Box & { id: string })[] = props.points.filter(isLogo).map((p) => {
    const px = x.value(p.x)
    const py = y.value(p.y)
    return { id: p.id, x0: px - h - 1, y0: py - h - 1, x1: px + h + 6, y1: py + h + 4 }
  })
  const taken: Box[] = []
  const out: { id: string, group: string, text: string, tx: number, ty: number, anchor: 'start' | 'end' | 'middle' }[] = []
  const cands = props.points.filter(p => p.label && p.labelPriority != null && isLogo(p)).sort((a, b) => a.labelPriority! - b.labelPriority! || b.y - a.y)
  for (const p of cands) {
    const px = x.value(p.x)
    const py = y.value(p.y)
    const w = p.label!.length * CHAR
    const options: { box: Box, tx: number, ty: number, anchor: 'start' | 'end' | 'middle' }[] = [
      { box: { x0: px + h + 7, y0: py - 7, x1: px + h + 7 + w, y1: py + 7 }, tx: px + h + 8, ty: py, anchor: 'start' },
      { box: { x0: px - h - 4 - w, y0: py - 7, x1: px - h - 3, y1: py + 7 }, tx: px - h - 4, ty: py, anchor: 'end' },
      { box: { x0: px - w / 2, y0: py - h - 16, x1: px + w / 2, y1: py - h - 2 }, tx: px, ty: py - h - 9, anchor: 'middle' },
      { box: { x0: px - w / 2, y0: py + h + 5, x1: px + w / 2, y1: py + h + 19 }, tx: px, ty: py + h + 12, anchor: 'middle' }
    ]
    for (const o of options) {
      if (o.box.x0 < 0 || o.box.x1 > iw.value || o.box.y0 < -8 || o.box.y1 > ih.value) continue
      if (taken.some(t => hit(t, o.box))) continue
      if (logos.some(l => l.id !== p.id && hit(l, o.box))) continue
      taken.push(o.box)
      out.push({ id: p.id, group: p.group, text: p.label!, tx: o.tx, ty: o.ty, anchor: o.anchor })
      break
    }
  }
  return out
})

// ---------- hover: nearest point, not dead-centre ----------
const hoverId = ref<string | null>(null)
const hovered = computed(() => hoverId.value ? props.points.find(p => p.id === hoverId.value) ?? null : null)
function onMove(e: PointerEvent) {
  const el = root.value
  if (!el) return
  const r = el.getBoundingClientRect()
  const px = e.clientX - r.left - m.value.left
  const py = e.clientY - r.top - m.value.top
  let best: XYPoint | null = null
  let bd = 36 * 36
  for (const p of props.points) {
    const dx = x.value(p.x) - px
    const dy = y.value(p.y) - py
    const d = dx * dx + dy * dy
    if (d < bd) {
      bd = d
      best = p
    }
  }
  hoverId.value = best?.id ?? null
}
const tipStyle = computed(() => {
  const p = hovered.value
  if (!p) return {}
  const px = x.value(p.x) + m.value.left
  const py = y.value(p.y) + m.value.top
  const right = px > width.value * 0.55
  const below = py < 150
  return {
    left: right ? undefined : `${px + 16}px`,
    right: right ? `${width.value - px + 16}px` : undefined,
    top: below ? `${py + 16}px` : undefined,
    bottom: below ? undefined : `${props.height - py + 16}px`
  }
})
const dim = (group: string) => hovered.value && hovered.value.group !== group ? 0.14 : 1
</script>

<template>
  <div
    ref="root"
    class="relative w-full select-none"
    :style="{ height: `${height}px` }"
    @pointermove="onMove"
    @pointerleave="hoverId = null"
  >
    <svg
      v-if="width > 0"
      :width="width"
      :height="height"
      role="img"
      :aria-label="`${yLabel} against ${xLabel}`"
      class="block"
    >
      <g :transform="`translate(${m.left},${m.top})`">
        <!-- grid + axes -->
        <g>
          <line
            v-for="t in yTickVals"
            :key="`gy${t}`"
            x1="0"
            :x2="iw"
            :y1="y(t)"
            :y2="y(t)"
            :stroke="t === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'"
            stroke-width="1"
          />
          <line
            v-for="t in xTickVals"
            :key="`gx${t}`"
            :x1="x(t)"
            :x2="x(t)"
            y1="0"
            :y2="ih"
            stroke="var(--viz-grid)"
            stroke-width="1"
          />
          <text
            v-for="t in yTickVals"
            :key="`ty${t}`"
            x="-8"
            :y="y(t)"
            dy="0.32em"
            text-anchor="end"
            class="viz-tick"
          >{{ Math.round(t * 100) }}%</text>
          <text
            v-for="t in xTickVals"
            :key="`tx${t}`"
            :x="x(t)"
            :y="ih + 16"
            text-anchor="middle"
            class="viz-tick"
          >{{ fmtX(t) }}</text>
          <text
            :x="iw / 2"
            :y="ih + 34"
            text-anchor="middle"
            class="viz-axis-title"
          >{{ xLabel }}</text>
          <text
            v-if="!compact"
            :transform="`translate(-36,${ih / 2}) rotate(-90)`"
            text-anchor="middle"
            class="viz-axis-title"
          >{{ yLabel }}</text>
        </g>

        <!-- bands -->
        <path
          v-for="b in bands"
          :key="b.id"
          :d="bandPath(b)"
          :fill="b.color"
          fill-opacity="0.12"
          :opacity="dim(b.group)"
        />

        <!-- reference lines: the big models' one-call accuracy, named at the right edge -->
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
            :opacity="hovered && hovered.id !== r.id ? 0.4 : 0.9"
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

        <!-- curves -->
        <path
          v-for="l in lines"
          :key="l.id"
          :d="linePath(l)"
          fill="none"
          :stroke="l.color"
          :stroke-width="l.thin ? 1.1 : 1.75"
          :stroke-dasharray="l.dashed ? '5 4' : undefined"
          stroke-linejoin="round"
          stroke-linecap="round"
          :opacity="dim(l.group) * (hovered ? 1 : 0.75)"
          class="viz-fade"
        />

        <!-- CI whiskers -->
        <g
          v-for="p in points"
          :key="`w${p.id}`"
        >
          <line
            v-if="p.lo != null && p.hi != null && (p.whisker || points.length <= 40 || hoverId === p.id || (hovered && hovered.group === p.group && !p.tick))"
            :x1="x(p.x)"
            :x2="x(p.x)"
            :y1="y(p.lo)"
            :y2="y(p.hi)"
            :stroke="p.color"
            stroke-width="1"
            :opacity="hoverId === p.id ? 0.95 : 0.4 * dim(p.group)"
            class="viz-fade"
          />
        </g>

        <!-- marks -->
        <g
          v-for="p in drawn"
          :key="p.id"
          :transform="`translate(${x(p.x)},${y(p.y)})`"
          :opacity="dim(p.group)"
          class="viz-fade"
        >
          <template v-if="p.logo && !p.tick">
            <ModelLogo
              :vendor="p.logo.vendor"
              :color="p.color"
              :size="hoverId === p.id ? LOGO + 4 : LOGO"
              :open="p.logo.open"
            />
            <!-- harness: small neutral glyph at the logo's shoulder -->
            <path
              :d="markerPath(p.shape, 2.7)"
              :transform="`translate(${LOGO / 2 + 3},${-LOGO / 2 + 1}) ${markerTransform(p.shape)}`"
              fill="var(--ui-text-highlighted)"
              stroke="var(--ui-bg)"
              stroke-width="0.75"
            />
          </template>
          <circle
            v-else-if="p.tick"
            :r="hoverId === p.id ? 4 : 2.4"
            :fill="p.color"
            stroke="var(--ui-bg)"
            stroke-width="1"
          />
          <path
            v-else
            :d="markerPath(p.shape, (p.r ?? 4.5) * (hoverId === p.id ? 1.35 : 1))"
            :transform="markerTransform(p.shape)"
            :fill="p.color"
            stroke="var(--ui-bg)"
            stroke-width="1.5"
          />
        </g>

        <!-- selective direct labels -->
        <text
          v-for="l in placedLabels"
          :key="`pl${l.id}`"
          :x="l.tx"
          :y="l.ty"
          dy="0.32em"
          :text-anchor="l.anchor"
          class="viz-direct"
          :opacity="dim(l.group)"
        >{{ l.text }}</text>
        <template
          v-for="l in lines"
          :key="`ll${l.id}`"
        >
          <text
            v-if="l.label && l.points.length"
            :x="x(l.points[l.points.length - 1]!.x) - 6"
            :y="y(l.points[l.points.length - 1]!.y) - 9"
            text-anchor="end"
            class="viz-direct"
            :opacity="dim(l.group)"
          >{{ l.label }}</text>
        </template>
        <template
          v-for="b in bands"
          :key="`bl${b.id}`"
        >
          <text
            v-if="b.label && b.points.length > 1"
            :x="x(b.points[b.points.length - 1]!.x) - 6"
            :y="(y(b.points[b.points.length - 1]!.y0) + y(b.points[b.points.length - 1]!.y1)) / 2"
            dy="0.32em"
            text-anchor="end"
            class="viz-direct"
          >{{ b.label }}</text>
        </template>
      </g>
    </svg>

    <div
      v-if="hovered"
      class="pointer-events-none absolute z-10 min-w-52 rounded-md border border-default bg-default px-3 py-2 shadow-lg"
      :style="tipStyle"
    >
      <div class="mb-1 flex items-center gap-1.5 text-xs font-medium text-highlighted">
        <svg
          v-if="hovered.logo"
          width="16"
          height="16"
          viewBox="-8 -8 16 16"
          class="shrink-0"
          aria-hidden="true"
        >
          <ModelLogo
            :vendor="hovered.logo.vendor"
            :color="hovered.color"
            :size="14"
            :halo="false"
          />
        </svg>
        <ChartMarker
          :shape="hovered.shape"
          :color="hovered.logo ? 'var(--ui-text-highlighted)' : hovered.color"
          :size="12"
        />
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
