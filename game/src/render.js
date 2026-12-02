// Rendering for Ember Circuit: a prerendered track layer, cars with distinct
// silhouettes, drift smoke, brake marks, wall sparks, and a HUD that stays
// off the road (lap, position, times, speedometer, minimap, standings).

import { clamp, formatLapTime, ordinal, mulberry32 } from './util.js';
import { RACE_LAPS, SPEED_FACTOR } from './config.js';

// ---- particles -------------------------------------------------------------

export class Particles {
  constructor() {
    this.smoke = [];
    this.sparks = [];
  }

  addSmoke(x, y) {
    if (this.smoke.length > 220) this.smoke.shift();
    this.smoke.push({ x, y, vx: (Math.random() - 0.5) * 24, vy: (Math.random() - 0.5) * 24, life: 0.7, max: 0.7, size: 7 + Math.random() * 7 });
  }

  addSparks(x, y) {
    for (let i = 0; i < 10; i++) {
      if (this.sparks.length > 160) this.sparks.shift();
      const a = Math.random() * Math.PI * 2;
      const sp = 120 + Math.random() * 260;
      this.sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.35, max: 0.35 });
    }
  }

  update(dt) {
    for (const p of this.smoke) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.size += 14 * dt;
    }
    this.smoke = this.smoke.filter((p) => p.life > 0);
    for (const p of this.sparks) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
    }
    this.sparks = this.sparks.filter((p) => p.life > 0);
  }

  draw(ctx) {
    for (const p of this.smoke) {
      const a = (p.life / p.max) * 0.28;
      ctx.fillStyle = `rgba(210, 210, 210, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.lineWidth = 2;
    for (const p of this.sparks) {
      const a = p.life / p.max;
      ctx.strokeStyle = `rgba(255, ${Math.floor(160 + 60 * a)}, 40, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
      ctx.stroke();
    }
  }
}

