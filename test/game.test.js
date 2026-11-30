import { test } from "node:test";
import assert from "node:assert/strict";
import {
  move, fromGrid, toGrid, canMove, spawnValue, newGame, emptyCells, isValidState,
} from "../www/game.js";

// Deterministic PRNG (mulberry32).
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// rng that always picks the last empty cell (bottom-right), keeping row 0 clean.
const fixed = () => 0.9999;

function row(values) {
  return [values, [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
}

test("[2,2,2,2] left → [4,4,_,_], score +8", () => {
  const res = move(fromGrid(row([2, 2, 2, 2])), "left", fixed);
  assert.deepEqual(toGrid(res.state)[0], [4, 4, 0, 0]);
  assert.equal(res.gained, 8);
  assert.equal(res.state.score, 8);
});

test("[2,2,4,_] left → [4,4,_,_] (no double merge into 8)", () => {
  const res = move(fromGrid(row([2, 2, 4, 0])), "left", fixed);
  assert.deepEqual(toGrid(res.state)[0], [4, 4, 0, 0]);
  assert.equal(res.gained, 4);
});

test("[4,4,8,8] right → [_,_,8,16], score +24", () => {
  const res = move(fromGrid(row([4, 4, 8, 8])), "right", fixed);
  assert.deepEqual(toGrid(res.state)[0].slice(2), [8, 16]);
  assert.equal(res.gained, 24);
});

test("[2,_,2,4] left → [4,4,_,_]", () => {
  const res = move(fromGrid(row([2, 0, 2, 4])), "left", fixed);
  assert.deepEqual(toGrid(res.state)[0], [4, 4, 0, 0]);
});

test("up and down move columns", () => {
  const s = fromGrid([[2, 0, 0, 0], [0, 0, 0, 0], [2, 0, 0, 0], [4, 0, 0, 0]]);
  const up = move(s, "up", fixed);
  assert.deepEqual(toGrid(up.state).map((r) => r[0]).slice(0, 2), [4, 4]);
  const down = move(s, "down", fixed);
  assert.deepEqual(toGrid(down.state).map((r) => r[0]).slice(2), [4, 4]);
});

test("score accumulates across moves", () => {
  let s = fromGrid(row([2, 2, 0, 0]), 100);
  const res = move(s, "left", fixed);
  assert.equal(res.state.score, 104);
});

test("no move → no spawn, same state, no points", () => {
  const s = fromGrid(row([2, 4, 8, 16]));
  const res = move(s, "left", fixed);
  assert.equal(res.moved, false);
  assert.equal(res.spawned, null);
  assert.equal(res.state, s);
  assert.equal(res.gained, 0);
});

test("valid move spawns exactly one tile in an empty cell", () => {
  const rng = seeded(7);
  for (let i = 0; i < 200; i++) {
    const s = fromGrid(row([2, 0, 0, 0]));
    const res = move(s, "right", rng);
    assert.equal(res.state.tiles.length, 2);
    const sp = res.spawned;
    assert.ok(sp);
    assert.ok([2, 4, 8].includes(sp.value));
    assert.ok(!(sp.r === 0 && sp.c === 3), "spawned on top of an existing tile");
  }
});

test("merging goes past 2048 (2048+2048 → 4096, and higher)", () => {
  let res = move(fromGrid(row([2048, 2048, 0, 0])), "left", fixed);
  assert.equal(toGrid(res.state)[0][0], 4096);
  assert.equal(res.gained, 4096);
  res = move(fromGrid(row([65536, 65536, 0, 0])), "left", fixed);
  assert.equal(toGrid(res.state)[0][0], 131072);
});

test("game over detection", () => {
  const stuck = fromGrid([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 2]]);
  assert.equal(canMove(stuck), false);
  const fullButMergeable = fromGrid([[2, 2, 4, 8], [4, 8, 16, 32], [8, 16, 32, 64], [16, 32, 64, 128]]);
  assert.equal(canMove(fullButMergeable), true);
  assert.equal(canMove(fromGrid(row([2, 0, 0, 0]))), true);
});

test("spawn distribution ≈ 80 / 15 / 5 % and never above 8", () => {
  const rng = seeded(2048);
  const counts = { 2: 0, 4: 0, 8: 0 };
  const N = 100000;
  for (let i = 0; i < N; i++) {
    const v = spawnValue(rng);
    assert.ok(v in counts, `unexpected spawn value ${v}`);
    counts[v]++;
  }
  assert.ok(Math.abs(counts[2] / N - 0.8) < 0.01, `2: ${counts[2] / N}`);
  assert.ok(Math.abs(counts[4] / N - 0.15) < 0.01, `4: ${counts[4] / N}`);
  assert.ok(Math.abs(counts[8] / N - 0.05) < 0.01, `8: ${counts[8] / N}`);
});

test("spawn positions are spread across empty cells", () => {
  const rng = seeded(11);
  const hits = new Map();
  for (let i = 0; i < 16000; i++) {
    const s = newGame(rng);
    for (const t of s.tiles) hits.set(t.r * 4 + t.c, (hits.get(t.r * 4 + t.c) || 0) + 1);
  }
  assert.equal(hits.size, 16);
  for (const n of hits.values()) assert.ok(n > 1600 && n < 2400, `cell count ${n}`);
});

test("new game starts with two tiles on distinct cells", () => {
  const s = newGame(seeded(3));
  assert.equal(s.tiles.length, 2);
  assert.equal(emptyCells(s.tiles).length, 14);
  assert.equal(s.score, 0);
});

test("animation info: slides cover every old tile, merges list sources", () => {
  const s = fromGrid(row([2, 2, 0, 4]));
  const res = move(s, "left", fixed);
  assert.equal(res.slides.length, 3);
  assert.equal(res.merges.length, 1);
  assert.deepEqual(res.merges[0].from, [1, 2]);
  assert.equal(res.merges[0].value, 4);
});

test("isValidState rejects garbage", () => {
  assert.equal(isValidState(null), false);
  assert.equal(isValidState({ tiles: [{ r: 0, c: 0, value: 3 }], score: 0 }), false);
  assert.equal(isValidState(newGame(seeded(1))), true);
});
