// main.js — Emberfall Isle: boot, the game loop, screens, clicks and the HUD.
// The game is a complete survival loop in one loop: gather by day, craft by
// dusk, survive the wolves by night, and do it again tomorrow.

import { createWorld, updateWorld, phaseAt, isNight, nearestResource, nearestStructure, WORLD_PX } from './world.js';
import { createPlayer, updatePlayer, damagePlayer, eatBerry, eatMeat, cookMeat } from './player.js';
import { spawnWolf, updateWolves, damageWolf, spawnDeer, updateDeer } from './creatures.js';
import { RECIPES, ITEMS, canCraft, craft, placeStructure, gatherYield, gatherTime } from './crafting.js';
import { draw } from './render.js';
import { ensureAudio, sfx } from './audio.js';
import { createInput, bindInput } from './input.js';
import { applyDebug } from './debug.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);

const state = {
  world: createWorld(),
  player: createPlayer(),
  input: createInput(),
  worldPx: WORLD_PX,
  inv: { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0, cooked: 0 },
  wolves: [],
  deer: [],
  stats: { gathered: 0, crafted: 0, wolvesSlain: 0 },
  started: false,
  paused: false,
  over: false,
  won: false,
  winDay: 3,
  victoryShown: false,
  placing: null,
  isNightNow: false,
  nearFire: false,
  nightAnnounced: false,
  dawnAnnounced: false,
  wolfTimer: 0,
  debugWolves: 0,
  debugCraft: false,
  toastT: null,
  farToastAt: -10, // game-time of the last "move closer" hint
  camera: { x: 0, y: 0 },
  mouseWorld: { x: WORLD_PX / 2, y: WORLD_PX / 2 },
};

state.player.x = WORLD_PX / 2;
state.player.y = WORLD_PX / 2;
for (let i = 0; i < 4; i++) {
  spawnDeer(state, WORLD_PX / 2 + (Math.random() - 0.5) * 700, WORLD_PX / 2 + (Math.random() - 0.5) * 700);
}
applyDebug(state);
if (state.debugWolves > 0) {
  for (let i = 0; i < state.debugWolves; i++) {
    spawnWolf(state, state.player.x + 260 + i * 70, state.player.y - 140 + i * 60);
  }
  state.debugWolves = 0;
}

bindInput(state.input, canvas, onKey);
buildHotbar();
buildRecipes();
$('startbtn').addEventListener('click', startGame);
$('againbtn').addEventListener('click', () => location.reload());
$('continuebtn').addEventListener('click', continueAfterVictory);
if (state.debugCraft) { $('craftpanel').classList.remove('hidden'); }

let last = performance.now();
let now = 0;
requestAnimationFrame(loop);

function loop(t) {
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  if (state.started && !state.paused && !state.over && !state.victoryShown) {
    now += dt;
    update(dt);
  }
  draw(state, ctx, canvas, t);
  // One shared world position for the pointer: the ghost preview and the
  // click that places a structure both read this, so they can never drift.
  state.mouseWorld = { x: state.input.mouse.x + state.camera.x, y: state.input.mouse.y + state.camera.y };
  updateHud();
  requestAnimationFrame(loop);
}

