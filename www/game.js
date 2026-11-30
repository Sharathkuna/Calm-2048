// Pure game logic for Calm 2048. No DOM access, so it runs in the browser and in Node tests.

export const SIZE = 4;

// Spawn distribution: 2 → 80 %, 4 → 15 %, 8 → 5 %. A spawn never exceeds 8.
// The original 2048 uses 2 → 90 %, 4 → 10 % (no 8s). This keeps a rare 8 for variety
// while staying close to the classic pace (average spawn 2.6 vs 2.2 in the original).
export const SPAWN_TABLE = [
  [2, 0.8],
  [4, 0.15],
  [8, 0.05],
];

export function spawnValue(rng = Math.random) {
  const x = rng();
  let acc = 0;
  for (const [value, p] of SPAWN_TABLE) {
    acc += p;
    if (x < acc) return value;
  }
  return SPAWN_TABLE[SPAWN_TABLE.length - 1][0];
}

export function emptyCells(tiles) {
  const taken = new Set(tiles.map((t) => t.r * SIZE + t.c));
  const cells = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (!taken.has(r * SIZE + c)) cells.push({ r, c });
    }
  }
  return cells;
}

// Adds one tile at a uniformly random empty cell. Mutates state; returns the tile (or null if full).
export function spawn(state, rng = Math.random) {
  const cells = emptyCells(state.tiles);
  if (cells.length === 0) return null;
  const cell = cells[Math.floor(rng() * cells.length)];
  const tile = { id: state.nextId++, value: spawnValue(rng), r: cell.r, c: cell.c };
  state.tiles.push(tile);
  return tile;
}

export function newGame(rng = Math.random) {
  const state = { tiles: [], score: 0, nextId: 1, reached2048: false };
  spawn(state, rng);
  spawn(state, rng);
  return state;
}

// Cells of line `i`, ordered from the wall the tiles move toward.
function lineCells(dir, i) {
  const idx = [0, 1, 2, 3];
  switch (dir) {
    case "left":
      return idx.map((k) => ({ r: i, c: k }));
    case "right":
      return idx.map((k) => ({ r: i, c: SIZE - 1 - k }));
    case "up":
      return idx.map((k) => ({ r: k, c: i }));
    case "down":
      return idx.map((k) => ({ r: SIZE - 1 - k, c: i }));
    default:
      throw new Error(`Unknown direction: ${dir}`);
  }
}

/**
 * Applies a move. Returns a new state (the input is not mutated) plus animation info:
 *  - moved:   whether anything changed
 *  - gained:  points from this move (sum of every newly merged tile's value)
 *  - slides:  [{id, r, c}] destination of every pre-move tile
 *  - merges:  [{id, value, r, c, from: [idA, idB]}] tiles created by merging
 *  - spawned: the tile added after the move, or null
 */
export function move(state, dir, rng = Math.random) {
  const grid = new Map(state.tiles.map((t) => [t.r * SIZE + t.c, t]));
  const next = { ...state, tiles: [] };
  const slides = [];
  const merges = [];
  let gained = 0;
  let moved = false;

  for (let i = 0; i < SIZE; i++) {
    const cells = lineCells(dir, i);
    const line = cells.map(({ r, c }) => grid.get(r * SIZE + c)).filter(Boolean);
    // Each slot: {tile, mergeable}
    const out = [];
    for (const tile of line) {
      const last = out[out.length - 1];
      if (last && last.mergeable && last.tile.value === tile.value) {
        const pos = cells[out.length - 1];
        const merged = {
          id: next.nextId++,
          value: tile.value * 2,
          r: pos.r,
          c: pos.c,
        };
        merges.push({ ...merged, from: [last.tile.id, tile.id] });
        slides.push({ id: tile.id, r: pos.r, c: pos.c });
        gained += merged.value;
        moved = true;
        last.tile = merged;
        last.mergeable = false; // a tile merges at most once per move
      } else {
        const pos = cells[out.length];
        if (pos.r !== tile.r || pos.c !== tile.c) moved = true;
        slides.push({ id: tile.id, r: pos.r, c: pos.c });
        out.push({ tile: { ...tile, r: pos.r, c: pos.c }, mergeable: true });
      }
    }
    for (const slot of out) next.tiles.push(slot.tile);
  }

  if (!moved) {
    return { state, moved: false, gained: 0, slides: [], merges: [], spawned: null };
  }

  next.score = state.score + gained;
  const spawned = spawn(next, rng);
  return { state: next, moved: true, gained, slides, merges, spawned };
}

export function maxTile(state) {
  return state.tiles.reduce((m, t) => Math.max(m, t.value), 0);
}

export function canMove(state) {
  if (state.tiles.length < SIZE * SIZE) return true;
  const grid = new Map(state.tiles.map((t) => [t.r * SIZE + t.c, t.value]));
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const v = grid.get(r * SIZE + c);
      if (c + 1 < SIZE && grid.get(r * SIZE + c + 1) === v) return true;
      if (r + 1 < SIZE && grid.get((r + 1) * SIZE + c) === v) return true;
    }
  }
  return false;
}

// Builds a state from a 4x4 array of values (0 = empty). Handy for tests and debugging.
export function fromGrid(rows, score = 0) {
  const state = { tiles: [], score, nextId: 1, reached2048: false };
  rows.forEach((row, r) =>
    row.forEach((value, c) => {
      if (value) state.tiles.push({ id: state.nextId++, value, r, c });
    })
  );
  return state;
}

export function toGrid(state) {
  const rows = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  for (const t of state.tiles) rows[t.r][t.c] = t.value;
  return rows;
}

// Basic shape check for a state loaded from storage.
export function isValidState(s) {
  if (!s || !Array.isArray(s.tiles) || typeof s.score !== "number") return false;
  const seen = new Set();
  for (const t of s.tiles) {
    if (!Number.isInteger(t.r) || !Number.isInteger(t.c)) return false;
    if (t.r < 0 || t.r >= SIZE || t.c < 0 || t.c >= SIZE) return false;
    if (!(t.value >= 2) || (t.value & (t.value - 1)) !== 0) return false;
    const k = t.r * SIZE + t.c;
    if (seen.has(k)) return false;
    seen.add(k);
  }
  return true;
}
