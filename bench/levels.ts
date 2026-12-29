// Ladder levels chosen in calibration (see data/.calibration). Index 0..2 = task level 1..3.
import type { Family } from '../shared/types'

export const CHOSEN: Record<Family, [number, number, number]> = {
  logic: [2, 3, 5], // 4x4, 5x4, 6x5 houses x attributes, minimised clue sets
  induce: [2, 3, 5], // program depth
  trace: [3, 4, 6], // ~60, ~160, ~490 executed statements
  optimize: [2, 3, 5], // 11, 14, 21 items (21 adds a volume constraint)
  multihop: [4, 6, 8] // 9, 16, 32 hops over 190, 300, 500 facts
}

// Stretch set (task level 4): filled in after stretch calibration.
export const STRETCH_CHOSEN: { family: Family, ladder: number, n: number }[] = []
