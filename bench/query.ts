// SQL over the bench data: npx tsx bench/query.ts "<sql>" [--cal]
// Tables: calls, runs, tasks (tasks.meta is JSON text; ladder is pulled out as a column). --cal reads data/.calibration,
// --gen reads data/gen (with --cal: data/gen/.calibration).
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { MODEL_BY_ID } from './models'

const args = process.argv.slice(2)
const base = args.includes('--gen') ? 'data/gen' : 'data'
const dir = args.includes('--cal') ? base + '/.calibration' : base
const sql = args.find(a => !a.startsWith('--'))
if (!sql) {
  console.log('usage: npx tsx bench/query.ts "<sql>" [--cal]\ntables: calls, runs, tasks, models')
  process.exit(1)
}

const jsonl = (f: string) => existsSync(f)
  ? readFileSync(f, 'utf8').split('\n').filter(l => l.trim()).flatMap((l) => {
      try {
        return [JSON.parse(l)]
      } catch {
        return []
      }
    })
  : []
const db = new DatabaseSync(':memory:')

function load(table: string, rows: Record<string, unknown>[], cols: string[]) {
  db.exec(`create table ${table} (${cols.join(', ')})`)
  const names = cols.map(c => c.split(' ')[0]!)
  const ins = db.prepare(`insert into ${table} values (${names.map(() => '?').join(',')})`)
  db.exec('begin')
  for (const r of rows) {
    ins.run(...names.map((n) => {
      const v = r[n]
      return v === undefined || v === null ? null : typeof v === 'boolean' ? Number(v) : typeof v === 'object' ? JSON.stringify(v) : v as string | number
    }))
  }
  db.exec('commit')
}

const tf = args.includes('--gen') ? 'data/tasks.json' : join(dir, 'tasks.json') // the gen set runs on the core tasks
const tasks = existsSync(tf) ? JSON.parse(readFileSync(tf, 'utf8')) : []
load('tasks', tasks.map((t: Record<string, unknown>) => ({ ...t, ladder: (t.meta as Record<string, unknown> | undefined)?.ladder })), ['id text primary key', 'family text', 'level int', 'ladder int', 'seed int', 'prompt text', 'answer text', 'meta text'])
load('calls', jsonl(join(dir, 'calls.jsonl')), ['key text', 'ts int', 'taskId text', 'model text', 'harness text', 'trial int', 'step text', 'role text', 'reasoning text', 'inputTokens int', 'outputTokens int', 'reasoningTokens int', 'costUsd real', 'latencyMs int', 'ok int', 'error text', 'answer text', 'correct int', 'text text'])
load('runs', jsonl(join(dir, 'runs.jsonl')), ['id text', 'config text', 'ts int', 'taskId text', 'family text', 'level int', 'model text', 'tier text', 'harness text', 'trial int', 'answer text', 'correct int', 'nCalls int', 'inputTokens int', 'outputTokens int', 'costUsd real', 'wallMs int', 'sumLatencyMs int', 'callKeys text'])
load('models', Object.values(MODEL_BY_ID) as unknown as Record<string, unknown>[], ['id text primary key', 'label text', 'vendor text', 'tier text', 'open int', 'kind text', 'inPerM real', 'outPerM real'])

const rows = db.prepare(sql).all() as Record<string, unknown>[]
if (!rows.length) console.log('(no rows)')
else console.table(rows.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'number' && !Number.isInteger(v) ? Number(v.toPrecision(4)) : typeof v === 'string' && v.length > 80 ? v.slice(0, 77) + '...' : v]))))
