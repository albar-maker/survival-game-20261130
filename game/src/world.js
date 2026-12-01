// EMBERFALL world: one seeded island, its resources, its structures, its
// wolves and bear, and the survival rules that tick every 1/60 s step.
// The renderer only paints this state; the autopilot only steers it.
import {
  BEAR, GATHER, ITEMS, PLAYER, RATES, RECIPES, STEP, WOLF, WORLD,
} from './config.js';
import { createRandom } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_HURT = 1;
export const EVENT_OVER = 2;
export const EVENT_WON = 4;
export const EVENT_GATHERED = 8;
export const EVENT_CRAFTED = 16;
export const EVENT_WOLF_DIED = 32;

const RESOURCE_SPOTS = [
  ['tree', 64], ['rock', 26], ['bush', 30], ['mushroom', 22], ['grass', 40],
];

export function createWorld(seed) {
  const rng = createRandom(seed);
  const state = freshState(rng);
  return {
    state,
    reset() {
      const next = freshState(createRandom(seed));
      for (const key of Object.keys(state)) delete state[key];
      Object.assign(state, next);
    },
    step(dt, input, silent) {
      return stepWorld(state, dt, input, silent);
    },
    tryCraft(recipeId) {
      return tryCraft(state, recipeId);
    },
    eatBestFood() {
      return eatBestFood(state);
    },
    useBandage() {
      return useBandage(state);
    },
    spawnWolfPack(count, nearDist) {
      spawnWolfPack(state, count, nearDist);
    },
    addLog(message) {
      pushLog(state, message);
    },
  };
}

function freshState(rng) {
  const resources = [];
  for (const [kind, count] of RESOURCE_SPOTS) {
    for (let i = 0; i < count; i += 1) {
      resources.push(makeResource(rng, kind, resources));
    }
  }
  // A lake in the north-west and a clearing at the spawn, kept free of nodes.
  const lake = { x: 420, y: 330, rx: 260, ry: 150 };
  for (const r of resources) {
    if (insideEllipse(r.x, r.y, lake)) {
      r.x = WORLD.width * 0.5 + rng.range(-500, 500);
      r.y = WORLD.height * 0.5 + rng.range(-300, 300);
    }
  }
  const player = {
    x: WORLD.width / 2, y: WORLD.height / 2,
    vx: 0, vy: 0, facing: 1, moving: false, sprinting: false,
    health: PLAYER.maxHealth, hunger: PLAYER.maxHunger,
    warmth: PLAYER.maxWarmth, stamina: PLAYER.maxStamina,
    sneaking: false,
    attackCooldown: 0, swingTime: 0, swingAngle: 0,
    gatherTarget: null, gatherProgress: 0,
    torchLit: false, axe: false, spear: false,
    inv: { wood: 0, stone: 0, fiber: 0, berry: 2, mushroom: 0, meat: 0, cooked: 0, bandage: 0, torch: 0 },
  };
  return {
    seed: 0,
    rng,
    lake,
    day: 1,
    timeInDay: 0,
    weather: 'clear',
    rainTimer: 0,
    player,
    resources,
    structures: [],
    wolves: [],
    bear: null,
    bearSpawned: false,
    particles: [],
    floaters: [],
    log: ['You wake up on a wild island. Gather wood and stone before dark.'],
    score: 0,
    kills: 0,
    gathered: 0,
    crafted: 0,
    firesBuilt: 0,
    phase: 'play',
    causeOfDeath: '',
    signalBuilt: false,
    nightAnnounced: false,
    dawnAnnounced: false,
    wolvesSpawnedTonight: false,
    elapsed: 0,
    swings: 0,
  };
}

