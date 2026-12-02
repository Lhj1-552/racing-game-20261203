// Ember Circuit bootstrap: menu, countdown, race, pause, results.
// One fixed-step simulation drives the player and the AI alike.

import { VIEW_W, VIEW_H, TRACKS, PLAYER_CARS, AI_DRIVERS, RACE_LAPS } from './config.js';
import { buildTrack } from './tracks.js';
import { Input } from './input.js';
import { Race } from './race.js';
import { updateCar, separateCars } from './cars.js';
import { aiDrive } from './ai.js';
import { EngineAudio } from './audio.js';
import {
  Particles,
  createTrackLayer,
  createMarksLayer,
  drawBrakeMark,
  drawWorld,
  drawHUD,
  drawMenu,
  drawResults,
  drawPaused,
  makeTrackPreview,
  cameraFor,
} from './render.js';
import { clamp, mulberry32 } from './util.js';
import { setupShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const input = new Input(canvas);
const audio = new EngineAudio();
input.onFirstGesture = () => audio.ensure();

// Build both tracks and their art once.
const builtTracks = TRACKS.map((def) => buildTrack(def));
const trackLayers = builtTracks.map((t) => createTrackLayer(t));
const trackPreviews = builtTracks.map((t, i) => makeTrackPreview(TRACKS[i], t, 392, 120));

const game = {
  state: 'menu', // menu | racing | paused | finished
  menuTrackIndex: 0,
  menuCarIndex: 0,
  trackDefs: TRACKS,
  carDefs: PLAYER_CARS,
  trackPreviews,
  track: builtTracks[0],
  trackLayer: trackLayers[0],
  marksLayer: createMarksLayer(builtTracks[0]),
  marksCtx: null,
  race: null,
  camera: { x: 0, y: 0, zoom: 0.9 },
  particles: new Particles(),
  autoDrive: false, // shot mode: the AI drives the player car too
  frozen: false, // shot mode: render the scene without advancing the sim
  raceCount: 0,
  aiRng: mulberry32(20261203),
};
game.marksCtx = game.marksLayer.getContext('2d');

const statusEl = document.getElementById('status');
function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function makeFx() {
  return {
    smoke: (x, y) => game.particles.addSmoke(x, y),
    sparks: (x, y) => game.particles.addSparks(x, y),
    mark: (x, y, angle) => drawBrakeMark(game.marksCtx, game.track, x, y, angle),
    thud: () => audio.thud(),
  };
}

export function startRace(trackIndex, carIndex) {
  game.raceCount += 1;
  game.menuTrackIndex = trackIndex;
  game.menuCarIndex = carIndex;
  game.track = builtTracks[trackIndex];
  game.trackLayer = trackLayers[trackIndex];
  game.marksLayer = createMarksLayer(game.track);
  game.marksCtx = game.marksLayer.getContext('2d');
  game.particles = new Particles();
  game.aiRng = mulberry32(20261203 + game.raceCount * 7919);
  game.race = new Race(game.track, PLAYER_CARS[carIndex], AI_DRIVERS, game.aiRng);
  game.race.onCountStep = (step) => audio.countdownBeep(step);
  game.race.onLap = (lap, time) => {
    announce(`Lap ${lap} of ${RACE_LAPS}`);
    if (lap > RACE_LAPS) announce('Finished!');
  };
  game.race.onFinish = () => {
    game.state = 'finished';
    announce(`Finished ${game.race.playerPosition} of 6. Best lap ${game.race.bestLap ? game.race.bestLap.toFixed(3) : '-'}.`);
  };
  game.camera = cameraFor(game.track, game.race.player, 0.9);
  game.state = 'racing';
  announce(`${game.track.def.name}. ${PLAYER_CARS[carIndex].name}. 3, 2, 1, go!`);
}

function respawnPlayer() {
  const p = game.race.player;
  const s = game.track.samples[p.sampleIndex];
  p.x = s.x;
  p.y = s.y;
  p.angle = s.angle;
  p.vx = 0;
  p.vy = 0;
  p.speed = 0;
  p.wrongWayTime = 0;
  p.wrongWay = false;
}

// One fixed simulation step.
function step(dt) {
  const race = game.race;
  if (!race) return;
  const fx = makeFx();
  const now = race.time;
  if (race.phase === 'countdown') {
    race.tickCountdown(dt);
  }
  // Player drive: keyboard, or the AI in shot mode.
  const player = race.player;
  const drive = game.autoDrive
    ? aiDrive(player, game.track, race, dt, game.aiRng)
    : input.driveState();
  if (race.phase === 'countdown') {
    // Revving on the grid: sound only, the cars stay put.
    audio.updateEngine(0.1 + (drive.throttle ? 0.25 : 0), drive.throttle, false);
  } else if (race.phase === 'racing') {
    updateCar(player, drive, dt, game.track, fx, now);
    for (const car of race.cars) {
      if (car.isPlayer) continue;
      const ai = aiDrive(car, game.track, race, dt, game.aiRng);
      updateCar(car, ai, dt, game.track, fx, now);
    }
    separateCars(race.cars);
    race.tickRace(dt);
    const p = race.player;
    audio.updateEngine(
      clamp(Math.abs(p.speed) / p.topSpeed, 0, 1),
      drive.throttle,
      true,
    );
    audio.updateSkid(p.drifting ? clamp(Math.abs(p.lateralSpeed) / 260, 0.2, 1) : 0);
  }
  game.particles.update(dt);
  game.camera = cameraFor(game.track, player, 0.9);
}

function handleMenuInput() {
  const hoverId = input.hoverRegion();
  const clicked = input.clickedRegion();
  if (clicked === 'track-0') game.menuTrackIndex = 0;
  if (clicked === 'track-1') game.menuTrackIndex = 1;
  if (clicked === 'car-0') game.menuCarIndex = 0;
  if (clicked === 'car-1') game.menuCarIndex = 1;
  if (clicked === 'car-2') game.menuCarIndex = 2;
  if (input.wasPressed('ArrowLeft')) game.menuTrackIndex = 1 - game.menuTrackIndex;
  if (input.wasPressed('ArrowRight')) game.menuTrackIndex = 1 - game.menuTrackIndex;
  if (input.wasPressed('Digit1')) game.menuCarIndex = 0;
  if (input.wasPressed('Digit2')) game.menuCarIndex = 1;
  if (input.wasPressed('Digit3')) game.menuCarIndex = 2;
  if (input.wasPressed('Enter') || clicked === 'race') {
    audio.ensure();
    startRace(game.menuTrackIndex, game.menuCarIndex);
  }
  return hoverId;
}

function handleRaceKeys() {
  if (input.wasPressed('KeyP')) {
    if (game.state === 'racing') {
      game.state = 'paused';
      announce('Paused.');
    } else if (game.state === 'paused') {
      game.state = 'racing';
      announce('Resumed.');
    }
  }
  if (input.wasPressed('Escape')) {
    if (game.state === 'racing') {
      game.state = 'paused';
      announce('Paused.');
    } else if (game.state === 'paused') {
      game.state = 'menu';
      game.race = null;
    }
  }
  if (input.wasPressed('KeyR') && game.state === 'racing') {
    respawnPlayer();
  }
  if (input.wasPressed('KeyM')) {
    const muted = audio.toggleMute();
    announce(muted ? 'Sound off.' : 'Sound on.');
  }
}

function handleResultsKeys() {
  if (input.wasPressed('Enter')) {
    startRace(game.menuTrackIndex, game.menuCarIndex);
  }
  if (input.wasPressed('Escape')) {
    game.state = 'menu';
    game.race = null;
  }
}

function render() {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (game.state === 'menu') {
    const hoverId = input.hoverRegion();
    const regions = drawMenu(ctx, game, hoverId);
    input.setRegions(regions);
    return;
  }
  input.setRegions([]);
  if (game.race) {
    drawWorld(ctx, game);
    drawHUD(ctx, game);
  }
  if (game.state === 'paused') drawPaused(ctx);
  if (game.state === 'finished') drawResults(ctx, game);
}

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (!game.frozen) {
    if (game.state === 'menu') {
      handleMenuInput();
    } else if (game.state === 'racing') {
      handleRaceKeys();
      step(dt);
    } else if (game.state === 'paused') {
      handleRaceKeys();
    } else if (game.state === 'finished') {
      handleResultsKeys();
    }
  }
  render();
  input.endFrame();
  requestAnimationFrame(frame);
}

// Shot mode (?shot=...) renders a staged scene for screenshots; see shots.js.
setupShot(game, new URLSearchParams(window.location.search), startRace, step);
if (!game.frozen) requestAnimationFrame(frame);
else render();

// Test and automation hook: state the playtest reads, nothing the game needs.
window.__ember = {
  game,
  input,
  startRace,
  step,
  get state() {
    return game.state;
  },
  get race() {
    return game.race;
  },
};
