<script setup lang="ts">
// label · value · optional meter (fill carries severity, track is the muted surface)
defineProps<{ label: string, value: string, sub?: string, meter?: number | null, severity?: 'ok' | 'warn' | 'bad' }>()
</script>

<template>
  <div class="min-w-0 rounded-lg border border-default bg-default px-3.5 py-2.5">
    <div class="truncate text-xs text-muted">
      {{ label }}
    </div>
    <div class="mt-0.5 truncate text-xl font-semibold text-highlighted">
      {{ value }}
    </div>
    <div
      v-if="meter != null"
      class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-accented"
      role="meter"
      :aria-valuenow="Math.round(meter * 100)"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-label="label"
    >
      <div
        class="h-full rounded-full transition-[width] duration-500"
        :class="severity === 'bad' ? 'bg-error' : severity === 'warn' ? 'bg-warning' : 'bg-primary'"
        :style="{ width: `${Math.max(0, Math.min(1, meter)) * 100}%` }"
      />
    </div>
    <div
      v-if="sub"
      class="mt-1 truncate text-[11px] text-dimmed"
    >
      {{ sub }}
    </div>
  </div>
</template>
