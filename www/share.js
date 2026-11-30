// Builds a "game highlights" image and opens the share sheet (WhatsApp, Instagram, …).
import { callNative, hasPlugin } from "./native.js";

const W = 1080;
const H = 1350; // 4:5 — fits Instagram feed and WhatsApp nicely
const FONT = `ui-rounded, "SF Pro Rounded", "Nunito", "Google Sans", Roboto, system-ui, sans-serif`;
const FILE_NAME = "calm-2048-highlights.png";

const fmt = (n) => Number(n).toLocaleString("en-US");

export function formatDuration(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

function cssVar(name, fallback) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function tileColors(v) {
  const key = v <= 8192 ? v : "big";
  const bg = cssVar(`--t${key}`, "#999");
  const ink = v <= 32 ? cssVar(`--t${v}-ink`, "#333") : cssVar("--light-text", "#fff");
  return [bg, ink];
}

/**
 * summary: { name, score, maxTile, moves, durationMs, isNewBest, grid: number[4][4] }
 * Returns a canvas.
 */
export function drawCard(summary) {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  const bg = cssVar("--bg", "#F4F1EC");
  const ink = cssVar("--ink", "#4E4A44");
  const soft = cssVar("--ink-soft", "#9A948A");
  const card = cssVar("--card", "#EAE5DD");
  const board = cssVar("--board", "#E3DDD3");
  const cell = cssVar("--cell", "#D9D2C6");
  const accent = cssVar("--accent", "#6E9B8F");
  const light = cssVar("--light-text", "#fff");

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "middle";

  // Brand: small 2x2 logo + name
  const logo = [16, 64, 256, 2048];
  logo.forEach((v, i) => {
    ctx.fillStyle = tileColors(v)[0];
    rrect(ctx, 90 + (i % 2) * 38, 80 + Math.floor(i / 2) * 38, 32, 32, 8);
    ctx.fill();
  });
  ctx.fillStyle = ink;
  ctx.font = `600 40px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText("Calm 2048", 190, 117);

  // Headline
  ctx.textAlign = "center";
  ctx.fillStyle = soft;
  ctx.font = `500 40px ${FONT}`;
  const who = summary.name && summary.name !== "Player" ? `${summary.name}’s game` : "My game";
  ctx.fillText(who, W / 2, 250);

  ctx.fillStyle = ink;
  let size = 170;
  ctx.font = `700 ${size}px ${FONT}`;
  while (ctx.measureText(fmt(summary.score)).width > W - 200 && size > 80) {
    size -= 10;
    ctx.font = `700 ${size}px ${FONT}`;
  }
  ctx.fillText(fmt(summary.score), W / 2, 370);

  if (summary.isNewBest) {
    ctx.font = `600 30px ${FONT}`;
    const label = "NEW PERSONAL BEST";
    const tw = ctx.measureText(label).width + 56;
    ctx.fillStyle = accent;
    rrect(ctx, (W - tw) / 2, 455, tw, 54, 27);
    ctx.fill();
    ctx.fillStyle = light;
    ctx.fillText(label, W / 2, 483);
  } else {
    ctx.fillStyle = soft;
    ctx.font = `500 32px ${FONT}`;
    ctx.fillText("points", W / 2, 482);
  }

  // Stats row
  const stats = [
    ["BEST TILE", fmt(summary.maxTile)],
    ["MOVES", fmt(summary.moves)],
    ["TIME", formatDuration(summary.durationMs)],
  ];
  const sw = 280, sh = 130, sg = 20, sy = 550;
  const sx0 = (W - (sw * 3 + sg * 2)) / 2;
  stats.forEach(([label, value], i) => {
    const x = sx0 + i * (sw + sg);
    ctx.fillStyle = card;
    rrect(ctx, x, sy, sw, sh, 24);
    ctx.fill();
    ctx.fillStyle = soft;
    ctx.font = `500 24px ${FONT}`;
    ctx.fillText(label, x + sw / 2, sy + 40);
    ctx.fillStyle = ink;
    ctx.font = `600 46px ${FONT}`;
    ctx.fillText(value, x + sw / 2, sy + 88);
  });

  // Final board
  const bs = 540, bx = (W - bs) / 2, by = 720, gap = 14;
  const ts = (bs - gap * 5) / 4;
  ctx.fillStyle = board;
  rrect(ctx, bx, by, bs, bs, 26);
  ctx.fill();
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 4; col++) {
      const v = summary.grid[r][col];
      const x = bx + gap + col * (ts + gap);
      const y = by + gap + r * (ts + gap);
      const [tb, ti] = v ? tileColors(v) : [cell, ink];
      ctx.fillStyle = tb;
      rrect(ctx, x, y, ts, ts, 16);
      ctx.fill();
      if (v) {
        const d = String(v).length;
        const fs = [0, 52, 52, 44, 36, 29, 24, 20][Math.min(d, 7)];
        ctx.fillStyle = ti;
        ctx.font = `600 ${fs}px ${FONT}`;
        ctx.fillText(String(v), x + ts / 2, y + ts / 2 + 2);
      }
    }
  }

  ctx.fillStyle = soft;
  ctx.font = `500 32px ${FONT}`;
  ctx.fillText("Can you beat it?", W / 2, 1300);
  return c;
}

export function shareText(summary) {
  const nb = summary.isNewBest ? " — a new personal best!" : ".";
  return `I scored ${fmt(summary.score)} in Calm 2048 with a ${fmt(summary.maxTile)} tile${nb} Can you beat it?`;
}

const isCancel = (e) => /cancel|abort/i.test(`${e?.name} ${e?.message}`);

/** Returns "shared" | "downloaded" | "cancelled". Throws on real failures. */
export async function shareHighlights(summary) {
  const canvas = drawCard(summary);
  const text = shareText(summary);
  const title = "My Calm 2048 game";

  try {
    // Android app: save PNG to cache, then open the native share sheet.
    if (hasPlugin("Share") && hasPlugin("Filesystem")) {
      const data = canvas.toDataURL("image/png").split(",")[1];
      const { uri } = await callNative("Filesystem", "writeFile", {
        path: FILE_NAME, data, directory: "CACHE",
      });
      await callNative("Share", "share", { title, text, files: [uri], dialogTitle: "Share your game" });
      return "shared";
    }

    // Browser: Web Share with the image when supported, otherwise download it.
    const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
    const file = new File([blob], FILE_NAME, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text, title });
      return "shared";
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = FILE_NAME;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return "downloaded";
  } catch (e) {
    if (isCancel(e)) return "cancelled";
    throw e;
  }
}
