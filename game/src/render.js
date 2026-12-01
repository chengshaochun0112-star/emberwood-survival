// All drawing for Emberwood: the world (ground, pond, trees, rocks, bushes, structures,
// player, wolves), the day/night lighting, particles, and every screen's HUD. The renderer
// only reads state; it never changes the rules.

import { BUILD, DAY_LENGTH, DAYLIGHT, FIRE, PALETTE, VIEW, WIN_DAYS, WORLD } from './config.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;
export const SCREEN_WIN = 4;

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpColor(a, b, t) {
  const ca = hexRgb(a);
  const cb = hexRgb(b);
  return `rgb(${Math.round(ca[0] + (cb[0] - ca[0]) * t)},${Math.round(ca[1] + (cb[1] - ca[1]) * t)},${Math.round(ca[2] + (cb[2] - ca[2]) * t)})`;
}

function rgba(hex, a) {
  const c = hexRgb(hex);
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const light = document.createElement('canvas');
  light.width = VIEW.width;
  light.height = VIEW.height;
  const lctx = light.getContext('2d');

  function camera(state) {
    const p = state.player;
    const x = Math.max(0, Math.min(WORLD.width - VIEW.width, p.x - VIEW.width / 2));
    const y = Math.max(0, Math.min(WORLD.height - VIEW.height, p.y - VIEW.height / 2));
    return { x, y };
  }

  function drawGround(state, cam, nf, t) {
    // Grass base, tinted by the time of day.
    const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    g.addColorStop(0, lerpColor(PALETTE.grassDay, PALETTE.grassNight, nf));
    g.addColorStop(1, lerpColor(PALETTE.grassDay2, '#243d2e', nf));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    // Mown dirt patches and the pond, in world space.
    const pond = state.pond;
    ctx.fillStyle = lerpColor(PALETTE.water, PALETTE.waterNight, nf);
    ellipse(ctx, pond.x - cam.x, pond.y - cam.y, pond.rx, pond.ry);
    ctx.strokeStyle = rgba('#cfe8f5', 0.25 * (1 - nf) + 0.08);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(pond.x - cam.x, pond.y - cam.y, pond.rx - 8, pond.ry - 8, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Pond shimmer.
    ctx.strokeStyle = rgba('#ffffff', 0.18);
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      const sx = pond.x - cam.x - 120 + i * 110 + Math.sin(t * 0.7 + i * 2) * 14;
      const sy = pond.y - cam.y - 40 + i * 38;
      ctx.beginPath();
      ctx.moveTo(sx - 26, sy);
      ctx.quadraticCurveTo(sx, sy - 5, sx + 26, sy);
      ctx.stroke();
    }
    // Reeds at the pond's edge.
    ctx.strokeStyle = lerpColor('#4c8a3f', '#2c5230', nf);
    ctx.lineWidth = 3;
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2;
      const rx = pond.x + Math.cos(a) * (pond.rx - 4);
      const ry = pond.y + Math.sin(a) * (pond.ry - 4);
      ctx.beginPath();
      ctx.moveTo(rx - cam.x, ry - cam.y);
      ctx.lineTo(rx - cam.x + Math.sin(t + i) * 4, ry - cam.y - 18);
      ctx.stroke();
    }

    for (const d of state.decor) {
      const x = d.x - cam.x;
      const y = d.y - cam.y;
      if (x < -20 || x > VIEW.width + 20 || y < -20 || y > VIEW.height + 20) continue;
      if (d.kind === 'tuft') {
        ctx.strokeStyle = lerpColor('#7fb45e', '#3a5c40', nf);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - 5, y);
        ctx.lineTo(x - 7, y - 9 * d.size);
        ctx.moveTo(x, y);
        ctx.lineTo(x, y - 11 * d.size);
        ctx.moveTo(x + 5, y);
        ctx.lineTo(x + 7, y - 9 * d.size);
        ctx.stroke();
      } else if (d.kind === 'flower') {
        const cols = ['#ff8fb2', '#ffd23e', '#c9a7ff', '#ffffff'];
        ctx.fillStyle = lerpColor(cols[Math.floor(d.hue * 4) % 4], '#5a6b8a', nf * 0.7);
        circle(ctx, x, y - 4, 3.4 * d.size);
        ctx.fillStyle = lerpColor('#ffd23e', '#8a7a3a', nf * 0.7);
        circle(ctx, x, y - 4, 1.5);
      } else if (d.kind === 'dirt') {
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = lerpColor(PALETTE.dirt, '#4a3a28', nf);
        ellipse(ctx, x, y, 26 * d.size, 14 * d.size);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = lerpColor('#e8e0c8', '#8a8578', nf);
        circle(ctx, x, y - 3, 4 * d.size);
        ctx.fillStyle = lerpColor('#c0392b', '#7a2a20', nf);
        circle(ctx, x - 1.5, y - 4, 1);
        circle(ctx, x + 1.5, y - 2, 1);
      }
    }
  }

  function drawTree(ctx2, tr, cam, nf, t) {
    const x = tr.x - cam.x;
    const y = tr.y - cam.y;
    const shake = tr.shake > 0 ? Math.sin(t * 40) * tr.shake * 14 : 0;
    const sway = Math.sin(t * 0.8 + tr.sway) * 2;
    ctx2.fillStyle = 'rgba(0,0,0,0.22)';
    ellipse(ctx2, x, y + 4, 26, 8);
    ctx2.fillStyle = PALETTE.trunk;
    ctx2.fillRect(x - 4 + shake, y - 14, 8, 18);
    if (tr.kind === 'pine') {
      ctx2.fillStyle = lerpColor(PALETTE.pine, '#1d3a26', nf);
      for (let i = 0; i < 3; i += 1) {
        const w = 34 - i * 9;
        const ty = y - 12 - i * 16;
        ctx2.beginPath();
        ctx2.moveTo(x + sway + shake - w / 2, ty);
        ctx2.lineTo(x + sway + shake, ty - 26);
        ctx2.lineTo(x + sway + shake + w / 2, ty);
        ctx2.closePath();
        ctx2.fill();
      }
      ctx2.fillStyle = lerpColor(PALETTE.pineDark, '#16291c', nf);
      ctx2.beginPath();
      ctx2.moveTo(x + sway + shake - 12, y - 12);
      ctx2.lineTo(x + sway + shake, y - 38);
      ctx2.lineTo(x + sway + shake + 12, y - 12);
      ctx2.closePath();
      ctx2.fill();
    } else {
      ctx2.fillStyle = lerpColor(PALETTE.oak, '#2c5230', nf);
      circle(ctx2, x + sway + shake - 12, y - 26, 15);
      circle(ctx2, x + sway + shake + 12, y - 26, 15);
      circle(ctx2, x + sway + shake, y - 40, 18);
      ctx2.fillStyle = lerpColor('#6aa84f', '#3a6b3a', nf);
      circle(ctx2, x + sway + shake - 6, y - 44, 8);
    }
    if (tr.hits >= tr.maxHits) {
      // A felled tree leaves a stump.
      ctx2.fillStyle = lerpColor('#a9805a', '#6b543a', nf);
      ctx2.beginPath();
      ctx2.ellipse(x, y + 2, 12, 7, 0, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.fillStyle = lerpColor('#d9b98a', '#8a7448', nf);
      ctx2.beginPath();
      ctx2.ellipse(x, y, 9, 5, 0, 0, Math.PI * 2);
      ctx2.fill();
    }
  }

  function drawRock(ctx2, r, cam, nf) {
    const x = r.x - cam.x;
    const y = r.y - cam.y;
    const shake = r.shake > 0 ? Math.sin(performance.now() / 25) * r.shake * 8 : 0;
    if (r.hits >= r.maxHits) return;
    ctx2.fillStyle = 'rgba(0,0,0,0.2)';
    ellipse(ctx2, x, y + 6, r.size, r.size * 0.4);
    ctx2.fillStyle = lerpColor(PALETTE.rock, '#4a4f57', nf);
    ctx2.beginPath();
    ctx2.moveTo(x - r.size + shake, y + 4);
    ctx2.lineTo(x - r.size * 0.6 + shake, y - r.size * 0.8);
    ctx2.lineTo(x + r.size * 0.5 + shake, y - r.size * 0.9);
    ctx2.lineTo(x + r.size + shake, y + 2);
    ctx2.closePath();
    ctx2.fill();
    ctx2.fillStyle = lerpColor(PALETTE.rockDark, '#3a3e45', nf);
    ctx2.beginPath();
    ctx2.moveTo(x - r.size * 0.6 + shake, y - r.size * 0.8);
    ctx2.lineTo(x + r.size * 0.5 + shake, y - r.size * 0.9);
    ctx2.lineTo(x + r.size * 0.2 + shake, y - r.size * 0.3);
    ctx2.closePath();
    ctx2.fill();
  }

  function drawBush(ctx2, b, cam, nf, t) {
    const x = b.x - cam.x;
    const y = b.y - cam.y;
    ctx2.fillStyle = 'rgba(0,0,0,0.18)';
    ellipse(ctx2, x, y + 4, 20, 6);
    ctx2.fillStyle = lerpColor('#3f7a37', '#274d24', nf);
    circle(ctx2, x - 9, y - 6, 10);
    circle(ctx2, x + 9, y - 6, 10);
    circle(ctx2, x, y - 12, 12);
    if (b.berries > 0) {
      ctx2.fillStyle = lerpColor(PALETTE.berry, '#8a2a20', nf);
      for (let i = 0; i < b.berries; i += 1) {
        const a = -0.5 + i * 0.5 + Math.sin(t + i) * 0.05;
        circle(ctx2, x + Math.cos(a) * 10, y - 10 + Math.sin(a) * 8, 3.2);
      }
    }
  }

  function drawStructure(ctx2, s, cam, nf, t) {
    const x = s.x - cam.x;
    const y = s.y - cam.y;
    if (s.kind === 'campfire') {
      ctx2.fillStyle = 'rgba(0,0,0,0.22)';
      ellipse(ctx2, x, y + 8, 30, 9);
      ctx2.fillStyle = lerpColor(PALETTE.rock, '#4a4f57', nf);
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2;
        circle(ctx2, x + Math.cos(a) * 22, y + Math.sin(a) * 9, 5);
      }
      ctx2.strokeStyle = '#6b4a2f';
      ctx2.lineWidth = 5;
      ctx2.beginPath();
      ctx2.moveTo(x - 12, y + 4);
      ctx2.lineTo(x + 12, y - 2);
      ctx2.moveTo(x + 12, y + 4);
      ctx2.lineTo(x - 12, y - 2);
      ctx2.stroke();
      if (s.lit) {
        const flick = 1 + Math.sin(t * 11) * 0.12 + Math.sin(t * 23) * 0.08;
        ctx2.fillStyle = PALETTE.fire;
        ctx2.beginPath();
        ctx2.moveTo(x - 10 * flick, y + 2);
        ctx2.quadraticCurveTo(x - 12 * flick, y - 18 * flick, x, y - 26 * flick);
        ctx2.quadraticCurveTo(x + 12 * flick, y - 18 * flick, x + 10 * flick, y + 2);
        ctx2.closePath();
        ctx2.fill();
        ctx2.fillStyle = PALETTE.fireCore;
        ctx2.beginPath();
        ctx2.moveTo(x - 5 * flick, y + 2);
        ctx2.quadraticCurveTo(x - 6 * flick, y - 10 * flick, x, y - 16 * flick);
        ctx2.quadraticCurveTo(x + 6 * flick, y - 10 * flick, x + 5 * flick, y + 2);
        ctx2.closePath();
        ctx2.fill();
      }
    } else if (s.kind === 'shelter') {
      ctx2.fillStyle = 'rgba(0,0,0,0.22)';
      ellipse(ctx2, x, y + 10, 42, 10);
      ctx2.fillStyle = lerpColor('#c9a06a', '#7a6242', nf);
      ctx2.beginPath();
      ctx2.moveTo(x - 38, y + 8);
      ctx2.lineTo(x, y - 34);
      ctx2.lineTo(x + 38, y + 8);
      ctx2.closePath();
      ctx2.fill();
      ctx2.fillStyle = lerpColor('#8a6b48', '#54402c', nf);
      ctx2.beginPath();
      ctx2.moveTo(x - 10, y + 8);
      ctx2.lineTo(x, y - 14);
      ctx2.lineTo(x + 10, y + 8);
      ctx2.closePath();
      ctx2.fill();
      ctx2.strokeStyle = '#5a3a22';
      ctx2.lineWidth = 3;
      ctx2.beginPath();
      ctx2.moveTo(x - 38, y + 8);
      ctx2.lineTo(x, y - 34);
      ctx2.lineTo(x + 38, y + 8);
      ctx2.stroke();
    } else {
      // Spike trap.
      ctx2.fillStyle = 'rgba(0,0,0,0.2)';
      ellipse(ctx2, x, y + 6, 26, 8);
      ctx2.fillStyle = lerpColor('#a9805a', '#6b543a', nf);
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2 + 0.4;
        const sx = x + Math.cos(a) * 14;
        const sy = y + Math.sin(a) * 7;
        ctx2.beginPath();
        ctx2.moveTo(sx - 4, sy + 4);
        ctx2.lineTo(sx, sy - 14);
        ctx2.lineTo(sx + 4, sy + 4);
        ctx2.closePath();
        ctx2.fill();
      }
    }
  }

  function drawPlayer(ctx2, p, cam, t) {
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    const bob = p.moving ? Math.sin(p.walkPhase) * 2 : Math.sin(t * 2) * 0.8;
    ctx2.fillStyle = 'rgba(0,0,0,0.3)';
    ellipse(ctx2, x, y + 12, 16, 6);
    // Legs.
    const legSwing = p.moving ? Math.sin(p.walkPhase) * 5 : 0;
    ctx2.fillStyle = '#4a3626';
    ctx2.fillRect(x - 8, y + 2 + Math.max(0, -legSwing * 0.4), 6, 10);
    ctx2.fillRect(x + 2, y + 2 + Math.max(0, legSwing * 0.4), 6, 10);
    // Backpack.
    ctx2.fillStyle = '#8a6b48';
    roundRect(ctx2, x - 15, y - 8 + bob * 0.4, 9, 14, 3);
    ctx2.fill();
    // Body (tunic) and belt.
    ctx2.fillStyle = PALETTE.playerTunic;
    roundRect(ctx2, x - 11, y - 12 + bob * 0.4, 22, 20, 8);
    ctx2.fill();
    ctx2.fillStyle = '#5a3a22';
    ctx2.fillRect(x - 11, y + 1 + bob * 0.4, 22, 3);
    // Axe: on the shoulder, or swinging.
    if (p.swingT > 0) {
      const prog = 1 - p.swingT / 0.22;
      const a = p.swingAngle - 1.1 + prog * 2.2;
      const hx = x + Math.cos(a) * 26;
      const hy = y - 4 + Math.sin(a) * 26;
      ctx2.strokeStyle = '#6b4a2f';
      ctx2.lineWidth = 3;
      ctx2.beginPath();
      ctx2.moveTo(x, y - 4);
      ctx2.lineTo(hx, hy);
      ctx2.stroke();
      ctx2.fillStyle = '#c9ced6';
      ctx2.beginPath();
      ctx2.arc(hx, hy, 7, 0, Math.PI * 2);
      ctx2.fill();
    } else {
      ctx2.strokeStyle = '#6b4a2f';
      ctx2.lineWidth = 3;
      ctx2.beginPath();
      ctx2.moveTo(x + 10, y - 10);
      ctx2.lineTo(x + 16, y - 22);
      ctx2.stroke();
    }
    // Head, hair and hood.
    ctx2.fillStyle = PALETTE.playerSkin;
    circle(ctx2, x, y - 20 + bob * 0.4, 9);
    ctx2.fillStyle = PALETTE.playerHair;
    ctx2.beginPath();
    ctx2.arc(x, y - 22 + bob * 0.4, 9, Math.PI, Math.PI * 2);
    ctx2.fill();
    // Eyes look toward the facing direction.
    ctx2.fillStyle = '#222';
    circle(ctx2, x + p.faceX * 3 - 3, y - 20 + bob * 0.4 + p.faceY * 1.5, 1.4);
    circle(ctx2, x + p.faceX * 3 + 3, y - 20 + bob * 0.4 + p.faceY * 1.5, 1.4);
    // Hurt flash.
    if (p.hurtCd > 0.35) {
      ctx2.fillStyle = 'rgba(229,72,77,0.35)';
      circle(ctx2, x, y - 8, 18);
    }
  }

  function drawWolf(ctx2, w, cam, nf, t) {
    const x = w.x - cam.x;
    const y = w.y - cam.y;
    const run = Math.sin(w.phase) * 3;
    ctx2.fillStyle = 'rgba(0,0,0,0.3)';
    ellipse(ctx2, x, y + 10, 18, 6);
    // Tail.
    ctx2.strokeStyle = PALETTE.wolfDark;
    ctx2.lineWidth = 5;
    ctx2.beginPath();
    ctx2.moveTo(x - 16, y - 2);
    ctx2.quadraticCurveTo(x - 26, y - 6 + run, x - 24, y + 2 + run);
    ctx2.stroke();
    // Body.
    ctx2.fillStyle = w.hurtT > 0 ? '#d8dce2' : lerpColor(PALETTE.wolf, '#4a4f57', nf);
    ellipse(ctx2, x, y, 20, 11);
    // Legs.
    ctx2.fillStyle = PALETTE.wolfDark;
    ctx2.fillRect(x - 12, y + 6 + run * 0.5, 4, 8);
    ctx2.fillRect(x - 2, y + 6 - run * 0.5, 4, 8);
    ctx2.fillRect(x + 8, y + 6 + run * 0.5, 4, 8);
    // Head and ears.
    const dir = w.x > 0 ? 1 : 1;
    ctx2.fillStyle = w.hurtT > 0 ? '#d8dce2' : lerpColor(PALETTE.wolf, '#4a4f57', nf);
    circle(ctx2, x + 18 * dir, y - 6, 9);
    ctx2.beginPath();
    ctx2.moveTo(x + 12, y - 12);
    ctx2.lineTo(x + 14, y - 20);
    ctx2.lineTo(x + 18, y - 12);
    ctx2.moveTo(x + 20, y - 13);
    ctx2.lineTo(x + 23, y - 20);
    ctx2.lineTo(x + 26, y - 12);
    ctx2.fill();
    // Snout and glowing eyes.
    ctx2.fillStyle = PALETTE.wolfDark;
    ellipse(ctx2, x + 25, y - 4, 5, 3.5);
    ctx2.fillStyle = nf > 0.4 ? '#ffd23e' : '#222';
    circle(ctx2, x + 19, y - 8, 1.8);
    // Health bar when hurt.
    if (w.hp < w.maxHp) {
      ctx2.fillStyle = 'rgba(0,0,0,0.55)';
      ctx2.fillRect(x - 16, y - 26, 32, 5);
      ctx2.fillStyle = '#e5484d';
      ctx2.fillRect(x - 15, y - 25, 30 * (w.hp / w.maxHp), 3);
    }
  }

  function drawLighting(state, cam, nf) {
    if (nf <= 0.01) return;
    lctx.clearRect(0, 0, VIEW.width, VIEW.height);
    lctx.globalCompositeOperation = 'source-over';
    lctx.fillStyle = `rgba(8, 14, 38, ${0.62 * nf})`;
    lctx.fillRect(0, 0, VIEW.width, VIEW.height);
    lctx.globalCompositeOperation = 'destination-out';
    function hole(x, y, r, strength) {
      const g = lctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(0.7, `rgba(0,0,0,${strength * 0.6})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(x, y, r, 0, Math.PI * 2);
      lctx.fill();
    }
    const p = state.player;
    hole(p.x - cam.x, p.y - cam.y, 190, 0.85);
    for (const s of state.structures) {
      if (s.kind === 'campfire' && s.lit) {
        const flick = 1 + Math.sin(performance.now() / 130) * 0.06;
        hole(s.x - cam.x, s.y - cam.y, FIRE.lightRadius * flick, 0.95);
      }
    }
    ctx.drawImage(light, 0, 0);
    // Warm fire glow on top.
    ctx.globalCompositeOperation = 'lighter';
    for (const s of state.structures) {
      if (s.kind === 'campfire' && s.lit) {
        const g = ctx.createRadialGradient(s.x - cam.x, s.y - cam.y, 0, s.x - cam.x, s.y - cam.y, 150);
        g.addColorStop(0, 'rgba(255, 157, 46, 0.20)');
        g.addColorStop(1, 'rgba(255, 157, 46, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(s.x - cam.x, s.y - cam.y, 150, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function bar(ctx2, x, y, w, h, frac, color, label) {
    ctx2.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx2, x, y, w, h, h / 2);
    ctx2.fill();
    ctx2.fillStyle = color;
    if (frac > 0.01) {
      roundRect(ctx2, x + 2, y + 2, (w - 4) * Math.min(1, frac), h - 4, (h - 4) / 2);
      ctx2.fill();
    }
    ctx2.fillStyle = '#fff';
    ctx2.font = `bold 13px ${'system-ui, sans-serif'}`;
    ctx2.textAlign = 'left';
    ctx2.textBaseline = 'middle';
    ctx2.fillText(label, x + 8, y + h / 2 + 0.5);
  }

  function drawHud(state, screen, buildGhost) {
    const p = state.player;
    const nf = state.nightFactor;
    // Top-left vitals panel.
    ctx.fillStyle = 'rgba(16, 22, 18, 0.78)';
    roundRect(ctx, 16, 14, 262, 74, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.stroke();
    ctx.fillStyle = '#ff8f8f';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('HP', 26, 34);
    bar(ctx, 60, 24, 200, 18, p.health / 100, p.health > 30 ? '#e5484d' : '#ff6b6b', `${Math.ceil(p.health)}`);
    ctx.fillStyle = '#ffb347';
    ctx.fillText('FOOD', 26, 62);
    bar(ctx, 60, 52, 200, 18, p.hunger / 100, '#f5a623', `${Math.ceil(p.hunger)}`);

    // Top-centre day clock.
    const cx = VIEW.width / 2;
    ctx.fillStyle = 'rgba(16, 22, 18, 0.78)';
    roundRect(ctx, cx - 120, 14, 240, 58, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Day ${state.day} of ${WIN_DAYS}`, cx, 34);
    // Clock arc: sun by day, moon by night.
    const frac = state.timeOfDay / DAY_LENGTH;
    const ax = cx - 90 + frac * 180;
    const ay = 58 - Math.sin(frac * Math.PI) * 14;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 90, 58);
    ctx.quadraticCurveTo(cx, 30, cx + 90, 58);
    ctx.stroke();
    if (state.timeOfDay < DAYLIGHT) {
      ctx.fillStyle = '#ffd23e';
      circle(ctx, ax, ay, 8);
      ctx.fillStyle = 'rgba(255,210,62,0.35)';
      circle(ctx, ax, ay, 12);
    } else {
      ctx.fillStyle = '#e8eaf2';
      circle(ctx, ax, ay, 7);
      ctx.fillStyle = '#b9bdd1';
      circle(ctx, ax - 2, ay - 1, 2);
      circle(ctx, ax + 2, ay + 2, 1.5);
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(state.timeOfDay < DAYLIGHT ? 'Daytime' : 'Night — wolves hunt', cx, 70);

    // Top-right score panel.
    ctx.fillStyle = 'rgba(16, 22, 18, 0.78)';
    roundRect(ctx, VIEW.width - 226, 14, 210, 74, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`★ ${state.score}`, VIEW.width - 30, 36);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(`Wolves driven off: ${state.wolvesKilled}`, VIEW.width - 30, 60);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(`Survive ${WIN_DAYS} days to win`, VIEW.width - 30, 80);

    // Message banner.
    if (state.messageT > 0 && state.message) {
      ctx.globalAlpha = Math.min(1, state.messageT);
      ctx.fillStyle = 'rgba(16, 22, 18, 0.82)';
      ctx.font = '15px system-ui, sans-serif';
      const w = ctx.measureText(state.message).width + 36;
      roundRect(ctx, (VIEW.width - w) / 2, 96, w, 34, 10);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.textAlign = 'center';
      ctx.fillText(state.message, VIEW.width / 2, 114);
      ctx.globalAlpha = 1;
    }

    // Inventory bar, bottom centre.
    const items = [
      { key: 'wood', label: 'Wood', count: state.inv.wood, color: '#a9805a' },
      { key: 'stone', label: 'Stone', count: state.inv.stone, color: '#b9bec6' },
      { key: 'berries', label: 'Berries', count: state.inv.berries, color: '#c0392b' },
      { key: 'rawMeat', label: 'Raw Meat', count: state.inv.rawMeat, color: '#e8b98a' },
      { key: 'cookedMeat', label: 'Cooked', count: state.inv.cookedMeat, color: '#8a5a2e' },
    ];
    const slotW = 92;
    const totalW = items.length * slotW + 16;
    const bx = (VIEW.width - totalW) / 2;
    const by = VIEW.height - 62;
    ctx.fillStyle = 'rgba(16, 22, 18, 0.78)';
    roundRect(ctx, bx, by, totalW, 50, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.stroke();
    items.forEach((it, i) => {
      const sx = bx + 8 + i * slotW;
      ctx.fillStyle = it.color;
      if (it.key === 'wood') ctx.fillRect(sx + 8, by + 18, 22, 12);
      else if (it.key === 'stone') { circle(ctx, sx + 19, by + 24, 10); }
      else if (it.key === 'berries') {
        circle(ctx, sx + 14, by + 22, 5);
        circle(ctx, sx + 24, by + 26, 5);
        circle(ctx, sx + 19, by + 18, 5);
      } else {
        roundRect(ctx, sx + 8, by + 16, 22, 13, 6);
        ctx.fill();
      }
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(String(it.count), sx + 38, by + 25);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '10px system-ui, sans-serif';
      ctx.fillText(it.label, sx + 6, by + 42);
    });

    // Build menu.
    if (state.buildMode) {
      const cards = [
        { key: 'campfire', title: '1 · Campfire', cost: '5 Wood · 3 Stone', desc: 'Light & warmth. Wolves keep away.' },
        { key: 'shelter', title: '2 · Shelter', cost: '10 Wood', desc: 'Sleep through the night (E).' },
        { key: 'trap', title: '3 · Spike Trap', cost: '4 Wood · 2 Stone', desc: 'Wounds a wolf that steps on it.' },
      ];
      const cw = 250;
      const ch = 74;
      const cx0 = (VIEW.width - cards.length * (cw + 12)) / 2;
      const cy = VIEW.height - 158;
      cards.forEach((c, i) => {
        const x = cx0 + i * (cw + 12);
        const sel = state.buildSel === c.key;
        ctx.fillStyle = sel ? 'rgba(255, 210, 62, 0.92)' : 'rgba(16, 22, 18, 0.85)';
        roundRect(ctx, x, cy, cw, ch, 12);
        ctx.fill();
        ctx.strokeStyle = sel ? '#ffd23e' : 'rgba(255,255,255,0.16)';
        ctx.lineWidth = sel ? 2 : 1;
        ctx.stroke();
        ctx.fillStyle = sel ? '#1a1a1a' : PALETTE.text;
        ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(c.title, x + 14, cy + 22);
        ctx.fillStyle = sel ? '#5a4a12' : PALETTE.gold;
        ctx.font = '13px system-ui, sans-serif';
        ctx.fillText(c.cost, x + 14, cy + 42);
        ctx.fillStyle = sel ? '#333' : PALETTE.muted;
        ctx.font = '12px system-ui, sans-serif';
        ctx.fillText(c.desc, x + 14, cy + 60);
      });
      ctx.fillStyle = PALETTE.text;
      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Click a spot to build · B to close', VIEW.width / 2, cy - 10);
    }

    // Controls hint, bottom-left (the inventory bar sits bottom-centre).
    const hint = 'WASD move · E gather / use · F eat · Space attack · B build';
    ctx.font = '12px system-ui, sans-serif';
    const hintW = ctx.measureText(hint).width + 20;
    ctx.fillStyle = 'rgba(16, 22, 18, 0.6)';
    roundRect(ctx, 16, VIEW.height - 40, hintW, 26, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'left';
    ctx.fillText(hint, 26, VIEW.height - 23);

    // Gather channel ring.
    if (state.channel) {
      const p = state.player;
      const cam = camera(state);
      const x = p.x - cam.x;
      const y = p.y - cam.y;
      const frac = state.channel.t / state.channel.need;
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(x, y - 6, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ffd23e';
      ctx.beginPath();
      ctx.arc(x, y - 6, 26, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.stroke();
    }

    // Build ghost preview.
    if (state.buildMode && buildGhost) {
      ctx.globalAlpha = 0.75;
      const fake = { kind: state.buildSel, x: buildGhost.x, y: buildGhost.y, lit: state.buildSel === 'campfire', fuel: 60, hp: 1 };
      drawStructure(ctx, fake, { x: 0, y: 0 }, nf, 0);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(255,210,62,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(buildGhost.x - 0, buildGhost.y - 0, 40, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawWorld(state, t) {
    const cam = camera(state);
    const nf = state.nightFactor;
    drawGround(state, cam, nf, t);
    // Depth-sorted entities: trees, rocks, bushes, structures, wolves, player.
    const drawables = [];
    for (const tr of state.trees) drawables.push({ y: tr.y, f: () => drawTree(ctx, tr, cam, nf, t) });
    for (const r of state.rocks) drawables.push({ y: r.y, f: () => drawRock(ctx, r, cam, nf) });
    for (const b of state.bushes) drawables.push({ y: b.y, f: () => drawBush(ctx, b, cam, nf, t) });
    for (const s of state.structures) drawables.push({ y: s.y, f: () => drawStructure(ctx, s, cam, nf, t) });
    for (const w of state.wolves) drawables.push({ y: w.y, f: () => drawWolf(ctx, w, cam, nf, t) });
    drawables.push({ y: state.player.y, f: () => drawPlayer(ctx, state.player, cam, t) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.f();
    // Particles.
    for (const p of state.particles) {
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      circle(ctx, p.x - cam.x, p.y - cam.y, p.size);
    }
    ctx.globalAlpha = 1;
    // Floating texts.
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const f of state.floaters) {
      if (!f.active) continue;
      ctx.globalAlpha = Math.min(1, f.life);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x - cam.x, f.y - cam.y);
    }
    ctx.globalAlpha = 1;
    drawLighting(state, cam, nf);
    // Vignette.
    const vg = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.45, VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.85);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    return cam;
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(8, 12, 10, 0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = accent || PALETTE.text;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText(title, VIEW.width / 2, 250);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    let y = 310;
    for (const line of lines) {
      ctx.fillText(line, VIEW.width / 2, y);
      y += 34;
    }
  }

  function draw(state, screen, best, buildGhost, t) {
    const now = t ?? performance.now() / 1000;
    // Fit the 1280x720 logical view to the canvas.
    const scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    const ox = (canvas.width - VIEW.width * scale) / 2;
    const oy = (canvas.height - VIEW.height * scale) / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#11141b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);

    if (screen === SCREEN_TITLE) {
      drawWorld(state, now);
      overlay('EMBERWOOD', [
        'Survive the wilds. Gather by day, endure the wolves by night.',
        'WASD move · E gather & use · F eat · Space attack · B build',
        'Build a campfire before dark — its light keeps the wolves away.',
        'Survive 3 days to win.',
        '',
        'Press Enter or click to begin',
        best > 0 ? `Best so far: survived ${best} day${best === 1 ? '' : 's'}` : '',
      ], '#ffd23e');
      return;
    }
    const cam = drawWorld(state, now);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawHud(state, screen, buildGhost);
      if (screen === SCREEN_PAUSED) {
        overlay('Paused', ['Press P or click to keep playing.']);
      }
      return;
    }
    drawHud(state, screen, null);
    if (screen === SCREEN_OVER) {
      overlay('The wilds claimed you', [
        `You survived ${state.day - 1} day${state.day - 1 === 1 ? '' : 's'} · Score ${state.score}`,
        `Wolves driven off: ${state.wolvesKilled} · Built: ${state.builtCount}`,
        '',
        'Press R to try again',
      ], '#ff6b6b');
    } else if (screen === SCREEN_WIN) {
      overlay('You survived Emberwood!', [
        `3 days, ${state.wolvesKilled} wolves driven off · Score ${state.score}`,
        `Built: ${state.builtCount} structures · Gathered: ${state.gatheredCount} resources`,
        '',
        'Press R to play again',
      ], '#ffd23e');
    }
  }

  return { draw, camera };
}
