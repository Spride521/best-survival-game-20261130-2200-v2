// world.js — the isle itself: terrain, resources, the day/night clock, weather.
// The world is a 72x72 tile map. Tiles are only ground paint; resources are
// free-placed objects with hit points, so gathering feels like working a spot.

export const TILE = 48;
export const WORLD_TILES = 72;
export const WORLD_PX = TILE * WORLD_TILES;

// Day phases over one cycle (dayLength seconds). Night is the dangerous part.
export const PHASES = [
  { name: 'Morning', icon: '☀️', from: 0.0, to: 0.30 },
  { name: 'Afternoon', icon: '🌤️', from: 0.30, to: 0.45 },
  { name: 'Dusk', icon: '🌇', from: 0.45, to: 0.55 },
  { name: 'Night', icon: '🌙', from: 0.55, to: 0.92 },
  { name: 'Dawn', icon: '🌅', from: 0.92, to: 1.0 },
];

export function phaseAt(t) {
  for (const p of PHASES) if (t >= p.from && t < p.to) return p;
  return PHASES[0];
}

export function isNight(t) {
  return t >= 0.55 && t < 0.92;
}

// 0 = full daylight, 1 = deepest night. Dusk and dawn ease in and out.
export function darknessAt(t) {
  if (t < 0.45) return 0;
  if (t < 0.55) return (t - 0.45) / 0.10 * 0.75;
  if (t < 0.92) return 0.75;
  return 0.75 * (1 - (t - 0.92) / 0.08);
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createWorld() {
  const rand = mulberry32(20261130);
  const tiles = new Uint8Array(WORLD_TILES * WORLD_TILES); // 0 grass, 1 meadow, 2 sand, 3 water
  const pondCx = WORLD_TILES * 0.68, pondCy = WORLD_TILES * 0.30, pondR = 7;
  for (let y = 0; y < WORLD_TILES; y++) {
    for (let x = 0; x < WORLD_TILES; x++) {
      const dx = x - pondCx, dy = y - pondCy;
      let v = rand() < 0.18 ? 1 : 0;
      const edge = Math.max(Math.abs(x - WORLD_TILES / 2), Math.abs(y - WORLD_TILES / 2));
      if (edge > WORLD_TILES / 2 - 2) v = 2; // sandy shore ring
      if (dx * dx + dy * dy < pondR * pondR) v = 3; // the still pond
      tiles[y * WORLD_TILES + x] = v;
    }
  }
  const far = (x, y) => Math.hypot(x - WORLD_PX / 2, y - WORLD_PX / 2) > 130;
  const scatter = (kind, count, minGap) => {
    const out = [];
    let guard = 0;
    while (out.length < count && guard++ < count * 40) {
      const x = 120 + rand() * (WORLD_PX - 240);
      const y = 120 + rand() * (WORLD_PX - 240);
      if (!far(x, y)) continue;
      if (tileAt(tiles, x, y) === 3) continue; // never in the pond
      if (out.some((o) => Math.hypot(o.x - x, o.y - y) < minGap)) continue;
      const hp = kind === 'tree' ? 3 : kind === 'rock' ? 3 : kind === 'bush' ? 2 : 1;
      out.push({ kind, x, y, hp, maxHp: hp, sway: rand() * Math.PI * 2, regrow: 0 });
    }
    return out;
  };
  // Guaranteed near-spawn resources: a tree, a rock and a berry bush
  // within ~150 px of the player, so the first minute has something to do
  // after a few steps. Scattered resources are kept clear of these spots.
  const cx = WORLD_PX / 2, cy = WORLD_PX / 2;
  const near = [
    { kind: 'tree', x: cx + 120, y: cy - 50, hp: 3, maxHp: 3, sway: rand() * Math.PI * 2, regrow: 0 },
    { kind: 'rock', x: cx - 100, y: cy + 80, hp: 3, maxHp: 3, sway: rand() * Math.PI * 2, regrow: 0 },
    { kind: 'bush', x: cx + 60, y: cy + 130, hp: 2, maxHp: 2, sway: rand() * Math.PI * 2, regrow: 0 },
  ];
  let resources = [
    ...scatter('tree', 62, 90),
    ...scatter('rock', 34, 110),
    ...scatter('bush', 28, 110),
    ...scatter('tuft', 52, 70),
  ];
  resources = resources.filter((r) => !near.some((n) => Math.hypot(r.x - n.x, r.y - n.y) < 60));
  resources.push(...near);
  return {
    tiles,
    resources,
    structures: [], // {kind: 'campfire'|'wall', x, y, lit}
    rain: { raining: false, until: 0, nextAt: 55 + rand() * 40, drops: [] },
    time: 0.30, // start in the afternoon — night comes in about a minute
    day: 1,
    dayLength: 240,
  };
}

export function tileAt(tiles, px, py) {
  const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
  if (tx < 0 || ty < 0 || tx >= WORLD_TILES || ty >= WORLD_TILES) return 2;
  return tiles[ty * WORLD_TILES + tx];
}

export function updateWorld(world, dt, now) {
  world.time += dt / world.dayLength;
  if (world.time >= 1) {
    world.time -= 1;
    world.day += 1;
  }
  // Rain comes and goes on its own schedule.
  const rain = world.rain;
  if (!rain.raining && now > rain.nextAt) {
    rain.raining = true;
    rain.until = now + 18 + Math.random() * 14;
    rain.drops = [];
    for (let i = 0; i < 90; i++) {
      rain.drops.push({ x: Math.random() * 1280, y: Math.random() * 720, s: 620 + Math.random() * 260 });
    }
  }
  if (rain.raining && now > rain.until) {
    rain.raining = false;
    rain.nextAt = now + 70 + Math.random() * 60;
  }
  if (rain.raining) {
    for (const d of rain.drops) {
      d.y += d.s * dt;
      d.x += 90 * dt;
      if (d.y > 740) { d.y = -20; d.x = Math.random() * 1280; }
    }
  }
  // Berry bushes regrow after 45 seconds without another successful pick.
  // The pick itself resets regrow to 0, so the delay restarts on each pick.
  for (const r of world.resources) {
    if (r.kind === 'bush' && r.hp < r.maxHp) {
      r.regrow = (r.regrow || 0) + dt;
      if (r.regrow > 45) { r.hp = r.maxHp; r.regrow = 0; }
    }
  }
}

export function nearestResource(world, x, y, maxDist) {
  let best = null, bestD = maxDist;
  for (const r of world.resources) {
    // A picked-clean bush is empty until it regrows — never a target.
    if (r.kind === 'bush' && r.hp <= 0) continue;
    const d = Math.hypot(r.x - x, r.y - y);
    if (d < bestD) { best = r; bestD = d; }
  }
  return best;
}

export function nearestStructure(world, x, y, maxDist, kind) {
  let best = null, bestD = maxDist;
  for (const s of world.structures) {
    if (kind && s.kind !== kind) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestD) { best = s; bestD = d; }
  }
  return best;
}
