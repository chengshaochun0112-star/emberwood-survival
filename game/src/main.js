// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, play, paused, game over and win.
//
// ?seed=N fixes the world. ?shot=start|day|night|win (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DAWN, EVENT_GATHER, EVENT_HIT, EVENT_NIGHT, EVENT_OVER, EVENT_WIN, EVENT_WOLF_DIE } from './world.js';
import {
  ACTION_ATTACK, ACTION_BUILD_1, ACTION_BUILD_2, ACTION_BUILD_3, ACTION_BUILD_MENU,
  ACTION_CONFIRM, ACTION_EAT, ACTION_GATHER, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART,
  createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');

/** Size the canvas backing store to the window (capped at 2x for sharpness). */
function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
fitCanvas();
window.addEventListener('resize', fitCanvas);
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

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
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, null, 12);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const state = world.state;
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Gather wood and stone before dark.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    const days = won ? 3 : Math.max(0, state.day - 1);
    if (days > best) {
      best = days;
      saveBest(best);
    }
    announce(won ? `You survived Emberwood! Score ${state.score}.` : `Game over. Score ${state.score}. Best ${best} days.`);
    audio.setCrackle(false);
    if (won) audio.win();
    else audio.lose();
  }

  function aimAngle() {
    const m = input.mouse();
    if (m.inside) {
      const cam = renderer.camera(state);
      const wx = m.x + cam.x;
      const wy = m.y + cam.y;
      return Math.atan2(wy - state.player.y, wx - state.player.x);
    }
    return Math.atan2(state.player.faceY, state.player.faceX);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      if (actions & (ACTION_CONFIRM | ACTION_ATTACK)) {
        audio.unlock();
        startGame();
      }
      return;
    }
    if (screen === SCREEN_OVER || screen === SCREEN_WIN) {
      if (actions & (ACTION_RESTART | ACTION_CONFIRM | ACTION_ATTACK)) {
        audio.unlock();
        startGame();
      }
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
        audio.setCrackle(false);
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_BUILD_MENU) {
      state.buildMode = !state.buildMode;
      return;
    }
    if (actions & ACTION_BUILD_1) {
      state.buildMode = true;
      state.buildSel = 'campfire';
      return;
    }
    if (actions & ACTION_BUILD_2) {
      state.buildMode = true;
      state.buildSel = 'shelter';
      return;
    }
    if (actions & ACTION_BUILD_3) {
      state.buildMode = true;
      state.buildSel = 'trap';
      return;
    }
    if (actions & ACTION_GATHER) {
      audio.unlock();
      const result = world.tryInteract();
      if (result === 'cook') audio.cook();
      else if (result === 'fuel' || result === 'relight') audio.build();
      else if (result === 'sleep') audio.dawn();
      else if (result === 'gather') audio.chop();
    }
    if (actions & ACTION_EAT) {
      if (world.tryEat()) audio.eat();
    }
    if (actions & ACTION_ATTACK) {
      audio.unlock();
      if (state.buildMode) {
        const m = input.mouse();
        const cam = renderer.camera(state);
        const result = world.placeAt(m.x + cam.x, m.y + cam.y);
        if (result === 'built') {
          audio.build();
          state.buildMode = false;
        } else if (result === 'poor') {
          state.message = 'Not enough resources for that.';
          state.messageT = 3;
        } else {
          state.message = 'No room to build there.';
          state.messageT = 3;
        }
      } else {
        const result = world.tryAttack(aimAngle());
        if (result === 'hit') audio.hit();
        else if (result === 'swing') audio.swing();
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { x: 0, y: 0 });
      return;
    }
    const events = world.step(STEP, input.move());
    if (events & EVENT_HIT) audio.hurt();
    if (events & EVENT_WOLF_DIE) audio.wolfDie();
    if (events & EVENT_NIGHT) {
      audio.night();
      audio.growl();
    }
    if (events & EVENT_DAWN) audio.dawn();
    if (events & EVENT_GATHER) audio.pickup();
    if (events & EVENT_WIN) {
      endGame(true);
      return;
    }
    if (events & EVENT_OVER) {
      endGame(false);
      return;
    }
    const anyFire = state.structures.some((s) => s.kind === 'campfire' && s.lit);
    audio.setCrackle(anyFire);
  }

  function buildGhost() {
    if (!state.buildMode) return null;
    const m = input.mouse();
    if (!m.inside) return null;
    return { x: m.x, y: m.y };
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(state, screen, best, buildGhost());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      audio.setCrackle(false);
    }
  });

  announce('Emberwood. Press Enter or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
