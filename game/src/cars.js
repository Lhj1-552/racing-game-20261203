// Car physics for Ember Circuit: arcade bicycle-style handling with drift.
// One update serves the player and the AI alike; the driver only supplies
// throttle, brake, steering and handbrake each tick.

import { clamp, angleDelta } from './util.js';
import { PHYSICS } from './config.js';
import { nearestSample } from './tracks.js';

export function makeCar(def, opts) {
  return {
    // Identity and looks.
    name: def.name,
    color: def.color,
    dark: def.dark,
    accent: def.accent,
    length: def.length,
    width: def.width,
    spoiler: def.spoiler,
    isPlayer: !!opts.isPlayer,
    number: opts.number,
    // Tuning (defaults keep a half-specified car drivable).
    accel: def.accel ?? 420,
    topSpeed: def.topSpeed ?? 590,
    grip: def.grip ?? 1,
    steer: def.steer ?? 2.6,
    skill: def.skill ?? 1,
    // Dynamic state.
    x: 0,
    y: 0,
    angle: 0,
    vx: 0,
    vy: 0,
    speed: 0, // forward speed, px/s
    lateralSpeed: 0,
    // Track progress.
    sampleIndex: 0,
    trackDist: 0, // unwrapped distance travelled along the loop
    lap: 1,
    lapStartDist: 0,
    finished: false,
    finishTime: null,
    wrongWay: false,
    wrongWayTime: 0,
    // Feel.
    offRoad: false,
    drifting: false,
    braking: false,
    wallCooldown: 0,
    smokeCooldown: 0,
    lastWallHitAt: -10,
  };
}

// Place a car on the grid: `slot` 0..5, two columns behind the start line.
export function placeOnGrid(car, track, slot) {
  const back = 46 + Math.floor(slot / 2) * 62;
  const side = slot % 2 === 0 ? -26 : 26;
  const idx = track.samples.length - Math.round(back / 8);
  const s = track.samples[((idx % track.samples.length) + track.samples.length) % track.samples.length];
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  car.x = s.x + nx * side;
  car.y = s.y + ny * side;
  car.angle = s.angle;
  car.vx = 0;
  car.vy = 0;
  car.speed = 0;
  car.sampleIndex = ((idx % track.samples.length) + track.samples.length) % track.samples.length;
  car.trackDist = -back;
  car.lap = 1;
  car.lapStartDist = -back;
  car.finished = false;
  car.finishTime = null;
}