function update(dt) {
  const { world, player } = state;
  // Fresh pointer position for this frame: the click handler and the ghost
  // preview both read mouseWorld, so it must track the pointer now — a
  // click handled with last frame's position would place a frame behind.
  state.mouseWorld = { x: state.input.mouse.x + state.camera.x, y: state.input.mouse.y + state.camera.y };
  updateWorld(world, dt, now);
  const phase = phaseAt(world.time);
  state.isNightNow = isNight(world.time);
  state.nearFire = !!nearestStructure(world, player.x, player.y, 190, 'campfire');

  // Day rolled over: a new day, a fresh chance, and the win check.
  if (world.day > (state.lastDay || 1)) {
    state.lastDay = world.day;
    if (world.day > state.winDay && !state.won) {
      state.won = true;
      state.victoryShown = true;
      showVictory();
      sfx('win');
      // Terminal transition: stop this frame here, so nothing else in the
      // update (damage, wolves, gathering) can run after the victory.
      return;
    } else {
      toast(`🌅 Day ${world.day} — you survived the night!`);
      sfx('dawn');
    }
  }
  if (state.isNightNow && !state.nightAnnounced) {
    state.nightAnnounced = true;
    state.dawnAnnounced = false;
    toast('🌙 Night falls — wolves stir in the dark. Stay near your fire!');
    sfx('night');
    sfx('howl');
  }
  if (!state.isNightNow && state.nightAnnounced && !state.dawnAnnounced) {
    state.dawnAnnounced = true;
    state.nightAnnounced = false;
  }

  updatePlayer(player, state.input.keys, dt, state);
  if (state.over) { showGameOver(); return; }
  updateDeer(state, dt);

  // Wolves hunt only at night, and only while the game is going.
  if (state.isNightNow) {
    state.wolfTimer -= dt;
    const cap = 2 + Math.min(3, world.day);
    if (state.wolfTimer <= 0 && state.wolves.length < cap) {
      state.wolfTimer = 9 + Math.random() * 6;
      const a = Math.random() * Math.PI * 2;
      const wx = Math.max(60, Math.min(state.worldPx - 60, player.x + Math.cos(a) * 560));
      const wy = Math.max(60, Math.min(state.worldPx - 60, player.y + Math.sin(a) * 560));
      spawnWolf(state, wx, wy);
    }
  }
  const bites = updateWolves(state, dt);
  if (state.over) { showGameOver(); return; }
  if (bites > 0) {
    sfx('hurt');
    toast('🐺 A wolf bit you! (-8 health)');
  }

  // Gathering and attacking: hold the LEFT mouse button.
  handleGather(dt);
  handleClick();

  if (state.over) showGameOver();
}

function handleGather(dt) {
  const p = state.player;
  const m = state.input.mouse;
  // Only the left button gathers or attacks. Right-click never does either.
  if (!m.down || m.downButton !== 0 || state.placing) { p.gatherT = 0; p.gatherTarget = null; return; }
  const wx = state.mouseWorld.x, wy = state.mouseWorld.y;
  const wolf = nearestWolf(wx, wy, 70);
  if (wolf) {
    // Attacking a wolf is instant, not a gather — and only up close.
    if (Math.hypot(wolf.x - p.x, wolf.y - p.y) <= 120 && p.attackCd <= 0) {
      p.attackCd = 0.45;
      const dmg = p.hasSpear ? 15 : 5;
      sfx('hit');
      if (damageWolf(state, wolf, dmg)) { sfx('wolfDie'); toast('🐺 Wolf slain! +1 raw meat.'); }
    }
    p.gatherT = 0; p.gatherTarget = null;
    return;
  }
  const target = nearestResource(state.world, wx, wy, 60);
  if (!target) { p.gatherT = 0; p.gatherTarget = null; return; }
  if (Math.hypot(target.x - p.x, target.y - p.y) > 120) {
    p.gatherT = 0; p.gatherTarget = null;
    // A target is there, just out of reach: say so, at most once every
    // couple of seconds, instead of failing silently.
    if (now - state.farToastAt > 2) { state.farToastAt = now; toast('🚶 走近一点再采集'); }
    return;
  }
  if (p.gatherTarget !== target) { p.gatherTarget = target; p.gatherT = 0; }
  p.gatherT += dt / gatherTime(target.kind);
  if (Math.random() < dt * 6) sfx('chop');
  if (p.gatherT >= 1) {
    const gain = gatherYield(target.kind);
    for (const [k, v] of Object.entries(gain)) state.inv[k] += v;
    state.stats.gathered += 1;
    sfx('pickup');
    target.hp -= 1;
    target.regrow = 0; // a successful pick restarts the regrowth delay
    if (target.hp <= 0) {
      if (target.kind === 'bush') {
        // A picked-clean bush stays in the world, visibly empty, until it regrows.
        toast('🫐 Bush picked clean. (+2 berries)');
      } else {
        state.world.resources = state.world.resources.filter((r) => r !== target);
        toast(target.kind === 'tree' ? '🌲 Tree cleared. (+1 wood)' : target.kind === 'rock' ? '🪨 Rock broken. (+1 stone)' : '🌿 Fiber gathered. (+1 fiber)');
      }
    }
    p.gatherT = 0;
    p.gatherTarget = null;
  }
}

