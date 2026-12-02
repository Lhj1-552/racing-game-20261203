// AI drivers for Ember Circuit: follow the racing line with a lookahead,
// brake for corners, and rubber-band to the player so the field stays close.

import { clamp } from './util.js';
import { sampleAhead, maxCurveAhead } from './tracks.js';
import { steerToward } from './cars.js';

// Drive one AI car for a tick. Returns { throttle, brake, steer, handbrake }.
export function aiDrive(car, track, race, dt, rng) {
  const lookahead = clamp(90 + Math.abs(car.speed) * 0.55, 90, 420);
  const target = sampleAhead(track, car.sampleIndex, lookahead);
  // Aim slightly inside on approach so the line cuts the corner.
  const curve = maxCurveAhead(track, car.sampleIndex, 260);
  const steer = steerToward(car, target.x, target.y);

  // Corner speed from the bend's radius: v = sqrt(lateral grip * radius),
  // so hairpins demand braking and sweepers stay flat out. Skill scales it.
  const cornerSpeed = curve > 0.00005
    ? clamp(Math.sqrt(950 / curve), 230, car.topSpeed)
    : car.topSpeed;
  let targetSpeed = cornerSpeed * car.skill;

  // Rubber band: an AI far ahead of the player eases off, one far behind
  // finds a little extra, so the race stays a race for all three laps.
  if (race && race.player) {
    const gap = race.player.trackDist - car.trackDist;
    const band = clamp(1 + gap / 9000, 0.86, 1.14);
    targetSpeed *= band;
  }

  // Small per-driver wobble so the three AI cars do not drive in lockstep.
  targetSpeed *= 1 + (rng() - 0.5) * 0.04;

  const drive = { throttle: 0, brake: 0, steer, handbrake: false };
  if (car.speed < targetSpeed) {
    drive.throttle = 1;
  } else if (car.speed > targetSpeed + 25) {
    drive.brake = clamp((car.speed - targetSpeed) / 220, 0.35, 1);
  }
  // Handbrake through the tightest hairpins when already sideways-ish.
  if (curve > 0.0042 && car.speed > 380 && Math.abs(steer) > 0.55) {
    drive.handbrake = true;
  }
  // Recovery: if the car is stuck facing the wrong way, reverse out.
  if (car.wrongWay && Math.abs(car.speed) < 60) {
    drive.throttle = 0;
    drive.brake = 1;
    drive.steer = -steer;
  }
  return drive;
}
