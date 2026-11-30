import { newGame, move, canMove, maxTile, isValidState, toGrid } from "./game.js";
import { initTheme, applyTheme, getThemeChoice } from "./theme.js";
import { shareHighlights, formatDuration } from "./share.js";

initTheme();

const SLIDE_MS = 120;
const SWIPE_PX = 24;
const KEY_STATE = "calm2048.state";
const KEY_BEST = "calm2048.best";
const KEY_NAME = "calm2048.name";
const KEY_LAST = "calm2048.last";

const $ = (id) => document.getElementById(id);
const homeScreen = $("home");
const gameScreen = $("game");
const nameInput = $("name-input");
const tilesLayer = $("tiles");
const scoreEl = $("score");
const bestEl = $("best");
const scoreCard = $("score-card");
const overlay = $("overlay");
const toast = $("toast");

// ---------- storage (never fatal) ----------
function load(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
}
function clear(key) {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
}

// A saved game counts as "in progress" only if it is valid and still playable.
function loadSavedGame() {
  const s = load(KEY_STATE);
  if (!isValidState(s) || !canMove(s)) return null;
  s.nextId = Math.max(s.nextId || 1, ...s.tiles.map((t) => t.id + 1));
  return s;
}

let state = null;
let best = Number(load(KEY_BEST)) || 0;
let bestAtStart = best;
let screen = "home";
let lastSummary = null;

const els = new Map(); // tile id -> element
let pending = null;    // {timer, finish} for the post-slide step

// ---------- profile ----------
function playerName() {
  return (load(KEY_NAME) || "").trim() || "Player";
}
nameInput.value = (load(KEY_NAME) || "").trim();
nameInput.addEventListener("input", () => save(KEY_NAME, nameInput.value.trim()));
nameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") { nameInput.blur(); $("start").click(); }
});

// ---------- appearance ----------
const themeButtons = document.querySelectorAll("[data-theme-choice]");
function markTheme(choice) {
  themeButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.themeChoice === choice)));
}
markTheme(getThemeChoice());
themeButtons.forEach((b) =>
  b.addEventListener("click", () => {
    applyTheme(b.dataset.themeChoice, { animate: true });
    markTheme(b.dataset.themeChoice);
  })
);

// ---------- screens ----------
function showScreen(name) {
  screen = name;
  const [show, hide] = name === "home" ? [homeScreen, gameScreen] : [gameScreen, homeScreen];
  hide.classList.remove("active");
  hide.hidden = true;
  show.hidden = false;
  requestAnimationFrame(() => show.classList.add("active"));
}

const fmt = (n) => Number(n).toLocaleString("en-US");

// A saved game is worth resuming once the player has made at least one move.
const isStarted = (s) => !!s && ((s.moves || 0) > 0 || s.score > 0);

function refreshHome() {
  const saved = loadSavedGame();
  const resumable = isStarted(saved);
  $("home-best").textContent = fmt(best);
  const last = load(KEY_LAST);
  $("home-last").textContent = typeof last === "number" ? fmt(last) : "—";
  $("start").textContent = resumable ? "Continue" : "Start game";
  $("new-from-home").hidden = !resumable;
  const info = $("resume-info");
  info.hidden = !resumable;
  if (resumable) {
    info.textContent = `Game in progress · ${fmt(saved.score)} pts · ${formatDuration(saved.playMs || 0)}`;
  }
}

// Records the score of a game that ended (or was abandoned for a new one).
function recordLastGame(s) {
  if (isStarted(s)) save(KEY_LAST, s.score);
}

// ---------- stopwatch ----------
// Runs only while the game screen is visible and the game is live.
// Pauses on Home, when the app is backgrounded/closed, and at game over.
const timeEl = $("time");
let runningSince = null;
let tick = null;

