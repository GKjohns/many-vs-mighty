<script setup lang="ts">
// The one legend every chart shares: logo + short name = model, colour = price tier,
// small glyph beside the logo = harness.
import type { ModelDef } from '~~/shared/types'

const props = withDefaults(defineProps<{
  models: ModelDef[]
  harnesses?: string[] // harness ids to list; default all known
  showVote?: boolean
  showOracle?: boolean
  showRef?: boolean
}>(), { showVote: true, showOracle: false, showRef: true })

const groups = computed(() => TIERS.map(t => ({ tier: t, models: languageModels(props.models).filter(m => m.tier === t) })).filter(g => g.models.length))
const anyOpen = computed(() => props.models.some(m => m.open))
const shapes = computed(() => [...new Set((props.harnesses?.length ? props.harnesses : HARNESS_ORDER).map(harnessBase))].sort(harnessSort))
</script>

<template>
  <div class="flex flex-col gap-2 text-xs text-muted">
    <div
      v-for="g in groups"
      :key="g.tier"
      class="flex flex-wrap items-center gap-x-4 gap-y-1"
    >
      <span class="flex w-24 shrink-0 items-center gap-1.5 font-medium text-toned">
        <span
          class="inline-block size-2.5 rounded-sm"
          :style="{ background: tierColor(g.tier) }"
        />
        {{ TIER_LABEL[g.tier] }}
      </span>
      <ModelChip
        v-for="mdl in g.models"
        :key="mdl.id"
        :model="mdl.id"
        :models="models"
        :size="13"
        class="text-toned"
      />
    </div>
    <div class="flex flex-wrap items-center gap-x-3.5 gap-y-1">
      <span class="w-24 shrink-0 font-medium text-toned">Harness</span>
      <span class="text-dimmed">small glyph beside the logo:</span>
      <span
        v-for="h in shapes"
        :key="h"
        class="flex items-center gap-1"
      >
        <ChartMarker
          :shape="harnessShape(h)"
          color="var(--ui-text-highlighted)"
          :size="12"
        />
        {{ HARNESS_META[h]?.short ?? h }}
      </span>
    </div>
    <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
      <span class="w-24 shrink-0 font-medium text-toned">Lines</span>
      <span
        v-if="showVote"
        class="flex items-center gap-1"
      >
        <svg
          width="34"
          height="14"
          aria-hidden="true"
        >
          <line
            x1="1"
            x2="33"
            y1="7"
            y2="7"
            stroke="var(--viz-ink-2)"
            stroke-width="1.75"
          />
          <circle
            v-for="cx in [5, 14, 23]"
            :key="cx"
            :cx="cx"
            cy="7"
            r="2.4"
            fill="var(--viz-ink-2)"
          />
        </svg>
        majority vote of K samples, one dot per K, logo at the largest K (thin line = high-reasoning pool)
      </span>
      <span
        v-if="showOracle"
        class="flex items-center gap-1"
      >
        <svg
          width="30"
          height="14"
          aria-hidden="true"
        >
          <line
            x1="1"
            x2="29"
            y1="7"
            y2="7"
            stroke="var(--viz-ink-2)"
            stroke-width="1.5"
            stroke-dasharray="5 4"
          />
        </svg>
        <ChartMarker shape="x" />
        oracle of K (any sample correct)
      </span>
      <span
        v-if="showRef"
        class="flex items-center gap-1"
      >
        <svg
          width="30"
          height="14"
          aria-hidden="true"
        >
          <line
            x1="1"
            x2="29"
            y1="7"
            y2="7"
            stroke="var(--viz-ink-2)"
            stroke-width="1.5"
            stroke-dasharray="6 4"
          />
        </svg>
        big model, one call (the bar)
      </span>
      <span
        v-if="anyOpen"
        class="flex items-center gap-1"
      >
        <svg
          width="16"
          height="14"
          aria-hidden="true"
        >
          <line
            x1="1"
            x2="15"
            y1="9"
            y2="9"
            stroke="var(--viz-ink-2)"
            stroke-width="1.5"
            stroke-dasharray="2.5 2"
          />
        </svg>
        dashed underline = open weights
      </span>
    </div>
  </div>
</template>
