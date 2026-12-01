// render.js — everything the eye sees: painted ground, trees and rocks, the
// campfire's glow, the wolves' eyes in the dark, rain, and the night itself.
// All art is drawn with canvas shapes — no image files, no network.
//
// The placement ghost is drawn from state.mouseWorld, the same world
// coordinates the click handler places with, so the preview and the final
// structure always agree — even after the camera has moved or the canvas
// has been scaled.

import { TILE, WORLD_TILES, darknessAt, tileAt } from './world.js';
import { placementProblem } from './crafting.js';

const GROUND = ['#5a7d3c', '#648744', '#c2a878', '#4d7d99'];
const GROUND_ALT = ['#527538', '#5c7f40', '#b39d6d', '#44708a'];

function hash(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export function draw(state, ctx, canvas, now) {
  const { world, player } = state;
  const camX = clamp(player.x - canvas.width / 2, 0, state.worldPx - canvas.width);
  const camY = clamp(player.y - canvas.height / 2, 0, state.worldPx - canvas.height);
  state.camera = { x: camX, y: camY };
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  drawGround(ctx, world, camX, camY, canvas);
  drawStructures(ctx, state, camX, camY, now);
  drawResources(ctx, state, camX, camY, now);
  drawDeer(ctx, state, camX, camY);
  drawWolves(ctx, state, camX, camY, now);
  drawPlayer(ctx, state, camX, camY, now);
  drawWeather(ctx, state, now);
  drawNight(ctx, state, camX, camY, now);
  drawPlacementGhost(ctx, state, camX, camY);
  drawGatherBar(ctx, state, camX, camY);

  // Hurt flash.
  if (player.hurtT > 0) {
    ctx.fillStyle = `rgba(220,40,30,${player.hurtT * 0.55})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  // Soft vignette so the HUD reads over the world.
  const vg = ctx.createRadialGradient(640, 360, 320, 640, 360, 760);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function drawGround(ctx, world, camX, camY, canvas) {
  const x0 = Math.max(0, Math.floor(camX / TILE)), x1 = Math.min(WORLD_TILES - 1, Math.ceil((camX + canvas.width) / TILE));
  const y0 = Math.max(0, Math.floor(camY / TILE)), y1 = Math.min(WORLD_TILES - 1, Math.ceil((camY + canvas.height) / TILE));
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const t = world.tiles[ty * WORLD_TILES + tx];
      const h = hash(tx, ty);
      ctx.fillStyle = h < 0.5 ? GROUND[t] : GROUND_ALT[t];
      ctx.fillRect(tx * TILE - camX, ty * TILE - camY, TILE, TILE);
      if (t === 0 || t === 1) {
        // Grass tufts and pebbles, seeded so they never move.
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        if (h > 0.6) ctx.fillRect(tx * TILE - camX + 10 + h * 20, ty * TILE - camY + 12 + h * 18, 3, 8);
        if (h > 0.8) { ctx.beginPath(); ctx.arc(tx * TILE - camX + 30, ty * TILE - camY + 32, 3, 0, 7); ctx.fill(); }
      }
      if (t === 3) {
        // Pond shimmer.
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 2;
        const wob = Math.sin(performance.now() / 900 + tx + ty) * 4;
        ctx.beginPath();
        ctx.moveTo(tx * TILE - camX + 8, ty * TILE - camY + 24 + wob);
        ctx.lineTo(tx * TILE - camX + 40, ty * TILE - camY + 24 + wob);
        ctx.stroke();
      }
    }
  }
}

function drawResources(ctx, state, camX, camY, now) {
  for (const r of state.world.resources) {
    const sx = r.x - camX, sy = r.y - camY;
    if (sx < -70 || sy < -90 || sx > 1350 || sy > 810) continue;
    const sway = Math.sin(now / 700 + r.sway) * 2;
    if (r.kind === 'tree') {
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(sx - 5, sy - 8, 10, 26);
      ctx.fillStyle = r.hp >= 3 ? '#2f6b2a' : r.hp === 2 ? '#3d7d33' : '#7d9b3d';
      ctx.beginPath(); ctx.arc(sx + sway, sy - 22, 24, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(sx - 12 + sway, sy - 8, 16, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(sx + 13 + sway, sy - 8, 16, 0, 7); ctx.fill();
      if (r.hp < r.maxHp) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(sx - 14, sy - 52, 28, 5); ctx.fillStyle = '#ffd27a'; ctx.fillRect(sx - 14, sy - 52, 28 * (r.hp / r.maxHp), 5); }
    } else if (r.kind === 'rock') {
      ctx.fillStyle = '#8d9299';
      ctx.beginPath();
      ctx.moveTo(sx - 20, sy + 12); ctx.lineTo(sx - 12, sy - 14); ctx.lineTo(sx + 8, sy - 18); ctx.lineTo(sx + 20, sy + 2); ctx.lineTo(sx + 12, sy + 14); ctx.lineTo(sx - 12, sy + 14);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.moveTo(sx - 12, sy - 14); ctx.lineTo(sx + 8, sy - 18); ctx.lineTo(sx + 2, sy - 4); ctx.closePath(); ctx.fill();
      if (r.hp < r.maxHp) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(sx - 14, sy - 26, 28, 5); ctx.fillStyle = '#ffd27a'; ctx.fillRect(sx - 14, sy - 26, 28 * (r.hp / r.maxHp), 5); }
    } else if (r.kind === 'bush') {
      // A picked-clean bush stays in the world, visibly empty, until it regrows.
      ctx.fillStyle = r.hp > 0 ? '#3a7d2e' : '#5a6b4a';
      ctx.beginPath(); ctx.arc(sx - 10, sy, 13, 0, 7); ctx.arc(sx + 10, sy - 2, 13, 0, 7); ctx.arc(sx, sy - 10, 13, 0, 7); ctx.fill();
      if (r.hp > 0) {
        ctx.fillStyle = '#e2574c';
        ctx.beginPath(); ctx.arc(sx - 8, sy - 6, 3.5, 0, 7); ctx.arc(sx + 6, sy - 10, 3.5, 0, 7); ctx.arc(sx + 10, sy + 2, 3.5, 0, 7); ctx.fill();
      }
      if (r.hp < r.maxHp) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(sx - 14, sy - 26, 28, 5); ctx.fillStyle = '#ffd27a'; ctx.fillRect(sx - 14, sy - 26, 28 * (r.hp / r.maxHp), 5); }
    } else {
      // Fiber tuft.
      ctx.strokeStyle = '#7fae4e';
      ctx.lineWidth = 2.5;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(sx + i * 4, sy + 8);
        ctx.quadraticCurveTo(sx + i * 5 + sway, sy - 4, sx + i * 6 + sway * 1.5, sy - 10 - Math.abs(i));
        ctx.stroke();
      }
    }
  }
}

function drawStructures(ctx, state, camX, camY, now) {
  for (const s of state.world.structures) {
    const sx = s.x - camX, sy = s.y - camY;
    if (sx < -80 || sy < -80 || sx > 1360 || sy > 800) continue;
    if (s.kind === 'campfire') {
      ctx.fillStyle = '#7a7d84';
      ctx.beginPath(); ctx.arc(sx - 12, sy + 8, 8, 0, 7); ctx.arc(sx + 12, sy + 8, 8, 0, 7); ctx.arc(sx, sy + 12, 9, 0, 7); ctx.fill();
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(sx - 16, sy + 2, 32, 5);
      ctx.fillRect(sx - 14, sy + 8, 28, 5);
      const fl = 14 + Math.sin(now / 130 + s.flick) * 4 + Math.random() * 2;
      const grad = ctx.createRadialGradient(sx, sy - 6, 2, sx, sy - 6, fl * 2.2);
      grad.addColorStop(0, 'rgba(255,220,120,0.95)');
      grad.addColorStop(0.5, 'rgba(255,140,50,0.55)');
      grad.addColorStop(1, 'rgba(255,80,20,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(sx, sy - 6, fl * 2.2, 0, 7); ctx.fill();
      ctx.fillStyle = '#ff9d3d';
      ctx.beginPath();
      ctx.moveTo(sx, sy - 8 - fl);
      ctx.quadraticCurveTo(sx + 9, sy - 6, sx, sy + 6);
      ctx.quadraticCurveTo(sx - 9, sy - 6, sx, sy - 8 - fl);
      ctx.fill();
    } else {
      // Wooden wall: crossed planks.
      ctx.fillStyle = '#8a6844';
      ctx.fillRect(sx - 26, sy - 16, 52, 10);
      ctx.fillRect(sx - 26, sy - 2, 52, 10);
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(sx - 26, sy - 16, 6, 34);
      ctx.fillRect(sx + 20, sy - 16, 6, 34);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(sx - 26, sy + 8, 52, 4);
    }
  }
}

function drawDeer(ctx, state, camX, camY) {
  for (const d of state.deer) {
    const sx = d.x - camX, sy = d.y - camY;
    if (sx < -60 || sy < -60 || sx > 1340 || sy > 780) continue;
    const face = Math.cos(d.dir) >= 0 ? 1 : -1;
    ctx.fillStyle = '#b98d5f';
    ctx.beginPath(); ctx.ellipse(sx, sy, 20, 11, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(sx + face * 20, sy - 12, 8, 0, 7); ctx.fill();
    ctx.strokeStyle = '#8a6844'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(sx + face * 18, sy - 18); ctx.lineTo(sx + face * 15, sy - 28); ctx.moveTo(sx + face * 22, sy - 18); ctx.lineTo(sx + face * 22, sy - 28); ctx.stroke();
    ctx.fillStyle = '#8a6844';
    ctx.fillRect(sx - 14, sy + 6, 4, 14); ctx.fillRect(sx - 4, sy + 6, 4, 14); ctx.fillRect(sx + 6, sy + 6, 4, 14); ctx.fillRect(sx + 14, sy + 6, 4, 14);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(sx + face * 23, sy - 13, 2, 0, 7); ctx.fill();
    ctx.fillStyle = '#222';
    ctx.beginPath(); ctx.arc(sx + face * 24, sy - 13, 1.2, 0, 7); ctx.fill();
  }
}

function drawWolves(ctx, state, camX, camY, now) {
  for (const w of state.wolves) {
    const sx = w.x - camX, sy = w.y - camY;
    if (sx < -60 || sy < -60 || sx > 1340 || sy > 780) continue;
    const face = state.player.x >= w.x ? 1 : -1;
    const bob = Math.sin(now / 160 + w.x) * 2;
    ctx.fillStyle = '#5d636e';
    ctx.beginPath(); ctx.ellipse(sx, sy + bob, 24, 12, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(sx - 22, sy - 4 + bob); ctx.lineTo(sx - 34, sy - 14 + bob); ctx.lineTo(sx - 26, sy + 2 + bob); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(sx + face * 22, sy - 8 + bob, 10, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(sx + face * 16, sy - 16 + bob); ctx.lineTo(sx + face * 14, sy - 26 + bob); ctx.lineTo(sx + face * 22, sy - 17 + bob); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(sx + face * 24, sy - 16 + bob); ctx.lineTo(sx + face * 26, sy - 26 + bob); ctx.lineTo(sx + face * 30, sy - 16 + bob); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3c4048';
    ctx.fillRect(sx - 16, sy + 8 + bob, 5, 14); ctx.fillRect(sx - 5, sy + 8 + bob, 5, 14); ctx.fillRect(sx + 7, sy + 8 + bob, 5, 14); ctx.fillRect(sx + 16, sy + 8 + bob, 5, 14);
    // Eyes glow in the dark.
    ctx.fillStyle = '#ffd23d';
    ctx.beginPath(); ctx.arc(sx + face * 25, sy - 10 + bob, 2.2, 0, 7); ctx.fill();
    // Health bar when hurt.
    if (w.hp < w.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(sx - 18, sy - 34 + bob, 36, 5);
      ctx.fillStyle = '#e2574c'; ctx.fillRect(sx - 18, sy - 34 + bob, 36 * (w.hp / w.maxHp), 5);
    }
  }
}

function drawPlayer(ctx, state, camX, camY, now) {
  const p = state.player;
  const sx = p.x - camX, sy = p.y - camY;
  const walk = p.moving ? Math.sin(now / 110) * 3 : 0;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(sx, sy + 16, 15, 5, 0, 0, 7); ctx.fill();
  // Legs.
  ctx.fillStyle = '#3a2e22';
  ctx.fillRect(sx - 8, sy + 6 + walk, 6, 12);
  ctx.fillRect(sx + 2, sy + 6 - walk, 6, 12);
  // Body — ember-orange tunic.
  ctx.fillStyle = '#d97757';
  ctx.beginPath(); ctx.arc(sx, sy - 2, 13, 0, 7); ctx.fill();
  ctx.fillRect(sx - 13, sy - 4, 26, 12);
  // Hooded head.
  ctx.fillStyle = '#c96a4a';
  ctx.beginPath(); ctx.arc(sx, sy - 18, 10, 0, 7); ctx.fill();
  ctx.fillStyle = '#f7d9b0';
  ctx.beginPath(); ctx.arc(sx + p.facing * 3, sy - 17, 6.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#222';
  ctx.beginPath(); ctx.arc(sx + p.facing * 5, sy - 18, 1.6, 0, 7); ctx.fill();
  // Spear in hand.
  if (p.hasSpear) {
    ctx.strokeStyle = '#8a6844'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(sx + p.facing * 12, sy + 10); ctx.lineTo(sx + p.facing * 20, sy - 26); ctx.stroke();
    ctx.fillStyle = '#c8ccd2';
    ctx.beginPath(); ctx.moveTo(sx + p.facing * 20, sy - 26); ctx.lineTo(sx + p.facing * 14, sy - 20); ctx.lineTo(sx + p.facing * 24, sy - 18); ctx.closePath(); ctx.fill();
  }
  // Torch in the other hand.
  if (p.hasTorch) {
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(sx - p.facing * 16 - 2, sy - 8, 4, 14);
    ctx.fillStyle = '#ff9d3d';
    ctx.beginPath(); ctx.arc(sx - p.facing * 16, sy - 10, 5 + Math.sin(now / 120) * 1.5, 0, 7); ctx.fill();
  }
  // Gather progress ring.
  if (p.gatherT > 0 && p.gatherTarget) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(sx, sy - 34, 11, -Math.PI / 2, -Math.PI / 2 + p.gatherT * Math.PI * 2); ctx.stroke();
  }
}

function drawWeather(ctx, state, now) {
  const rain = state.world.rain;
  if (!rain.raining) return;
  ctx.strokeStyle = 'rgba(180,200,230,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const d of rain.drops) {
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x - 6, d.y + 16);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(60,80,110,0.08)';
  ctx.fillRect(0, 0, 1280, 720);
}

let darkLayer = null;

function drawNight(ctx, state, camX, camY, now) {
  const dark = darknessAt(state.world.time);
  if (dark <= 0.01) return;
  if (!darkLayer) {
    darkLayer = document.createElement('canvas');
    darkLayer.width = 1280;
    darkLayer.height = 720;
  }
  const dctx = darkLayer.getContext('2d');
  dctx.clearRect(0, 0, 1280, 720);
  dctx.fillStyle = `rgba(8,12,30,${dark * 0.72})`;
  dctx.fillRect(0, 0, 1280, 720);
  // Punch holes of warm light into the dark layer only: campfires, the torch,
  // and a small ring around the player.
  const lights = [];
  for (const s of state.world.structures) {
    if (s.kind === 'campfire' && s.lit) lights.push({ x: s.x - camX, y: s.y - camY, r: state.world.rain.raining ? 170 : 240 });
  }
  if (state.player.hasTorch) lights.push({ x: state.player.x - camX, y: state.player.y - camY, r: 130 });
  lights.push({ x: state.player.x - camX, y: state.player.y - camY, r: 70 });
  dctx.globalCompositeOperation = 'destination-out';
  for (const l of lights) {
    const g = dctx.createRadialGradient(l.x, l.y, 10, l.x, l.y, l.r);
    g.addColorStop(0, 'rgba(0,0,0,0.95)');
    g.addColorStop(0.7, 'rgba(0,0,0,0.55)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = g;
    dctx.beginPath(); dctx.arc(l.x, l.y, l.r, 0, 7); dctx.fill();
  }
  dctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(darkLayer, 0, 0);
  // Warm tint inside the firelight.
  ctx.globalCompositeOperation = 'lighter';
  for (const l of lights.slice(0, 3)) {
    const g = ctx.createRadialGradient(l.x, l.y, 5, l.x, l.y, l.r * 0.8);
    g.addColorStop(0, 'rgba(255,170,70,0.10)');
    g.addColorStop(1, 'rgba(255,170,70,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(l.x, l.y, l.r * 0.8, 0, 7); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
}

function drawPlacementGhost(ctx, state, camX, camY) {
  if (!state.placing) return;
  // The ghost sits at state.mouseWorld — the exact world position a click
  // would place at. It is drawn back into canvas space here, so it tracks
  // the pointer through camera moves and canvas scaling.
  const wx = state.mouseWorld ? state.mouseWorld.x : state.input.mouse.x + camX;
  const wy = state.mouseWorld ? state.mouseWorld.y : state.input.mouse.y + camY;
  const sx = wx - camX, sy = wy - camY;
  // The ghost uses the same placementProblem() as the click handler, so
  // its green/red always agrees with what a click would do.
  const valid = placementProblem(state, wx, wy) === null;
  ctx.strokeStyle = valid ? 'rgba(120,255,140,0.95)' : 'rgba(255,90,70,0.95)';
  ctx.fillStyle = valid ? 'rgba(120,255,140,0.25)' : 'rgba(255,90,70,0.25)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  if (state.placing === 'campfire') {
    ctx.beginPath(); ctx.arc(sx, sy, 26, 0, 7); ctx.stroke();
    ctx.fillStyle = valid ? 'rgba(255,157,61,0.5)' : 'rgba(255,90,70,0.4)';
    ctx.beginPath(); ctx.arc(sx, sy, 10, 0, 7); ctx.fill();
  } else {
    ctx.strokeRect(sx - 26, sy - 16, 52, 32);
    ctx.fillRect(sx - 26, sy - 16, 52, 32);
  }
  ctx.setLineDash([]);
}

function drawGatherBar(ctx, state, camX, camY) {
  // The gather target gets a small floating label.
  const p = state.player;
  if (p.gatherTarget && p.gatherT > 0) {
    const t = p.gatherTarget;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    const label = t.kind === 'tree' ? 'Chopping…' : t.kind === 'rock' ? 'Mining…' : t.kind === 'bush' ? 'Picking…' : 'Gathering…';
    ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
    const w = ctx.measureText(label).width + 14;
    ctx.fillRect(t.x - camX - w / 2, t.y - camY - 66, w, 20);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, t.x - camX - w / 2 + 7, t.y - camY - 52);
  }
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