function elapsedMs() {
  if (!state) return 0;
  return (state.playMs || 0) + (runningSince ? Date.now() - runningSince : 0);
}
function renderTime() {
  timeEl.textContent = formatDuration(elapsedMs());
}
function clockShouldRun() {
  return screen === "game" && overlay.hidden && document.visibilityState === "visible" && state && canMove(state);
}
function startClock() {
  if (runningSince || !clockShouldRun()) return;
  runningSince = Date.now();
  clearInterval(tick);
  tick = setInterval(renderTime, 250);
  renderTime();
}
function pauseClock() {
  if (runningSince && state) {
    state.playMs = elapsedMs();
    runningSince = null;
    save(KEY_STATE, state);
  }
  clearInterval(tick);
  tick = null;
  renderTime();
}

function goHome() {
  flush();
  pauseClock();
  if (state && canMove(state)) save(KEY_STATE, state);
  overlay.hidden = true;
  refreshHome();
  showScreen("home");
}

function enterGame(fresh) {
  nameInput.blur();
  $("player-name").textContent = playerName();
  pauseClock();
  if (fresh) {
    if (state && canMove(state)) recordLastGame(state); // abandoning a game in progress
    state = newGame();
    state.moves = 0;
    state.playMs = 0;
    save(KEY_STATE, state);
  } else {
    state = loadSavedGame() || newGame();
  }
  bestAtStart = best;
  overlay.hidden = true;
  showScreen("game");
  renderAll();
  startClock();
  // Lets the Android back button return to Home instead of closing the app.
  if (history.state !== "game") history.pushState("game", "");
}

window.addEventListener("popstate", () => {
  if (screen === "game") goHome();
});

// ---------- rendering ----------
function digits(v) { return String(v).length; }

function makeTile(tile, cls) {
  const el = document.createElement("div");
  el.className = `tile v${tile.value <= 8192 ? tile.value : "big"} d${digits(tile.value)}${cls ? " " + cls : ""}`;
  place(el, tile.r, tile.c);
  const inner = document.createElement("div");
  inner.className = "tile-inner";
  inner.textContent = tile.value;
  el.appendChild(inner);
  tilesLayer.appendChild(el);
  els.set(tile.id, el);
  return el;
}

function place(el, r, c) {
  el.style.setProperty("--x", c);
  el.style.setProperty("--y", r);
}

function renderAll() {
  tilesLayer.textContent = "";
  els.clear();
  for (const t of state.tiles) makeTile(t, "new");
  updateScores(0);
}

function updateScores(gained) {
  scoreEl.textContent = fmt(state.score);
  if (state.score > best) {
    best = state.score;
    save(KEY_BEST, best);
  }
  bestEl.textContent = fmt(best);
  if (gained > 0) {
    const plus = document.createElement("span");
    plus.className = "plus";
    plus.textContent = `+${gained}`;
    scoreCard.appendChild(plus);
    plus.addEventListener("animationend", () => plus.remove());
  }
}

let toastTimer = null;
function showToast(text) {
  toast.textContent = text;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2200);
}

function showGameOver() {
  if (screen !== "game") return;
  pauseClock();
  $("final-score").textContent = fmt(state.score);
  const isNewBest = state.score > 0 && state.score > bestAtStart;
  $("final-best").textContent = isNewBest ? `A new best, ${playerName()}.` : "";
  lastSummary = {
    name: playerName(),
    score: state.score,
    maxTile: maxTile(state),
    moves: state.moves || 0,
    durationMs: state.playMs || 0,
    isNewBest,
    grid: toGrid(state),
  };
  recordLastGame(state);
  clear(KEY_STATE); // finished games aren't resumable
  overlay.hidden = false;
}

// ---------- game flow ----------
function flush() {
  if (!pending) return;
  clearTimeout(pending.timer);
  const f = pending.finish;
  pending = null;
  f();
}

