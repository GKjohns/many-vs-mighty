<script setup lang="ts">
import type { ConfigSummary, Pool, Stat } from '~~/shared/aggregate'
import { breakEven, sliceKey } from '~~/shared/aggregate'
import type { CompareRow } from '~/components/SetCompare.vue'
import type { OpenFilter } from '~/utils/encoding'
import type { TableData, XYBand, XYLine, XYPoint } from '~/utils/frontier'
import type { Bar } from '~/components/chart/Bars.vue'
import type { HeatRow } from '~/components/AccHeatmap.vue'

useHead({ title: 'Results' })
const { set, sets, setExists, summary, summaries, models, hasData } = useBench()
// families and levels come from the selected set's tasks (stretch is level 4 only and may add a family)
const families = computed(() => summary.value?.families ?? [])
const levels = computed(() => summary.value?.levels ?? [])

// one filter row scopes everything below it
const openFilter = useState<OpenFilter>('open-filter', () => 'all')
const level = ref<number>(0)
const family = ref<string>('all')
watch(set, () => {
  level.value = 0
  family.value = 'all'
})
const pool = ref<Pool>('low')
const anyOpen = computed(() => models.value.some(m => m.open))

const slice = computed(() => sliceKey(family.value === 'all' ? null : family.value, level.value || null))
const sliceText = computed(() => `${family.value === 'all' ? 'all families' : family.value}, ${level.value ? `level ${level.value}` : 'all levels'}`)

const configs = computed<ConfigSummary[]>(() => (summary.value?.configs ?? []).filter(c => passesOpenFilter(c.model, models.value, openFilter.value)))
const cfg = (model: string, harness: string) => configs.value.find(c => c.model === model && c.harness === harness)
const stat = (model: string, harness: string): Stat | null => cfg(model, harness)?.slices[slice.value] ?? null
const workers = computed(() => languageModels(models.value).filter(m => m.tier !== 'big' && configs.value.some(c => c.model === m.id)))
const refs = computed(() => configs.value.filter(c => c.isBar && c.slices[slice.value]).map(c => refOf(c, c.slices[slice.value]!, models.value)))
const legendModels = computed(() => models.value.filter(m => passesOpenFilter(m.id, models.value, openFilter.value)))
const legendHarnesses = computed(() => [...new Set(configs.value.filter(c => c.kind === 'direct').map(c => c.harness))])

// (a) small multiples by family
const panels = computed(() => families.value.map(f => ({ family: f, ...buildFrontier(summary.value, models.value, { slice: sliceKey(f, level.value || null), x: 'cost', open: openFilter.value }) })))
const panelsTable = computed<TableData>(() => ({
  columns: [{ label: 'family', type: 'text' }, ...(panels.value[0]?.table.columns ?? [])],
  rows: panels.value.flatMap(p => p.table.rows.map(r => [p.family, ...r]))
}))

