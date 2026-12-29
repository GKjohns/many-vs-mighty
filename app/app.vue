<script setup lang="ts">
useHead({
  meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }],
  link: [{ rel: 'icon', href: '/favicon.ico' }],
  htmlAttrs: { lang: 'en' },
  titleTemplate: t => t ? `${t} · Many vs Mighty` : 'Many vs Mighty'
})
useSeoMeta({ description: 'Does a harness of many cheap-model calls match one call from a frontier model, for less money?' })

const { set, sets, status, statusData, live, failed } = useBench()

// nav keeps the selected task set in the URL
const links = computed(() => [
  { label: 'Live', to: '/', icon: 'i-lucide-activity' },
  { label: 'Results', to: '/frontier', icon: 'i-lucide-chart-scatter' },
  { label: 'Findings', to: '/findings', icon: 'i-lucide-file-text' },
  { label: 'Explorer', to: '/tasks', icon: 'i-lucide-list-tree' },
  { label: 'Method', to: '/method', icon: 'i-lucide-flask-conical' }
].map(l => ({ ...l, to: { path: l.to, query: set.value === 'stretch' ? { set: 'stretch' } : {} } })))
// The Core/Stretch toggle only appears once the stretch set has data (or the URL already points at it).
const showSets = computed(() => !!sets.value?.stretch.exists || set.value === 'stretch')
const setItems = computed(() => TASK_SETS.map(s => ({ value: s, label: `${SET_LABEL[s]}${sets.value?.[s].live ? ' ●' : ''}` })))
</script>

<template>
  <UApp>
    <div class="flex min-h-screen flex-col bg-muted/40">
      <UHeader :toggle="{ class: 'lg:hidden' }">
        <template #left>
          <NuxtLink
            to="/"
            class="flex items-center gap-2 rounded-md p-1 -ms-1"
          >
            <AppLogo class="size-5 shrink-0" />
            <span class="text-sm font-semibold whitespace-nowrap text-highlighted">Many vs Mighty</span>
          </NuxtLink>
        </template>

        <UNavigationMenu
          :items="links"
          variant="link"
        />

        <template #right>
          <SegToggle
            v-if="showSets"
            v-model="set"
            label="Task set"
            :items="setItems"
            title="Core: 60 tasks, levels 1 to 3. Stretch: harder level-4 tasks. The two are never pooled."
          />
          <PhaseBadge
            :phase="status?.phase ?? null"
            :stale="!!statusData?.stale"
            :failed="failed"
            :pulse="live"
          />
          <UColorModeButton />
        </template>

        <template #body>
          <UNavigationMenu
            :items="links"
            orientation="vertical"
            class="-mx-2.5"
          />
        </template>
      </UHeader>

      <UMain class="flex-1">
        <NuxtPage />
      </UMain>

      <footer class="border-t border-default py-3">
        <UContainer>
          <p class="text-xs text-dimmed">
            Accuracy is the mean over tasks (each task weighs the same); intervals are 95% bootstrap over tasks.
            Costs are per task-run at hosted gateway prices.
          </p>
        </UContainer>
      </footer>
    </div>
  </UApp>
</template>
