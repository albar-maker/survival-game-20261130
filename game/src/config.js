// EMBERFALL — Survive the Wilds: every tuning number, recipe and label in one
// place, so the world, the renderer and the screenshot autopilot agree.
export const WORLD = {
  width: 2400,
  height: 1800,
  dayLengthSeconds: 150,
  winDay: 6,
  nightStart: 0.68,
  duskStart: 0.58,
};

export const PLAYER = {
  radius: 16,
  walkSpeed: 165,
  sprintSpeed: 245,
  sprintStaminaPerSecond: 14,
  staminaRegenPerSecond: 10,
  gatherRange: 52,
  attackRange: 74,
  attackCooldown: 0.45,
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
  maxStamina: 100,
};

export const RATES = {
  hungerPerSecond: 0.32,
  hungerSprintExtra: 0.25,
  warmthNightDrain: 1.6,
  warmthRainExtra: 0.9,
  warmthNearFirePerSecond: 6,
  warmthTorchPerSecond: 1.2,
  warmthShelterDrain: 0.5,
  coldDamagePerSecond: 2.2,
  starveDamagePerSecond: 1.6,
  healPerSecond: 1.1,
  fireFuelPerSecond: 0.55,
  fireWarmRadius: 170,
  shelterWarmRadius: 90,
};

export const WOLF = {
  radius: 14,
  health: 42,
  speed: 172,
  damage: 9,
  attackCooldown: 1.1,
  senseRadius: 520,
  meatDrop: 2,
};

export const BEAR = {
  radius: 24,
  health: 160,
  speed: 118,
  damage: 22,
  attackCooldown: 1.6,
  senseRadius: 380,
  meatDrop: 5,
};

export const GATHER = {
  tree: { secondsHands: 1.4, secondsAxe: 0.65, yield: { wood: 3, fiber: 1 } },
  rock: { secondsHands: 1.8, secondsAxe: 1.8, yield: { stone: 3 } },
  bush: { secondsHands: 0.5, secondsAxe: 0.5, yield: { berry: 3 } },
  mushroom: { secondsHands: 0.5, secondsAxe: 0.5, yield: { mushroom: 2 } },
  grass: { secondsHands: 0.5, secondsAxe: 0.5, yield: { fiber: 2 } },
};

// Crafting recipes: key, name, cost, what it gives, and the hint shown in the panel.
export const RECIPES = [
  { key: '1', id: 'axe', name: 'Stone Axe', cost: { wood: 3, stone: 2 }, gives: 'axe', blurb: 'Chop trees twice as fast' },
  { key: '2', id: 'spear', name: 'Wooden Spear', cost: { wood: 4, stone: 2 }, gives: 'spear', blurb: 'Fight wolves from a safe reach' },
  { key: '3', id: 'campfire', name: 'Campfire', cost: { wood: 5, stone: 3 }, gives: 'structure:campfire', blurb: 'Light, warmth and cooking' },
  { key: '4', id: 'torch', name: 'Torch', cost: { wood: 2, fiber: 1 }, gives: 'torch', blurb: 'Carry light into the dark' },
  { key: '5', id: 'wall', name: 'Spike Wall', cost: { wood: 4 }, gives: 'structure:wall', blurb: 'Wolves cannot pass it' },
  { key: '6', id: 'shelter', name: 'Lean-to Shelter', cost: { wood: 8, fiber: 4 }, gives: 'structure:shelter', blurb: 'Slow the cold, rest fast' },
  { key: '7', id: 'cooked', name: 'Cooked Meat', cost: { meat: 1 }, needsFire: true, gives: 'cooked', blurb: 'Needs a campfire nearby' },
  { key: '8', id: 'bandage', name: 'Fiber Bandage', cost: { fiber: 2 }, gives: 'bandage', blurb: 'Heals 30 health at once' },
  { key: '9', id: 'signalfire', name: 'Signal Fire', cost: { wood: 10, stone: 5 }, gives: 'structure:signalfire', blurb: 'Rescue comes at next dawn' },
];

export const ITEMS = {
  wood: { name: 'Wood', color: '#8a5a2b' },
  stone: { name: 'Stone', color: '#8d99ae' },
  fiber: { name: 'Fiber', color: '#c9b458' },
  berry: { name: 'Berries', color: '#d6455b', food: 16 },
  mushroom: { name: 'Mushroom', color: '#e8e3d3', food: 10 },
  meat: { name: 'Raw Meat', color: '#b3543f', food: 8 },
  cooked: { name: 'Cooked Meat', color: '#e07b39', food: 38, heal: 6 },
  bandage: { name: 'Bandage', color: '#f2ead8', heal: 30 },
  torch: { name: 'Torch', color: '#ff9f1c' },
  axe: { name: 'Stone Axe', color: '#7a6a53' },
  spear: { name: 'Wooden Spear', color: '#a9804f' },
};

export const DAY_NAMES = ['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Rescue Day'];
export const BEST_KEY = 'emberfall-best-days';
export const STEP = 1 / 60;
