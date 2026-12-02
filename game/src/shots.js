// Shot mode for Ember Circuit: URL parameters stage a deterministic scene
// so the entry's screenshots are real renders of the game's own code.
//   ?shot=title            the menu, Ember Loop + Foxfire GT selected
//   ?shot=race&track=ember&seconds=16   mid-race on Ember Loop
//   ?shot=race&track=harbor&seconds=20  mid-race on Harbor Sprint
//   ?shot=finish           the results screen after a full race
// In shot mode the AI drives every car (including the player's) and the
// simulation is fast-forwarded in fixed 1/60 s steps, then frozen on one
// rendered frame. Nothing here changes how the game plays normally.

const STEP = 1 / 60;

function fastForward(game, step, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    step(STEP);
    if (game.race && game.race.phase === 'finished') break;
  }
}

export function setupShot(game, params, startRace, step) {
  const shot = params.get('shot');
  if (!shot) return;
  game.autoDrive = true;
  if (shot === 'title') {
    game.menuTrackIndex = 0;
    game.menuCarIndex = 0;
    game.frozen = true;
    return;
  }
  if (shot === 'race') {
    const trackIndex = params.get('track') === 'harbor' ? 1 : 0;
    const carIndex = trackIndex === 1 ? 1 : 0;
    const seconds = Number(params.get('seconds') || 16);
    startRace(trackIndex, carIndex);
    fastForward(game, step, seconds);
    game.frozen = true;
    return;
  }
  if (shot === 'finish') {
    startRace(0, 0);
    // A full 3-lap race at AI pace; the loop stops as soon as the player
    // finishes, and the results screen is what gets rendered.
    fastForward(game, step, 600);
    game.frozen = true;
    return;
  }
  if (shot === 'menu-harbor') {
    game.menuTrackIndex = 1;
    game.menuCarIndex = 1;
    game.frozen = true;
  }
}