// ---- track layer -----------------------------------------------------------

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Prerender the whole track (ground, water, asphalt, curbs, start line,
// scenery) to one offscreen canvas. The race only redraws this image.
export function createTrackLayer(track) {
  const b = track.bounds;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(b.w);
  canvas.height = Math.ceil(b.h);
  const ctx = canvas.getContext('2d');
  const ox = -b.x;
  const oy = -b.y;
  const rng = mulberry32(track.def.id === 'ember' ? 1337 : 9021);
  const samples = track.samples;

  // Ground.
  ctx.fillStyle = track.def.ground;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 900; i++) {
    const x = rng() * canvas.width;
    const y = rng() * canvas.height;
    ctx.fillStyle = rng() > 0.5 ? track.def.groundDark : track.def.ground;
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.arc(x, y, 4 + rng() * 18, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Water on the harbour track.
  if (track.def.water) {
    const w = track.def.water;
    ctx.fillStyle = w.color;
    ctx.fillRect(w.x + ox, w.y + oy, w.w, w.h);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      const y = w.y + oy + 60 + i * 130;
      ctx.beginPath();
      for (let x = w.x + ox + 20; x < w.x + ox + w.w - 20; x += 46) {
        ctx.lineTo(x, y + Math.sin(x * 0.02 + i) * 6);
      }
      ctx.stroke();
    }
  }

  const path = () => {
    ctx.beginPath();
    ctx.moveTo(samples[0].x + ox, samples[0].y + oy);
    for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x + ox, samples[i].y + oy);
    ctx.closePath();
  };

  // Curb ring: red/white dashes just outside the asphalt edge.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  path();
  ctx.strokeStyle = '#c33a2a';
  ctx.lineWidth = track.width + 16;
  ctx.stroke();
  ctx.setLineDash([34, 34]);
  path();
  ctx.strokeStyle = '#f2ede2';
  ctx.lineWidth = track.width + 16;
  ctx.stroke();
  ctx.setLineDash([]);

  // Asphalt.
  path();
  ctx.strokeStyle = '#3a3d44';
  ctx.lineWidth = track.width;
  ctx.stroke();
  // Centre dashes.
  ctx.setLineDash([26, 34]);
  path();
  ctx.strokeStyle = 'rgba(240, 240, 230, 0.55)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.setLineDash([]);
  // Edge lines.
  path();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Start / finish line: checkers across the track at sample 0.
  const s0 = samples[0];
  const nx = -Math.sin(s0.angle);
  const ny = Math.cos(s0.angle);
  const cell = 12;
  const rows = 2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < Math.floor(track.width / cell); c++) {
      const off = -track.width / 2 + c * cell + cell / 2;
      const along = (r - 0.5) * cell;
      const cx = s0.x + Math.cos(s0.angle) * along + nx * off + ox;
      const cy = s0.y + Math.sin(s0.angle) * along + ny * off + oy;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(cx - cell / 2, cy - cell / 2, cell, cell);
    }
  }

  // Scenery: trees outside the track, tyre stacks at corner exits.
  for (let i = 0; i < 70; i++) {
    const x = rng() * canvas.width;
    const y = rng() * canvas.height;
    let near = false;
    for (let k = 0; k < samples.length; k += 6) {
      const dx = x - (samples[k].x + ox);
      const dy = y - (samples[k].y + oy);
      if (dx * dx + dy * dy < (track.width / 2 + 46) * (track.width / 2 + 46)) {
        near = true;
        break;
      }
    }
    if (near) continue;
    ctx.fillStyle = '#2e4d22';
    ctx.beginPath();
    ctx.arc(x, y, 13 + rng() * 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3c6b2d';
    ctx.beginPath();
    ctx.arc(x - 4, y - 4, 9 + rng() * 7, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 10; i++) {
    const s = samples[Math.floor(rng() * samples.length)];
    const a = s.angle + Math.PI / 2 + (rng() > 0.5 ? 0 : Math.PI);
    const d = track.halfWidth + 34 + rng() * 30;
    const x = s.x + Math.cos(a) * d + ox;
    const y = s.y + Math.sin(a) * d + oy;
    for (let t = 0; t < 3; t++) {
      ctx.fillStyle = t % 2 ? '#222' : '#e8e8e8';
      ctx.beginPath();
      ctx.arc(x + t * 4, y + t * 3, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Grandstand block beside the start straight.
  const gs = samples[Math.floor(samples.length * 0.08)];
  ctx.save();
  ctx.translate(gs.x + ox, gs.y + oy);
  ctx.rotate(gs.angle);
  ctx.fillStyle = '#7a4a21';
  roundRect(ctx, -70, track.halfWidth + 60, 150, 46, 6);
  ctx.fill();
  ctx.fillStyle = '#e8d9b0';
  for (let i = 0; i < 6; i++) ctx.fillRect(-60 + i * 24, track.halfWidth + 68, 16, 30);
  ctx.restore();

  return canvas;
}

// Transparent layer that keeps brake marks for the whole race.
export function createMarksLayer(track) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(track.bounds.w);
  canvas.height = Math.ceil(track.bounds.h);
  return canvas;
}

export function drawBrakeMark(marksCtx, track, x, y, angle) {
  const b = track.bounds;
  marksCtx.save();
  marksCtx.translate(x - b.x, y - b.y);
  marksCtx.rotate(angle);
  marksCtx.fillStyle = 'rgba(10, 10, 10, 0.35)';
  marksCtx.fillRect(-14, -9, 26, 3.5);
  marksCtx.fillRect(-14, 6, 26, 3.5);
  marksCtx.restore();
}

// ---- cars ------------------------------------------------------------------

export function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  const L = car.length;
  const W = car.width;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  roundRect(ctx, -L / 2 + 2, -W / 2 + 3, L, W, 8);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#141414';
  const wy = W / 2 - 2;
  ctx.fillRect(-L / 2 + 4, -wy - 3, 12, 6);
  ctx.fillRect(-L / 2 + 4, wy - 3, 12, 6);
  ctx.fillRect(L / 2 - 16, -wy - 3, 12, 6);
  ctx.fillRect(L / 2 - 16, wy - 3, 12, 6);
  // Body.
  ctx.fillStyle = car.color;
  roundRect(ctx, -L / 2, -W / 2, L, W, 8);
  ctx.fill();
  ctx.strokeStyle = car.dark;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Racing stripe.
  ctx.fillStyle = car.accent;
  ctx.fillRect(-L / 2 + 6, -2.5, L - 12, 5);
  // Windshield + roof + rear window.
  ctx.fillStyle = '#1c2733';
  roundRect(ctx, L * 0.08, -W / 2 + 4, L * 0.2, W - 8, 3);
  ctx.fill();
  ctx.fillStyle = car.dark;
  roundRect(ctx, -L * 0.14, -W / 2 + 4, L * 0.2, W - 8, 3);
  ctx.fill();
  // Spoiler, by silhouette.
  ctx.fillStyle = car.dark;
  if (car.spoiler === 'wing') {
    ctx.fillRect(-L / 2 - 3, -W / 2 - 1, 7, W + 2);
  } else if (car.spoiler === 'ducktail') {
    ctx.beginPath();
    ctx.moveTo(-L / 2 + 2, -W / 2);
    ctx.lineTo(-L / 2 - 4, -W / 2 - 3);
    ctx.lineTo(-L / 2 - 4, W / 2 + 3);
    ctx.lineTo(-L / 2 + 2, W / 2);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillRect(-L / 2 + 2, -2, L * 0.28, 4);
  }
  // Headlights.
  ctx.fillStyle = '#fff8c0';
  ctx.fillRect(L / 2 - 3, -W / 2 + 3, 3, 4);
  ctx.fillRect(L / 2 - 3, W / 2 - 7, 3, 4);
  // Number roundel on the roof.
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(-L * 0.02, 0, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.number), -L * 0.02, 0.5);
  ctx.restore();
}

// ---- camera ----------------------------------------------------------------

export function cameraFor(track, player, zoom) {
  const viewW = 1280 / zoom;
  const viewH = 720 / zoom;
  const b = track.bounds;
  let cx = clamp(player.x, b.x + viewW / 2, b.x + b.w - viewW / 2);
  let cy = clamp(player.y, b.y + viewH / 2, b.y + b.h - viewH / 2);
  if (b.w < viewW) cx = b.x + b.w / 2;
  if (b.h < viewH) cy = b.y + b.h / 2;
  return { x: cx - viewW / 2, y: cy - viewH / 2, zoom };
}

// ---- world -----------------------------------------------------------------

export function drawWorld(ctx, game) {
  const { track, trackLayer, marksLayer, camera, particles, race } = game;
  const b = track.bounds;
  ctx.save();
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);
  ctx.drawImage(trackLayer, b.x, b.y);
  ctx.drawImage(marksLayer, b.x, b.y);
  particles.draw(ctx);
  const order = [...race.cars].sort((a, b2) => (a.isPlayer ? 1 : 0) - (b2.isPlayer ? 1 : 0));
  for (const car of order) drawCar(ctx, car);
  ctx.restore();
}

