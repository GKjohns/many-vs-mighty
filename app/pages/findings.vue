<script setup lang="ts">
useHead({ title: 'Findings' })
const { statusData, status, tick } = useBench()

const markdown = ref<string | null>(null)
const loaded = ref(false)
async function load() {
  try {
    markdown.value = (await $fetch<{ markdown: string | null }>('/api/findings')).markdown
  } catch { /* keep what we have */ }
  loaded.value = true
}
onMounted(load)
// findings.md appears after the run: pick it up without a reload
watch(() => statusData.value?.hasFindings, load)
watch(tick, () => {
  if (statusData.value?.hasFindings && tick.value % 6 === 0) load()
})

const questions = [
  { q: 'Does more beat mighty?', how: 'Is there any small or mid configuration at or above a frontier model\'s one-call accuracy, with intervals that support it? Overall and per family.', where: 'Live headline chart; Results 1 and 5' },
  { q: 'Where is the break-even?', how: 'For each frontier model: the cheapest matching configuration, and its cost and wall-clock as a multiple of the single big call.', where: 'Results 5' },
  { q: 'Which harness shape pays?', how: 'At roughly equal spend, does voting, refining, verifying, aggregating or judging buy the most accuracy, and does the answer change with the model?', where: 'Results 3' },
  { q: 'Is the problem sampling or selecting?', how: 'The gap between oracle-of-K and vote-of-K: how often the right answer was produced and then not chosen. Which selector (vote, LLM judge, decision model) closes it?', where: 'Results 2 and 4' },
  { q: 'Verify-easy vs verify-hard families', how: 'Do logic and induce (cheap to check) gain more from extra calls than trace and optimize (checking is redoing)? The NP-style hypothesis behind the task mix.', where: 'Results 1 and 7' },
  { q: 'What do open weights change?', how: 'Do open-weights models at hosted prices move the break-even, and how do they compare with closed models in the same price tier?', where: 'Weights filter on Live and Results' },
  { q: 'What does speed cost?', how: 'Parallel harnesses hold latency near one call; sequential ones do not. Which configurations beat the frontier call on both dollars and seconds?', where: 'Results 6' }
]
</script>

<template>
  <UContainer class="py-5">
    <div
      v-if="markdown"
      class="mx-auto max-w-5xl rounded-lg border border-default bg-default p-6"
    >
      <MdView :source="markdown" />
    </div>
    <div
      v-else-if="loaded"
      class="mx-auto flex max-w-4xl flex-col gap-4"
    >
      <div>
        <h1 class="text-xl font-semibold text-highlighted">
          Findings
        </h1>
        <p class="mt-0.5 text-sm text-muted">
          The written analysis lands here as <code class="font-mono text-xs">data/findings.md</code> once the run is finished
          <template v-if="status">
            (runner is currently <span class="font-medium text-toned">{{ status.phase }}</span>)
          </template>.
          Until then, these are the questions it will answer and where the evidence for each already accumulates.
        </p>
      </div>
      <ol class="flex flex-col gap-2.5">
        <li
          v-for="(x, i) in questions"
          :key="x.q"
          class="rounded-lg border border-dashed border-default bg-default p-4"
        >
          <div class="flex items-baseline gap-2">
            <span class="text-xs text-dimmed tabular-nums">{{ i + 1 }}</span>
            <h2 class="text-sm font-semibold text-highlighted">
              {{ x.q }}
            </h2>
          </div>
          <p class="mt-1 pl-4 text-sm text-muted">
            {{ x.how }}
          </p>
          <p class="mt-1 pl-4 text-xs text-dimmed">
            Evidence: {{ x.where }}
          </p>
        </li>
      </ol>
      <div>
        <UButton
          to="/frontier"
          color="neutral"
          variant="subtle"
          trailing-icon="i-lucide-arrow-right"
          label="See the results so far"
        />
      </div>
    </div>
  </UContainer>
</template>
