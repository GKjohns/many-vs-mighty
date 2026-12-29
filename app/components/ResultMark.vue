<script setup lang="ts">
// correct / wrong / not an answering call / failed call: icon + word, never colour alone
defineProps<{ ok?: boolean, correct: boolean | null, error?: string }>()
</script>

<template>
  <span
    v-if="ok === false"
    class="inline-flex items-center gap-1 text-error"
    :title="error"
  >
    <UIcon
      name="i-lucide-triangle-alert"
      class="size-3.5"
    /> failed
  </span>
  <span
    v-else-if="correct === true"
    class="inline-flex items-center gap-1 text-success"
  >
    <UIcon
      name="i-lucide-check"
      class="size-3.5"
    /> correct
  </span>
  <span
    v-else-if="correct === false"
    class="inline-flex items-center gap-1 text-error"
  >
    <UIcon
      name="i-lucide-x"
      class="size-3.5"
    /> wrong
  </span>
  <span
    v-else
    class="text-dimmed"
  >n/a</span>
</template>