// (b) scaling curves
const scaling = computed(() => workers.value.map((m) => {
  const color = modelColor(m.id, models.value)
  const pts: XYPoint[] = []
  const vote: { x: number, y: number }[] = []
  const oracle: { x: number, y: number }[] = []
  const band: XYBand['points'] = []
  for (const kind of ['vote', 'oracle'] as const) {
    for (const c of configs.value.filter(c => c.model === m.id && c.kind === kind && c.pool === pool.value).sort((a, b) => a.k! - b.k!)) {
      const s = c.slices[slice.value]
      if (!s) continue
      ;(kind === 'vote' ? vote : oracle).push({ x: c.k!, y: s.acc })
      pts.push({ id: c.config, group: kind, x: c.k!, y: s.acc, lo: s.lo, hi: s.hi, color, shape: kind === 'vote' ? 'circle' : 'x', r: 3.6, title: configLabel(c, models.value), rows: tipRows(s) })
    }
  }
  for (const v of vote) {
    const o = oracle.find(o => o.x === v.x)
    if (o) band.push({ x: v.x, y0: v.y, y1: o.y })
  }
  const lines: XYLine[] = []
  if (vote.length > 1) lines.push({ id: `${m.id}|vote`, group: 'vote', color, points: vote })
  if (oracle.length > 1) lines.push({ id: `${m.id}|oracle`, group: 'oracle', color, points: oracle, dashed: true, thin: true })
  const last = band[band.length - 1]
  return {
    model: m,
    points: pts,
    lines,
    bands: band.length > 1 ? [{ id: `${m.id}|gap`, group: 'gap', color, points: band, label: last && last.y1 - last.y0 > 0.08 ? `selection gap ${Math.round((last.y1 - last.y0) * 100)} pts` : undefined }] : [],
    ks: vote.map(v => v.x)
  }
}).filter(p => p.points.length))
const scalingTable = computed<TableData>(() => ({
  columns: [{ label: 'model', type: 'model' }, { label: 'K', type: 'count' }, { label: 'vote accuracy', type: 'pct', bar: true }, { label: 'oracle accuracy', type: 'pct', bar: true }, { label: 'selection gap', type: 'pts' }],
  rows: scaling.value.flatMap(p => (p.bands[0]?.points ?? []).map(b => [p.model.id, b.x, b.y0, b.y1, b.y1 - b.y0]))
}))

// (c) harness comparison
const barHarnesses = computed(() => {
  const direct = [...new Set(configs.value.filter(c => c.kind === 'direct' && c.tier !== 'big').map(c => c.harness))].sort(harnessSort)
  const out: string[] = []
  for (const h of direct) {
    out.push(h)
    if (h === 'single-high') out.push('vote-k5@low')
  }
  if (!out.includes('vote-k5@low')) out.splice(1, 0, 'vote-k5@low')
  return out
})
function mkBar(model: string, harness: string, s: Stat | null, extra: Partial<Bar> = {}): Bar {
  return {
    id: harness,
    label: harnessLabel(harness).replace(' (low)', '').replace('decide-5 @', '@'),
    sub: s ? fmtUsd(s.cost) : undefined,
    y: s ? s.acc : null,
    lo: s?.lo,
    hi: s?.hi,
    color: modelColor(model, models.value),
    shape: harnessShape(harness),
    title: configLabel({ model, harness }, models.value),
    rows: s ? tipRows(s) : [],
    ...extra
  }
}
const harnessPanels = computed(() => workers.value.map(m => ({ model: m, bars: barHarnesses.value.map(h => mkBar(m.id, h, stat(m.id, h))) })).filter(p => p.bars.some(b => b.y != null)))
const harnessTable = computed<TableData>(() => ({
  columns: [{ label: 'model', type: 'model' }, { label: 'harness', type: 'text' }, { label: 'accuracy', type: 'pct', bar: true }, { label: 'CI low', type: 'pct' }, { label: 'CI high', type: 'pct' }, { label: 'cost / task', type: 'usd', bar: true }, { label: 'calls', type: 'count' }, { label: 'wall', type: 'ms' }],
  rows: workers.value.flatMap(m => barHarnesses.value.flatMap((h) => {
    const s = stat(m.id, h)
    return s ? [[m.id, harnessLabel(h), s.acc, s.lo, s.hi, s.cost, s.calls, s.wallMs]] : []
  }))
}))

