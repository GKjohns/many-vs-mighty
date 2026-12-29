export default defineEventHandler((event) => {
  const id = decodeURIComponent(getRouterParam(event, 'id') || '')
  // look in the requested set first, then the other, so a task link works without carrying ?set=
  const first = setOf(event)
  for (const set of [first, ...DATA_SETS.filter(s => s !== first)]) {
    const task = getTasks(set).find(t => t.id === id)
    if (!task) continue
    const runs = getRuns(set).filter(r => r.taskId === id)
    const calls = readCallsWithText(getCalls(set).filter(c => c.taskId === id), set)
    return { set, task, runs, calls, models: getModels() }
  }
  throw createError({ statusCode: 404, statusMessage: `No task ${id}` })
})
