// EMBERFALL boot and loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between title, play, paused, game-over and rescued screens, with a DOM
// crafting panel beside the canvas and DOM overlays for the title and ends.
//
// ?seed=N fixes the island. ?shot=title|day|night|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, ITEMS, RECIPES, STEP, WORLD } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_HURT, EVENT_OVER, EVENT_WON, currentObjective, feedFire } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const VIEW_W = 1280;
const VIEW_H = 720;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : (shot ? 7 : Math.floor(Math.random() * 4294967296));

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlaySub = document.getElementById('overlay-sub');
const overlayText = document.getElementById('overlay-text');
const overlayStats = document.getElementById('overlay-stats');
const btnMain = document.getElementById('btn-main');
const bestLine = document.getElementById('best-line');
const craftPanel = document.getElementById('craft-panel');
const craftList = document.getElementById('craft-list');
const btnMute = document.getElementById('btn-mute');

const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas, {
  onAction(action) {
    handleAction(action);
  },
  onCraft(key) {
    const recipe = RECIPES.find((r) => r.key === key);
    if (recipe) doCraft(recipe.id);
  },
});

let screen = SCREEN_TITLE;
let best = readBest();
let lastNight = false;
let craftTimer = 0;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best then lasts this visit only.
  }
}

function announce(message) {
  status.textContent = message;
}

function costText(recipe) {
  return Object.entries(recipe.cost)
    .map(([item, n]) => `${n} ${ITEMS[item].name}`)
    .join(' + ');
}

function buildCraftPanel() {
  craftList.innerHTML = '';
  for (const recipe of RECIPES) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'craft-btn';
    button.dataset.recipe = recipe.id;
    button.innerHTML = `<b>[${recipe.key}] ${recipe.name} — ${costText(recipe)}</b><i>${recipe.blurb}</i>`;
    button.addEventListener('click', () => doCraft(recipe.id));
    craftList.appendChild(button);
  }
}

function refreshCraftPanel() {
  const p = world.state.player;
  for (const button of craftList.querySelectorAll('.craft-btn')) {
    const recipe = RECIPES.find((r) => r.id === button.dataset.recipe);
    const afford = Object.entries(recipe.cost).every(([item, n]) => (p.inv[item] ?? 0) >= n);
    button.disabled = !afford || screen !== SCREEN_PLAY;
    button.classList.toggle('afford', afford);
  }
}

function doCraft(recipeId) {
  if (screen !== SCREEN_PLAY) return;
  const result = world.tryCraft(recipeId);
  if (result.ok) {
    audio.craft();
    announce(`${result.recipe.name} crafted.`);
  } else {
    announce(`Cannot craft: ${result.reason}.`);
  }
}

function showOverlay(kind) {
  const state = world.state;
  overlay.classList.remove('hidden');
  craftPanel.classList.add('hidden');
  if (kind === SCREEN_TITLE) {
    overlayTitle.textContent = 'EMBERFALL';
    overlaySub.textContent = 'Survive the Wilds — 5 days on a wild island';
    overlayText.innerHTML = 'You wake up alone on a wild island. Gather <b>wood, stone, fiber and berries</b>, '
      + 'build a <b>campfire</b> before the first night, fight off the <b>wolves</b>, and raise a '
      + '<b>signal fire</b> to call rescue — or simply outlast 5 days. Hunger, cold and teeth are all against you.';
    overlayStats.innerHTML = `Days survived: <b>${state.day}</b> &nbsp;·&nbsp; Score: <b>${state.score}</b>`;
    btnMain.textContent = '▶ START SURVIVING';
  } else if (kind === SCREEN_OVER) {
    overlayTitle.textContent = 'YOU DID NOT SURVIVE';
    overlaySub.textContent = `Day ${state.day} — you ${state.causeOfDeath}`;
    overlayText.textContent = 'The island keeps what it takes. Gather faster, build earlier, and never face the night without fire.';
    overlayStats.innerHTML = statsHtml(state);
    btnMain.textContent = '↻ TRY AGAIN';
  } else if (kind === SCREEN_WON) {
    overlayTitle.textContent = 'RESCUED — YOU SURVIVED!';
    overlaySub.textContent = `You outlasted the wilds for ${state.day} day${state.day === 1 ? '' : 's'}`;
    overlayText.textContent = 'A boat answers your signal and carries you home. The island is behind you — the story is yours to tell.';
    overlayStats.innerHTML = statsHtml(state);
    btnMain.textContent = '↻ SURVIVE AGAIN';
  }
  bestLine.textContent = best > 0 ? `Best run: survived ${best} day${best === 1 ? '' : 's'} · Can you beat it?` : 'First run — good luck out there.';
}

