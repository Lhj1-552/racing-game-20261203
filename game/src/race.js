// Race state for Ember Circuit: the grid, the 3-2-1-GO countdown, lap
// timing, live positions and the finish order.

import { RACE_LAPS, COUNTDOWN_SECONDS } from './config.js';
import { makeCar, placeOnGrid } from './cars.js';
import { formatLapTime } from './util.js';

export class Race {
  constructor(track, playerDef, aiDefs, rng) {
    this.track = track;
    this.rng = rng;
    this.cars = [];
    this.player = null;
    this.phase = 'countdown'; // countdown | racing | finished
    this.countdown = COUNTDOWN_SECONDS;
    this.lastCountStep = COUNTDOWN_SECONDS;
    this.time = 0; // race clock, runs once the lights go out
    this.lapTimes = [];
    this.bestLap = null;
    this.lastLap = null;
    this.lapStartTime = 0;
    this.message = null;
    this.messageUntil = 0;
    this.onCountStep = null; // (step) => void, step 3..1 then 0 for GO
    this.onLap = null; // (lap, time) => void
    this.onFinish = null; // (results) => void

    // Player first on the grid (slot 3), then the three AI rivals.
    const gridOrder = [
      { def: playerDef, isPlayer: true, number: 1 },
      { def: aiDefs[0], isPlayer: false, number: 7 },
      { def: aiDefs[1], isPlayer: false, number: 12 },
      { def: aiDefs[2], isPlayer: false, number: 23 },
      { def: playerDef, isPlayer: false, number: 4 },
      { def: aiDefs[0], isPlayer: false, number: 9 },
    ];
    // Slots: player starts 4th (slot index 3) so there is racing to do.
    const slotFor = [3, 0, 1, 2, 4, 5];
    gridOrder.forEach((entry, i) => {
      const car = makeCar(entry.def, { isPlayer: entry.isPlayer, number: entry.number });
      // The two back markers reuse car shapes with different colours.
      if (i === 4) {
        car.color = '#c96a1e';
        car.dark = '#6e3a08';
        car.accent = '#ffe1b0';
        car.name = 'Rusty';
      }
      if (i === 5) {
        car.color = '#3f7d7a';
        car.dark = '#1d4442';
        car.accent = '#c9f2ee';
        car.name = 'Slip';
      }
      placeOnGrid(car, track, slotFor[i]);
      this.cars.push(car);
      if (entry.isPlayer) this.player = car;
    });
    this.updatePositions();
  }

  get playerLap() {
    return this.player.lap;
  }

  get playerPosition() {
    return this.player.position || 1;
  }

  // Rank cars by total progress. Finished cars keep their finish order.
  updatePositions() {
    const sorted = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.trackDist - a.trackDist;
    });
    sorted.forEach((car, i) => {
      car.position = i + 1;
    });
    this.standings = sorted;
  }

  // Advance the countdown. Returns true on the frame the lights go out.
  tickCountdown(dt) {
    this.countdown -= dt;
    const step = Math.ceil(this.countdown);
    if (step !== this.lastCountStep && step >= 0) {
      this.lastCountStep = step;
      if (this.onCountStep) this.onCountStep(step);
    }
    if (this.countdown <= 0) {
      this.phase = 'racing';
      this.time = 0;
      this.lapStartTime = 0;
      if (this.onCountStep) this.onCountStep(0);
      return true;
    }
    return false;
  }

  // Called after the cars move each tick: lap crossing, finish, messages.
  tickRace(dt) {
    this.time += dt;
    for (const car of this.cars) {
      if (car.finished) continue;
      const lapsDone = Math.floor((car.trackDist - car.lapStartDist) / this.track.length);
      if (lapsDone >= 1) {
        car.lapStartDist += this.track.length;
        car.lap += 1;
        if (car.isPlayer) {
          const lapTime = this.time - this.lapStartTime;
          this.lapStartTime = this.time;
          this.lastLap = lapTime;
          this.lapTimes.push(lapTime);
          if (this.bestLap == null || lapTime < this.bestLap) this.bestLap = lapTime;
          if (this.onLap) this.onLap(car.lap, lapTime);
          if (car.lap === RACE_LAPS) {
            this.showMessage('FINAL LAP', 2.5);
          } else if (car.lap > RACE_LAPS) {
            this.finishCar(car);
          }
        } else if (car.lap > RACE_LAPS) {
          this.finishCar(car);
        }
      }
    }
    this.updatePositions();
    if (this.player.finished && this.phase === 'racing') {
      this.phase = 'finished';
      if (this.onFinish) this.onFinish(this.results());
    }
    if (this.message && this.time > this.messageUntil) this.message = null;
  }

  finishCar(car) {
    car.finished = true;
    car.finishTime = this.time;
    if (car.isPlayer) this.showMessage('FINISH!', 4);
  }

  showMessage(text, seconds) {
    this.message = text;
    this.messageUntil = this.time + seconds;
  }

  results() {
    const finished = this.cars.filter((c) => c.finished).sort((a, b) => a.finishTime - b.finishTime);
    const racing = this.cars.filter((c) => !c.finished).sort((a, b) => b.trackDist - a.trackDist);
    const order = [...finished, ...racing];
    return order.map((car, i) => ({
      place: i + 1,
      name: car.name,
      number: car.number,
      color: car.color,
      isPlayer: car.isPlayer,
      time: car.finished ? formatLapTime(car.finishTime) : `Lap ${Math.min(car.lap, RACE_LAPS)}/${RACE_LAPS}`,
      gap: i === 0 ? '' : car.finished ? `+${formatLapTime(car.finishTime - order[0].finishTime)}` : '',
    }));
  }
}
