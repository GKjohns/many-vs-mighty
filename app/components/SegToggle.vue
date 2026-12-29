<script setup lang="ts" generic="T extends string | number | boolean">
defineProps<{ label: string, items: { value: T, label: string }[] }>()
const model = defineModel<T>({ required: true })
</script>

<template>
  <div class="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
    <span class="text-xs text-muted">{{ label }}</span>
    <div
      class="flex rounded-md border border-default bg-default p-0.5"
      role="group"
      :aria-label="label"
    >
      <button
        v-for="it in items"
        :key="String(it.value)"
        type="button"
        class="rounded-sm px-2 py-0.5 text-xs transition-colors"
        :class="model === it.value ? 'bg-inverted font-medium text-inverted' : 'text-muted hover:bg-elevated hover:text-highlighted'"
        :aria-pressed="model === it.value"
        @click="model = it.value"
      >
        {{ it.label }}
      </button>
    </div>
  </div>
</template>
