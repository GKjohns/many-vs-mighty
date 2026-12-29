// Freeze data/tasks.json: 5 families x 3 chosen ladder levels x 4 instances, on seeds never used in calibration.
//   npx tsx bench/freeze.ts
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import type { Task } from '../shared/types'
import { FAMILIES, makeTask, GENERATORS } from './tasks/index'
import { CHOSEN, STRETCH_CHOSEN } from './levels'

if (process.argv.includes('--stretch')) {
  // level-4 stretch set -> data/stretch/tasks.json (never touches the core files)
  if (existsSync('data/stretch/calls.jsonl') && !process.argv.includes('--force')) {
    console.error('data/stretch/calls.jsonl exists')
    process.exit(1)
  }
  const st: Task[] = []
  const per = new Map<string, number>()
  for (const { family, ladder, n } of STRETCH_CHOSEN) {
    for (let i = 0; i < n; i++) {
      const k = (per.get(family) ?? 0) + 1
      per.set(family, k)
      st.push(makeTask(family, ladder, i, 'stretch', family + '-L4-' + String(k).padStart(2, '0'), 4))
    }
  }
  mkdirSync('data/stretch', { recursive: true })
  writeFileSync('data/stretch/tasks.json', JSON.stringify(st, null, 1))
  console.table(st.map(t => ({ id: t.id, ladder: t.meta?.ladder, answer: t.answer, chars: t.prompt.length })))
  process.exit(0)
}
if (existsSync('data/calls.jsonl') && !process.argv.includes('--force')) {
  console.error('data/calls.jsonl exists: refusing to change the task set under recorded calls (use --force)')
  process.exit(1)
}
const tasks: Task[] = []
for (const f of FAMILIES) {
  CHOSEN[f].forEach((ladder, li) => {
    for (let i = 0; i < 4; i++) {
      // salt 'main' keeps these seeds disjoint from the calibration instances (salt 'calib')
      const t = makeTask(f, ladder, i, 'main', `${f}-L${li + 1}-${String(i + 1).padStart(2, '0')}`, (li + 1) as 1 | 2 | 3)
      if (GENERATORS[f].normalize(t.answer) !== t.answer) throw new Error(`${t.id}: answer is not canonical`)
      tasks.push(t)
    }
  })
}
mkdirSync('data', { recursive: true })
writeFileSync('data/tasks.json', JSON.stringify(tasks, null, 1))
console.log(`wrote data/tasks.json: ${tasks.length} tasks`)
console.table(tasks.map(t => ({ id: t.id, ladder: t.meta?.ladder, answer: t.answer.slice(0, 40), chars: t.prompt.length })))
