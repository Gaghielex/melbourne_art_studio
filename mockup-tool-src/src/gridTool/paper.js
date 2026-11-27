// Paper sizes are stored in millimetres; the UI converts to the chosen unit.
export const PAPER_PRESETS = [
  { key: 'a5', label: 'A5', w: 148, h: 210 },
  { key: 'a4', label: 'A4', w: 210, h: 297 },
  { key: 'a3', label: 'A3', w: 297, h: 420 },
  { key: 'a2', label: 'A2', w: 420, h: 594 },
  { key: 'letter', label: 'Letter', w: 215.9, h: 279.4 },
  { key: '8x10', label: '8 × 10 in', w: 203.2, h: 254 },
  { key: '11x14', label: '11 × 14 in', w: 279.4, h: 355.6 },
  { key: '16x20', label: '16 × 20 in', w: 406.4, h: 508 },
  { key: 'custom', label: 'Custom', w: 0, h: 0 },
]

export const UNITS = [
  { key: 'cm', label: 'cm', mm: 10 },
  { key: 'mm', label: 'mm', mm: 1 },
  { key: 'in', label: 'in', mm: 25.4 },
]

const unitMm = (unit) => UNITS.find((u) => u.key === unit).mm

export const toMm = (value, unit) => value * unitMm(unit)
export const fromMm = (mm, unit) => mm / unitMm(unit)

// Trim to at most 2 decimals without trailing zeros: 7 -> "7", 9.9 -> "9.9".
export const fmt = (n) => String(Math.round(n * 100) / 100)

// Quick grid presets (columns x rows).
export const COUNT_PRESETS = [
  [2, 2],
  [3, 3],
  [4, 4],
  [5, 5],
  [6, 6],
  [8, 8],
  [10, 10],
  [12, 12],
]

// Square-cell sizes in cm, for the "cell size" mode.
export const CELL_PRESETS_CM = [1, 2, 2.5, 3, 5]