function step(dir) {
  if (screen !== "game" || !overlay.hidden) return;
  flush(); // finish any in-flight animation instantly so fast swipes never get dropped

  const res = move(state, dir);
  if (!res.moved) return;
  const elapsed = elapsedMs();
  state = res.state;
  state.moves = (state.moves || 0) + 1;
  state.playMs = elapsed;
  if (runningSince) runningSince = Date.now();
  save(KEY_STATE, state);

  for (const s of res.slides) {
    const el = els.get(s.id);
    if (el) place(el, s.r, s.c);
  }

  const finish = () => {
    for (const m of res.merges) {
      for (const id of m.from) {
        els.get(id)?.remove();
        els.delete(id);
      }
      makeTile(m, "merged");
    }
    if (res.spawned) makeTile(res.spawned, "new");
    updateScores(res.gained);

    if (!state.reached2048 && maxTile(state) >= 2048) {
      state.reached2048 = true;
      save(KEY_STATE, state);
      showToast("2048 — keep going");
    }
    if (!canMove(state)) {
      pauseClock(); // time stops on the final move
      setTimeout(showGameOver, 350);
    }
  };
  pending = { finish, timer: setTimeout(flush, SLIDE_MS) };
}

function restart() {
  flush();
  enterGame(true);
}

// ---------- input ----------
const KEYS = {
  ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down",
  a: "left", d: "right", w: "up", s: "down",
  A: "left", D: "right", W: "up", S: "down",
};
document.addEventListener("keydown", (e) => {
  if (screen !== "game" || e.target.closest?.("input")) return;
  const dir = KEYS[e.key];
  if (!dir) return;
  e.preventDefault();
  step(dir);
});

// Swipe anywhere on the game screen. Fires as soon as the finger passes the threshold.
let start = null;
gameScreen.addEventListener("pointerdown", (e) => {
  if (e.target.closest("button")) return;
  start = { x: e.clientX, y: e.clientY, id: e.pointerId, fired: false };
}, { passive: true });

gameScreen.addEventListener("pointermove", (e) => {
  if (!start || start.fired || e.pointerId !== start.id) return;
  const dx = e.clientX - start.x;
  const dy = e.clientY - start.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_PX) return;
  start.fired = true;
  step(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
}, { passive: true });

const endSwipe = () => { start = null; };
gameScreen.addEventListener("pointerup", endSwipe);
gameScreen.addEventListener("pointercancel", endSwipe);

// Buttons
$("start").addEventListener("click", () => enterGame(false));
$("new-from-home").addEventListener("click", () => enterGame(true));
$("new-game").addEventListener("click", restart);
$("try-again").addEventListener("click", restart);
const backHome = () => (history.state === "game" ? history.back() : goHome());
$("home-btn").addEventListener("click", backHome);
$("overlay-home").addEventListener("click", backHome);

const shareBtn = $("share");
shareBtn.addEventListener("click", async () => {
  if (!lastSummary || shareBtn.disabled) return;
  shareBtn.disabled = true;
  try {
    const result = await shareHighlights(lastSummary);
    if (result === "downloaded") showToast("Image saved — share it from your photos");
  } catch (e) {
    console.error(e);
    showToast("Couldn’t open sharing");
  } finally {
    shareBtn.disabled = false;
  }
});

// Pause and save when the app is backgrounded or closed; resume when it comes back.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    flush();
    pauseClock();
    if (state && canMove(state)) save(KEY_STATE, state);
  } else {
    startClock();
  }
});
window.addEventListener("pagehide", () => {
  pauseClock();
  if (state && canMove(state)) save(KEY_STATE, state);
});

// ---------- boot ----------
document.querySelector(".cells").append(...Array.from({ length: 16 }, () => document.createElement("span")));
if (history.state === "game") history.replaceState(null, "");
refreshHome();

// Debug hook for testing in a browser (harmless in production).
window.__calm2048 = {
  get state() { return state; },
  get screen() { return screen; },
  get summary() { return lastSummary; },
  get elapsed() { return elapsedMs(); },
  load(s) { state = s; save(KEY_STATE, state); renderAll(); },
};
