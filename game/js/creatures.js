// creatures.js — the things that move on their own: grey wolves that hunt
// at night, and shy deer that flee and make the isle feel alive by day.
//
// Wolves hunt only at night. At dawn they stop at once, turn away from the
// player and leave; they never resume hunting until a new wolf spawns at
// night. Every wolf is updated on every active frame — a bite from one wolf
// never skips the others.

import { damagePlayer } from './player.js';

export function spawnWolf(state, x, y) {
  state.wolves.push({
    x, y, r: 15,
    hp: 30, maxHp: 30,
    speed: 132 + Math.random() * 22,
    attackCd: 0,
    lunge: 0,
    leaving: false,
  });
}

// Applies every eligible bite through the shared damage check.
// Returns how many bites landed this frame (for sound and message).
export function updateWolves(state, dt) {
  const p = state.player;
  let bites = 0;
  const fires = state.world.structures.filter((s) => s.kind === 'campfire' && s.lit);
  for (const w of state.wolves) {
    if (w.attackCd > 0) w.attackCd -= dt;
    if (w.lunge > 0) w.lunge -= dt;

    if (!state.isNightNow || w.leaving) {
      // Dawn departure: walk straight away from the player, never bite.
      w.leaving = true;
      const a = Math.atan2(w.y - p.y, w.x - p.x);
      w.x += Math.cos(a) * w.speed * dt;
      w.y += Math.sin(a) * w.speed * dt;
      continue;
    }

    // A lit campfire holds wolves at bay — they flee the NEAREST fire.
    // 230 px covers the whole 190 px warmth radius plus both bodies.
    let scared = false, fx = 0, fy = 0, fd = 230;
    for (const f of fires) {
      const d = Math.hypot(f.x - w.x, f.y - w.y);
      if (d < fd) { scared = true; fx = f.x; fy = f.y; fd = d; }
    }
    let tx = p.x, ty = p.y;
    if (scared) {
      const a = Math.atan2(w.y - fy, w.x - fx);
      tx = w.x + Math.cos(a) * 100;
      ty = w.y + Math.sin(a) * 100;
    }
    const dd = Math.hypot(tx - w.x, ty - w.y);
    if (dd > 4) {
      w.x += ((tx - w.x) / dd) * w.speed * dt;
      w.y += ((ty - w.y) / dd) * w.speed * dt;
    }
    // Bite only after wall collision is resolved: a wolf pressed against
    // a wall is pushed out first, so it can never bite through the wall.
    for (const s of state.world.structures) {
      if (s.kind !== 'wall') continue;
      const wd = Math.hypot(s.x - w.x, s.y - w.y);
      if (wd < 34 + w.r) {
        const a = Math.atan2(w.y - s.y, w.x - s.x);
        w.x = s.x + Math.cos(a) * (34 + w.r);
        w.y = s.y + Math.sin(a) * (34 + w.r);
      }
    }
    // Bite when close — never while afraid of a fire. Distance is measured
    // after the wall push-out above, so a wall between wolf and player holds.
    const d = Math.hypot(p.x - w.x, p.y - w.y);
    if (!scared && d < p.r + w.r + 6 && w.attackCd <= 0) {
      w.attackCd = 0.9;
      w.lunge = 0.25;
      p.hurtT = 0.35;
      damagePlayer(state, 8);
      bites++;
    }
  }
  // Remove wolves that have walked clear off after dawn.
  if (!state.isNightNow) {
    state.wolves = state.wolves.filter((w) => Math.hypot(w.x - p.x, w.y - p.y) < 900);
  }
  return bites;
}

export function damageWolf(state, wolf, dmg) {
  wolf.hp -= dmg;
  if (wolf.hp <= 0) {
    state.wolves = state.wolves.filter((w) => w !== wolf);
    state.inv.meat += 1;
    state.stats.wolvesSlain += 1;
    return true; // slain — drops meat
  }
  return false;
}

export function spawnDeer(state, x, y) {
  state.deer.push({ x, y, r: 13, dir: Math.random() * Math.PI * 2, idle: 0 });
}

export function updateDeer(state, dt) {
  const p = state.player;
  for (const d of state.deer) {
    const dist = Math.hypot(p.x - d.x, p.y - d.y);
    if (dist < 150) {
      // Flee!
      const a = Math.atan2(d.y - p.y, d.x - p.x);
      d.x += Math.cos(a) * 190 * dt;
      d.y += Math.sin(a) * 190 * dt;
      d.dir = a;
      d.idle = 0.6;
    } else if (d.idle > 0) {
      d.idle -= dt;
    } else {
      // Graze drift.
      d.dir += (Math.random() - 0.5) * 2.4 * dt;
      d.x += Math.cos(d.dir) * 26 * dt;
      d.y += Math.sin(d.dir) * 26 * dt;
      if (Math.random() < 0.002) d.dir = Math.random() * Math.PI * 2;
    }
    d.x = Math.max(60, Math.min(state.worldPx - 60, d.x));
    d.y = Math.max(60, Math.min(state.worldPx - 60, d.y));
  }
}