// (c2) selector showdown: same five candidates, different ways to pick one
const selectorHarnesses = computed(() => {
  const present = new Set(configs.value.filter(c => c.kind === 'direct').map(c => c.harness))
  const decide = [...present].filter(h => harnessBase(h) === 'decide-5').sort()
  return ['vote-k5@low', ...['judge-5', 'hybrid-judge'].filter(h => present.has(h)), ...decide, 'oracle-k5@low']
})
const selectorPanels = computed(() => workers.value.map((m) => {
  const base = stat(m.id, 'vote-k5@low')
  const hs = selectorHarnesses.value.filter(h => h.startsWith('vote') || h.startsWith('oracle') || !!cfg(m.id, h) || harnessBase(h) !== 'hybrid-judge')
  const bars = hs.map((h) => {
    const s = stat(m.id, h)
    const isOracle = h.startsWith('oracle')
    const added = s && base && !isOracle && !h.startsWith('vote') ? s.cost - base.cost : null
    return mkBar(m.id, h, s, {
      label: isOracle ? 'oracle (ceiling)' : h.startsWith('vote') ? 'vote-k5' : harnessLabel(h).replace('decide-5 @', '@'),
      sub: isOracle ? 'not runnable' : h.startsWith('vote') ? 'no selector' : added != null ? `${added >= 0 ? '+' : '−'}${fmtUsd(Math.abs(added))}` : undefined,
      ceiling: isOracle,
      rows: s ? [...tipRows(s), ...(added != null ? [['selector adds', `${fmtUsd(added)} vs vote-k5`] as [string, string]] : [])] : []
    })
  })
  return { model: m, bars }
}).filter(p => p.bars.some(b => b.y != null && !['vote-k5@low', 'oracle-k5@low'].includes(b.id))))
const selectorTable = computed<TableData>(() => ({
  columns: [{ label: 'proposer', type: 'model' }, { label: 'selector', type: 'text' }, { label: 'accuracy', type: 'pct', bar: true }, { label: 'CI low', type: 'pct' }, { label: 'CI high', type: 'pct' }, { label: 'cost / task', type: 'usd', bar: true }, { label: 'added vs vote-k5', type: 'text' }, { label: 'wall', type: 'ms' }],
  rows: selectorPanels.value.flatMap(p => p.bars.filter(b => b.y != null).map((b) => {
    const s = stat(p.model.id, b.id)!
    return [p.model.id, b.label, s.acc, s.lo, s.hi, s.cost, b.sub ?? '', s.wallMs]
  }))
}))

// (d) break-even, recomputed for the weights filter
const be = computed(() => breakEven(configs.value, families.value))
const beSlices = computed(() => ['all', ...families.value.map(f => sliceKey(f))])
const beBars = computed(() => configs.value.filter(c => c.isBar))
const beSoft = ref(false)
// one diverging scale for every ratio in the table: left of the tick is below 1x (cheaper / faster)
const beRatioScale = computed(() => scaleFor('ratio', be.value.flatMap((b) => {
  const m = beSoft.value ? b.soft : b.exact
  return m ? [m.costRatio, m.wallRatio] : []
})))
const beCell = (bar: string, sl: string) => be.value.find(b => b.bar === bar && b.slice === sl) ?? null
const beConfig = (config: string) => {
  const [model, harness] = config.split('|') as [string, string]
  return { model, harness, label: configLabel({ model, harness }, models.value), open: isOpen(model, models.value) }
}

// (e) speed
const speed = computed(() => buildFrontier(summary.value, models.value, { slice: slice.value, x: 'wallMs', open: openFilter.value }))

// (f) heatmap
const heatCols = computed(() => [{ key: 'all', top: 'all', label: 'tasks' }, ...families.value.flatMap(f => levels.value.map(l => ({ key: sliceKey(f, l), top: f, label: `L${l}` })))])
const heatRows = computed<HeatRow[]>(() => {
  const rows: HeatRow[] = []
  for (const m of languageModels(models.value)) {
    const mine = configs.value.filter(c => c.model === m.id && c.kind !== 'oracle')
    const maxK = Math.max(0, ...mine.filter(c => c.kind === 'vote' && c.pool === 'low').map(c => c.k!))
    const keep = mine
      .filter(c => c.kind === 'direct' || (c.pool === 'low' && (c.k === 5 || (c.k === maxK && maxK > 5))))
      .sort((a, b) => harnessSort(a.kind === 'vote' ? 'single-high' : a.harness, b.kind === 'vote' ? 'single-high' : b.harness) || (a.k ?? 0) - (b.k ?? 0))
    for (const c of keep) {
      rows.push({
        id: c.config,
        group: `${TIER_LABEL[m.tier]}`,
        model: m.label,
        harness: harnessTag(c.harness),
        modelId: m.id,
        shape: harnessShape(c.harness),
        cells: heatCols.value.map(col => c.slices[col.key] ?? null)
      })
    }
  }
  return rows
})