// ---- minimap ---------------------------------------------------------------

function drawMinimap(ctx, track, cars, x, y, w, h) {
  const b = track.bounds;
  const scale = Math.min(w / b.w, h / b.h);
  const ox = x + (w - b.w * scale) / 2;
  const oy = y + (h - b.h * scale) / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 10, 0.72)';
  roundRect(ctx, x - 6, y - 6, w + 12, h + 12, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  track.samples.forEach((s, i) => {
    const px = ox + (s.x - b.x) * scale;
    const py = oy + (s.y - b.y) * scale;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (const car of cars) {
    const px = ox + (car.x - b.x) * scale;
    const py = oy + (car.y - b.y) * scale;
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(px, py, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ---- HUD -------------------------------------------------------------------

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8, 12, 10, 0.68)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function drawHUD(ctx, game) {
  const { race, track } = game;
  const p = race.player;
  ctx.textBaseline = 'alphabetic';

  // Top-left: lap, position, times.
  panel(ctx, 16, 14, 250, 132);
  ctx.fillStyle = '#ffb03a';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(track.def.name.toUpperCase(), 32, 38);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(p.lap, RACE_LAPS)}/${RACE_LAPS}`, 30, 72);
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillStyle = race.playerPosition <= 3 ? '#7dff8a' : '#fff';
  ctx.textAlign = 'right';
  ctx.fillText(ordinal(race.playerPosition), 250, 72);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#cfd6cf';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(`TIME  ${formatLapTime(race.time)}`, 32, 100);
  ctx.fillText(`LAST  ${formatLapTime(race.lastLap)}   BEST  ${formatLapTime(race.bestLap)}`, 32, 124);

  // Top-right: minimap.
  drawMinimap(ctx, track, race.cars, 1030, 22, 214, 132);

  // Right side: live standings.
  panel(ctx, 1030, 172, 234, 158);
  ctx.fillStyle = '#ffb03a';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('STANDINGS', 1046, 194);
  ctx.font = '15px system-ui, sans-serif';
  race.standings.forEach((car, i) => {
    const y = 216 + i * 20;
    ctx.fillStyle = car.isPlayer ? '#fff' : '#cfd6cf';
    ctx.fillText(`${i + 1}`, 1046, y);
    ctx.fillStyle = car.color;
    ctx.fillRect(1066, y - 11, 12, 12);
    ctx.fillStyle = car.isPlayer ? '#fff' : '#cfd6cf';
    ctx.fillText(car.name, 1086, y);
    if (car.finished) {
      ctx.textAlign = 'right';
      ctx.fillText(formatLapTime(car.finishTime), 1250, y);
      ctx.textAlign = 'left';
    }
  });

  // Bottom-right: speedometer.
  const cx = 1160;
  const cy = 640;
  ctx.save();
  panel(ctx, 1064, 566, 200, 140);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, 52, Math.PI * 0.9, Math.PI * 2.1);
  ctx.stroke();
  const ratio = clamp(Math.abs(p.speed) / p.topSpeed, 0, 1);
  ctx.strokeStyle = ratio > 0.85 ? '#ff5a3c' : '#ffb03a';
  ctx.beginPath();
  ctx.arc(cx, cy, 52, Math.PI * 0.9, Math.PI * 0.9 + ratio * Math.PI * 1.2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(Math.abs(p.speed) * SPEED_FACTOR)), cx, cy + 6);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#cfd6cf';
  ctx.fillText('km/h', cx, cy + 26);
  ctx.textAlign = 'left';
  ctx.restore();

  // Bottom-left: controls reminder.
  ctx.fillStyle = 'rgba(8, 12, 10, 0.6)';
  roundRect(ctx, 16, 668, 330, 36, 8);
  ctx.fill();
  ctx.fillStyle = '#dfe6df';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('Arrows / WASD drive · Space drift · R reset · P pause · M sound', 28, 691);

  // Centre messages (hidden once the results screen is up).
  if (race.message && game.state !== 'finished') {
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    const w = ctx.measureText(race.message).width + 48;
    roundRect(ctx, 640 - w / 2, 96, w, 64, 12);
    ctx.fill();
    ctx.fillStyle = '#ffd23a';
    ctx.fillText(race.message, 640, 142);
    ctx.textAlign = 'left';
  }
  if (p.wrongWay && race.phase === 'racing') {
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5a3c';
    ctx.fillText('WRONG WAY', 640, 200);
    ctx.textAlign = 'left';
  }

  // Countdown lights.
  if (race.phase === 'countdown') {
    const step = Math.ceil(race.countdown);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, 1280, 720);
    for (let i = 0; i < 3; i++) {
      const x = 560 + i * 80;
      const lit = step <= 3 - i && step >= 1;
      ctx.beginPath();
      ctx.arc(x, 300, 30, 0, Math.PI * 2);
      ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255,255,255,0.18)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    if (step >= 1) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 64px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(step), 640, 420);
      ctx.textAlign = 'left';
    }
    ctx.fillStyle = '#cfd6cf';
    ctx.font = '18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Hold UP to rev — lights out and go!', 640, 470);
    ctx.textAlign = 'left';
  }
}

// ---- menu ------------------------------------------------------------------

export function drawMenu(ctx, game, hoverId) {
  const { track, trackLayer, menuTrackIndex, menuCarIndex } = game;
  const b = track.bounds;
  // Dimmed track backdrop, zoomed out.
  ctx.save();
  ctx.fillStyle = '#10160f';
  ctx.fillRect(0, 0, 1280, 720);
  const scale = Math.min(1280 / b.w, 720 / b.h) * 0.92;
  const ox = (1280 - b.w * scale) / 2;
  const oy = (720 - b.h * scale) / 2;
  ctx.globalAlpha = 0.5;
  ctx.drawImage(trackLayer, ox, oy, b.w * scale, b.h * scale);
  ctx.restore();
  ctx.fillStyle = 'rgba(8, 12, 8, 0.55)';
  ctx.fillRect(0, 0, 1280, 720);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb03a';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('A  TOP-DOWN  RACER  ·  3 LAPS  ·  6 CARS  ·  2 TRACKS', 640, 52);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 74px system-ui, sans-serif';
  ctx.fillText('EMBER CIRCUIT', 640, 126);
  ctx.fillStyle = '#ffd23a';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Brake early, drift the hairpin, beat the field home.', 640, 156);

  const regions = [];
  // Track cards.
  const cards = [
    { id: 'track-0', x: 190, y: 190, w: 420, h: 210 },
    { id: 'track-1', x: 670, y: 190, w: 420, h: 210 },
  ];
  game.trackDefs.forEach((def, i) => {
    const c = cards[i];
    const selected = menuTrackIndex === i;
    const hovered = hoverId === c.id;
    ctx.fillStyle = selected ? 'rgba(255, 176, 58, 0.22)' : 'rgba(10, 14, 10, 0.72)';
    roundRect(ctx, c.x, c.y, c.w, c.h, 12);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffb03a' : hovered ? '#fff' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = selected ? 3 : 1;
    ctx.stroke();
    // Mini track preview.
    const mini = game.trackPreviews[i];
    ctx.drawImage(mini, c.x + 14, c.y + 14, c.w - 28, 120);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(def.name, c.x + c.w / 2, c.y + 164);
    ctx.fillStyle = '#cfd6cf';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText(def.tag, c.x + c.w / 2, c.y + 188);
    regions.push(c);
  });

  // Car cards.
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('PICK YOUR CAR', 640, 440);
  const carCards = [
    { id: 'car-0', x: 190, y: 458, w: 280, h: 108 },
    { id: 'car-1', x: 500, y: 458, w: 280, h: 108 },
    { id: 'car-2', x: 810, y: 458, w: 280, h: 108 },
  ];
  game.carDefs.forEach((def, i) => {
    const c = carCards[i];
    const selected = menuCarIndex === i;
    const hovered = hoverId === c.id;
    ctx.fillStyle = selected ? 'rgba(255, 176, 58, 0.22)' : 'rgba(10, 14, 10, 0.72)';
    roundRect(ctx, c.x, c.y, c.w, c.h, 12);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffb03a' : hovered ? '#fff' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = selected ? 3 : 1;
    ctx.stroke();
    // Top-down car drawing, pointing right.
    ctx.save();
    ctx.translate(c.x + 52, c.y + 54);
    drawCar(ctx, { x: 0, y: 0, angle: 0, length: def.length, width: def.width, color: def.color, dark: def.dark, accent: def.accent, spoiler: def.spoiler, number: i + 1 });
    ctx.restore();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText(def.name, c.x + 108, c.y + 44);
    ctx.fillStyle = '#cfd6cf';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(def.tag, c.x + 108, c.y + 68);
    ctx.fillText(`Top ${Math.round(def.topSpeed * SPEED_FACTOR)} km/h`, c.x + 108, c.y + 90);
    ctx.textAlign = 'center';
    regions.push(c);
  });

  // Race button.
  const raceBtn = { id: 'race', x: 490, y: 596, w: 300, h: 62 };
  const hovered = hoverId === 'race';
  ctx.fillStyle = hovered ? '#ff8c1a' : '#ffb03a';
  roundRect(ctx, raceBtn.x, raceBtn.y, raceBtn.w, raceBtn.h, 12);
  ctx.fill();
  ctx.fillStyle = '#1a1206';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('START RACE', 640, 636);
  regions.push(raceBtn);

  ctx.fillStyle = '#cfd6cf';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Click a track and a car, or use ← → and 1-3, then Enter.  Arrows / WASD to drive, Space to drift.', 640, 692);
  return regions;
}

// ---- results / pause -------------------------------------------------------

export function drawResults(ctx, game) {
  const { race } = game;
  ctx.fillStyle = 'rgba(5, 8, 5, 0.72)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 340, 110, 600, 500);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23a';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText('RACE COMPLETE', 640, 168);
  ctx.fillStyle = '#fff';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText(`${game.track.def.name}  ·  ${RACE_LAPS} laps  ·  Best lap ${formatLapTime(race.bestLap)}`, 640, 200);
  const results = race.results();
  ctx.textAlign = 'left';
  results.forEach((row, i) => {
    const y = 240 + i * 42;
    ctx.fillStyle = row.isPlayer ? '#ffb03a' : '#fff';
    ctx.font = row.isPlayer ? 'bold 20px system-ui, sans-serif' : '20px system-ui, sans-serif';
    ctx.fillText(`${row.place}`, 390, y);
    ctx.fillStyle = row.color;
    ctx.fillRect(424, y - 14, 16, 16);
    ctx.fillStyle = row.isPlayer ? '#ffb03a' : '#e8e8e8';
    ctx.fillText(`${row.name}${row.isPlayer ? '  (YOU)' : ''}`, 452, y);
    ctx.textAlign = 'right';
    ctx.fillText(row.time, 890, y);
    ctx.textAlign = 'left';
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#cfd6cf';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Enter — race again    ·    Esc — change track & car', 640, 560);
  ctx.textAlign = 'left';
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(5, 8, 5, 0.6)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText('PAUSED', 640, 330);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = '#cfd6cf';
  ctx.fillText('P to resume  ·  R to restart the race  ·  Esc for the menu', 640, 372);
  ctx.textAlign = 'left';
}

// Mini track preview image for the menu cards.
export function makeTrackPreview(trackDef, builtTrack, w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const b = builtTrack.bounds;
  const scale = Math.min(w / b.w, h / b.h);
  const ox = (w - b.w * scale) / 2;
  const oy = (h - b.h * scale) / 2;
  ctx.beginPath();
  builtTrack.samples.forEach((s, i) => {
    const px = ox + (s.x - b.x) * scale;
    const py = oy + (s.y - b.y) * scale;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = '#3a3d44';
  ctx.lineWidth = Math.max(10, builtTrack.width * scale);
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#ffb03a';
  ctx.lineWidth = 2;
  ctx.stroke();
  return canvas;
}
