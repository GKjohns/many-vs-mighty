<script setup lang="ts">
import type { Status } from '~~/shared/types'

const props = defineProps<{ phase: Status['phase'] | null, stale?: boolean, failed?: boolean, pulse?: boolean }>()

// status colour always ships with an icon and a label
const META: Record<string, { label: string, color: 'success' | 'warning' | 'error' | 'neutral' | 'info', icon: string }> = {
  'idle': { label: 'Idle', color: 'neutral', icon: 'i-lucide-pause' },
  'calibrating': { label: 'Calibrating', color: 'info', icon: 'i-lucide-sliders-horizontal' },
  'running': { label: 'Running', color: 'success', icon: 'i-lucide-play' },
  'paused': { label: 'Paused', color: 'warning', icon: 'i-lucide-pause' },
  'done': { label: 'Done', color: 'neutral', icon: 'i-lucide-check' },
  'stopped-budget': { label: 'Stopped at budget cap', color: 'warning', icon: 'i-lucide-wallet' },
  'error': { label: 'Error', color: 'error', icon: 'i-lucide-triangle-alert' }
}
const meta = computed(() => {
  if (props.failed) return { label: 'Site API unreachable', color: 'error' as const, icon: 'i-lucide-unplug' }
  if (!props.phase) return { label: 'Waiting for the runner', color: 'neutral' as const, icon: 'i-lucide-hourglass' }
  if (props.stale) return { label: `${META[props.phase]?.label ?? props.phase} (runner silent)`, color: 'warning' as const, icon: 'i-lucide-triangle-alert' }
  return META[props.phase] ?? { label: props.phase, color: 'neutral' as const, icon: 'i-lucide-circle' }
})
</script>

<template>
  <UBadge
    :color="meta.color"
    variant="subtle"
    :icon="meta.icon"
    :label="meta.label"
    :class="pulse && !stale && !failed ? 'animate-pulse' : ''"
  />
</template>
