// Emberwood's rules and state, with no drawing and no browser in it: the player, the world
// of trees, rocks and berry bushes, gathering, building, wolves, the day/night cycle, hunger
// and health, and the win/lose conditions. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react (and play sounds) without the world knowing
// about screens or sound. Nothing here allocates after createWorld returns, except the small
// particle and floater pools, which are reused.

import {
  BUILD, DAY_LENGTH, DAYLIGHT, FIRE, FOOD, GATHER, PLAYER, SCORE, WOLF, WIN_DAYS, WORLD,
} from './config.js';

export const EVENT_HIT = 1;
export const EVENT_WOLF_DIE = 2;
export const EVENT_NIGHT = 4;
export const EVENT_DAWN = 8;
export const EVENT_WIN = 16;
export const EVENT_OVER = 32;
export const EVENT_EAT = 64;
export const EVENT_BUILD = 128;
export const EVENT_GATHER = 256;

const POND = { x: 430, y: 330, rx: 270, ry: 150 };
const SPAWN = { x: 1280, y: 880 };

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createWorld(random) {
  const player = {
    x: SPAWN.x, y: SPAWN.y, faceX: 0, faceY: 1, health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger, attackCd: 0, hurtCd: 0, swingT: 0, swingAngle: 0,
    walkPhase: 0, moving: false,
  };
  const inv = { wood: 0, stone: 0, berries: 0, rawMeat: 0, cookedMeat: 0 };
  const trees = [];
  const rocks = [];
  const bushes = [];
  const decor = [];
  const structures = [];
  const wolves = [];
  const particles = [];
  const floaters = [];
  for (let i = 0; i < 160; i += 1) particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 2, color: '#fff', gravity: 0 });
  for (let i = 0; i < 24; i += 1) floaters.push({ active: false, x: 0, y: 0, text: '', life: 0, color: '#fff' });

  const state = {
    player, inv, trees, rocks, bushes, decor, structures, wolves, particles, floaters,
    day: 1, timeOfDay: 20, nightFactor: 0, score: 0, wolvesKilled: 0, builtCount: 0,
    gatheredCount: 0, message: '', messageT: 0, buildMode: false, buildSel: 'campfire',
    channel: null, gameOver: false, won: false, elapsed: 0, pond: POND,
  };

  function inPond(x, y, pad) {
    const dx = (x - POND.x) / (POND.rx + pad);
    const dy = (y - POND.y) / (POND.ry + pad);
    return dx * dx + dy * dy < 1;
  }

  function freeSpot(minSpawnDist) {
    for (let tries = 0; tries < 40; tries += 1) {
      const x = 90 + random() * (WORLD.width - 180);
      const y = 90 + random() * (WORLD.height - 180);
      if (inPond(x, y, 30)) continue;
      if (dist(x, y, SPAWN.x, SPAWN.y) < minSpawnDist) continue;
      let ok = true;
      for (const t of trees) if (dist(x, y, t.x, t.y) < 70) { ok = false; break; }
      if (!ok) continue;
      for (const r of rocks) if (dist(x, y, r.x, r.y) < 60) { ok = false; break; }
      if (ok) return { x, y };
    }
    return { x: 200 + random() * (WORLD.width - 400), y: 200 + random() * (WORLD.height - 400) };
  }

  function reset() {
    player.x = SPAWN.x;
    player.y = SPAWN.y;
    player.faceX = 0;
    player.faceY = 1;
    player.health = PLAYER.maxHealth;
    player.hunger = PLAYER.maxHunger;
    player.attackCd = 0;
    player.hurtCd = 0;
    player.swingT = 0;
    player.walkPhase = 0;
    player.moving = false;
    inv.wood = 0;
    inv.stone = 0;
    inv.berries = 0;
    inv.rawMeat = 0;
    inv.cookedMeat = 0;
    trees.length = 0;
    rocks.length = 0;
    bushes.length = 0;
    decor.length = 0;
    structures.length = 0;
    wolves.length = 0;
    for (const p of particles) p.active = false;
    for (const f of floaters) f.active = false;
    state.day = 1;
    state.timeOfDay = 20;
    state.nightFactor = 0;
    state.score = 0;
    state.wolvesKilled = 0;
    state.builtCount = 0;
    state.gatheredCount = 0;
    state.message = 'Gather wood and stone before dark. Wolves hunt at night.';
    state.messageT = 6;
    state.buildMode = false;
    state.buildSel = 'campfire';
    state.channel = null;
    state.gameOver = false;
    state.won = false;
    state.elapsed = 0;

    for (let i = 0; i < 42; i += 1) {
      const s = freeSpot(120);
      trees.push({ x: s.x, y: s.y, kind: random() < 0.6 ? 'pine' : 'oak', hits: 0, maxHits: GATHER.treeHits, shake: 0, sway: random() * Math.PI * 2 });
    }
    for (let i = 0; i < 18; i += 1) {
      const s = freeSpot(120);
      rocks.push({ x: s.x, y: s.y, hits: 0, maxHits: GATHER.rockHits, size: 16 + random() * 14, shake: 0 });
    }
    for (let i = 0; i < 14; i += 1) {
      const s = freeSpot(140);
      bushes.push({ x: s.x, y: s.y, berries: GATHER.bushBerries, regrow: 0 });
    }
    for (let i = 0; i < 260; i += 1) {
      const x = 40 + random() * (WORLD.width - 80);
      const y = 40 + random() * (WORLD.height - 80);
      if (inPond(x, y, 10)) continue;
      const roll = random();
      decor.push({
        x, y,
        kind: roll < 0.55 ? 'tuft' : roll < 0.8 ? 'flower' : roll < 0.93 ? 'dirt' : 'mushroom',
        hue: random(),
        size: 0.7 + random() * 0.7,
      });
    }
  }

  function freeParticle() {
    for (const p of particles) if (!p.active) return p;
    return null;
  }

  function burst(x, y, color, count, speed, size, gravity) {
    for (let i = 0; i < count; i += 1) {
      const p = freeParticle();
      if (!p) return;
      const a = random() * Math.PI * 2;
      const s = speed * (0.4 + random() * 0.8);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * s;
      p.vy = Math.sin(a) * s - speed * 0.3;
      p.max = 0.4 + random() * 0.5;
      p.life = p.max;
      p.size = size * (0.7 + random() * 0.6);
      p.color = color;
      p.gravity = gravity || 0;
    }
  }

  function floater(x, y, text, color) {
    for (const f of floaters) {
      if (f.active) continue;
      f.active = true;
      f.x = x;
      f.y = y;
      f.text = text;
      f.life = 1.4;
      f.color = color || '#fff';
      return;
    }
  }

  function say(text, seconds) {
    state.message = text;
    state.messageT = seconds || 4;
  }

  function isNight() {
    return state.timeOfDay >= DAYLIGHT;
  }

  function litFires() {
    return structures.filter((s) => s.kind === 'campfire' && s.lit);
  }

  function nearFire(radius) {
    for (const s of litFires()) if (dist(player.x, player.y, s.x, s.y) < radius) return s;
    return null;
  }

  function nearestResource() {
    let best = null;
    let bestD = 96;
    for (const t of trees) {
      if (t.hits >= t.maxHits) continue;
      const d = dist(player.x, player.y, t.x, t.y);
      if (d < bestD) { bestD = d; best = { kind: 'tree', ref: t }; }
    }
    for (const r of rocks) {
      if (r.hits >= r.maxHits) continue;
      const d = dist(player.x, player.y, r.x, r.y);
      if (d < bestD) { bestD = d; best = { kind: 'rock', ref: r }; }
    }
    for (const b of bushes) {
      if (b.berries <= 0) continue;
      const d = dist(player.x, player.y, b.x, b.y);
      if (d < bestD) { bestD = d; best = { kind: 'bush', ref: b }; }
    }
    return best;
  }

  function gatherHit(target) {
    const ref = target.ref;
    if (target.kind === 'tree') {
      ref.hits += 1;
      ref.shake = 0.25;
      inv.wood += 1;
      state.gatheredCount += 1;
      burst(ref.x, ref.y - 20, '#8a6b48', 6, 90, 3, 200);
      floater(ref.x, ref.y - 46, '+1 Wood', '#ffd23e');
      if (ref.hits >= ref.maxHits) floater(ref.x, ref.y - 66, 'Tree felled!', '#fff');
    } else if (target.kind === 'rock') {
      ref.hits += 1;
      ref.shake = 0.25;
      inv.stone += 1;
      state.gatheredCount += 1;
      burst(ref.x, ref.y - 10, '#b9bec6', 6, 90, 3, 220);
      floater(ref.x, ref.y - 40, '+1 Stone', '#dfe3e8');
      if (ref.hits >= ref.maxHits) floater(ref.x, ref.y - 60, 'Rock broken!', '#fff');
    } else {
      inv.berries += ref.berries;
      state.gatheredCount += ref.berries;
      burst(ref.x, ref.y - 10, '#c0392b', 8, 70, 3, 160);
      floater(ref.x, ref.y - 40, `+${ref.berries} Berries`, '#ff7b7b');
      ref.berries = 0;
      ref.regrow = GATHER.bushRegrow;
    }
  }

  /** Start (or continue) gathering the nearest resource. Returns true if gathering. */
  function tryGather() {
    const target = nearestResource();
    if (!target) return false;
    state.channel = { target, t: 0, need: GATHER.channel };
    return true;
  }

  /** Interact: shelter sleep, cooking, fire fuel, then gathering. Returns an event string. */
  function tryInteract() {
    // Sleep in a shelter at night.
    for (const s of structures) {
      if (s.kind === 'shelter' && dist(player.x, player.y, s.x, s.y) < 90 && isNight()) {
        state.timeOfDay = DAY_LENGTH;
        player.health = Math.min(PLAYER.maxHealth, player.health + 35);
        player.hunger = Math.max(0, player.hunger - 25);
        say('You slept through the night. Dawn breaks over Emberwood.', 5);
        return 'sleep';
      }
    }
    const fire = nearFire(110);
    if (fire) {
      if (inv.rawMeat > 0) {
        inv.rawMeat -= 1;
        inv.cookedMeat += 1;
        burst(fire.x, fire.y - 10, '#ffd23e', 8, 60, 3, -40);
        floater(fire.x, fire.y - 50, 'Cooked Meat!', '#ffd23e');
        return 'cook';
      }
      if (inv.wood > 0) {
        inv.wood -= 1;
        fire.fuel += FIRE.fuelPerWood;
        floater(fire.x, fire.y - 50, '+30s Fire', '#ff9d2e');
        return 'fuel';
      }
    }
    if (fire && !fire.lit && inv.wood > 0) {
      inv.wood -= 1;
      fire.lit = true;
      fire.fuel = FIRE.fuelPerWood;
      return 'relight';
    }
    if (tryGather()) return 'gather';
    return null;
  }

  /** Eat the best food on hand: cooked meat first, then berries, then raw meat. */
  function tryEat() {
    if (inv.cookedMeat > 0) {
      inv.cookedMeat -= 1;
      player.hunger = Math.min(PLAYER.maxHunger, player.hunger + FOOD.cookedMeatHunger);
      player.health = Math.min(PLAYER.maxHealth, player.health + FOOD.cookedMeatHeal);
      floater(player.x, player.y - 30, `+${FOOD.cookedMeatHunger} Hunger`, '#ffd23e');
      return true;
    }
    if (inv.berries > 0) {
      inv.berries -= 1;
      player.hunger = Math.min(PLAYER.maxHunger, player.hunger + FOOD.berryHunger);
      floater(player.x, player.y - 30, `+${FOOD.berryHunger} Hunger`, '#ff7b7b');
      return true;
    }
    if (inv.rawMeat > 0) {
      inv.rawMeat -= 1;
      player.hunger = Math.min(PLAYER.maxHunger, player.hunger + FOOD.rawMeatHunger);
      player.health = Math.max(1, player.health - FOOD.rawMeatHurt);
      floater(player.x, player.y - 30, 'Raw meat... -3 HP', '#e5484d');
      return true;
    }
    say('Nothing to eat. Gather berries from bushes.', 3);
    return false;
  }

  function canAfford(kind) {
    const cost = BUILD[kind];
    return inv.wood >= (cost.wood || 0) && inv.stone >= (cost.stone || 0);
  }

  function spotFree(x, y, kind) {
    if (x < 60 || y < 60 || x > WORLD.width - 60 || y > WORLD.height - 60) return false;
    if (inPond(x, y, 40)) return false;
    for (const t of trees) if (dist(x, y, t.x, t.y) < 56) return false;
    for (const r of rocks) if (dist(x, y, r.x, r.y) < 50) return false;
    for (const s of structures) if (dist(x, y, s.x, s.y) < 90) return false;
    if (dist(x, y, player.x, player.y) < (kind === 'shelter' ? 70 : 50)) return false;
    return true;
  }

  /** Place the selected building at world position (wx, wy). Returns 'built' | 'poor' | 'blocked'. */
  function placeAt(wx, wy) {
    const kind = state.buildSel;
    if (!canAfford(kind)) return 'poor';
    if (!spotFree(wx, wy, kind)) return 'blocked';
    const cost = BUILD[kind];
    inv.wood -= cost.wood || 0;
    inv.stone -= cost.stone || 0;
    const s = { kind, x: wx, y: wy, fuel: kind === 'campfire' ? FIRE.fuelStart : 0, lit: kind === 'campfire', hp: kind === 'trap' ? 1 : 0 };
    structures.push(s);
    state.builtCount += 1;
    burst(wx, wy - 10, '#ffd23e', 10, 80, 3, 120);
    floater(wx, wy - 40, `${cost.name} built!`, '#ffd23e');
    if (kind === 'campfire') say('Campfire lit! Its light keeps wolves away. Press E near it to cook meat.', 5);
    if (kind === 'shelter') say('Shelter built! Press E beside it at night to sleep until dawn.', 5);
    return 'built';
  }

  function spawnWolf(x, y) {
    const hp = WOLF.baseHp + WOLF.hpPerDay * (state.day - 1);
    wolves.push({
      x, y, hp, maxHp: hp, speed: WOLF.speed + WOLF.speedPerDay * (state.day - 1),
      biteCd: 0, state: 'chase', phase: random() * Math.PI * 2, hurtT: 0,
    });
  }

  function spawnNightWolves() {
    const count = Math.min(6 - wolves.length, 2 + state.day);
    for (let i = 0; i < count; i += 1) {
      // Spawn at a world edge, away from the player.
      const edge = Math.floor(random() * 4);
      let x = 60;
      let y = 60;
      if (edge === 0) { x = 60 + random() * (WORLD.width - 120); y = 60; }
      else if (edge === 1) { x = 60 + random() * (WORLD.width - 120); y = WORLD.height - 60; }
      else if (edge === 2) { x = 60; y = 60 + random() * (WORLD.height - 120); }
      else { x = WORLD.width - 60; y = 60 + random() * (WORLD.height - 120); }
      if (dist(x, y, player.x, player.y) < 420) {
        x = WORLD.width - x;
        y = WORLD.height - y;
      }
      spawnWolf(x, y);
    }
  }

  /** Swing the axe toward angle. Hits wolves in range and arc. Returns 'swing' | 'cooldown'. */
  function tryAttack(angle) {
    if (player.attackCd > 0) return 'cooldown';
    player.attackCd = PLAYER.attackCooldown;
    player.swingT = 0.22;
    player.swingAngle = angle;
    player.faceX = Math.cos(angle);
    player.faceY = Math.sin(angle);
    let hitAny = false;
    for (const w of wolves) {
      const d = dist(player.x, player.y, w.x, w.y);
      if (d > PLAYER.attackRange + WOLF.radius) continue;
      const wa = Math.atan2(w.y - player.y, w.x - player.x);
      let diff = Math.abs(wa - angle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > PLAYER.attackArc / 2 + 0.35) continue;
      w.hp -= PLAYER.attackDamage;
      w.hurtT = 0.2;
      burst(w.x, w.y - 8, '#ff5a4d', 7, 110, 3, 140);
      hitAny = true;
      if (w.hp <= 0) {
        w.dead = true;
        inv.rawMeat += WOLF.meatDrop;
        state.wolvesKilled += 1;
        floater(w.x, w.y - 30, '+1 Raw Meat', '#e8b98a');
        say('Wolf driven off! Cook its meat at a campfire.', 4);
      }
    }
    // Chopping a nearby tree with the axe also gathers a little wood.
    if (!hitAny) {
      for (const t of trees) {
        if (t.hits >= t.maxHits) continue;
        if (dist(player.x, player.y, t.x, t.y) < 90) {
          t.shake = 0.25;
          burst(t.x, t.y - 20, '#8a6b48', 4, 70, 3, 180);
          break;
        }
      }
    }
    return hitAny ? 'hit' : 'swing';
  }

  function updateScore() {
    state.score = (state.day - 1) * SCORE.day + state.wolvesKilled * SCORE.wolf
      + state.builtCount * SCORE.built + state.gatheredCount * SCORE.gathered;
  }

  function collide() {
    // World bounds.
    player.x = clamp(player.x, 24, WORLD.width - 24);
    player.y = clamp(player.y, 24, WORLD.height - 24);
    // Pond: push out of the ellipse.
    const dx = (player.x - POND.x) / (POND.rx + PLAYER.radius);
    const dy = (player.y - POND.y) / (POND.ry + PLAYER.radius);
    const d2 = dx * dx + dy * dy;
    if (d2 < 1 && d2 > 0.0001) {
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      player.x = POND.x + nx * (POND.rx + PLAYER.radius);
      player.y = POND.y + ny * (POND.ry + PLAYER.radius);
    }
    // Tree trunks and rocks.
    for (const t of trees) {
      if (t.hits >= t.maxHits) continue;
      const d = dist(player.x, player.y, t.x, t.y);
      if (d < PLAYER.radius + 13 && d > 0.01) {
        player.x = t.x + ((player.x - t.x) / d) * (PLAYER.radius + 13);
        player.y = t.y + ((player.y - t.y) / d) * (PLAYER.radius + 13);
      }
    }
    for (const r of rocks) {
      if (r.hits >= r.maxHits) continue;
      const d = dist(player.x, player.y, r.x, r.y);
      if (d < PLAYER.radius + r.size * 0.7 && d > 0.01) {
        player.x = r.x + ((player.x - r.x) / d) * (PLAYER.radius + r.size * 0.7);
        player.y = r.y + ((player.y - r.y) / d) * (PLAYER.radius + r.size * 0.7);
      }
    }
    for (const s of structures) {
      if (s.kind === 'trap') continue;
      const d = dist(player.x, player.y, s.x, s.y);
      const rad = s.kind === 'shelter' ? 46 : 26;
      if (d < PLAYER.radius + rad && d > 0.01) {
        player.x = s.x + ((player.x - s.x) / d) * (PLAYER.radius + rad);
        player.y = s.y + ((player.y - s.y) / d) * (PLAYER.radius + rad);
      }
    }
  }

  function step(dt, move) {
    let events = 0;
    if (state.gameOver || state.won) return events;
    state.elapsed += dt;
    const wasNight = isNight();
    state.timeOfDay += dt;
    if (state.timeOfDay >= DAY_LENGTH) {
      state.timeOfDay -= DAY_LENGTH;
      state.day += 1;
      events |= EVENT_DAWN;
      say(`Day ${state.day} dawns. The wolves retreat.`, 5);
      for (const w of wolves) w.state = 'flee';
      if (state.day > WIN_DAYS) {
        state.won = true;
        events |= EVENT_WIN;
        updateScore();
        return events;
      }
    }
    if (!wasNight && isNight()) {
      events |= EVENT_NIGHT;
      say('Night falls — wolves are coming! Stay near your campfire.', 5);
      spawnNightWolves();
    }
    // Night factor eases in over the first 8 seconds of night and out at dawn.
    const nightTarget = isNight() ? 1 : 0;
    const rate = dt / 6;
    state.nightFactor += clamp(nightTarget - state.nightFactor, -rate, rate);

    // Movement.
    player.moving = move.x !== 0 || move.y !== 0;
    if (player.moving) {
      player.x += move.x * PLAYER.speed * dt;
      player.y += move.y * PLAYER.speed * dt;
      player.faceX = move.x;
      player.faceY = move.y;
      player.walkPhase += dt * 11;
      state.channel = null;
    }
    if (player.attackCd > 0) player.attackCd -= dt;
    if (player.hurtCd > 0) player.hurtCd -= dt;
    if (player.swingT > 0) player.swingT -= dt;
    collide();

    // Hunger and health.
    player.hunger = Math.max(0, player.hunger - PLAYER.hungerDrain * dt);
    if (player.hunger <= 0) {
      player.health -= PLAYER.starveDrain * dt;
      if (Math.floor(state.elapsed * 2) !== Math.floor((state.elapsed - dt) * 2)) {
        say('You are starving! Eat berries or cooked meat (F).', 2);
      }
    }
    const fire = nearFire(FIRE.healRadius);
    if (fire && player.health < PLAYER.maxHealth) {
      player.health = Math.min(PLAYER.maxHealth, player.health + PLAYER.fireHeal * dt);
    }
    if (player.health <= 0) {
      player.health = 0;
      state.gameOver = true;
      events |= EVENT_OVER;
      updateScore();
      return events;
    }

    // Gathering channel.
    if (state.channel) {
      const target = state.channel.target;
      const ref = target.ref;
      const gone = (target.kind === 'tree' && ref.hits >= ref.maxHits)
        || (target.kind === 'rock' && ref.hits >= ref.maxHits)
        || (target.kind === 'bush' && ref.berries <= 0);
      const d = dist(player.x, player.y, ref.x, ref.y);
      if (gone || d > 110) state.channel = null;
      else {
        state.channel.t += dt;
        if (state.channel.t >= state.channel.need) {
          state.channel = null;
          gatherHit(target);
          events |= EVENT_GATHER;
        }
      }
    }

    // Bushes regrow.
    for (const b of bushes) {
      if (b.berries <= 0) {
        b.regrow -= dt;
        if (b.regrow <= 0) b.berries = GATHER.bushBerries;
      }
    }
    // Campfires burn.
    for (const s of structures) {
      if (s.kind === 'campfire' && s.lit) {
        s.fuel -= dt;
        if (s.fuel <= 0) {
          s.lit = false;
          say('Your campfire burned out! Relight it with wood (E).', 4);
        }
      }
    }
    // Tree/rock shake decay.
    for (const t of trees) if (t.shake > 0) t.shake -= dt;
    for (const r of rocks) if (r.shake > 0) r.shake -= dt;

    // Wolves.
    for (let i = wolves.length - 1; i >= 0; i -= 1) {
      const w = wolves[i];
      if (w.dead) {
        wolves.splice(i, 1);
        events |= EVENT_WOLF_DIE;
        continue;
      }
      if (w.hurtT > 0) w.hurtT -= dt;
      if (w.biteCd > 0) w.biteCd -= dt;
      w.phase += dt * 9;
      const d = dist(w.x, w.y, player.x, player.y);
      if (w.state === 'flee') {
        // Run to the nearest edge and vanish.
        const ex = w.x < WORLD.width / 2 ? -40 : WORLD.width + 40;
        const ey = w.y < WORLD.height / 2 ? -40 : WORLD.height + 40;
        const a = Math.atan2(ey - w.y, ex - w.x);
        w.x += Math.cos(a) * w.speed * 1.2 * dt;
        w.y += Math.sin(a) * w.speed * 1.2 * dt;
        if (w.x < 0 || w.x > WORLD.width || w.y < 0 || w.y > WORLD.height) wolves.splice(i, 1);
        continue;
      }
      // Keep out of lit campfire light.
      let fleeFire = null;
      for (const s of litFires()) {
        if (dist(w.x, w.y, s.x, s.y) < FIRE.wolfKeepOut) { fleeFire = s; break; }
      }
      let ax;
      let ay;
      if (fleeFire) {
        ax = Math.atan2(w.y - fleeFire.y, w.x - fleeFire.x);
        // Circle the fire at its edge instead of running away forever.
        const fd = dist(w.x, w.y, fleeFire.x, fleeFire.y);
        const tangent = fd < FIRE.wolfKeepOut * 0.75 ? ax : ax + Math.PI / 2;
        w.x += Math.cos(tangent) * w.speed * 0.7 * dt;
        w.y += Math.sin(tangent) * w.speed * 0.7 * dt;
      } else {
        ax = Math.atan2(player.y - w.y, player.x - w.x);
        w.x += Math.cos(ax) * w.speed * dt;
        w.y += Math.sin(ax) * w.speed * dt;
      }
      // Spike traps.
      for (const s of structures) {
        if (s.kind !== 'trap' || s.hp <= 0) continue;
        if (dist(w.x, w.y, s.x, s.y) < 34) {
          s.hp = 0;
          w.hp -= 30;
          w.hurtT = 0.3;
          burst(s.x, s.y - 8, '#c9a06a', 8, 100, 3, 160);
          if (w.hp <= 0) {
            w.dead = true;
            inv.rawMeat += WOLF.meatDrop;
            state.wolvesKilled += 1;
            floater(w.x, w.y - 30, '+1 Raw Meat', '#e8b98a');
          }
          break;
        }
      }
      // Bite.
      if (d < WOLF.attackRange && w.biteCd <= 0 && player.hurtCd <= 0 && !w.dead) {
        w.biteCd = WOLF.biteCooldown;
        player.health -= WOLF.biteDamage;
        player.hurtCd = PLAYER.hurtCooldown;
        events |= EVENT_HIT;
        burst(player.x, player.y - 10, '#e5484d', 8, 100, 3, 140);
        floater(player.x, player.y - 34, `-${WOLF.biteDamage} HP`, '#ff6b6b');
        if (player.health <= 0) {
          player.health = 0;
          state.gameOver = true;
          events |= EVENT_OVER;
          updateScore();
          return events;
        }
      }
      // Stay out of the pond and in the world.
      w.x = clamp(w.x, 20, WORLD.width - 20);
      w.y = clamp(w.y, 20, WORLD.height - 20);
    }

    // Campfire embers drift up; fireflies wander at night.
    for (const s of structures) {
      if (s.kind === 'campfire' && s.lit && random() < dt * 9) {
        const p = freeParticle();
        if (p) {
          p.active = true;
          p.x = s.x + (random() - 0.5) * 16;
          p.y = s.y - 8;
          p.vx = (random() - 0.5) * 12;
          p.vy = -26 - random() * 22;
          p.max = 0.9 + random() * 0.7;
          p.life = p.max;
          p.size = 2 + random() * 2;
          p.color = random() < 0.5 ? '#ff9d2e' : '#ffd23e';
          p.gravity = -14;
        }
      }
    }
    if (state.nightFactor > 0.5 && random() < dt * 3) {
      const p = freeParticle();
      if (p) {
        const a = random() * Math.PI * 2;
        const r = 120 + random() * 320;
        p.active = true;
        p.x = player.x + Math.cos(a) * r;
        p.y = player.y + Math.sin(a) * r;
        p.vx = (random() - 0.5) * 16;
        p.vy = (random() - 0.5) * 12;
        p.max = 2.5 + random() * 2;
        p.life = p.max;
        p.size = 2;
        p.color = '#d8f79a';
        p.gravity = 0;
      }
    }

    // Particles and floaters.
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (const f of floaters) {
      if (!f.active) continue;
      f.life -= dt;
      f.y -= 22 * dt;
      if (f.life <= 0) f.active = false;
    }
    if (state.messageT > 0) state.messageT -= dt;
    updateScore();
    return events;
  }

  // ---- Staging helpers for the screenshot scenes (same code paths as play) ----
  function give(item, n) {
    inv[item] = (inv[item] || 0) + n;
  }
  function setPlayer(x, y) {
    player.x = x;
    player.y = y;
  }
  function setVitals(health, hunger) {
    player.health = health;
    player.hunger = hunger;
  }
  function setTime(day, timeOfDay) {
    state.day = day;
    state.timeOfDay = timeOfDay;
    state.nightFactor = timeOfDay >= DAYLIGHT ? 1 : 0;
  }
  function placeStructure(kind, x, y, opts) {
    const s = { kind, x, y, fuel: kind === 'campfire' ? FIRE.fuelStart : 0, lit: kind === 'campfire', hp: kind === 'trap' ? 1 : 0 };
    if (opts) Object.assign(s, opts);
    structures.push(s);
    state.builtCount += 1;
    return s;
  }
  function spawnWolfAt(x, y) {
    spawnWolf(x, y);
  }

  reset();
  return {
    state, reset, step, tryGather, tryInteract, tryEat, tryAttack, placeAt,
    canAfford, isNight, nearFire, nearestResource, give, setPlayer, setVitals,
    setTime, placeStructure, spawnWolfAt, spawnNightWolves, say,
  };
}
