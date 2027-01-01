import { randomStream } from './math'

export const cols = 9,
  rows = 13
type Piece = { cells: number[][]; w: number; h: number }
function piece(cells: number[][]): Piece {
  return {
    cells,
    w: 1 + Math.max(...cells.map(([x]) => x)),
    h: 1 + Math.max(...cells.map(([, y]) => y)),
  }
}
// Mix small gap fillers with larger clusters. Precompute all orientations once.
const shapes = ['111', '11/10', '11/11', '111/010', '110/011', '100/111', '010/111/010', '101/111'].map(
  (pattern) => {
    const turns = [
      piece(pattern.split('/').flatMap((r, y) => [...r].flatMap((v, x) => (v === '1' ? [[x, y]] : [])))),
    ]
    while (turns.length < 4) {
      const p = turns[turns.length - 1]
      turns.push(piece(p.cells.map(([x, y]) => [p.h - 1 - y, x])))
    }
    return turns
  },
)
export function crystals(seed: number) {
  const rand = randomStream(seed * 137 + 73),
    bag: number[] = []
  function draw() {
    if (!bag.length) for (let i = 0; i < shapes.length; i++) bag.push(i)
    return bag.splice(Math.floor(rand() * bag.length), 1)[0]
  }
  const board = new Uint8Array(cols * rows)
  const state = {
    board,
    x: 0,
    y: 0,
    turn: 0,
    kind: 0,
    next: draw(),
    piece: shapes[0][0],
    preview: shapes[0][0],
    landing: 0,
    lines: 0,
    locks: 0,
    cleared: [] as number[],
    over: false,
  }
  let delay = 0,
    fall = 0
  function fits(x: number, y: number, p = state.piece) {
    if (x < 0 || y < 0 || x + p.w > cols || y + p.h > rows) return false
    for (const [dx, dy] of p.cells) if (board[(y + dy) * cols + x + dx]) return false
    return true
  }
  function shadow() {
    state.landing = state.y
    while (fits(state.x, state.landing + 1)) state.landing++
  }
  function spawn() {
    state.kind = state.next
    state.next = draw()
    state.preview = shapes[state.next][0]
    state.piece = shapes[state.kind][0]
    state.x = Math.floor((cols - state.piece.w) / 2)
    state.y = state.turn = delay = fall = 0
    state.over = !fits(state.x, 0)
    shadow()
  }
  function lock() {
    for (const [dx, dy] of state.piece.cells)
      board[(state.y + dy) * cols + state.x + dx] = state.kind + 1
    state.locks++
    state.cleared.length = 0
    for (let row = state.y; row < state.y + state.piece.h; row++) {
      const at = row * cols
      if (board.subarray(at, at + cols).includes(0)) continue
      state.cleared.push(row)
      board.copyWithin(cols, 0, at)
      board.fill(0, 0, cols)
      state.lines++
    }
    spawn()
  }
  function step(key: number, dir: number) {
    if (dir && fits(state.x + dir, state.y)) {
      state.x += dir
      shadow()
    }
    if (key === 3) {
      const turn = (state.turn + 1) % 4,
        p = shapes[state.kind][turn]
      const y = Math.min(state.y, rows - p.h)
      for (const shift of [0, -1, 1, -2, 2]) {
        if (!fits(state.x + shift, y, p)) continue
        state.turn = turn
        state.piece = p
        state.x += shift
        state.y = y
        shadow()
        break
      }
    }
    if (key === 4) {
      state.y = state.landing
      lock()
      return
    }
    if (state.y === state.landing) {
      if (++delay >= 9) lock()
    } else {
      delay = 0
      if (++fall >= 9) {
        fall = 0
        state.y++
      }
    }
  }
  spawn()
  return { state, step }
}
