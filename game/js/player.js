// player.js — the survivor: movement, vitals, eating and cooking.
//
// Every source of damage — starvation, night cold, wolf bites — goes through
// damagePlayer, the one shared death check. Health never displays below
// zero, and a lethal drain ends the game at once even with no wolf around.

export function createPlayer() {
  return {
    x: 0, y: 0, // set to world centre by main.js
    r: 16,
    speed: 185,
    facing: 1, // -1 left, 1 right
    hp: 100, maxHp: 100,
    hunger: 100, maxHunger: 100,
    hasSpear: false,
    hasTorch: false,
    attackCd: 0,
    gatherT: 0, // progress of the current chop/mine, 0..1
    gatherTarget: null,
    hurtT: 0, // red flash timer
    moving: false,
  };
}

// The shared death check: subtract, clamp to 0..maxHp, and end the game
// the moment health reaches zero. Returns true when the player just died.
export function damagePlayer(state, amount) {
  const p = state.player;
  if (state.over || amount <= 0) return false;
  p.hp -= amount;
  if (p.hp <= 0) {
    p.hp = 0;
    state.over = true;
    return true;
  }
  return false;
}

export function updatePlayer(p, keys, dt, state) {
  let dx = 0, dy = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) dy -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) dy += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;
  const len = Math.hypot(dx, dy);
  p.moving = len > 0;
  if (len > 0) {
    dx /= len; dy /= len;
    if (dx !== 0) p.facing = dx > 0 ? 1 : -1;
    const nx = p.x + dx * p.speed * dt;
    const ny = p.y + dy * p.speed * dt;
    p.x = clamp(nx, 60, state.worldPx - 60);
    p.y = clamp(ny, 60, state.worldPx - 60);
  }
  if (p.attackCd > 0) p.attackCd -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;

  // Hunger drains steadily; a full belly heals, an empty one hurts.
  p.hunger = Math.max(0, p.hunger - dt * (100 / 320));
  if (p.hunger > 55 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + dt * 2.2);
  if (p.hunger <= 0) damagePlayer(state, dt * 3);

  // Night cold: away from any lit campfire, the dark bites.
  if (state.isNightNow && !state.nearFire) damagePlayer(state, dt * 1.1);
}

// Returns null when food was eaten, or a message explaining why not.
// The caller must not play an eating sound or a success message unless
// the return is null.
export function eatBerry(state) {
  const p = state.player;
  if (state.inv.berry <= 0) return 'No berries — pick the red bushes.';
  if (p.hunger >= p.maxHunger) return 'Already full.';
  state.inv.berry -= 1;
  p.hunger = Math.min(p.maxHunger, p.hunger + 26);
  p.hp = Math.min(p.maxHp, p.hp + 4);
  return null;
}

export function eatMeat(state, cooked) {
  const p = state.player;
  const key = cooked ? 'cooked' : 'meat';
  if (state.inv[key] <= 0) return cooked ? 'No cooked meat — press F by a campfire.' : 'No raw meat — wolves drop it.';
  if (p.hunger >= p.maxHunger) return 'Already full.';
  state.inv[key] -= 1;
  p.hunger = Math.min(p.maxHunger, p.hunger + (cooked ? 42 : 15));
  return null;
}

export function cookMeat(state) {
  if (!state.nearFire) return 'No campfire near — build one first (C).';
  if (state.inv.meat <= 0) return 'No raw meat to cook.';
  const n = state.inv.meat;
  state.inv.meat = 0;
  state.inv.cooked += n;
  return `Cooked ${n} meat over the fire. (+42 hunger each)`;
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
