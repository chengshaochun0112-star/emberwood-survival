// Keyboard and pointer input. Held keys give a movement vector; one-shot presses (gather,
// attack, eat, build, pause, start) are queued as bit flags and taken once by the loop, so a
// press between two frames is never lost and never counted twice. The pointer gives the mouse
// position in logical view coordinates and one-shot clicks.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_GATHER = 4;
export const ACTION_ATTACK = 8;
export const ACTION_EAT = 16;
export const ACTION_BUILD_MENU = 32;
export const ACTION_BUILD_1 = 64;
export const ACTION_BUILD_2 = 128;
export const ACTION_BUILD_3 = 256;
export const ACTION_MUTE = 512;
export const ACTION_RESTART = 1024;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);

export function createInput(target) {
  const keys = { up: false, down: false, left: false, right: false };
  let actions = 0;
  let mouseX = 0;
  let mouseY = 0;
  let mouseIn = false;

  function keyAction(code) {
    switch (code) {
      case 'Space': return ACTION_ATTACK;
      case 'Enter': return ACTION_CONFIRM;
      case 'KeyE': return ACTION_GATHER;
      case 'KeyF': return ACTION_EAT;
      case 'KeyB': return ACTION_BUILD_MENU;
      case 'Digit1': return ACTION_BUILD_1;
      case 'Digit2': return ACTION_BUILD_2;
      case 'Digit3': return ACTION_BUILD_3;
      case 'KeyM': return ACTION_MUTE;
      case 'KeyR': return ACTION_RESTART;
      case 'KeyP':
      case 'Escape': return ACTION_PAUSE;
      default: return 0;
    }
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) keys.up = true;
    else if (DOWN.has(event.code)) keys.down = true;
    else if (LEFT.has(event.code)) keys.left = true;
    else if (RIGHT.has(event.code)) keys.right = true;
    else {
      const action = keyAction(event.code);
      if (action) {
        if (!event.repeat) actions |= action;
      } else return;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) keys.up = false;
    else if (DOWN.has(event.code)) keys.down = false;
    else if (LEFT.has(event.code)) keys.left = false;
    else if (RIGHT.has(event.code)) keys.right = false;
  });
  window.addEventListener('blur', () => {
    keys.up = keys.down = keys.left = keys.right = false;
  });

  function mousePos(event) {
    const rect = target.getBoundingClientRect();
    mouseX = ((event.clientX - rect.left) / rect.width) * 1280;
    mouseY = ((event.clientY - rect.top) / rect.height) * 720;
  }
  target.addEventListener('pointermove', (event) => {
    mousePos(event);
    mouseIn = true;
  });
  target.addEventListener('pointerdown', (event) => {
    mousePos(event);
    mouseIn = true;
    if (event.button === 0) actions |= ACTION_ATTACK;
  });
  target.addEventListener('pointerleave', () => {
    mouseIn = false;
  });

  return {
    /** Normalised movement vector, {x, y}, from held keys. */
    move() {
      const x = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      const y = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Mouse in logical view coordinates, plus whether it is over the canvas. */
    mouse() {
      return { x: mouseX, y: mouseY, inside: mouseIn };
    },
  };
}
