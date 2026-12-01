// crafting.js — the inventory and the four things you can make from it.
// Gathering feeds crafting, crafting answers the night: fire for light and
// warmth, walls to hold wolves off, a spear to fight back, a torch to carry.

export const RECIPES = [
  { id: 'campfire', name: 'Campfire', icon: '🔥', cost: { wood: 5, stone: 3 }, place: true,
    blurb: 'Light + warmth. Wolves keep their distance.' },
  { id: 'wall', name: 'Wooden Wall', icon: '🪵', cost: { wood: 4 }, place: true,
    blurb: 'Blocks wolves. Build a ring around your fire.' },
  { id: 'spear', name: 'Spear', icon: '🗡️', cost: { wood: 2, stone: 1 }, place: false,
    blurb: 'Attack damage 5 → 15. One is enough.' },
  { id: 'torch', name: 'Torch', icon: '🔦', cost: { wood: 1, fiber: 1 }, place: false,
    blurb: 'Carry light with you through the night.' },
];

export const ITEMS = [
  { key: 'wood', name: 'Wood', icon: '🌲' },
  { key: 'stone', name: 'Stone', icon: '🪨' },
  { key: 'berry', name: 'Berries', icon: '🫐' },
  { key: 'fiber', name: 'Fiber', icon: '🌿' },
  { key: 'meat', name: 'Raw meat', icon: '🍖' },
  { key: 'cooked', name: 'Cooked', icon: '🍗' },
];

import { tileAt } from './world.js';

export const PLACE_RANGE = 120;

export function canCraft(state, recipe) {
  for (const [k, v] of Object.entries(recipe.cost)) {
    if ((state.inv[k] || 0) < v) return false;
  }
  if (recipe.id === 'spear' && state.player.hasSpear) return false;
  if (recipe.id === 'torch' && state.player.hasTorch) return false;
  return true;
}

export function payCost(state, recipe) {
  for (const [k, v] of Object.entries(recipe.cost)) state.inv[k] -= v;
}

// Crafting a placed thing starts placement mode (click the ground to put it
// down) without deducting anything; a carried thing is made at once.
// Returns a message for the toast.
export function craft(state, id) {
  const recipe = RECIPES.find((r) => r.id === id);
  if (!recipe) return null;
  if (!canCraft(state, recipe)) return 'Not enough materials.';
  if (recipe.place) {
    state.placing = id;
    return `Placing ${recipe.name} — hold left click on the ground to put it down.`;
  }
  payCost(state, recipe);
  state.stats.crafted += 1;
  if (id === 'spear') state.player.hasSpear = true;
  if (id === 'torch') state.player.hasTorch = true;
  return `${recipe.icon} Made a ${recipe.name}!`;
}

// One shared validity rule for placement and its ghost preview.
// Returns null when the spot is fine, or a reason string when it is not.
export function placementProblem(state, x, y) {
  const p = state.player;
  if (Math.hypot(x - p.x, y - p.y) > PLACE_RANGE) {
    return 'Too far — place within 120 pixels of yourself.';
  }
  if (x < 60 || y < 60 || x > state.worldPx - 60 || y > state.worldPx - 60) {
    return 'Outside the island — place somewhere on land.';
  }
  if (tileAt(state.world.tiles, x, y) === 3) {
    return 'Too wet — build on dry land, not in the pond.';
  }
  if (state.world.resources.some((r) => Math.hypot(r.x - x, r.y - y) < 34)) {
    return 'Something is already growing there.';
  }
  if (state.world.structures.some((s) => Math.hypot(s.x - x, s.y - y) < 40)) {
    return 'Too close to another structure.';
  }
  return null;
}

// Validate the exact previewed position. On failure the message explains
// why, placement mode stays on, and nothing is spent. On success the cost
// is deducted, the structure lands exactly where the ghost showed it, and
// placement mode ends.
export function placeStructure(state, x, y) {
  const recipe = RECIPES.find((r) => r.id === state.placing);
  if (!recipe) return null;
  const problem = placementProblem(state, x, y);
  if (problem) return problem;
  if (!canCraft(state, recipe)) { return 'Not enough materials.'; }
  payCost(state, recipe);
  state.stats.crafted += 1;
  state.world.structures.push({
    kind: recipe.id, x, y,
    lit: recipe.id === 'campfire',
    flick: Math.random() * 10,
  });
  state.placing = null;
  return recipe.id === 'campfire' ? '🔥 Campfire lit — the dark keeps its distance.' : '🪵 Wall raised.';
}

// What one chop/mine/pick yields, and how long the work takes.
export function gatherYield(kind) {
  if (kind === 'tree') return { wood: 1 };
  if (kind === 'rock') return { stone: 1 };
  if (kind === 'bush') return { berry: 2 };
  return { fiber: 1 }; // tuft
}

export function gatherTime(kind) {
  return kind === 'tuft' ? 0.25 : 0.55;
}
