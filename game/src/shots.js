// The screenshot scenes behind ?shot=start|day|night|win. Each one stages a real game
// state through the same code paths play uses (reset, give, placeStructure, spawnWolfAt,
// setTime) and then lets the simulation run a short while, so the frame is what the game
// really looks like in that moment and the same seed always gives the same frame.
import { STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

function nearestTree(state) {
  let best = null;
  let bestD = Infinity;
  for (const t of state.trees) {
    const d = Math.hypot(t.x - 1280, t.y - 880);
    if (d < bestD) { bestD = d; best = t; }
  }
  return best;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best score
 * to show. Names: start, day, night, win; any other name is start.
 */
export function stageShot(name, world) {
  const state = world.state;
  world.reset();
  if (name === 'day') {
    world.setTime(1, 34); // mid-afternoon
    world.give('wood', 6);
    world.give('stone', 4);
    world.give('berries', 5);
    const tree = nearestTree(state);
    world.setPlayer(tree.x + 90, tree.y + 70);
    world.placeStructure('campfire', tree.x - 60, tree.y + 130);
    world.say('Chop wood and gather stone — night comes fast.', 6);
    for (let i = 0; i < 45; i += 1) world.step(STEP, { x: 0, y: 0 });
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'night') {
    world.setTime(1, 92); // deep night
    world.give('wood', 9);
    world.give('stone', 6);
    world.give('berries', 3);
    world.give('rawMeat', 2);
    world.setVitals(82, 64);
    const tree = nearestTree(state);
    world.setPlayer(tree.x + 60, tree.y + 90);
    world.placeStructure('campfire', tree.x - 40, tree.y + 150, { fuel: 90 });
    world.placeStructure('shelter', tree.x + 190, tree.y + 40);
    world.placeStructure('trap', tree.x + 240, tree.y + 170);
    world.spawnWolfAt(tree.x - 260, tree.y - 60);
    world.spawnWolfAt(tree.x + 330, tree.y + 240);
    world.spawnWolfAt(tree.x - 120, tree.y + 330);
    world.say('Night falls — wolves are coming! Stay near your campfire.', 6);
    for (let i = 0; i < 30; i += 1) world.step(STEP, { x: 0, y: 0 });
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'win') {
    world.setTime(3, 10); // morning after the third night
    world.give('wood', 12);
    world.give('stone', 5);
    world.give('berries', 4);
    world.give('cookedMeat', 2);
    const tree = nearestTree(state);
    world.setPlayer(tree.x + 80, tree.y + 80);
    world.placeStructure('campfire', tree.x - 50, tree.y + 140, { fuel: 40 });
    world.placeStructure('shelter', tree.x + 180, tree.y + 30);
    state.wolvesKilled = 5;
    state.builtCount = 3;
    state.gatheredCount = 24;
    state.score = 3 * 100 + 5 * 15 + 3 * 10 + 24;
    state.won = true;
    state.message = '';
    state.messageT = 0;
    for (let i = 0; i < 30; i += 1) world.step(STEP, { x: 0, y: 0 });
    state.won = true;
    state.message = '';
    state.messageT = 0;
    return { screen: SCREEN_WIN, best: 3 };
  }
  // start: the title screen over a living daytime world.
  for (let i = 0; i < 300; i += 1) world.step(STEP, { x: 0, y: 0 });
  return { screen: SCREEN_TITLE, best: 0 };
}
