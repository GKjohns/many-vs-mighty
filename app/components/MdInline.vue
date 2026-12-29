<script setup lang="ts">
defineProps<{ inl: { t: 'text' | 'bold' | 'em' | 'code' | 'link', v: string, href?: string }[] }>()
</script>

<template>
  <template
    v-for="(x, i) in inl"
    :key="i"
  >
    <strong
      v-if="x.t === 'bold'"
      class="font-semibold text-highlighted"
    >{{ x.v }}</strong>
    <em v-else-if="x.t === 'em'">{{ x.v }}</em>
    <code
      v-else-if="x.t === 'code'"
      class="rounded-sm bg-elevated px-1 py-0.5 font-mono text-[0.85em]"
    >{{ x.v }}</code>
    <a
      v-else-if="x.t === 'link'"
      :href="x.href"
      class="text-primary underline underline-offset-2"
      :target="x.href?.startsWith('/') ? undefined : '_blank'"
      rel="noopener"
    >{{ x.v }}</a>
    <template v-else>
      {{ x.v }}
    </template>
  </template>
</template>
