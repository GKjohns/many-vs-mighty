import type { Family, Task } from '../../shared/types'
import { type Generator, extractAnswerLine, hashSeed } from './common'
import { logic } from './logic'
import { induce } from './induce'
import { trace } from './trace'
import { optimize } from './optimize'
import { multihop } from './multihop'

export const FAMILIES: Family[] = ['logic', 'induce', 'trace', 'optimize', 'multihop']
export const GENERATORS: Record<Family, Generator> = { logic, induce, trace, optimize, multihop }

/** Seeds: `salt` separates calibration instances from the frozen main set. */
export const seedFor = (family: Family, ladderLevel: number, idx: number, salt: string) => hashSeed(`${salt}:${family}:${ladderLevel}:${idx}`)

export function makeTask(family: Family, ladderLevel: number, idx: number, salt: string, id: string, level: 1 | 2 | 3 | 4): Task {
  const seed = seedFor(family, ladderLevel, idx, salt)
  const g = GENERATORS[family].generate(ladderLevel, seed)
  return { id, family, level, seed, prompt: g.prompt, answer: g.answer, meta: g.meta }
}

export function parseAnswer(family: Family, text: string): string | null {
  const raw = extractAnswerLine(text)
  return raw === null ? null : GENERATORS[family].normalize(raw)
}

export function scoreText(task: Pick<Task, 'family' | 'answer'>, text: string): { answer: string | null, correct: boolean } {
  const answer = parseAnswer(task.family, text)
  return { answer, correct: answer !== null && answer === task.answer }
}