function nearestWolf(x, y, maxD) {
  let best = null, bd = maxD;
  for (const w of state.wolves) {
    const d = Math.hypot(w.x - x, w.y - y);
    if (d < bd) { best = w; bd = d; }
  }
  return best;
}

function handleClick() {
  const m = state.input.mouse;
  if (!m.clicked) return;
  const button = m.clickedButton;
  m.clicked = false;
  ensureAudio();
  if (!state.placing) return;
  if (button === 2) {
    // Right-click cancels placement without spending anything.
    state.placing = null;
    $('placehint').classList.add('hidden');
    return;
  }
  if (button !== 0) return;
  const msg = placeStructure(state, state.mouseWorld.x, state.mouseWorld.y);
  if (msg) toast(msg);
  if (state.placing) {
    // Placement failed: keep the mode and the hint, explain why.
    $('placehint').classList.remove('hidden');
  } else {
    if (msg) sfx('craft');
    $('placehint').classList.add('hidden');
  }
}

function onKey(code) {
  ensureAudio();
  if (!state.started) return;
  if (code === 'KeyP') {
    state.paused = !state.paused;
    toast(state.paused ? '⏸ Paused — press P to resume.' : '▶ Back to it.');
    return;
  }
  if (state.paused || state.over || state.victoryShown) return;
  if (code === 'KeyC') {
    $('craftpanel').classList.toggle('hidden');
    return;
  }
  if (code === 'KeyE') {
    // Prefer berries, then cooked meat, then raw. A failure message is
    // shown as-is: no food is eaten, no eating sound, no success toast.
    let msg = null, ate = null;
    if (state.inv.berry > 0) { msg = eatBerry(state); ate = '🫐 Ate a berry. (+26 hunger)'; }
    else if (state.inv.cooked > 0) { msg = eatMeat(state, true); ate = '🍗 Ate cooked meat. (+42 hunger)'; }
    else if (state.inv.meat > 0) { msg = eatMeat(state, false); ate = '🍖 Ate raw meat. (+15 hunger)'; }
    else { msg = 'Nothing to eat — pick berries from the red bushes.'; }
    if (msg) { toast(msg); return; }
    sfx('eat');
    toast(ate);
    return;
  }
  if (code === 'KeyF') {
    const msg = cookMeat(state);
    if (msg) toast(msg);
    if (msg && msg.startsWith('Cooked')) sfx('craft');
    return;
  }
  if (code === 'Escape') {
    state.placing = null;
    $('placehint').classList.add('hidden');
    return;
  }
  const idx = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(code);
  if (idx >= 0) {
    const recipe = RECIPES[idx];
    const msg = craft(state, recipe.id);
    if (msg) toast(msg);
    if (state.placing) $('placehint').classList.remove('hidden');
    else if (msg && !msg.startsWith('Not enough')) sfx('craft');
    return;
  }
}

// ---- HUD ----

function buildHotbar() {
  const bar = $('hotbar');
  bar.innerHTML = '';
  for (const item of ITEMS) {
    const el = document.createElement('div');
    el.className = 'slot';
    el.id = `slot-${item.key}`;
    el.innerHTML = `<div class="ic">${item.icon}</div><div class="nm">${item.name}</div><div class="ct">0</div>`;
    bar.appendChild(el);
  }
}

