// Board cells are row-major 0..27, enemy side first. Units may use familiar short names.
export interface Guide {
  id: number // article id
  name: string
  board: [number, string][] // cell, champion (prefer 2-3 Chinese chars)
  gear: [string, string][] // champion, short equipment list
  traits: string // compact main synergies
  when: string // conditions
  stages: [string, string, string] // early, mid, late
  tip: string // positioning, pivot or unlock
}