// One physics tick. `drive` is { throttle, brake, steer, handbrake }.
// `fx` collects effects: smoke(x, y), sparks(x, y), mark(x, y, angle).
export function updateCar(car, drive, dt, track, fx, now) {
  const fxForwardX = Math.cos(car.angle);
  const fxForwardY = Math.sin(car.angle);
  const latX = -fxForwardY;
  const latY = fxForwardX;

  let vF = car.vx * fxForwardX + car.vy * fxForwardY;
  let vL = car.vx * latX + car.vy * latY;

  // Longitudinal: throttle, brake, reverse, drag.
  if (drive.throttle > 0 && vF < car.topSpeed) {
    vF += car.accel * drive.throttle * dt * (1 - Math.max(0, vF) / (car.topSpeed * 1.15));
  }
  if (drive.brake > 0) {
    if (vF > 30) {
      vF -= PHYSICS.brakeForce * drive.brake * dt;
      car.braking = true;
    } else {
      vF -= car.accel * 0.55 * drive.brake * dt; // reverse
      if (vF < -PHYSICS.maxReverseSpeed) vF = -PHYSICS.maxReverseSpeed;
      car.braking = false;
    }
  } else {
    car.braking = false;
  }
  const drag = PHYSICS.drag + (car.offRoad ? PHYSICS.offRoadDrag : 0);
  vF *= Math.exp(-drag * dt);
  if (car.offRoad && vF > PHYSICS.offRoadTopSpeed) vF = PHYSICS.offRoadTopSpeed;

  // Steering: rate falls off with speed, reverses in reverse.
  const speedRatio = clamp(Math.abs(vF) / car.topSpeed, 0, 1);
  const steerRate = (PHYSICS.steerAtLowSpeed + (PHYSICS.steerAtHighSpeed - PHYSICS.steerAtLowSpeed) * speedRatio) * car.steer / 2.7;
  const steerAuthority = clamp(vF / 140, -1, 1);
  car.angle += steerRate * drive.steer * steerAuthority * dt;

  // Lateral grip: handbrake (or a big slide) lets the tail step out.
  const gripRate = PHYSICS.normalGrip * car.grip * (drive.handbrake ? PHYSICS.handbrakeGrip : 1);
  vL *= Math.exp(-gripRate * dt);
  car.drifting = Math.abs(vL) > 95 || (drive.handbrake && Math.abs(vF) > 220);

  // Recompose velocity from the new heading.
  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  const nlx = -nfy;
  const nly = nfx;
  car.vx = nfx * vF + nlx * vL;
  car.vy = nfy * vF + nly * vL;
  car.speed = vF;
  car.lateralSpeed = vL;

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Track contact: nearest centreline sample decides off-road and walls.
  const near = nearestSample(track, car.x, car.y);
  const s = track.samples[near.index];
  car.sampleIndex = near.index;
  car.offRoad = near.dist > track.halfWidth;
  const wallLimit = track.halfWidth + car.width * 0.45;
  if (near.dist > wallLimit && near.dist > 0.001) {
    // Push the car back inside and scrub speed along the wall normal.
    const nx = near.dx / near.dist;
    const ny = near.dy / near.dist;
    car.x = s.x + nx * wallLimit;
    car.y = s.y + ny * wallLimit;
    const outward = car.vx * nx + car.vy * ny;
    if (outward > 0) {
      car.vx -= nx * outward * 1.4;
      car.vy -= ny * outward * 1.4;
    }
    car.vx *= PHYSICS.wallBounce;
    car.vy *= PHYSICS.wallBounce;
    if (now - car.lastWallHitAt > 0.18 && fx) {
      car.lastWallHitAt = now;
      fx.sparks(car.x + nx * car.width * 0.5, car.y + ny * car.width * 0.5);
      fx.thud();
    }
  }

  // Unwrapped progress along the loop, for laps and positions.
  const prevS = track.samples[car.sampleIndex].s;
  let delta = 0;
  if (car._prevSampleS != null) {
    delta = prevS - car._prevSampleS;
    if (delta < -track.length / 2) delta += track.length;
    else if (delta > track.length / 2) delta -= track.length;
    // A wild jump (respawn, wall shove) is not progress.
    if (Math.abs(delta) > 120) delta = 0;
  }
  car._prevSampleS = prevS;
  car.trackDist += delta;
  if (delta < -0.5) {
    car.wrongWayTime += dt;
  } else if (delta > 0.5) {
    car.wrongWayTime = 0;
  }
  car.wrongWay = car.wrongWayTime > 0.8;

  // Drift smoke and brake marks.
  if (fx) {
    car.smokeCooldown -= dt;
    if (car.drifting && car.smokeCooldown <= 0) {
      car.smokeCooldown = 0.03;
      const bx = car.x - nfx * car.length * 0.42;
      const by = car.y - nfy * car.length * 0.42;
      fx.smoke(bx + (Math.random() - 0.5) * 14, by + (Math.random() - 0.5) * 14);
    }
    if (car.braking && Math.abs(vF) > 260) {
      const bx = car.x - nfx * car.length * 0.42;
      const by = car.y - nfy * car.length * 0.42;
      fx.mark(bx, by, car.angle);
    }
  }
}

// Steering error to a target point, for the AI. Positive = turn right.
export function steerToward(car, tx, ty) {
  const want = Math.atan2(ty - car.y, tx - car.x);
  return clamp(angleDelta(car.angle, want) * 2.2, -1, 1);
}

// Keep cars from overlapping: push pairs apart and trade a little speed
// along the push, so overtakes and starts look like racing, not stacking.
export function separateCars(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = ((a.length + b.length) / 2) * 0.82;
      const d2 = dx * dx + dy * dy;
      if (d2 < min * min && d2 > 0.01) {
        const d = Math.sqrt(d2);
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const av = a.vx * nx + a.vy * ny;
        const bv = b.vx * nx + b.vy * ny;
        const swap = (av - bv) * 0.3;
        a.vx -= nx * swap;
        a.vy -= ny * swap;
        b.vx += nx * swap;
        b.vy += ny * swap;
      }
    }
  }
}
