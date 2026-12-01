// Keyboard and mouse for EMBERFALL: WASD/arrows to move, Shift to sprint,
// C or Ctrl to sneak past wolves, E (hold) to gather, Space or left click to
// F to feed the fire, 1-9 to craft, P pause, M mute, R restart, Enter confirm.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_MUTE = 'mute';
export const ACTION_RESTART = 'restart';
export const ACTION_EAT = 'eat';
export const ACTION_BANDAGE = 'bandage';
export const ACTION_FEED_FIRE = 'feed';
export const ACTION_TORCH = 'torch';

const KEY_ACTIONS = {
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  Enter: ACTION_CONFIRM,
  KeyM: ACTION_MUTE,
  KeyR: ACTION_RESTART,
  KeyQ: ACTION_EAT,
  KeyB: ACTION_BANDAGE,
  KeyF: ACTION_FEED_FIRE,
  KeyT: ACTION_TORCH,
};

export function createInput(canvas, hooks) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, down: false };
  let craftKey = null;

  function keyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    const action = KEY_ACTIONS[event.code];
    if (action) hooks.onAction?.(action);
    if (/^Digit[1-9]$/.test(event.code)) {
      craftKey = event.code.slice(5);
      hooks.onCraft?.(craftKey);
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  }

  function keyUp(event) {
    keys.delete(event.code);
  }

  function mouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  }

  function mouseDown(event) {
    mouseMove(event);
    mouse.down = true;
    hooks.onMouseAttack?.(mouse.x, mouse.y);
  }

  function mouseUp() {
    mouse.down = false;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('mousemove', mouseMove);
  canvas.addEventListener('mousedown', mouseDown);
  window.addEventListener('mouseup', mouseUp);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    // The per-step movement/gather state the world reads.
    read(aimAngle) {
      return {
        up: keys.has('KeyW') || keys.has('ArrowUp'),
        down: keys.has('KeyS') || keys.has('ArrowDown'),
        left: keys.has('KeyA') || keys.has('ArrowLeft'),
        right: keys.has('KeyD') || keys.has('ArrowRight'),
        sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        sneak: keys.has('KeyC') || keys.has('ControlLeft'),
        action: keys.has('KeyE') || mouse.down,
        attack: keys.has('Space') || mouse.down,
        aimAngle,
      };
    },
    mouse,
    // True while the player holds the gather key or the mouse button.
    get gathering() {
      return keys.has('KeyE') || mouse.down;
    },
    destroy() {
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      canvas.removeEventListener('mousemove', mouseMove);
      canvas.removeEventListener('mousedown', mouseDown);
      window.removeEventListener('mouseup', mouseUp);
    },
  };
}
