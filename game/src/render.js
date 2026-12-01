// EMBERFALL renderer: paints the island, the survivor, the wolves, the fire
// light at night, and the full HUD (needs, clock, minimap, hotbar, log,
// objective) onto one canvas, plus the title, pause and end screens.
import { BEAR, ITEMS, PLAYER, WOLF, WORLD } from './config.js';
import { clockText, darknessLevel, dayFraction, isNight, wolfMood } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WON = 'won';

const VIEW_W = 1280;
const VIEW_H = 720;

function hash(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dark = document.createElement('canvas');
  dark.width = VIEW_W;
  dark.height = VIEW_H;
  const dctx = dark.getContext('2d');
  let time = 0;

  function camera(state) {
    const p = state.player;
    return {
      x: Math.max(0, Math.min(WORLD.width - VIEW_W, p.x - VIEW_W / 2)),
      y: Math.max(0, Math.min(WORLD.height - VIEW_H, p.y - VIEW_H / 2)),
    };
  }

  function drawGround(cam, state) {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    g.addColorStop(0, '#5d8a4a');
    g.addColorStop(1, '#4a7038');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Deterministic grass tufts and flowers, tiled by world position.
    const x0 = Math.floor(cam.x / 90);
    const y0 = Math.floor(cam.y / 90);
    for (let tx = x0; tx <= x0 + VIEW_W / 90 + 1; tx += 1) {
      for (let ty = y0; ty <= y0 + VIEW_H / 90 + 1; ty += 1) {
        const h = hash(tx, ty);
        const px = tx * 90 + h * 80 - cam.x;
        const py = ty * 90 + ((h * 7919) % 1) * 80 - cam.y;
        if (h < 0.55) {
          ctx.strokeStyle = 'rgba(30,70,25,0.55)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px - 4, py - 9);
          ctx.moveTo(px + 4, py);
          ctx.lineTo(px + 7, py - 10);
          ctx.stroke();
        } else if (h < 0.68) {
          ctx.fillStyle = h < 0.62 ? '#e8e3d3' : '#e07b9a';
          ctx.beginPath();
          ctx.arc(px, py, 3, 0, Math.PI * 2);
          ctx.fill();
        } else if (h < 0.74) {
          ctx.fillStyle = 'rgba(40,80,30,0.5)';
          ctx.beginPath();
          ctx.ellipse(px, py, 26, 14, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // The lake.
    const lake = state.lake;
    const lx = lake.x - cam.x;
    const ly = lake.y - cam.y;
    ctx.fillStyle = '#3f7fb8';
    ctx.beginPath();
    ctx.ellipse(lx, ly, lake.rx, lake.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.ellipse(lx - 40, ly - 30, lake.rx * 0.55, lake.ry * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2f6a9e';
    ctx.font = 'italic 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Stillwater Lake', lx, ly + 4);
  }

  function drawResource(r, cam, state) {
    const x = r.x - cam.x;
    const y = r.y - cam.y;
    if (x < -80 || x > VIEW_W + 80 || y < -80 || y > VIEW_H + 80) return;
    const sway = Math.sin(time * 1.2 + r.sway) * 2;
    if (r.kind === 'tree') {
      ctx.fillStyle = '#6b4423';
      ctx.fillRect(x - 5, y - 6, 10, 26);
      ctx.fillStyle = '#2e6b34';
      ctx.beginPath();
      ctx.moveTo(x + sway - 26, y - 4);
      ctx.lineTo(x + sway, y - 58);
      ctx.lineTo(x + sway + 26, y - 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#357a3d';
      ctx.beginPath();
      ctx.moveTo(x + sway - 19, y - 26);
      ctx.lineTo(x + sway, y - 72);
      ctx.lineTo(x + sway + 19, y - 26);
      ctx.closePath();
      ctx.fill();
    } else if (r.kind === 'rock') {
      ctx.fillStyle = '#8d99ae';
      ctx.beginPath();
      ctx.moveTo(x - 22, y + 10);
      ctx.lineTo(x - 14, y - 16);
      ctx.lineTo(x + 8, y - 20);
      ctx.lineTo(x + 22, y + 4);
      ctx.lineTo(x + 10, y + 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#aab4c4';
      ctx.beginPath();
      ctx.moveTo(x - 14, y - 16);
      ctx.lineTo(x + 8, y - 20);
      ctx.lineTo(x + 14, y - 6);
      ctx.lineTo(x - 6, y - 4);
      ctx.closePath();
      ctx.fill();
    } else if (r.kind === 'bush') {
      ctx.fillStyle = '#3c7a3a';
      ctx.beginPath();
      ctx.arc(x - 12, y, 14, 0, Math.PI * 2);
      ctx.arc(x + 10, y - 4, 15, 0, Math.PI * 2);
      ctx.arc(x, y + 6, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d6455b';
      for (const [dx, dy] of [[-12, -4], [8, -10], [2, 4], [-2, -8]]) {
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (r.kind === 'mushroom') {
      ctx.fillStyle = '#e8e3d3';
      ctx.fillRect(x - 3, y - 2, 6, 12);
      ctx.fillStyle = '#c0392b';
      ctx.beginPath();
      ctx.arc(x, y - 2, 11, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(x - 5, y - 6, 2, 0, Math.PI * 2);
      ctx.arc(x + 4, y - 8, 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (r.kind === 'grass') {
      ctx.strokeStyle = '#c9b458';
      ctx.lineWidth = 2;
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x + i * 5, y + 8);
        ctx.quadraticCurveTo(x + i * 5 + sway, y - 6, x + i * 5 + sway * 2, y - 14);
        ctx.stroke();
      }
    }
    if (r.hp < 3 && (r.kind === 'tree' || r.kind === 'rock')) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('·'.repeat(r.hp), x, y - 76);
    }
  }

  function drawStructure(s, cam) {
    const x = s.x - cam.x;
    const y = s.y - cam.y;
    if (x < -120 || x > VIEW_W + 120 || y < -120 || y > VIEW_H + 120) return;
    if (s.kind === 'campfire' || s.kind === 'signalfire') {
      const big = s.kind === 'signalfire';
      const scale = big ? 1.5 : 1;
      ctx.fillStyle = '#7a7f87';
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * 20 * scale, y + Math.sin(a) * 12 * scale, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#6b4423';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x - 14 * scale, y + 4);
      ctx.lineTo(x + 14 * scale, y - 4);
      ctx.moveTo(x - 14 * scale, y - 4);
      ctx.lineTo(x + 14 * scale, y + 4);
      ctx.stroke();
      if (s.fuel > 0) {
        const flick = Math.sin(time * 9 + s.x) * 3 + Math.sin(time * 23) * 2;
        const grad = ctx.createRadialGradient(x, y - 10, 2, x, y - 10, 46 * scale);
        grad.addColorStop(0, 'rgba(255,220,120,0.9)');
        grad.addColorStop(0.5, 'rgba(255,140,40,0.45)');
        grad.addColorStop(1, 'rgba(255,120,20,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y - 10, 46 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff7b24';
        ctx.beginPath();
        ctx.moveTo(x - 10 * scale, y);
        ctx.quadraticCurveTo(x - 12 * scale, y - 26 * scale - flick, x, y - 34 * scale - flick);
        ctx.quadraticCurveTo(x + 12 * scale, y - 26 * scale - flick, x + 10 * scale, y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.moveTo(x - 5 * scale, y);
        ctx.quadraticCurveTo(x - 6 * scale, y - 14 * scale - flick, x, y - 20 * scale - flick);
        ctx.quadraticCurveTo(x + 6 * scale, y - 14 * scale - flick, x + 5 * scale, y);
        ctx.closePath();
        ctx.fill();
        if (big) {
          ctx.fillStyle = 'rgba(200,200,200,0.35)';
          ctx.beginPath();
          ctx.ellipse(x + 14, y - 90, 16, 44, 0.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Fuel bar.
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(x - 20, y + 16, 40, 5);
      ctx.fillStyle = s.fuel > 25 ? '#ff9f1c' : '#e74c3c';
      ctx.fillRect(x - 20, y + 16, 40 * (s.fuel / 100), 5);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(s.kind === 'signalfire' ? 'SIGNAL FIRE' : 'CAMPFIRE', x, y + 32);
    } else if (s.kind === 'wall') {
      ctx.fillStyle = '#8a5a2b';
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x + i * 14 - 6, y + 12);
        ctx.lineTo(x + i * 14, y - 22);
        ctx.lineTo(x + i * 14 + 6, y + 12);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#6b4423';
      ctx.fillRect(x - 38, y + 8, 76, 6);
      ctx.fillStyle = '#e74c3c';
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`WALL ${s.hp}`, x, y + 28);
    } else if (s.kind === 'shelter') {
      ctx.fillStyle = '#a9804f';
      ctx.beginPath();
      ctx.moveTo(x - 34, y + 14);
      ctx.lineTo(x, y - 34);
      ctx.lineTo(x + 34, y + 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#7a5c33';
      ctx.beginPath();
      ctx.moveTo(x - 20, y + 14);
      ctx.lineTo(x, y - 16);
      ctx.lineTo(x + 20, y + 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SHELTER', x, y + 28);
    }
  }

  function drawWolf(w, cam, night) {
    const x = w.x - cam.x;
    const y = w.y - cam.y;
    if (x < -60 || x > VIEW_W + 60 || y < -60 || y > VIEW_H + 60) return;
    const dir = w.facing || 1;
    ctx.fillStyle = '#6b7280';
    ctx.beginPath();
    ctx.ellipse(x, y, 22, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + dir * 20, y - 6, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + dir * 16, y - 14);
    ctx.lineTo(x + dir * 12, y - 24);
    ctx.lineTo(x + dir * 20, y - 15);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + dir * 24, y - 14);
    ctx.lineTo(x + dir * 28, y - 23);
    ctx.lineTo(x + dir * 30, y - 13);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#6b7280';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x - dir * 20, y - 2);
    ctx.quadraticCurveTo(x - dir * 32, y - 10, x - dir * 30, y - 20);
    ctx.stroke();
    ctx.fillStyle = night ? '#ff3b30' : '#1f2937';
    ctx.beginPath();
    ctx.arc(x + dir * 23, y - 8, 2.5, 0, Math.PI * 2);
    ctx.fill();
    // Health pips and a readable mood, so the player can tell at a glance
    // whether this wolf is about to charge or hanging back from the fire.
    const mood = wolfMood(w);
    ctx.fillStyle = mood === 'hunting' ? '#ff6b5e' : mood === 'wary' ? '#ffd166' : 'rgba(255,255,255,0.75)';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(mood.toUpperCase(), x, y - 38);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x - 16, y - 32, 32, 4);
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(x - 16, y - 32, 32 * (w.hp / WOLF.health), 4);
  }

  function drawBear(b, cam) {
    const x = b.x - cam.x;
    const y = b.y - cam.y;
    if (x < -80 || x > VIEW_W + 80 || y < -80 || y > VIEW_H + 80) return;
    ctx.fillStyle = '#5b3a1e';
    ctx.beginPath();
    ctx.ellipse(x, y, 34, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + 30, y - 12, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + 22, y - 26, 5, 0, Math.PI * 2);
    ctx.arc(x + 36, y - 26, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b1a0c';
    ctx.beginPath();
    ctx.arc(x + 34, y - 14, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x - 24, y - 44, 48, 5);
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(x - 24, y - 44, 48 * (b.hp / BEAR.health), 5);
  }

  function drawPlayer(state, cam) {
    const p = state.player;
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    const bob = p.moving ? Math.sin(time * 12) * 2 : 0;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(x, y + 14, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cloak body.
    ctx.fillStyle = '#3f6d4e';
    ctx.beginPath();
    ctx.arc(x, y + bob, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c4f38';
    ctx.beginPath();
    ctx.arc(x, y + 6 + bob, 12, 0, Math.PI);
    ctx.fill();
    // Hood + face.
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath();
    ctx.arc(x + p.facing * 4, y - 4 + bob, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f6d4e';
    ctx.beginPath();
    ctx.arc(x + p.facing * 4, y - 7 + bob, 9, Math.PI, 0);
    ctx.fill();
    // Tool in hand.
    if (p.spear || p.axe) {
      const ang = p.swingTime > 0 ? p.swingAngle + Math.sin(p.swingTime / 0.28 * Math.PI) * 0.9 : p.swingAngle;
      ctx.strokeStyle = '#a9804f';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x, y + bob);
      ctx.lineTo(x + Math.cos(ang) * 30, y + bob + Math.sin(ang) * 30);
      ctx.stroke();
      ctx.fillStyle = '#cfd6dd';
      ctx.beginPath();
      ctx.arc(x + Math.cos(ang) * 32, y + bob + Math.sin(ang) * 32, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Torch flame.
    if (p.torchLit) {
      const fx = x - p.facing * 20;
      const fy = y - 6 + bob;
      const grad = ctx.createRadialGradient(fx, fy, 2, fx, fy, 30);
      grad.addColorStop(0, 'rgba(255,200,90,0.8)');
      grad.addColorStop(1, 'rgba(255,140,40,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(fx, fy, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff9f1c';
      ctx.beginPath();
      ctx.arc(fx, fy - 4, 5 + Math.sin(time * 11) * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Gather progress ring.
    if (p.gatherTarget && p.gatherProgress > 0) {
      const t = p.gatherTarget;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(t.x - cam.x, t.y - 44 - cam.y, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(t.x - cam.x, t.y - 44 - cam.y, 14, -Math.PI / 2, -Math.PI / 2 + p.gatherProgress * Math.PI * 2);
      ctx.stroke();
    }
    // Name tag.
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 3;
    ctx.strokeText('YOU', x, y - 26);
    ctx.fillText('YOU', x, y - 26);
  }

  function drawParticles(state, cam) {
    for (const pt of state.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, pt.life));
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - cam.x - pt.size / 2, pt.y - cam.y - pt.size / 2, pt.size, pt.size * 2.4);
    }
    ctx.globalAlpha = 1;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const fl of state.floaters) {
      ctx.globalAlpha = Math.max(0, Math.min(1, fl.life));
      ctx.fillStyle = fl.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 3;
      ctx.strokeText(fl.text, fl.x - cam.x, fl.y - cam.y);
      ctx.fillText(fl.text, fl.x - cam.x, fl.y - cam.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawNight(state, cam) {
    const darkLevel = darknessLevel(state);
    if (darkLevel <= 0.01) return;
    dctx.clearRect(0, 0, VIEW_W, VIEW_H);
    const night = isNight(state);
    dctx.fillStyle = night ? `rgba(8,12,34,${darkLevel})` : `rgba(40,20,60,${darkLevel})`;
    dctx.fillRect(0, 0, VIEW_W, VIEW_H);
    dctx.globalCompositeOperation = 'destination-out';
    const p = state.player;
    const px = p.x - cam.x;
    const py = p.y - cam.y;
    const sight = p.torchLit ? 260 : 170;
    let grad = dctx.createRadialGradient(px, py, 10, px, py, sight);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = grad;
    dctx.beginPath();
    dctx.arc(px, py, sight, 0, Math.PI * 2);
    dctx.fill();
    for (const s of state.structures) {
      if ((s.kind === 'campfire' || s.kind === 'signalfire') && s.fuel > 0) {
        const r = (s.kind === 'signalfire' ? 320 : 230) * (0.9 + Math.sin(time * 7 + s.x) * 0.08);
        const sx = s.x - cam.x;
        const sy = s.y - cam.y;
        grad = dctx.createRadialGradient(sx, sy, 10, sx, sy, r);
        grad.addColorStop(0, 'rgba(0,0,0,1)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        dctx.fillStyle = grad;
        dctx.beginPath();
        dctx.arc(sx, sy, r, 0, Math.PI * 2);
        dctx.fill();
      }
    }
    dctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(dark, 0, 0);
    // Wolf eyes glow through the dark, so the threat stays readable at night.
    for (const w of state.wolves) {
      if (w.hp <= 0) continue;
      const wx = w.x - cam.x;
      const wy = w.y - cam.y;
      if (wx < -20 || wx > VIEW_W + 20 || wy < -20 || wy > VIEW_H + 20) continue;
      const dir = w.facing || 1;
      ctx.fillStyle = '#ff3b30';
      ctx.shadowColor = '#ff3b30';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(wx + dir * 22, wy - 10, 3, 0, Math.PI * 2);
      ctx.arc(wx + dir * 26, wy - 6, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    // Moon.
    if (night) {
      ctx.fillStyle = '#f4f1de';
      ctx.beginPath();
      ctx.arc(VIEW_W - 180, 66, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.15)';
      ctx.beginPath();
      ctx.arc(VIEW_W - 188, 60, 5, 0, Math.PI * 2);
      ctx.arc(VIEW_W - 172, 72, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function bar(x, y, w, label, value, max, color, icon) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, 20, 6);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 2, (w - 4) * Math.max(0, value / max), 16, 5);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${icon} ${label} ${Math.ceil(value)}`, x + 8, y + 14);
  }

  function drawHud(state, ui) {
    const p = state.player;
    // Top-left stat block.
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.roundRect(12, 12, 268, 164, 10);
    ctx.fill();
    bar(22, 20, 248, 'HEALTH', p.health, PLAYER.maxHealth, '#e74c3c', '♥');
    bar(22, 44, 248, 'HUNGER', p.hunger, PLAYER.maxHunger, '#e67e22', '🍖');
    bar(22, 68, 248, 'WARMTH', p.warmth, PLAYER.maxWarmth, '#3498db', '🔥');
    bar(22, 92, 248, 'STAMINA', p.stamina, PLAYER.maxStamina, '#2ecc71', '⚡');
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    const dayLabel = `DAY ${state.day} / 5  ·  ${clockText(state)}${isNight(state) ? '  🌙 NIGHT' : dayFraction(state) >= 0.58 ? '  🌆 DUSK' : '  ☀️ DAY'}`;
    ctx.fillText(dayLabel, 22, 136);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(`SCORE ${state.score}   ·   ${state.weather === 'rain' ? '🌧 Rain' : '🌤 Clear'}   ·   ${ui.muted ? '🔇 Muted' : '🔊 Sound on'}`, 22, 156);
    if (p.sneaking) {
      ctx.fillStyle = '#b8a7ff';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText('🥷 SNEAKING — wolves smell you less far', 22, 172 - 4);
    }
    // Objective banner, top centre.
    const objective = ui.objective;
    ctx.font = 'bold 14px system-ui, sans-serif';
    const ow = ctx.measureText(objective).width + 28;
    ctx.fillStyle = 'rgba(20,30,20,0.72)';
    ctx.beginPath();
    ctx.roundRect((VIEW_W - ow) / 2, 12, ow, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.textAlign = 'center';
    ctx.fillText(`★ ${objective}`, VIEW_W / 2, 32);
    // Minimap, top right.
    drawMinimap(state);
    // Hotbar, bottom centre.
    drawHotbar(state);
    // Log, bottom left.
    drawLog(state);
    // Low-health / wolf-near vignette.
    const nearestWolf = state.wolves.reduce((m, w) => Math.min(m, Math.hypot(w.x - p.x, w.y - p.y)), Infinity);
    if (p.health < 30 || nearestWolf < 220) {
      const pulse = 0.12 + Math.sin(time * 6) * 0.06;
      const vg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.35, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.75);
      vg.addColorStop(0, 'rgba(200,0,0,0)');
      vg.addColorStop(1, `rgba(200,0,0,${pulse})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      if (nearestWolf < 220) {
        ctx.fillStyle = '#ff6b5e';
        ctx.font = 'bold 16px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⚠ WOLF NEAR — GET TO THE FIRE OR FIGHT ⚠', VIEW_W / 2, 64);
      }
    }
  }

  function drawMinimap(state) {
    const mw = 190;
    const mh = 164;
    const mx = VIEW_W - mw - 14;
    const my = 12;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 8);
    ctx.fill();
    const sx = mw / WORLD.width;
    const sy = (mh - 22) / WORLD.height;
    ctx.fillStyle = '#4a7038';
    ctx.fillRect(mx + 4, my + 4, mw - 8, mh - 26);
    const lake = state.lake;
    ctx.fillStyle = '#3f7fb8';
    ctx.beginPath();
    ctx.ellipse(mx + 4 + lake.x * sx, my + 4 + lake.y * sy, lake.rx * sx, lake.ry * sy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    for (const s of state.structures) {
      ctx.beginPath();
      ctx.arc(mx + 4 + s.x * sx, my + 4 + s.y * sy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ff3b30';
    for (const w of state.wolves) {
      ctx.beginPath();
      ctx.arc(mx + 4 + w.x * sx, my + 4 + w.y * sy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (state.bear && state.bear.hp > 0) {
      ctx.fillStyle = '#8a5a2b';
      ctx.beginPath();
      ctx.arc(mx + 4 + state.bear.x * sx, my + 4 + state.bear.y * sy, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    const p = state.player;
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(mx + 4 + p.x * sx, my + 4 + p.y * sy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('● you   ◆ fire   ● wolf   ● bear', mx + 8, my + mh - 8);
  }

  function drawHotbar(state) {
    const p = state.player;
    const slots = ['wood', 'stone', 'fiber', 'berry', 'mushroom', 'meat', 'cooked', 'bandage', 'torch'];
    const size = 52;
    const gap = 6;
    const total = slots.length * size + (slots.length - 1) * gap;
    const x0 = (VIEW_W - total) / 2;
    const y0 = VIEW_H - size - 14;
    ctx.font = 'bold 11px system-ui, sans-serif';
    slots.forEach((item, i) => {
      const x = x0 + i * (size + gap);
      const count = p.inv[item] ?? 0;
      ctx.fillStyle = count > 0 ? 'rgba(20,28,20,0.78)' : 'rgba(20,28,20,0.45)';
      ctx.beginPath();
      ctx.roundRect(x, y0, size, size, 8);
      ctx.fill();
      ctx.strokeStyle = count > 0 ? '#ffd166' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      drawItemIcon(item, x + size / 2, y0 + 17);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.fillText(String(count), x + size / 2, y0 + 36);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '9px system-ui, sans-serif';
      ctx.fillText(ITEMS[item].name.toUpperCase().slice(0, 8), x + size / 2, y0 + 48);
      ctx.font = 'bold 11px system-ui, sans-serif';
    });
    // Equipped tools, left of the hotbar.
    const tools = [];
    if (p.axe) tools.push('🪓 AXE');
    if (p.spear) tools.push('🔱 SPEAR');
    if (p.torchLit) tools.push('🔥 TORCH LIT');
    if (tools.length) {
      ctx.fillStyle = 'rgba(20,28,20,0.78)';
      ctx.beginPath();
      ctx.roundRect(x0 - 168, y0 + 8, 158, 36, 8);
      ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(tools.join('  '), x0 - 158, y0 + 31);
    }
  }

  function drawItemIcon(item, x, y) {
    ctx.save();
    ctx.translate(x, y);
    if (item === 'wood') {
      ctx.fillStyle = '#8a5a2b';
      ctx.fillRect(-9, -3, 18, 6);
      ctx.fillStyle = '#6b4423';
      ctx.fillRect(-9, -3, 4, 6);
    } else if (item === 'stone') {
      ctx.fillStyle = '#8d99ae';
      ctx.beginPath();
      ctx.moveTo(-9, 5);
      ctx.lineTo(-5, -7);
      ctx.lineTo(6, -6);
      ctx.lineTo(9, 4);
      ctx.closePath();
      ctx.fill();
    } else if (item === 'fiber') {
      ctx.strokeStyle = '#c9b458';
      ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(i * 6 - 3, 7);
        ctx.quadraticCurveTo(i * 6, -6, i * 6 + 3, -8);
        ctx.stroke();
      }
    } else if (item === 'berry') {
      ctx.fillStyle = '#d6455b';
      ctx.beginPath();
      ctx.arc(-4, 2, 5, 0, Math.PI * 2);
      ctx.arc(5, -2, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (item === 'mushroom') {
      ctx.fillStyle = '#c0392b';
      ctx.beginPath();
      ctx.arc(0, -2, 9, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#e8e3d3';
      ctx.fillRect(-2, -2, 4, 8);
    } else if (item === 'meat') {
      ctx.fillStyle = '#b3543f';
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 6, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e8e3d3';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(8, -4);
      ctx.lineTo(13, -8);
      ctx.stroke();
    } else if (item === 'cooked') {
      ctx.fillStyle = '#e07b39';
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 6, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(-3, -3, 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (item === 'bandage') {
      ctx.fillStyle = '#f2ead8';
      ctx.fillRect(-10, -4, 20, 8);
      ctx.fillStyle = '#e74c3c';
      ctx.fillRect(-2, -2, 4, 4);
    } else if (item === 'torch') {
      ctx.strokeStyle = '#8a5a2b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(0, -2);
      ctx.stroke();
      ctx.fillStyle = '#ff9f1c';
      ctx.beginPath();
      ctx.arc(0, -6, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawLog(state) {
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    state.log.slice(-4).forEach((line, i) => {
      const y = VIEW_H - 84 - (3 - i) * 20;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      const w = ctx.measureText(line).width + 16;
      ctx.beginPath();
      ctx.roundRect(12, y - 14, w, 18, 5);
      ctx.fill();
      ctx.fillStyle = i === 3 ? '#fff' : 'rgba(255,255,255,0.75)';
      ctx.fillText(line, 20, y);
    });
  }

  function drawScreen(state, screen, ui) {
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    time += 1 / 60;
    if (screen === SCREEN_TITLE) {
      drawTitleBackdrop(state);
      return;
    }
    const cam = camera(state);
    drawGround(cam, state);
    for (const r of state.resources) if (r.alive) drawResource(r, cam, state);
    for (const s of state.structures) drawStructure(s, cam);
    if (state.bear && state.bear.hp > 0) drawBear(state.bear, cam);
    for (const w of state.wolves) drawWolf(w, cam, isNight(state));
    drawPlayer(state, cam);
    drawParticles(state, cam);
    drawNight(state, cam);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawHud(state, ui);
    }
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
      ctx.font = '18px system-ui, sans-serif';
      ctx.fillText('Press P to keep surviving', VIEW_W / 2, VIEW_H / 2 + 28);
    }
  }

  function drawTitleBackdrop(state) {
    // A slow pan across the island behind the title panel.
    const panX = (Math.sin(time * 0.05) * 0.5 + 0.5) * (WORLD.width - VIEW_W);
    const cam = { x: panX, y: (WORLD.height - VIEW_H) / 2 };
    const saved = state.timeInDay;
    state.timeInDay = WORLD.dayLengthSeconds * 0.25;
    drawGround(cam, state);
    for (const r of state.resources) if (r.alive) drawResource(r, cam, state);
    for (const s of state.structures) drawStructure(s, cam);
    state.timeInDay = saved;
    const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    g.addColorStop(0, 'rgba(10,20,10,0.25)');
    g.addColorStop(1, 'rgba(10,20,10,0.65)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  return {
    draw(state, screen, ui) {
      drawScreen(state, screen, ui);
    },
    tick() {
      time += 1 / 60;
    },
  };
}