const familyItems = computed(() => [{ value: 'all', label: 'All' }, ...families.value.map(f => ({ value: f, label: f }))])
const levelItems = computed(() => [{ value: 0, label: 'All' }, ...levels.value.map(l => ({ value: l, label: `L${l}` }))])

// (0) core vs stretch: every runnable configuration scored on both sets, all tasks of each set. Never pooled.
const compareRows = computed<CompareRow[]>(() => {
  const core = summaries.value.core
  const stretch = summaries.value.stretch
  if (!core || !stretch) return []
  const inStretch = new Map(stretch.configs.map(c => [c.config, c]))
  const rows: CompareRow[] = []
  for (const c of core.configs) {
    const st = inStretch.get(c.config)
    const a = c.slices.all
    const b = st?.slices.all
    if (!st || !a || !b) continue
    if (!(c.kind === 'direct' || (c.kind === 'vote' && c.k === 5 && c.pool === 'low'))) continue
    if (!passesOpenFilter(c.model, models.value, openFilter.value)) continue
    rows.push({ id: c.config, modelId: c.model, tag: harnessTag(c.harness), tier: c.tier, isBar: c.isBar || st.isBar, core: a, stretch: b })
  }
  return rows
})
const compareTable = computed<TableData>(() => ({
  columns: [{ label: 'model', type: 'model' }, { label: 'harness', type: 'text' }, { label: 'tier', type: 'text' }, { label: 'core accuracy', type: 'pct', bar: true }, { label: 'core tasks', type: 'count' }, { label: 'stretch accuracy', type: 'pct', bar: true }, { label: 'stretch CI low', type: 'pct' }, { label: 'stretch CI high', type: 'pct' }, { label: 'stretch tasks', type: 'count' }, { label: 'change', type: 'pts' }],
  rows: compareRows.value.map(r => [r.modelId, r.tag, r.tier, r.core.acc, r.core.nTasks, r.stretch.acc, r.stretch.lo, r.stretch.hi, r.stretch.nTasks, r.stretch.acc - r.core.acc])
}))
const nCore = computed(() => summaries.value.core?.nTasks ?? 0)
const nStretch = computed(() => summaries.value.stretch?.nTasks ?? 0)
</script>

