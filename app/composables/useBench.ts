// One poller for the whole app. Status every 2 s while a runner is live (5 s otherwise);
// the heavier summaries are refetched only when that set's data version changes.
// There are two task sets, core and stretch. They are never pooled: every number belongs to one set.
import type { ModelDef, Status } from '~~/shared/types'
import type { Summary } from '~~/shared/aggregate'

export type TaskSet = 'core' | 'stretch'
export const TASK_SETS: TaskSet[] = ['core', 'stretch']
export const SET_LABEL: Record<TaskSet, string> = { core: 'Core', stretch: 'Stretch' }

export interface SetStatus {
  set: TaskSet
  exists: boolean
  status: Status | null
  synthesized: boolean
  live: boolean
  stale: boolean
  callsPerMin: number
  etaMs: number | null
  nCalls: number
  nRuns: number
  nTasks: number
  spendCallsUsd: number
  callErrors: number
  version: string
}
export interface StatusPayload extends SetStatus {
  now: number
  hasFindings: boolean
  models: ModelDef[]
  sets: Record<TaskSet, SetStatus>
}

/** The selected task set lives in the URL (?set=stretch), so it survives reloads and can be shared. */
export function useTaskSet() {
  const route = useRoute()
  const router = useRouter()
  return computed<TaskSet>({
    get: () => route.query.set === 'stretch' ? 'stretch' : 'core',
    set: v => router.replace({ query: { ...route.query, set: v === 'stretch' ? 'stretch' : undefined } })
  })
}

let timer: ReturnType<typeof setTimeout> | null = null
let users = 0

export function useBench() {
  const set = useTaskSet()
  const raw = useState<StatusPayload | null>('bench-status', () => null)
  const summaries = useState<Record<TaskSet, Summary | null>>('bench-summaries', () => ({ core: null, stretch: null }))
  const versions = useState<Record<TaskSet, string>>('bench-summary-versions', () => ({ core: '', stretch: '' }))
  const failed = useState<boolean>('bench-failed', () => false)
  const tick = useState<number>('bench-tick', () => 0)

  const sets = computed(() => raw.value?.sets ?? null)
  const statusData = computed<StatusPayload | null>(() => raw.value ? { ...raw.value, ...raw.value.sets[set.value] } : null)
  const models = computed<ModelDef[]>(() => raw.value?.models ?? [])
  const status = computed(() => statusData.value?.status ?? null)
  const live = computed(() => !!statusData.value?.live)
  const anyLive = computed(() => TASK_SETS.some(s => sets.value?.[s].live))
  const summary = computed(() => summaries.value[set.value])
  const hasData = computed(() => (summary.value?.nRuns ?? 0) > 0)
  /** False until the runner has written anything for the selected set (the stretch set may not exist yet). */
  const setExists = computed(() => statusData.value?.exists ?? true)

  async function refresh() {
    try {
      const s = await $fetch<StatusPayload>('/api/status')
      raw.value = s
      failed.value = false
      for (const k of TASK_SETS) {
        if (s.sets[k].version === versions.value[k] && summaries.value[k]) continue
        const r = await $fetch<{ summary: Summary, version: string }>('/api/summary', { query: { set: k } })
        summaries.value = { ...summaries.value, [k]: r.summary }
        versions.value = { ...versions.value, [k]: r.version }
      }
    } catch {
      failed.value = true
    }
    tick.value++
  }

  function loop() {
    timer = setTimeout(async () => {
      if (!document.hidden) await refresh()
      if (users > 0) loop()
    }, anyLive.value ? 2000 : 5000)
  }

  onMounted(() => {
    users++
    if (users === 1) {
      refresh()
      loop()
    }
  })
  onBeforeUnmount(() => {
    users--
    if (users === 0 && timer) {
      clearTimeout(timer)
      timer = null
    }
  })

  return { set, sets, statusData, status, summary, summaries, models, live, anyLive, hasData, setExists, failed, tick, refresh }
}
