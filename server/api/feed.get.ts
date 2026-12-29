export default defineEventHandler((event) => {
  const limit = Math.min(500, Math.max(1, Number(getQuery(event).limit) || 40))
  const calls = getCalls(setOf(event))
  return calls.slice(-limit).reverse().map(lite)
})
