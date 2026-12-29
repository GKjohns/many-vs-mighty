// File-backed data layer. Everything tolerates missing files, half-written JSON and a truncated last JSONL line.
import { closeSync, openSync, readFileSync, readSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { H3Event } from 'h3'
import type { CallRow, ModelDef, RunRow, Status, Task } from '../../shared/types'
import { aggregate } from '../../shared/aggregate'
import type { Summary } from '../../shared/aggregate'
import { MODELS } from '../../bench/models'

export type CallLite = Omit<CallRow, 'text'> & { textLen: number }
interface CallIndexed extends CallLite { _off: number, _len: number }

/** Two task sets with identical file layouts: core in the data dir itself, stretch in data/stretch. Never pooled. */
export type DataSet = 'core' | 'stretch'
export const DATA_SETS: DataSet[] = ['core', 'stretch']

export function rootDataDir(): string {
  return useRuntimeConfig().dataDir as string
}
export function dataDir(set: DataSet = 'core'): string {
  return set === 'stretch' ? join(rootDataDir(), 'stretch') : rootDataDir()
}
export function setOf(event: H3Event): DataSet {
  return getQuery(event).set === 'stretch' ? 'stretch' : 'core'
}
/** A set exists once the runner has written any of its files. */
export function setExists(set: DataSet): boolean {
  return ['tasks.json', 'runs.jsonl', 'status.json', 'calls.jsonl'].some(f => !!statOrNull(join(dataDir(set), f)))
}

function statOrNull(path: string) {
  try {
    return statSync(path)
  } catch {
    return null
  }
}

// ---------- incremental JSONL ----------

interface Jsonl<T> {
  path: string
  ino: number
  offset: number // bytes consumed, always just past a newline
  rows: T[]
  mtimeMs: number
}

const jsonlCache = new Map<string, Jsonl<unknown>>()

function readJsonl<T>(path: string, map: (obj: Record<string, unknown>, off: number, len: number) => T | null): Jsonl<T> {
  let st = jsonlCache.get(path) as Jsonl<T> | undefined
  const s = statOrNull(path)
  if (!s) {
    st = { path, ino: 0, offset: 0, rows: [], mtimeMs: 0 }
    jsonlCache.set(path, st)
    return st
  }
  if (!st || st.ino !== s.ino || s.size < st.offset) {
    st = { path, ino: s.ino, offset: 0, rows: [], mtimeMs: 0 } // new or rewritten file: start over
    jsonlCache.set(path, st)
  }
  if (s.size === st.offset) {
    st.mtimeMs = s.mtimeMs
    return st
  }
  const want = s.size - st.offset
  const buf = Buffer.allocUnsafe(want)
  let got = 0
  const fd = openSync(path, 'r')
  try {
    while (got < want) {
      const n = readSync(fd, buf, got, want - got, st.offset + got)
      if (n <= 0) break
      got += n
    }
  } finally {
    closeSync(fd)
  }
  let start = 0
  while (start < got) {
    const nl = buf.indexOf(10, start)
    if (nl < 0 || nl >= got) break // partial last line: leave it for the next read
    if (nl > start) {
      try {
        const obj = JSON.parse(buf.toString('utf8', start, nl))
        const row = map(obj, st.offset + start, nl - start)
        if (row) st.rows.push(row)
      } catch {
        // a corrupt complete line is skipped
      }
    }
    start = nl + 1
  }
  st.offset += start
  st.mtimeMs = s.mtimeMs
  return st
}

export function getCalls(set: DataSet = 'core'): CallIndexed[] {
  return readJsonl<CallIndexed>(join(dataDir(set), 'calls.jsonl'), (o, off, len) => {
    const text = typeof o.text === 'string' ? o.text : ''
    delete o.text
    return { ...(o as unknown as CallLite), textLen: text.length, _off: off, _len: len }
  }).rows
}

const runsDedupBySet = new Map<DataSet, { src: RunRow[], n: number, rows: RunRow[] }>()

/** Runs, de-duplicated by id (last write wins) so a resumed runner cannot double count. */
export function getRuns(set: DataSet = 'core'): RunRow[] {
  const st = readJsonl<RunRow>(join(dataDir(set), 'runs.jsonl'), o => o as unknown as RunRow)
  let runsDedup = runsDedupBySet.get(set)
  if (runsDedup && runsDedup.src === st.rows && runsDedup.n === st.rows.length) return runsDedup.rows
  const byId = new Map<string, RunRow>()
  for (const r of st.rows) byId.set(r.id, r)
  runsDedup = { src: st.rows, n: st.rows.length, rows: [...byId.values()] }
  runsDedupBySet.set(set, runsDedup)
  return runsDedup.rows
}

// ---------- whole-file JSON / text ----------

const fileCache = new Map<string, { mtimeMs: number, size: number, value: unknown }>()

function readCached<T>(dir: string, name: string, parse: (raw: string) => T): T | null {
  const path = join(dir, name)
  const s = statOrNull(path)
  if (!s) {
    fileCache.delete(path)
    return null
  }
  const hit = fileCache.get(path)
  if (hit && hit.mtimeMs === s.mtimeMs && hit.size === s.size) return hit.value as T
  try {
    const value = parse(readFileSync(path, 'utf8'))
    fileCache.set(path, { mtimeMs: s.mtimeMs, size: s.size, value })
    return value
  } catch {
    return (hit?.value as T) ?? null // mid-rewrite: keep the last good parse
  }
}

export function getTasks(set: DataSet = 'core'): Task[] {
  const t = readCached<Task[]>(dataDir(set), 'tasks.json', raw => JSON.parse(raw))
  return Array.isArray(t) ? t : []
}

export function getStatus(set: DataSet = 'core'): Status | null {
  return readCached<Status>(dataDir(set), 'status.json', raw => JSON.parse(raw))
}

export function getFindings(): string | null {
  return readCached<string>(rootDataDir(), 'findings.md', raw => raw)
}

// ---------- models ----------

const FALLBACK_TIER: Record<string, ModelDef['tier']> = {}

function deriveModel(id: string): ModelDef {
  const [vendor, name = id] = id.split('/')
  const label = name.replace(/^(claude|gpt|gemini)-/, '').split('-').map(w => /^\d/.test(w) ? w : w[0]!.toUpperCase() + w.slice(1)).join(' ')
  return { id, label, vendor: (['anthropic', 'openai', 'google'].includes(vendor!) ? vendor : 'openai') as ModelDef['vendor'], tier: FALLBACK_TIER[id] ?? 'small', inPerM: 0, outPerM: 0 }
}

/** MODELS from bench/models.ts plus any id seen in the data that the table does not list. */
export function getModels(): ModelDef[] {
  // An optional models.json next to the data wins (used by the synthetic fixture); normally absent.
  const local = readCached<ModelDef[]>(rootDataDir(), 'models.json', raw => JSON.parse(raw))
  const out = Array.isArray(local) && local.length ? [...local] : [...MODELS]
  const seen = new Set(out.map(m => m.id))
  for (const set of DATA_SETS) {
    for (const r of getRuns(set)) {
      if (seen.has(r.model)) continue
      seen.add(r.model)
      FALLBACK_TIER[r.model] = r.tier
      out.push(deriveModel(r.model))
    }
    for (const c of getStatus(set)?.cells ?? []) {
      if (seen.has(c.model)) continue
      seen.add(c.model)
      out.push(deriveModel(c.model))
    }
  }
  return out
}

// ---------- version + summary cache ----------

export function dataVersion(set: DataSet = 'core'): string {
  const runs = statOrNull(join(dataDir(set), 'runs.jsonl'))
  const tasks = statOrNull(join(dataDir(set), 'tasks.json'))
  return `${runs?.ino ?? 0}:${runs?.size ?? 0}:${tasks?.mtimeMs ?? 0}:${tasks?.size ?? 0}`
}

const summaryCaches = new Map<DataSet, { version: string, at: number, value: Summary }>()
const SUMMARY_MIN_INTERVAL_MS = 2500

export function getSummary(set: DataSet = 'core'): { summary: Summary, version: string } {
  const version = dataVersion(set)
  const now = Date.now()
  const summaryCache = summaryCaches.get(set)
  // Recompute when the data changed, but not more often than every 2.5 s while rows stream in.
  if (summaryCache && (summaryCache.version === version || now - summaryCache.at < SUMMARY_MIN_INTERVAL_MS)) {
    return { summary: summaryCache.value, version: summaryCache.version }
  }
  const value = aggregate(getTasks(set), getRuns(set))
  summaryCaches.set(set, { version, at: now, value })
  return { summary: value, version }
}

// ---------- call text on demand ----------

export function readCallsWithText(rows: CallIndexed[], set: DataSet = 'core'): CallRow[] {
  if (!rows.length) return []
  const out: CallRow[] = []
  let fd: number
  try {
    fd = openSync(join(dataDir(set), 'calls.jsonl'), 'r')
  } catch {
    return []
  }
  try {
    for (const r of rows) {
      const buf = Buffer.allocUnsafe(r._len)
      readSync(fd, buf, 0, r._len, r._off)
      try {
        out.push(JSON.parse(buf.toString('utf8')) as CallRow)
      } catch {
        // file was rewritten under us; skip
      }
    }
  } finally {
    closeSync(fd)
  }
  return out
}

export function lite(c: CallIndexed): CallLite {
  const { _off, _len, ...rest } = c
  void _off
  void _len
  return rest
}
