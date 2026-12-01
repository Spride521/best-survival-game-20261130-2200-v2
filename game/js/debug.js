// debug.js — staging knobs for screenshots and playtests, read from the URL
// only (for example ?time=0.7&wolves=3&fire=1). Normal play never sets them,
// and they change nothing about how the game itself works.

export function applyDebug(state) {
  const q = new URLSearchParams(location.search);
  if (!q.toString()) return;
  const w = state.world;
  if (q.has('time')) {
    const t = parseFloat(q.get('time'));
    if (Number.isFinite(t)) w.time = Math.max(0, Math.min(0.99, t));
  }
  if (q.has('give')) {
    for (const part of q.get('give').split(',')) {
      const [k, v] = part.split(':');
      if (k in state.inv) state.inv[k] += parseInt(v || '1', 10);
    }
  }
  if (q.get('fire') === '1') {
    w.structures.push({ kind: 'campfire', x: state.player.x + 130, y: state.player.y + 60, lit: true, flick: 1 });
  }
  if (q.get('wall') === '1') {
    w.structures.push({ kind: 'wall', x: state.player.x + 90, y: state.player.y - 90, lit: false, flick: 0 });
    w.structures.push({ kind: 'wall', x: state.player.x + 170, y: state.player.y - 40, lit: false, flick: 0 });
  }
  if (q.get('rain') === '1') {
    w.rain.raining = true;
    w.rain.until = 1e9;
    w.rain.drops = [];
    for (let i = 0; i < 90; i++) w.rain.drops.push({ x: Math.random() * 1280, y: Math.random() * 720, s: 620 + Math.random() * 260 });
  }
  if (q.has('wolves')) {
    const n = parseInt(q.get('wolves'), 10) || 0;
    state.debugWolves = n;
  }
  if (q.get('craft') === '1') state.debugCraft = true;
  if (q.get('spear') === '1') state.player.hasSpear = true;
  if (q.get('torch') === '1') state.player.hasTorch = true;
}
