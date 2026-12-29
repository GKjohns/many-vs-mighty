export default defineEventHandler((event) => {
  const set = setOf(event)
  const { summary, version } = getSummary(set)
  // five significant digits is plenty for a chart and roughly halves the payload
  setResponseHeader(event, 'content-type', 'application/json')
  return JSON.stringify({ set, summary, version, models: getModels() }, (_k, v) => typeof v === 'number' && !Number.isInteger(v) ? Number(v.toPrecision(5)) : v)
})
