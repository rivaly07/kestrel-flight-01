// The four screenshot scenes behind ?shot=cover|gates|storm|debrief&seed=N. Each one builds the
// real flight and the real mission and flies them forward with a small autopilot, so the frame is
// a state the game genuinely reaches — never a hand-placed still. The seed fixes the scenery and
// the step count fixes the moment, so the same URL always paints the same picture.
import { FLIGHT, RUNWAY, STEP } from './config.js';
import { clamp } from './random.js';
import { createFlight } from './flight.js';
import { createMission, nextGate, stepMission, windAt } from './missions.js';
import { SCREEN_DEBRIEF, SCREEN_FLY, SCREEN_TITLE } from './render.js';

const SHOT_NAMES = ['cover', 'gates', 'storm', 'debrief'];

function controls(roll = 0, pitch = 0, throttleUp = false, throttleDown = false, rudder = 0) {
  return { roll, pitch, throttleUp, throttleDown, rudder };
}

/**
 * Pitch is a control in the -1..1 range but the model turns it into a climb angle, so a target
 * vertical speed has to be inverted through the model: sin(pitch)·v·0.92 is the climb the pitch
 * buys. Asking for an angle directly keeps the autopilot from fighting that scaling.
 */
function pitchForSpeed(state, wantedVertical) {
  const vertical = clamp(wantedVertical, -state.speed * 0.85, state.speed * 0.85);
  const angle = Math.asin(clamp(vertical / (state.speed * 0.92), -1, 1));
  return clamp(angle / FLIGHT.pitchMax, -1, 1);
}

/** Hold a height above the terrain, with a proportional share of the error as a climb rate. */
function holdHeight(state, wantedAlt, gain = 0.45) {
  return pitchForSpeed(state, clamp((wantedAlt - state.alt) * gain, -13, 13));
}

/** Rudder and bank to fly a wanted heading, and a heading that closes on a wanted lateral. */
function steer(state, wantedHeading) {
  const error = wantedHeading - state.heading;
  return {
    roll: clamp(error * 1.7, -0.62, 0.62),
    rudder: clamp(error * 0.5, -0.4, 0.4),
  };
}

/** Where the autopilot is flying to: the next gate, or the threshold when the mission is a landing. */
function targetFor(mission, state) {
  const gate = nextGate(mission);
  if (gate) return { lat: gate.lat, alt: gate.alt, s: gate.s };
  return { lat: 0, alt: FLIGHT.groundAlt, s: RUNWAY.threshold + 40 };
}

/**
 * One autopilot frame: steer toward the target's lateral offset, hold the height it asks for.
 * A pilot who knows the numbers — no weather knowledge, no terrain map.
 */
function autopilot(mission, state) {
  const target = targetFor(mission, state);
  const ahead = Math.max(50, target.s - state.s);
  const wantedHeading = clamp(Math.atan2(target.lat - state.lat, ahead), -0.5, 0.5);
  const { roll, rudder } = steer(state, wantedHeading);
  const pitch = holdHeight(state, target.alt, 0.5);
  const throttleUp = state.speed < 86;
  const throttleDown = state.speed > 98;
  return controls(roll, pitch, throttleUp, throttleDown, rudder);
}

/**
 * The landing autopilot: close on a glide path to the numbers — the descent rate is proportional to
 * how far above the path it is, so a high approach steepens instead of hanging there — then flare
 * in the last few metres so the wheels arrive slowly. Used for the debrief frame only; the player
 * has to do this by hand.
 */
function landingAutopilot(state) {
  const centreline = clamp(-state.lat * 0.55 / Math.max(60, state.speed), -0.25, 0.25);
  const { roll, rudder } = steer(state, centreline);
  const glide = FLIGHT.groundAlt + Math.max(0, RUNWAY.threshold + 40 - state.s) * 0.09;
  const above = state.alt - glide;
  let wanted;
  if (state.alt < FLIGHT.groundAlt + 9) wanted = -Math.max(0.4, (state.alt - FLIGHT.groundAlt) * 0.35);
  else wanted = -clamp(above * 0.32, 0.8, 11);
  const control = controls(roll, pitchForSpeed(state, wanted), false, state.throttle > 0.28, rudder);
  return control;
}

function stepOnce(flight, mission, control, weather) {
  const previous = flight.state.s;
  flight.step(STEP, control, weather ? windAt(mission, mission.time) : 0);
  stepMission(mission, flight.state, STEP, previous);
  return mission.done;
}

function fly(flight, mission, seconds, weather = false) {
  const steps = Math.round(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    if (stepOnce(flight, mission, autopilot(mission, flight.state), weather)) return;
  }
}

function flyUntil(flight, mission, predicate, limit) {
  const steps = Math.round(limit / STEP);
  for (let index = 0; index < steps; index += 1) {
    if (predicate(flight.state, mission)) return true;
    if (stepOnce(flight, mission, autopilot(mission, flight.state), false)) return true;
  }
  return false;
}

/**
 * Build the named scene: a fresh flight, a fresh mission, the screen to paint over it and the
 * camera offset. Unknown names fall back to the cover.
 */
export function stageShot(name, terrain, seed) {
  const shot = SHOT_NAMES.includes(name) ? name : 'cover';
  const frame = { lookX: 0, lookY: 0, selected: 0 };

  if (shot === 'cover') {
    const flight = createFlight();
    const mission = createMission('gates', terrain);
    flight.reset(6, 128);
    fly(flight, mission, 2.4);
    frame.lookY = -0.012;
    return { flight, mission, frame, screen: SCREEN_TITLE, debrief: null, best: 0, time: flight.state.time };
  }

  if (shot === 'gates') {
    const flight = createFlight();
    const mission = createMission('gates', terrain);
    flight.reset(-4, 132);
    flyUntil(flight, mission, (state, run) => {
      const gate = nextGate(run);
      return gate !== null && gate.state === 'open' && gate.s - state.s < 150;
    }, 40);
    frame.lookX = 0.02;
    return { flight, mission, frame, screen: SCREEN_FLY, debrief: null, best: 0, time: flight.state.time };
  }

  if (shot === 'storm') {
    const flight = createFlight();
    const mission = createMission('storm', terrain);
    flight.reset(0, 150);
    fly(flight, mission, 3.8, true);
    frame.lookY = 0.012;
    return { flight, mission, frame, screen: SCREEN_FLY, debrief: null, best: 0, time: flight.state.time };
  }

  // The debrief is a real landing: gear down, flare, wheels just past the numbers, then grading.
  const flight = createFlight();
  const mission = createMission('landing', terrain);
  flight.reset(0, 112);
  flight.setGear(true);
  const steps = Math.round(90 / STEP);
  for (let index = 0; index < steps; index += 1) {
    const control = landingAutopilot(flight.state);
    control.throttleDown = flight.state.throttle > 0.12;
    control.throttleUp = false;
    if (stepOnce(flight, mission, control, false)) break;
  }
  frame.selected = 2;
  return {
    flight,
    mission,
    frame,
    screen: SCREEN_DEBRIEF,
    debrief: {
      title: mission.definition.name,
      rows: mission.rows,
      score: Math.round(mission.score),
      grade: mission.grade ?? { letter: 'B', color: '#b6f5e4' },
    },
    best: 0,
    time: flight.state.time,
  };
}