<template>
  <UContainer class="flex flex-col gap-4 py-5">
    <div>
      <h1 class="text-xl font-semibold text-highlighted">
        Results
      </h1>
      <p class="mt-0.5 max-w-3xl text-sm text-muted">
        Where the cheap configurations reach the frontier line, what it costs in dollars and seconds, and which harness shape gets them there.
      </p>
    </div>

    <!-- filters: one row, scoping every chart below -->
    <div class="sticky top-(--ui-header-height) z-30 -mx-2 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border border-default bg-default/90 px-3 py-2 backdrop-blur">
      <SegToggle
        v-if="anyOpen"
        v-model="openFilter"
        label="Weights"
        :items="[{ value: 'all', label: 'All' }, { value: 'closed', label: 'Closed' }, { value: 'open', label: 'Open' }]"
      />
      <span
        class="rounded-md border border-default px-2 py-0.5 text-xs text-toned"
        :title="set === 'stretch' ? 'Few tasks: the 95% intervals are wide, so read differences of 10 to 20 points as noise unless the intervals separate.' : undefined"
      >
        <span class="font-semibold text-highlighted">{{ SET_LABEL[set] }} set · n = {{ summary?.nTasks ?? 0 }} tasks</span>
        <span
          v-if="set === 'stretch'"
          class="text-muted"
        > · wide intervals at this n</span>
      </span>
      <SegToggle
        v-if="levels.length > 1"
        v-model="level"
        label="Level"
        :items="levelItems"
      />
      <SegToggle
        v-if="families.length > 1"
        v-model="family"
        label="Family"
        :items="familyItems"
      />
      <SegToggle
        v-model="pool"
        label="Vote pool"
        :items="[{ value: 'low', label: 'low reasoning' }, { value: 'high', label: 'high reasoning' }]"
      />
      <span
        v-if="families.length > 1"
        class="text-xs text-dimmed"
      >Family applies to sections 2, 3, 4 and 6; section 1 always shows every family.</span>
    </div>

    <UAlert
      v-if="!setExists"
      color="neutral"
      variant="subtle"
      icon="i-lucide-hourglass"
      title="Stretch set not run yet"
      description="The harder level-4 tasks have not been generated or run. Sections 1 to 7 fill in as soon as data/stretch/ appears; switch Task set to Core for the finished run."
    />

    <ChartCard
      v-if="sets?.stretch.exists"
      title="Core vs stretch: does the ranking survive harder tasks?"
      :caption="`Each row is one configuration scored on both sets (core: ${nCore} tasks, levels 1 to 3; stretch: ${nStretch || 'no'} level-4 tasks), single calls, harnesses and vote-of-5. The tick is core accuracy, the dot is stretch accuracy with its 95% interval, the bar between is the drop. Core shows what it costs to reach a saturated bar; stretch shows whether harnesses close a real gap. The sets are never pooled, and with ${nStretch || 'so few'} stretch tasks one task is worth ${nStretch ? (100 / nStretch).toFixed(0) : '?'} points. Independent of the Task set switch and of the level and family filters.`"
      :ready="compareRows.length > 0"
      :table="compareTable"
      :placeholder-height="160"
      waiting="Waiting for the stretch set: this fills in once a configuration has runs on both sets."
    >
      <SetCompare
        :rows="compareRows"
        :models="models"
      />
    </ChartCard>

    <section class="rounded-lg border border-default bg-default p-4">
      <ChartLegend
        :models="legendModels"
        :harnesses="legendHarnesses"
        show-oracle
      />
    </section>

    <ChartCard
      v-if="families.length !== 1"
      title="1 · Cost vs accuracy by task family"
      :caption="`One panel per family (${level ? `level ${level}` : 'all levels'}); same axes as the Live chart. Compare how far the vote curves climb toward the dashed frontier lines in families where checking is easy (logic, induce) against those where it is not (trace, optimize).`"
      :ready="hasData"
      :table="panelsTable"
      :placeholder-height="300"
    >
      <div class="grid gap-x-4 gap-y-5 md:grid-cols-2 xl:grid-cols-3">
        <div
          v-for="p in panels"
          :key="p.family"
        >
          <div class="mb-1 text-xs font-medium text-toned">
            {{ p.family }}
          </div>
          <ChartXYChart
            v-if="p.points.length"
            compact
            :points="p.points"
            :lines="p.lines"
            :refs="p.refs"
            x-label="cost per task (USD, log)"
            :height="290"
          />
          <div
            v-else
            class="flex h-72 items-center justify-center rounded-md border border-dashed border-default text-xs text-muted"
          >
            no runs yet
          </div>
        </div>
      </div>
    </ChartCard>

    <ChartCard
      title="2 · Scaling with K: vote vs oracle"
      :caption="`Solid = accuracy of a majority vote over K samples; dashed = chance that at least one of the K is right (a perfect selector). The shaded gap is the selection problem: answers the model produced but a vote could not pick. Flat solid line with a rising dashed line means more samples only help if you can choose well. Showing ${sliceText}, ${pool}-reasoning pool.`"
      :ready="scaling.length > 0"
      :table="scalingTable"
      :placeholder-height="260"
    >
      <div class="grid gap-x-4 gap-y-5 md:grid-cols-2 xl:grid-cols-3">
        <div
          v-for="p in scaling"
          :key="p.model.id"
        >
          <div class="mb-1 flex items-center gap-1.5 text-xs font-medium text-toned">
            <ModelChip
              :model="p.model.id"
              :models="models"
            />
            <span class="font-normal text-dimmed">{{ p.model.tier }}</span>
          </div>
          <ChartXYChart
            compact
            :points="p.points"
            :lines="p.lines"
            :bands="p.bands"
            :refs="refs"
            x-format="k"
            :x-ticks="p.ks"
            x-label="K samples (log scale)"
            :height="250"
          />
        </div>
      </div>
    </ChartCard>

    <ChartCard
      title="3 · Harness shapes, per model"
      :caption="`One panel per small or mid model; bar height is accuracy (number on top, whisker = 95% CI) and the figure under each bar is what that harness costs per task, so read height and price together: the 5- and 6-call harnesses sit at roughly equal spend. Bars are tinted by price tier. Showing ${sliceText}.`"
      :ready="harnessPanels.length > 0"
      :table="harnessTable"
      :placeholder-height="260"
    >
      <div class="grid gap-x-6 gap-y-5 xl:grid-cols-2">
        <div
          v-for="p in harnessPanels"
          :key="p.model.id"
        >
          <div class="mb-1 flex items-center gap-1.5 text-xs font-medium text-toned">
            <ModelChip
              :model="p.model.id"
              :models="models"
            />
            <span class="font-normal text-dimmed">{{ p.model.tier }}</span>
          </div>
          <ChartBars
            :bars="p.bars"
            :refs="refs"
            :height="270"
          />
        </div>
      </div>
    </ChartCard>

    <ChartCard
      title="4 · Selector showdown: five candidates, who picks?"
      :caption="`Per proposer model: a plain majority vote of 5, an LLM judge, a mid-model judge (hybrid, where run), each decision model choosing among the same five candidates the judge saw, and the oracle ceiling (faint dashed bar: correct if any of the five is). The figure under each bar is what the selector adds on top of the five candidate calls. Judge and decide share candidates, so their difference is paired; vote and oracle are drawn from the low-reasoning pool. Showing ${sliceText}.`"
      :ready="selectorPanels.length > 0"
      :table="selectorTable"
      :placeholder-height="240"
      waiting="No judge-5 or decide-5 runs yet."
    >
      <div class="grid gap-x-6 gap-y-5 md:grid-cols-2 xl:grid-cols-3">
        <div
          v-for="p in selectorPanels"
          :key="p.model.id"
        >
          <div class="mb-1 flex items-center gap-1.5 text-xs font-medium text-toned">
            <ModelChip
              :model="p.model.id"
              :models="models"
            />
            <span class="font-normal text-dimmed">{{ p.model.tier }}</span>
          </div>
          <ChartBars
            :bars="p.bars"
            :height="250"
          />
        </div>
      </div>
    </ChartCard>

    <ChartCard
      title="5 · Break-even: the cheapest configuration that reaches each frontier model"
      caption="Rows are the big models' one-call bars, columns are task families. Each cell names the cheapest small or mid configuration whose accuracy is at least the bar's (or within 5 points, with the toggle), with its cost and wall-clock as a multiple of the bar's. The small bars share one log scale around a centre tick at 1×: left of the tick is cheaper or faster than the big call, right is more. Oracle is excluded because it cannot be run. Point estimates only: check the intervals in section 1 before trusting a narrow win."
      :ready="beBars.length > 0"
      :placeholder-height="200"
      waiting="Needs at least one big-model run."
    >
      <template #controls>
        <SegToggle
          v-model="beSoft"
          label="Match"
          :items="[{ value: false, label: '≥ bar' }, { value: true, label: 'within 5 pts' }]"
        />
      </template>
      <div class="overflow-x-auto rounded-md border border-muted">
        <table class="w-full text-xs tabular-nums">
          <thead class="bg-elevated text-left text-muted">
            <tr>
              <th class="px-2.5 py-1.5 font-medium">
                bar (one call)
              </th>
              <th
                v-for="sl in beSlices"
                :key="sl"
                class="px-2.5 py-1.5 font-medium"
              >
                {{ sl === 'all' ? 'all tasks' : sl.slice(2) }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="b in beBars"
              :key="b.config"
              class="border-t border-muted align-top"
            >
              <td class="px-2.5 py-2 font-medium whitespace-nowrap text-highlighted">
                <ModelChip
                  :model="b.model"
                  :models="models"
                />
              </td>
              <td
                v-for="sl in beSlices"
                :key="sl"
                class="min-w-40 px-2.5 py-2"
              >
                <template v-if="beCell(b.config, sl)">
                  <div class="text-dimmed">
                    bar {{ fmtPct(beCell(b.config, sl)!.barAcc) }} · {{ fmtUsd(beCell(b.config, sl)!.barCost) }} · {{ fmtMs(beCell(b.config, sl)!.barWallMs) }}
                  </div>
                  <template
                    v-for="(mt, mi) in [beSoft ? beCell(b.config, sl)!.soft : beCell(b.config, sl)!.exact]"
                    :key="mi"
                  >
                    <div
                      v-if="mt"
                      class="mt-1"
                    >
                      <div class="flex flex-wrap items-center gap-1 font-medium text-highlighted">
                        <ModelChip
                          :model="beConfig(mt.config).model"
                          :models="models"
                          :tag="harnessTag(beConfig(mt.config).harness)"
                        />
                      </div>
                      <div class="mt-0.5 text-toned">
                        <div>{{ fmtPct(mt.acc) }} accuracy</div>
                        <div class="mt-0.5 grid grid-cols-[auto_1fr] items-center gap-x-2">
                          <span class="text-muted">cost</span>
                          <DataBarCell
                            :value="mt.costRatio"
                            :text="fmtRatio(mt.costRatio)"
                            :scale="beRatioScale"
                          />
                          <span class="text-muted">time</span>
                          <DataBarCell
                            :value="mt.wallRatio"
                            :text="fmtRatio(mt.wallRatio)"
                            :scale="beRatioScale"
                          />
                        </div>
                      </div>
                    </div>
                    <div
                      v-else
                      class="mt-1 flex items-center gap-1 text-muted"
                    >
                      <UIcon
                        name="i-lucide-minus-circle"
                        class="size-3.5"
                      />
                      nothing reached it
                      <span class="text-dimmed">({{ beCell(b.config, sl)!.candidates }} tried)</span>
                    </div>
                  </template>
                </template>
                <span
                  v-else
                  class="text-dimmed"
                >no runs</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </ChartCard>

    <ChartCard
      title="6 · What speed costs: wall-clock vs accuracy"
      :caption="`Same marks, but x is seconds on the critical path (parallel calls count once, sequential calls add up; log scale). Parallel harnesses (vote, moa, judge, decide) stay near a single call's latency; sequential ones (refine, verify) move right. Showing ${sliceText}.`"
      :ready="speed.points.length > 0"
      :table="speed.table"
      :placeholder-height="320"
    >
      <ChartXYChart
        :points="speed.points"
        :lines="speed.lines"
        :refs="speed.refs"
        x-format="ms"
        x-label="wall-clock per task (log scale)"
        :height="380"
      />
    </ChartCard>

    <ChartCard
      title="7 · Accuracy by family and level"
      :caption="`Rows are configurations, columns are the ${families.length * levels.length} family × level cells (a handful of tasks each, so single cells are noisy: read rows and blocks, not individual numbers). Darker is more accurate; the number is percent correct. Votes are shown at K = 5 and at the largest K the pool allows.`"
      :ready="heatRows.length > 0"
      :placeholder-height="260"
    >
      <AccHeatmap
        :rows="heatRows"
        :models="models"
        :columns="heatCols"
      />
    </ChartCard>
  </UContainer>
</template>