function makeResource(rng, kind, placed) {
  for (let tries = 0; tries < 24; tries += 1) {
    const x = rng.range(90, WORLD.width - 90);
    const y = rng.range(90, WORLD.height - 90);
    const nearSpawn = Math.hypot(x - WORLD.width / 2, y - WORLD.height / 2) < 130;
    const crowded = placed.some((o) => Math.hypot(o.x - x, o.y - y) < 46);
    if (!nearSpawn && !crowded) {
      return { kind, x, y, hp: kind === 'tree' ? 3 : kind === 'rock' ? 3 : 1, alive: true, sway: rng.range(0, 6.28) };
    }
  }
  return { kind, x: rng.range(200, WORLD.width - 200), y: rng.range(200, WORLD.height - 200), hp: 1, alive: true, sway: 0 };
}

function insideEllipse(x, y, e) {
  const dx = (x - e.x) / e.rx;
  const dy = (y - e.y) / e.ry;
  return dx * dx + dy * dy < 1;
}

export function dayFraction(state) {
  return state.timeInDay / WORLD.dayLengthSeconds;
}

export function clockText(state) {
  const hours = (6 + dayFraction(state) * 24) % 24;
  const h = Math.floor(hours);
  const m = Math.floor((hours - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function isNight(state) {
  return dayFraction(state) >= WORLD.nightStart;
}

export function isDusk(state) {
  const f = dayFraction(state);
  return f >= WORLD.duskStart && f < WORLD.nightStart;
}

export function darknessLevel(state) {
  const f = dayFraction(state);
  if (f < WORLD.duskStart) return 0;
  if (f < WORLD.nightStart) return (f - WORLD.duskStart) / (WORLD.nightStart - WORLD.duskStart) * 0.55;
  return 0.55 + Math.min(1, (f - WORLD.nightStart) / 0.08) * 0.33;
}

function nearestFire(state, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const s of state.structures) {
    if (s.kind !== 'campfire' && s.kind !== 'signalfire') continue;
    if (s.fuel <= 0) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return { fire: best, dist: bestD };
}

function nearestShelter(state, x, y) {
  let bestD = Infinity;
  for (const s of state.structures) {
    if (s.kind !== 'shelter') continue;
    bestD = Math.min(bestD, Math.hypot(s.x - x, s.y - y));
  }
  return bestD;
}

function pushLog(state, message) {
  state.log.push(message);
  if (state.log.length > 5) state.log.shift();
}

function addFloater(state, x, y, text, color) {
  state.floaters.push({ x, y, text, color, life: 1.1 });
}

function burst(state, x, y, color, n) {
  for (let i = 0; i < n; i += 1) {
    state.particles.push({
      x, y, vx: state.rng.range(-70, 70), vy: state.rng.range(-90, 20),
      life: state.rng.range(0.3, 0.7), color, size: state.rng.range(2, 5),
    });
  }
}

function stepWorld(state, dt, input, silent) {
  if (state.phase !== 'play') return EVENT_NONE;
  let events = EVENT_NONE;
  const p = state.player;
  const f = dayFraction(state);

  // ---- clock, weather, dawn / dusk announcements ----
  state.timeInDay += dt;
  state.elapsed += dt;
  if (state.timeInDay >= WORLD.dayLengthSeconds) {
    state.timeInDay = 0;
    state.day += 1;
    state.wolvesSpawnedTonight = false;
    state.nightAnnounced = false;
    state.rainTimer = 0;
    if (state.signalBuilt) {
      state.phase = 'won';
      state.score += 500;
      pushLog(state, 'A rescue boat saw your signal fire — you are saved!');
      return EVENT_WON;
    }
    if (state.day >= WORLD.winDay) {
      state.phase = 'won';
      state.score += 500;
      pushLog(state, 'Dawn of rescue day — a boat reaches the shore. You survived!');
      return EVENT_WON;
    }
    state.weather = state.rng.chance(0.35) ? 'rain' : 'clear';
    if (!silent) pushLog(state, state.weather === 'rain'
      ? `Day ${state.day} dawns grey and rainy. Fires burn faster.`
      : `Day ${state.day} dawns bright. Keep building.`);
  }
  if (isDusk(state) && !state.dawnAnnounced) {
    state.dawnAnnounced = true;
  }
  if (isNight(state) && !state.nightAnnounced) {
    state.nightAnnounced = true;
    state.dawnAnnounced = false;
    if (!silent) pushLog(state, 'Night falls. Wolves hunt in the dark — stay near firelight.');
    if (!state.wolvesSpawnedTonight) {
      state.wolvesSpawnedTonight = true;
      spawnWolfPack(state, Math.min(2 + state.day, 5));
    }
  }
  if (state.weather === 'rain') {
    state.rainTimer += dt;
    if (state.rng.chance(dt * 6)) {
      state.particles.push({
        x: p.x + state.rng.range(-500, 500), y: p.y - 380,
        vx: -30, vy: 420, life: 1.1, color: '#9db8d6', size: 2,
      });
    }
  }

  // ---- movement ----
  const mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const wantSprint = input.sprint && !input.sneak && p.stamina > 1 && (mx !== 0 || my !== 0);
  const speed = input.sneak ? PLAYER.walkSpeed * 0.55 : wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  const len = Math.hypot(mx, my) || 1;
  p.vx = (mx / len) * speed * (mx || my ? 1 : 0);
  p.vy = (my / len) * speed * (mx || my ? 1 : 0);
  p.moving = mx !== 0 || my !== 0;
  p.sprinting = wantSprint;
  p.sneaking = !!input.sneak && p.moving;
  if (p.moving) p.facing = mx !== 0 ? Math.sign(mx) : p.facing;
  p.x = Math.max(40, Math.min(WORLD.width - 40, p.x + p.vx * dt));
  p.y = Math.max(40, Math.min(WORLD.height - 40, p.y + p.vy * dt));
  if (wantSprint) p.stamina = Math.max(0, p.stamina - PLAYER.sprintStaminaPerSecond * dt);
  else p.stamina = Math.min(PLAYER.maxStamina, p.stamina + PLAYER.staminaRegenPerSecond * dt);

  // ---- needs ----
  p.hunger = Math.max(0, p.hunger - RATES.hungerPerSecond * dt - (wantSprint ? RATES.hungerSprintExtra * dt : 0));
  const near = nearestFire(state, p.x, p.y);
  const nearShelter = nearestShelter(state, p.x, p.y) < RATES.shelterWarmRadius;
  if (isNight(state)) {
    if (near.dist < RATES.fireWarmRadius) p.warmth = Math.min(PLAYER.maxWarmth, p.warmth + RATES.warmthNearFirePerSecond * dt);
    else if (nearShelter) p.warmth = Math.max(0, p.warmth - RATES.warmthShelterDrain * dt);
    else p.warmth = Math.max(0, p.warmth - (RATES.warmthNightDrain + (state.weather === 'rain' ? RATES.warmthRainExtra : 0)) * dt);
  } else if (near.dist < RATES.fireWarmRadius) {
    p.warmth = Math.min(PLAYER.maxWarmth, p.warmth + RATES.warmthNearFirePerSecond * dt);
  } else {
    p.warmth = Math.min(PLAYER.maxWarmth, p.warmth + 1.5 * dt);
  }
  if (p.torchLit) p.warmth = Math.min(PLAYER.maxWarmth, p.warmth + RATES.warmthTorchPerSecond * dt);
  if (p.warmth <= 0) p.health -= RATES.coldDamagePerSecond * dt;
  if (p.hunger <= 0) p.health -= RATES.starveDamagePerSecond * dt;
  if (p.hunger > 60 && p.warmth > 40 && p.health > 0) {
    p.health = Math.min(PLAYER.maxHealth, p.health + RATES.healPerSecond * dt);
  }

  // ---- gathering ----
  p.attackCooldown = Math.max(0, p.attackCooldown - dt);
  p.swingTime = Math.max(0, p.swingTime - dt);
  if (input.action) {
    const target = nearestResource(state, p.x, p.y, PLAYER.gatherRange);
    if (target) {
      const spec = GATHER[target.kind];
      const seconds = target.kind === 'tree' && p.axe ? spec.secondsAxe : spec.secondsHands;
      p.gatherTarget = target;
      p.gatherProgress += dt / seconds;
      if (state.rng.chance(dt * 8)) burst(state, target.x, target.y - 10, '#d8c49a', 1);
      if (p.gatherProgress >= 1) {
        p.gatherProgress = 0;
        p.gatherTarget = null;
        target.hp -= 1;
        for (const [item, n] of Object.entries(spec.yield)) {
          p.inv[item] = (p.inv[item] ?? 0) + n;
          addFloater(state, target.x, target.y - 30, `+${n} ${ITEMS[item].name}`, ITEMS[item].color);
        }
        state.gathered += 1;
        state.score += 5;
        if (target.hp <= 0) {
          target.alive = false;
          burst(state, target.x, target.y, '#7a5c33', 10);
        }
        events |= EVENT_GATHERED;
      }
    } else {
      p.gatherTarget = null;
      p.gatherProgress = 0;
    }
  } else {
    p.gatherTarget = null;
    p.gatherProgress = 0;
  }

  // ---- attack (mouse click away from a resource, or Space) ----
  if (input.attack && p.attackCooldown <= 0) {
    p.attackCooldown = PLAYER.attackCooldown;
    p.swingTime = 0.28;
    p.swingAngle = input.aimAngle ?? (p.facing > 0 ? 0 : Math.PI);
    p.swings += 1;
    const damage = p.spear ? 26 : p.axe ? 20 : 9;
    const range = p.spear ? PLAYER.attackRange + 18 : PLAYER.attackRange;
    let hit = false;
    for (const w of state.wolves) {
      if (w.hp <= 0) continue;
      const d = Math.hypot(w.x - p.x, w.y - p.y);
      if (d < range + WOLF.radius) {
        w.hp -= damage;
        w.x += Math.cos(p.swingAngle) * 26;
        w.y += Math.sin(p.swingAngle) * 26;
        burst(state, w.x, w.y, '#c0392b', 6);
        hit = true;
        if (w.hp <= 0) {
          state.kills += 1;
          state.score += 50;
          p.inv.meat = (p.inv.meat ?? 0) + WOLF.meatDrop;
          addFloater(state, w.x, w.y - 20, `+${WOLF.meatDrop} Raw Meat`, '#b3543f');
          if (!silent) pushLog(state, 'Wolf down! Its meat will feed you — cook it at a fire.');
          events |= EVENT_WOLF_DIED;
        }
      }
    }
    if (state.bear && state.bear.hp > 0) {
      const d = Math.hypot(state.bear.x - p.x, state.bear.y - p.y);
      if (d < range + BEAR.radius) {
        state.bear.hp -= damage;
        burst(state, state.bear.x, state.bear.y, '#c0392b', 8);
        hit = true;
        if (state.bear.hp <= 0) {
          state.kills += 1;
          state.score += 150;
          p.inv.meat = (p.inv.meat ?? 0) + BEAR.meatDrop;
          addFloater(state, state.bear.x, state.bear.y - 30, `+${BEAR.meatDrop} Raw Meat`, '#b3543f');
          if (!silent) pushLog(state, 'The bear is down. That meat will last days.');
          events |= EVENT_WOLF_DIED;
        }
      }
    }
    if (!hit && !silent) {
      // A swing in empty air still costs a little stamina, never health.
      p.stamina = Math.max(0, p.stamina - 2);
    }
  }

  // ---- wolves ----
  for (const w of state.wolves) {
    if (w.hp <= 0) continue;
    w.attackCooldown = Math.max(0, w.attackCooldown - dt);
    const d = Math.hypot(p.x - w.x, p.y - w.y);
    const sense = WOLF.senseRadius * (p.sneaking ? 0.45 : 1);
    const blockedByWall = state.structures.some((s) => s.kind === 'wall' && s.hp > 0
      && Math.hypot(s.x - w.x, s.y - w.y) < 46 && Math.hypot(s.x - p.x, s.y - p.y) < 130);
    const nearFireNow = nearestFire(state, w.x, w.y).dist < 120;
    w.mood = nearFireNow ? 'wary' : d < sense ? 'hunting' : 'prowling';
    if (d < sense && !blockedByWall) {
      const nx = (p.x - w.x) / (d || 1);
      const ny = (p.y - w.y) / (d || 1);
      const nearFire = nearestFire(state, w.x, w.y).dist < 120;
      const spd = nearFire ? WOLF.speed * 0.55 : WOLF.speed;
      w.x += nx * spd * dt;
      w.y += ny * spd * dt;
      w.facing = nx >= 0 ? 1 : -1;
      if (d < WOLF.radius + PLAYER.radius + 6 && w.attackCooldown <= 0) {
        w.attackCooldown = WOLF.attackCooldown;
        p.health -= WOLF.damage;
        burst(state, p.x, p.y, '#e74c3c', 8);
        if (!silent) pushLog(state, 'A wolf bites you! Fight back or run to the fire.');
        events |= EVENT_HURT;
      }
    } else {
      // Wander when nothing to chase.
      w.wanderT -= dt;
      if (w.wanderT <= 0) {
        w.wanderT = state.rng.range(1, 3);
        w.wanderAngle = state.rng.range(0, Math.PI * 2);
      }
      w.x += Math.cos(w.wanderAngle) * 40 * dt;
      w.y += Math.sin(w.wanderAngle) * 40 * dt;
    }
    w.x = Math.max(30, Math.min(WORLD.width - 30, w.x));
    w.y = Math.max(30, Math.min(WORLD.height - 30, w.y));
  }
  state.wolves = state.wolves.filter((w) => w.hp > 0 || w.fade > 0);

  // ---- bear: appears from day 2, patrols the far woods ----
  if (!state.bearSpawned && state.day >= 2) {
    state.bearSpawned = true;
    state.bear = {
      x: p.x + 700, y: p.y - 500, hp: BEAR.health, facing: -1,
      attackCooldown: 0, wanderT: 0, wanderAngle: 0,
    };
    if (!silent) pushLog(state, 'Something big moves in the far trees. A bear.');
  }
  if (state.bear && state.bear.hp > 0) {
    const b = state.bear;
    b.attackCooldown = Math.max(0, b.attackCooldown - dt);
    const d = Math.hypot(p.x - b.x, p.y - b.y);
    if (d < BEAR.senseRadius) {
      b.x += ((p.x - b.x) / (d || 1)) * BEAR.speed * dt;
      b.y += ((p.y - b.y) / (d || 1)) * BEAR.speed * dt;
      if (d < BEAR.radius + PLAYER.radius + 8 && b.attackCooldown <= 0) {
        b.attackCooldown = BEAR.attackCooldown;
        p.health -= BEAR.damage;
        burst(state, p.x, p.y, '#e74c3c', 12);
        if (!silent) pushLog(state, 'The bear mauls you! Run!');
        events |= EVENT_HURT;
      }
    } else {
      b.wanderT -= dt;
      if (b.wanderT <= 0) {
        b.wanderT = state.rng.range(2, 4);
        b.wanderAngle = state.rng.range(0, Math.PI * 2);
      }
      b.x += Math.cos(b.wanderAngle) * 34 * dt;
      b.y += Math.sin(b.wanderAngle) * 34 * dt;
    }
    b.x = Math.max(40, Math.min(WORLD.width - 40, b.x));
    b.y = Math.max(40, Math.min(WORLD.height - 40, b.y));
  }

  // ---- structures: fire fuel, wall decay ----
  for (const s of state.structures) {
    if (s.kind === 'campfire' || s.kind === 'signalfire') {
      const burn = RATES.fireFuelPerSecond * (state.weather === 'rain' ? 1.6 : 1);
      s.fuel = Math.max(0, s.fuel - burn * dt);
      if (s.fuel > 0 && state.rng.chance(dt * 3)) {
        state.particles.push({
          x: s.x + state.rng.range(-6, 6), y: s.y - 8,
          vx: state.rng.range(-8, 8), vy: state.rng.range(-46, -22),
          life: state.rng.range(0.4, 0.9), color: '#ff9f1c', size: state.rng.range(2, 4),
        });
      }
      if (s.fuel <= 0 && s.wasLit) {
        s.wasLit = false;
        if (!silent) pushLog(state, 'Your fire has gone out. Feed it wood (stand close, press F).');
      }
    }
  }

  // ---- particles and floaters ----
  for (const pt of state.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  for (const fl of state.floaters) {
    fl.y -= 26 * dt;
    fl.life -= dt;
  }
  state.floaters = state.floaters.filter((fl) => fl.life > 0);

  // ---- death ----
  if (p.health <= 0) {
    p.health = 0;
    state.phase = 'lost';
    state.causeOfDeath = p.warmth <= 0 ? 'froze in the cold night'
      : p.hunger <= 0 ? 'starved on the island'
        : 'was brought down by the wilds';
    if (!silent) pushLog(state, `You ${state.causeOfDeath}.`);
    return events | EVENT_OVER;
  }
  return events;
}

function nearestResource(state, x, y, range) {
  let best = null;
  let bestD = range;
  for (const r of state.resources) {
    if (!r.alive) continue;
    const d = Math.hypot(r.x - x, r.y - y);
    if (d < bestD) { bestD = d; best = r; }
  }
  return best;
}

function canAfford(inv, cost) {
  return Object.entries(cost).every(([item, n]) => (inv[item] ?? 0) >= n);
}

function tryCraft(state, recipeId) {
  const p = state.player;
  if (state.phase !== 'play') return { ok: false, reason: 'not playing' };
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return { ok: false, reason: 'no such recipe' };
  if (!canAfford(p.inv, recipe.cost)) return { ok: false, reason: 'not enough materials' };
  if (recipe.needsFire) {
    const near = nearestFire(state, p.x, p.y);
    if (!near.fire || near.dist > RATES.fireWarmRadius + 40) {
      return { ok: false, reason: 'needs a lit campfire nearby' };
    }
  }
  for (const [item, n] of Object.entries(recipe.cost)) p.inv[item] -= n;
  const [kind, what] = recipe.gives.split(':');
  if (kind === 'structure') {
    const angle = state.rng.range(0, Math.PI * 2);
    const dist = 70;
    const sx = Math.max(60, Math.min(WORLD.width - 60, p.x + Math.cos(angle) * dist));
    const sy = Math.max(60, Math.min(WORLD.height - 60, p.y + Math.sin(angle) * dist));
    const structure = { kind: what, x: sx, y: sy, hp: what === 'wall' ? 60 : 100, fuel: 100, wasLit: true };
    state.structures.push(structure);
    if (what === 'campfire' || what === 'signalfire') state.firesBuilt += 1;
    if (what === 'signalfire') {
      state.signalBuilt = true;
      pushLog(state, 'Signal fire built! Rescue comes at the next dawn.');
    }
    if (what === 'campfire') pushLog(state, 'Campfire lit — warmth, light and cooking. Feed it with F.');
  } else if (kind === 'cooked' || kind === 'bandage' || kind === 'torch') {
    p.inv[recipe.gives] = (p.inv[recipe.gives] ?? 0) + 1;
    if (recipe.gives === 'torch') p.torchLit = true;
  } else if (recipe.gives === 'axe') {
    p.axe = true;
    p.inv.axe = 1;
  } else if (recipe.gives === 'spear') {
    p.spear = true;
    p.inv.spear = 1;
  }
  state.crafted += 1;
  state.score += 20;
  burst(state, p.x, p.y - 10, '#ffd166', 8);
  pushLog(state, `${recipe.name} crafted.`);
  return { ok: true, recipe };
}

function eatBestFood(state) {
  const p = state.player;
  if (state.phase !== 'play') return false;
  const order = ['cooked', 'berry', 'mushroom', 'meat'];
  for (const item of order) {
    if ((p.inv[item] ?? 0) > 0) {
      p.inv[item] -= 1;
      p.hunger = Math.min(PLAYER.maxHunger, p.hunger + (ITEMS[item].food ?? 0));
      if (ITEMS[item].heal) p.health = Math.min(PLAYER.maxHealth, p.health + ITEMS[item].heal);
      addFloater(state, p.x, p.y - 30, `+${ITEMS[item].food} food`, '#7bc96f');
      pushLog(state, `Ate ${ITEMS[item].name}.`);
      return true;
    }
  }
  pushLog(state, 'Nothing edible in your pack. Gather berries or hunt.');
  return false;
}

function useBandage(state) {
  const p = state.player;
  if (state.phase !== 'play') return false;
  if ((p.inv.bandage ?? 0) <= 0) {
    pushLog(state, 'No bandage. Craft one from 2 fiber.');
    return false;
  }
  p.inv.bandage -= 1;
  p.health = Math.min(PLAYER.maxHealth, p.health + 30);
  addFloater(state, p.x, p.y - 30, '+30 health', '#e74c3c');
  pushLog(state, 'Bandage applied. +30 health.');
  return true;
}

/** A wolf's readable mood, so the player can tell at a glance what it will do next. */
export function wolfMood(wolf) {
  return wolf.mood ?? 'prowling';
}

export function spawnWolfPack(state, count, nearDist) {
  const p = state.player;
  for (let i = 0; i < count; i += 1) {
    const angle = state.rng.range(0, Math.PI * 2);
    const dist = nearDist ?? state.rng.range(420, 620);
    state.wolves.push({
      x: Math.max(40, Math.min(WORLD.width - 40, p.x + Math.cos(angle) * dist)),
      y: Math.max(40, Math.min(WORLD.height - 40, p.y + Math.sin(angle) * dist)),
      hp: WOLF.health, facing: 1, attackCooldown: 0,
      wanderT: 0, wanderAngle: 0, fade: 0,
    });
  }
  pushLog(state, count > 1 ? `${count} wolves howl in the dark…` : 'A wolf howls in the dark…');
}

export function currentObjective(state) {
  const p = state.player;
  if (state.signalBuilt) return 'Signal fire lit — survive until dawn for rescue';
  if (state.day >= WORLD.winDay - 1) return `Final stretch — survive to dawn of Day ${WORLD.winDay}`;
  if (state.firesBuilt === 0) return 'Gather 5 wood + 3 stone, then build a campfire (key 3)';
  if (!p.axe) return 'Craft a stone axe (key 1) to chop faster';
  if (!p.spear && isNight(state)) return 'Night is here — craft a spear (key 2) and stay by the fire';
  if (p.hunger < 45) return 'You are hungry — eat berries (Q) or hunt';
  return 'Stock up, then build a signal fire (key 9) to call rescue';
}

export function feedFire(state) {
  const p = state.player;
  const near = nearestFire(state, p.x, p.y);
  if (!near.fire) return false;
  if (near.dist > RATES.fireWarmRadius) return false;
  if ((p.inv.wood ?? 0) <= 0) {
    pushLog(state, 'No wood to feed the fire.');
    return false;
  }
  p.inv.wood -= 1;
  near.fire.fuel = Math.min(100, near.fire.fuel + 35);
  near.fire.wasLit = true;
  pushLog(state, 'Fed the fire with wood.');
  return true;
}