function buildRecipes() {
  const box = $('recipes');
  box.innerHTML = '';
  RECIPES.forEach((r, i) => {
    const el = document.createElement('div');
    el.className = 'recipe';
    el.id = `recipe-${r.id}`;
    const cost = Object.entries(r.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
    el.innerHTML = `<span class="ric">${r.icon}</span><span><span class="rname">${r.name}</span><br><span class="rcost">${cost} — ${r.blurb}</span></span><span class="rkey">${i + 1}</span>`;
    el.addEventListener('click', () => {
      // Crafting must not mutate the game while paused or after a terminal
      // screen — the same guard onKey() applies to keyboard crafting.
      if (state.paused || state.over || state.victoryShown) return;
      ensureAudio();
      const msg = craft(state, r.id);
      if (msg) toast(msg);
      if (state.placing) $('placehint').classList.remove('hidden');
      else if (msg && !msg.startsWith('Not enough')) sfx('craft');
    });
    box.appendChild(el);
  });
}

function updateHud() {
  const { player, world } = state;
  const hp = Math.max(0, Math.min(player.maxHp, player.hp));
  const hunger = Math.max(0, Math.min(player.maxHunger, player.hunger));
  $('hpfill').style.width = `${hp}%`;
  $('hpnum').textContent = Math.ceil(hp);
  $('hungerfill').style.width = `${hunger}%`;
  $('hungernum').textContent = Math.ceil(hunger);
  const ph = phaseAt(world.time);
  $('daylabel').textContent = `Day ${world.day}`;
  let clockText = `${ph.icon} ${ph.name}`;
  if (!state.isNightNow && world.time < 0.55) {
    // Countdown to nightfall, so the player can plan the first campfire.
    const secs = Math.max(0, Math.ceil((0.55 - world.time) * world.dayLength));
    clockText += ` · Night in ~${secs}s`;
  }
  $('clock').textContent = clockText;
  $('weather').textContent = world.rain.raining ? '🌧️ Rain' : '🌤️ Clear';
  for (const item of ITEMS) {
    const el = $(`slot-${item.key}`);
    if (!el) continue;
    el.querySelector('.ct').textContent = state.inv[item.key];
    el.classList.toggle('low', state.inv[item.key] === 0 && (item.key === 'berry' || item.key === 'wood'));
  }
  for (const r of RECIPES) {
    const el = $(`recipe-${r.id}`);
    if (el) el.classList.toggle('cant', !canCraft(state, r));
  }
  $('objective').textContent = state.won
    ? `🏆 You survived ${state.winDay} days — keep going as long as you like!`
    : `🏕️ Survive ${state.winDay} days on Emberfall Isle — Day ${world.day}`;
}

let toastTimer = null;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.style.opacity = 1;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.opacity = 0; }, 3200);
}

function startGame() {
  ensureAudio();
  state.started = true;
  state.lastDay = 1;
  $('title').classList.add('hidden');
  $('hud').classList.remove('hidden');
  toast('🌲 Hold left click on trees and rocks to gather — press C to craft.');
  sfx('dawn');
}

function showVictory() {
  const v = $('victory');
  $('winstats').innerHTML =
    `<div>📅 Days survived: <b>${state.winDay}</b> &nbsp; 🌲 Gathered: <b>${state.stats.gathered}</b></div>` +
    `<div>🔨 Crafted: <b>${state.stats.crafted}</b> &nbsp; 🐺 Wolves slain: <b>${state.stats.wolvesSlain}</b></div>` +
    `<div>🏕️ Structures standing: <b>${state.world.structures.length}</b></div>`;
  v.classList.remove('hidden');
}

function continueAfterVictory() {
  state.victoryShown = false;
  $('victory').classList.add('hidden');
  toast('🏕️ The isle is yours — for now. Keep surviving!');
}

function showGameOver() {
  $('hud').classList.add('hidden');
  const go = $('gameover');
  go.classList.remove('hidden');
  const won = state.won;
  $('endtitle').textContent = won ? '🏆 You survived — and the isle finally won' : '💀 The isle claims you';
  $('endtext').textContent = `You lasted ${state.world.day} day${state.world.day === 1 ? '' : 's'} on Emberfall Isle${won ? ' — after surviving all three days' : ''}.`;
  $('endstats').innerHTML =
    `<div>🌲 Gathered: <b>${state.stats.gathered}</b> &nbsp; 🔨 Crafted: <b>${state.stats.crafted}</b></div>` +
    `<div>🐺 Wolves slain: <b>${state.stats.wolvesSlain}</b> &nbsp; 🏕️ Structures: <b>${state.world.structures.length}</b></div>`;
}

// Test hook for playtests: the live state, nothing more.
window.__isle = state;
