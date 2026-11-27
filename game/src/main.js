// Boot and the one loop. Input is read every frame, the flight advances in fixed 1/60 s steps, and
// the renderer paints whatever that state is. Three screens: the title with mission select, the
// flight itself, and the debrief.
//
// ?seed=N fixes the scenery. ?shot=cover|gates|storm|debrief (with &seed=N) stages that frame
// instead of running the loop, paints it twice and raises window.__shotReady for the capture.
import { STEP, STORE_KEY } from './config.js';
import { createTerrain } from './terrain.js';
import { createFlight } from './flight.js';
import { createInput } from './input.js';
import { MISSIONS, createMission, debriefOf, stepMission, windAt } from './missions.js';
import { createRenderer, SCREEN_DEBRIEF, SCREEN_FLY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const terrain = createTerrain(seed);
const renderer = createRenderer(canvas, terrain);
renderer.setMissionOptions(MISSIONS);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(STORE_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(STORE_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const staged = stageShot(name, terrain, seed);
  let painted = 0;
  function paint() {
    renderer.draw(staged.flight.state, staged.mission, staged.screen, staged.frame, staged.time, staged.debrief, staged.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const flight = createFlight();
  const input = createInput(canvas);
  const frame = { lookX: 0, lookY: 0, selected: 0 };
  let mission = createMission('gates', terrain);
  let missionIndex = 0;
  let debrief = null;
  let screen = SCREEN_TITLE;
  let best = readBest();
  let clock = 0;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startMission(index) {
    missionIndex = index;
    mission = createMission(MISSIONS[index].id, terrain);
    const startLat = index === 1 ? 0 : index === 2 ? 0 : -4;
    const startAlt = index === 2 ? 112 : index === 1 ? 150 : 132;
    flight.reset(startLat, startAlt);
    flight.setGear(false);
    debrief = null;
    screen = SCREEN_FLY;
    accumulator = 0;
    announce(`${MISSIONS[index].name}. ${MISSIONS[index].brief}`);
  }

  function finishRun() {
    debrief = debriefOf(mission);
    screen = SCREEN_DEBRIEF;
    if (debrief.score > best) {
      best = debrief.score;
      saveBest(best);
    }
    announce(`Debrief: ${debrief.title}, grade ${debrief.grade.letter}, score ${debrief.score}.`);
  }

  /** The title screen flies itself: a slow, gentle demo pass so the coast is never a still image. */
  function demoStep() {
    const demo = {
      throttleUp: flight.state.throttle < 0.55,
      throttleDown: flight.state.throttle > 0.6,
      roll: Math.sin(clock * 0.22) * 0.16,
      pitch: Math.sin(clock * 0.31) * 0.05,
      rudder: 0,
    };
    flight.step(STEP, demo, 0);
    if (flight.state.alt < 70) flight.state.pitch = 0.08;
  }

  function handleActions(actions) {
    if (screen === SCREEN_TITLE) {
      if (input.hover >= 0) frame.selected = input.hover;
      if (actions.picked >= 0) startMission(actions.picked);
      else if (actions.confirm) startMission(frame.selected);
      return;
    }
    if (screen === SCREEN_FLY) {
      if (actions.gear) flight.setGear(flight.state.gearTarget < 0.5);
      if (actions.back) {
        screen = SCREEN_TITLE;
        mission = createMission('gates', terrain);
        announce('Mission select.');
      }
      return;
    }
    if (actions.confirm) startMission(missionIndex);
    else if (actions.back) {
      screen = SCREEN_TITLE;
      mission = createMission('gates', terrain);
      announce('Mission select.');
    }
  }

  function stepFlight() {
    const previous = flight.state.s;
    flight.step(STEP, input.controls(), windAt(mission, mission.time));
    const event = stepMission(mission, flight.state, STEP, previous);
    if (event === 'touchdown' || event === 'done') finishRun();
  }

  function frameLoop(now) {
    requestAnimationFrame(frameLoop);
    const delta = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    clock += delta;
    input.update(delta);
    handleActions(input.take());

    frame.lookX = input.look.x * 0.055;
    frame.lookY = input.look.y * 0.02;

    if (screen === SCREEN_TITLE) {
      accumulator += delta;
      while (accumulator >= STEP) {
        demoStep();
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_FLY) {
      accumulator += delta;
      let steps = 0;
      while (accumulator >= STEP && screen === SCREEN_FLY && steps < 8) {
        stepFlight();
        accumulator -= STEP;
        steps += 1;
      }
    } else {
      accumulator = 0;
    }

    renderer.draw(flight.state, mission, screen, frame, clock, debrief, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) accumulator = 0;
  });

  announce('KESTREL: Runway Nine. Choose a mission with the mouse or 1, 2, 3, then press Enter.');
  requestAnimationFrame(frameLoop);
}

if (shotName) runShot(shotName);
else runGame();
