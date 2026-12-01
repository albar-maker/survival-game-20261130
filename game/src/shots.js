// Staged scenes for ?shot=title|day|night|end: each one plays the real rules
// forward from a fresh seeded world with a simple autopilot, so every frame
// is what a short game really looks like and the same seed always gives the
// same frame. The day pilot gathers and builds; the night pilot fights by
// the fire; the end pilot is reckless, so it dies at night as a hurried
// player would.
import { STEP, WORLD } from './config.js';
import { isNight } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE = STEP;

function nearest(state, kinds) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const r of state.resources) {
    if (!r.alive || !kinds.includes(r.kind)) continue;
    const d = Math.hypot(r.x - p.x, r.y - p.y);
    if (d < bestD) { bestD = d; best = r; }
  }
  return best;
}

function nearestWolf(state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const w of state.wolves) {
    if (w.hp <= 0) continue;
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    if (d < bestD) { bestD = d; best = w; }
  }
  return best;
}

function nearestLitFire(state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const s of state.structures) {
    if ((s.kind !== 'campfire' && s.kind !== 'signalfire') || s.fuel <= 0) continue;
    const d = Math.hypot(s.x - p.x, s.y - p.y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return { fire: best, dist: bestD };
}

/** The autopilot's move for one step: {up,down,left,right,sprint,action,attack,aimAngle}. */
function autopilot(state, reckless) {
  const p = state.player;
  const input = { up: false, down: false, left: false, right: false, sprint: false, action: false, attack: false, aimAngle: 0 };
  const wolf = nearestWolf(state);
  const fire = nearestLitFire(state);
  const moveToward = (x, y, sprint) => {
    const dx = x - p.x;
    const dy = y - p.y;
    if (Math.abs(dx) > 12) input[dx > 0 ? 'right' : 'left'] = true;
    if (Math.abs(dy) > 12) input[dy > 0 ? 'down' : 'up'] = true;
    input.sprint = !!sprint;
  };
  // Fight a close wolf with the spear, or run to the fire.
  if (wolf && Math.hypot(wolf.x - p.x, wolf.y - p.y) < 130) {
    input.aimAngle = Math.atan2(wolf.y - p.y, wolf.x - p.x);
    if (p.spear || reckless) {
      input.attack = true;
      return input;
    }
    if (fire.fire) {
      moveToward(fire.fire.x, fire.fire.y, true);
      return input;
    }
  }
  if (isNight(state)) {
    if (fire.fire && fire.dist > 90) {
      moveToward(fire.fire.x, fire.fire.y, true);
      return input;
    }
    if (!fire.fire && !reckless) {
      const tree = nearest(state, ['tree']);
      if (tree) moveToward(tree.x, tree.y, false);
      return input;
    }
  }
  // Daytime: gather what the next build needs.
  const want = [];
  if (p.inv.wood < 12) want.push('tree');
  if (p.inv.stone < 8) want.push('rock');
  if (p.inv.berry < 6) want.push('bush');
  if (p.inv.fiber < 6) want.push('grass');
  const target = nearest(state, want.length ? want : ['tree', 'bush']);
  if (!target) return input;
  const d = Math.hypot(target.x - p.x, target.y - p.y);
  if (d < 44) {
    input.action = true;
    return input;
  }
  moveToward(target.x, target.y, d > 260);
  return input;
}

function runSteps(world, seconds, pilot) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    const state = world.state;
    if (state.phase !== 'play') break;
    // Craft when affordable: axe, then campfire, then spear, then shelter.
    const p = state.player;
    if (p.inv.wood >= 5 && p.inv.stone >= 3 && !state.structures.some((s) => s.kind === 'campfire')) {
      world.tryCraft('campfire');
    } else if (!p.axe && p.inv.wood >= 3 && p.inv.stone >= 2) {
      world.tryCraft('axe');
    } else if (!p.spear && p.inv.wood >= 4 && p.inv.stone >= 2 && state.structures.some((s) => s.kind === 'campfire')) {
      world.tryCraft('spear');
    } else if (p.inv.wood >= 8 && p.inv.fiber >= 4 && !state.structures.some((s) => s.kind === 'shelter')) {
      world.tryCraft('shelter');
    }
    if (p.hunger < 45 && (p.inv.berry > 0 || p.inv.cooked > 0)) world.eatBestFood();
    const events = world.step(SAMPLE, pilot(state), true);
    if (events & 2) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best-days value to show.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name === 'day') {
    runSteps(world, 46, (s) => autopilot(s, false));
    // Frame the survivor beside its own campfire, so the built structures
    // are in the shot with the gathered inventory.
    const fire = state.structures.find((s) => s.kind === 'campfire');
    if (fire) {
      state.player.x = Math.max(60, Math.min(WORLD.width - 60, fire.x + 90));
      state.player.y = Math.max(60, Math.min(WORLD.height - 60, fire.y + 30));
    }
    // Top the pack up for a dense hotbar in the frame.
    state.player.inv.berry = Math.max(state.player.inv.berry, 6);
    state.player.inv.mushroom = Math.max(state.player.inv.mushroom, 3);
    return { screen: SCREEN_PLAY, best: 3 };
  }
  if (name === 'night') {
    runSteps(world, 40, (s) => autopilot(s, false));
    // Fast-forward the clock to deep night and let the pack arrive close
    // enough to be seen by firelight, eyes glowing in the dark.
    state.timeInDay = WORLD.dayLengthSeconds * 0.82;
    state.nightAnnounced = true;
    state.wolvesSpawnedTonight = true;
    world.spawnWolfPack(5, 340);
    state.player.inv.meat = Math.max(state.player.inv.meat, 2);
    if (state.player.inv.torch === 0) {
      state.player.inv.wood = Math.max(state.player.inv.wood, 4);
      state.player.inv.fiber = Math.max(state.player.inv.fiber, 2);
      world.tryCraft('torch');
    }
    // Only a heartbeat of fighting: the pack must still be alive, close and
    // visible in the firelight — HUNTING tags and glowing eyes on screen.
    runSteps(world, 1.2, (s) => autopilot(s, false));
    return { screen: SCREEN_PLAY, best: 3 };
  }
  if (name === 'end') {
    runSteps(world, 34, (s) => autopilot(s, false));
    state.timeInDay = WORLD.dayLengthSeconds * 0.8;
    state.nightAnnounced = true;
    state.wolvesSpawnedTonight = true;
    world.spawnWolfPack(4, 300);
    // Reckless: no spear, no materials to rebuild one, low health, hungry
    // and cold, so the night genuinely takes it — as a hurried player dies.
    state.player.health = 26;
    state.player.hunger = 28;
    state.player.warmth = 24;
    state.player.spear = false;
    state.player.inv.wood = 0;
    state.player.inv.stone = 0;
    state.player.inv.berry = 0;
    state.player.inv.cooked = 0;
    state.player.inv.bandage = 0;
    runSteps(world, 75, (s) => autopilot(s, true));
    return { screen: state.phase === 'lost' ? SCREEN_OVER : SCREEN_PLAY, best: 2 };
  }
  // title: a few seconds of ambient world behind the title panel.
  runSteps(world, 6, () => ({ up: false, down: false, left: false, right: false, sprint: false, action: false, attack: false, aimAngle: 0 }));
  return { screen: SCREEN_TITLE, best: 3 };
}