function statsHtml(state) {
  const p = state.player;
  return `Days survived: <b>${state.day}</b> &nbsp;·&nbsp; Score: <b>${state.score}</b><br>`
    + `Gathered: <b>${state.gathered}</b> &nbsp;·&nbsp; Crafted: <b>${state.crafted}</b> &nbsp;·&nbsp; Wolves slain: <b>${state.kills}</b><br>`
    + `Wood ${p.inv.wood} · Stone ${p.inv.stone} · Berries ${p.inv.berry} · Meat ${p.inv.meat}`;
}

function hideOverlay() {
  overlay.classList.add('hidden');
  craftPanel.classList.remove('hidden');
}

function startGame() {
  audio.unlock();
  world.reset();
  screen = SCREEN_PLAY;
  lastNight = false;
  hideOverlay();
  announce('Playing. Gather wood and stone before dark.');
}

function endGame(won) {
  const state = world.state;
  best = Math.max(best, state.day);
  saveBest(best);
  screen = won ? SCREEN_WON : SCREEN_OVER;
  if (won) audio.win();
  else audio.lose();
  showOverlay(screen);
  announce(won ? `Rescued after ${state.day} days!` : `You did not survive day ${state.day}.`);
}

function handleAction(action) {
  if (action === 'mute') {
    const muted = audio.toggleMute();
    btnMute.textContent = muted ? '🔇' : '🔊';
    return;
  }
  if (action === 'confirm') {
    if (screen !== SCREEN_PLAY) startGame();
    return;
  }
  if (action === 'restart') {
    if (screen !== SCREEN_TITLE) startGame();
    return;
  }
  if (action === 'pause') {
    if (screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    return;
  }
  if (screen !== SCREEN_PLAY) return;
  if (action === 'eat') {
    if (world.eatBestFood()) audio.eat();
    return;
  }
  if (action === 'bandage') {
    if (world.useBandage()) audio.eat();
    return;
  }
  if (action === 'feed') {
    if (feedFire(world.state)) audio.fire();
    return;
  }
  if (action === 'torch') {
    const p = world.state.player;
    if ((p.inv.torch ?? 0) > 0) {
      p.torchLit = !p.torchLit;
      announce(p.torchLit ? 'Torch lit.' : 'Torch put out.');
    }
  }
}

btnMain.addEventListener('click', startGame);
btnMute.addEventListener('click', () => handleAction('mute'));

function aimAngle() {
  const p = world.state.player;
  const camX = Math.max(0, Math.min(WORLD.width - VIEW_W, p.x - VIEW_W / 2));
  const camY = Math.max(0, Math.min(WORLD.height - VIEW_H, p.y - VIEW_H / 2));
  const sx = p.x - camX;
  const sy = p.y - camY;
  return Math.atan2(input.mouse.y - sy, input.mouse.x - sx);
}

function runShot(name) {
  buildCraftPanel();
  const scene = stageShot(name, world);
  screen = scene.screen;
  best = scene.best;
  if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WON) {
    showOverlay(screen);
  } else {
    hideOverlay();
  }
  refreshCraftPanel();
  let painted = 0;
  function paint() {
    renderer.draw(world.state, screen, {
      muted: audio.muted,
      objective: currentObjective(world.state),
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  buildCraftPanel();
  showOverlay(SCREEN_TITLE);
  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    if (screen === SCREEN_PLAY) {
      accumulator += elapsed;
      let guard = 0;
      while (accumulator >= STEP && guard < 20) {
        const events = world.step(STEP, input.read(aimAngle()), false);
        accumulator -= STEP;
        guard += 1;
        if (events & EVENT_HURT) audio.hurt();
        if (events & 8) audio.chop();
        if (events & EVENT_OVER) endGame(false);
        if (events & EVENT_WON) endGame(true);
      }
      const nightNow = world.state.timeInDay / WORLD.dayLengthSeconds >= 0.68;
      if (nightNow && !lastNight) audio.howl();
      lastNight = nightNow;
    } else if (screen === SCREEN_PAUSED) {
      // World frozen; renderer still paints the frozen frame.
    } else {
      renderer.tick();
    }
    craftTimer += elapsed;
    if (craftTimer > 0.25) {
      craftTimer = 0;
      refreshCraftPanel();
    }
    renderer.draw(world.state, screen, {
      muted: audio.muted,
      objective: currentObjective(world.state),
    });
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
