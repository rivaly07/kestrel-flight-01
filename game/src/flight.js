// The aircraft: one small state object and the fixed-step physics that moves it. It is an arcade
// model — bank turns, pitch climbs, throttle sets speed, fuel burns — but every unit is honest
// (metres, metres a second, radians), so the numbers on the glass mean something.
import { FLIGHT } from './config.js';
import { clamp } from './random.js';

export function createFlight() {
  const state = {
    s: 0,
    lat: 0,
    alt: FLIGHT.startAlt,
    speed: 74,
    throttle: 0.62,
    roll: 0,
    pitch: 0,
    heading: 0,
    rudder: 0,
    vertical: 0,
    fuel: 100,
    gear: 0,
    gearTarget: 0,
    time: 0,
    gLoad: 1,
    windPush: 0,
    onGround: false,
    touchdown: null,
  };

  function reset(lat = 0, alt = FLIGHT.startAlt) {
    state.s = 0;
    state.lat = lat;
    state.alt = alt;
    state.speed = 74;
    state.throttle = 0.62;
    state.roll = 0;
    state.pitch = 0;
    state.heading = 0;
    state.rudder = 0;
    state.vertical = 0;
    state.fuel = 100;
    state.gear = 0;
    state.gearTarget = 0;
    state.time = 0;
    state.gLoad = 1;
    state.windPush = 0;
    state.onGround = false;
    state.touchdown = null;
  }

  function setGear(down) {
    state.gearTarget = down ? 1 : 0;
  }

  /**
   * One step. `controls` is the keyboard image for this frame; `wind` is the sideways push in
   * metres a second the mission asks for (storm crosswind, zero elsewhere).
   */
  function step(dt, controls, wind) {
    const throttleRate = 0.62;
    if (controls.throttleUp) state.throttle += throttleRate * dt;
    if (controls.throttleDown) state.throttle -= throttleRate * dt;
    state.throttle = clamp(state.throttle, 0, 1);

    const wantedRoll = controls.roll * FLIGHT.rollMax;
    state.roll += (wantedRoll - state.roll) * FLIGHT.rollRate * dt;

    state.rudder += (controls.rudder - state.rudder) * 3.2 * dt;
    state.heading += state.roll * FLIGHT.turnGain * dt + state.rudder * 0.42 * dt;

    const wantedPitch = controls.pitch * FLIGHT.pitchMax;
    state.pitch += (wantedPitch - state.pitch) * FLIGHT.pitchRate * dt;

    // Climb from pitch, sink from bank (a wing loaded with bank loses lift), a little from throttle.
    state.vertical = Math.sin(state.pitch) * state.speed * 0.92
      - Math.abs(Math.sin(state.roll)) * FLIGHT.sinkPerBank
      + (state.throttle - 0.55) * 2.4;

    const wantedSpeed = FLIGHT.speedIdle + state.throttle * (FLIGHT.speedFull - FLIGHT.speedIdle);
    state.speed += (wantedSpeed - state.speed) * FLIGHT.speedResponse * dt;
    state.speed -= Math.sin(state.pitch) * 9 * dt;
    state.speed = clamp(state.speed, 30, 165);

    state.s += Math.cos(state.heading) * state.speed * dt;
    state.lat += Math.sin(state.heading) * state.speed * dt + (wind ?? 0) * dt;
    state.alt += state.vertical * dt;
    if (state.alt < FLIGHT.groundAlt) {
      // Wheels into the surface: record the sink once, then roll.
      if (!state.onGround && state.vertical < -0.2) state.touchdown = { sink: -state.vertical, alt: state.alt };
      state.alt = FLIGHT.groundAlt;
      state.onGround = true;
      state.vertical = 0;
      state.pitch *= 0.5;
    } else if (state.onGround && state.vertical <= 0.3) {
      // Still on the ground but not climbing yet: hold the surface instead of flickering in and out
      // of it, which an exact altitude comparison would otherwise do every frame.
      state.alt = FLIGHT.groundAlt;
      state.vertical = 0;
    } else {
      state.onGround = false;
    }

    state.fuel = clamp(state.fuel - state.throttle * FLIGHT.fuelBurn * dt, 0, 100);
    state.gear += (state.gearTarget - state.gear) * 1.6 * dt;
    state.time += dt;
    state.windPush = wind ?? 0;
    state.gLoad = 1 + Math.abs(Math.sin(state.roll)) * 1.7 + state.throttle * 0.25;
  }

  return { state, reset, step, setGear };
}

/** Instruments read knots and feet; the model keeps metres a second and metres. */
export function airspeedKts(state) {
  return Math.round(state.speed * 1.94384);
}

export function altitudeFt(state) {
  return Math.round(state.alt * 3.28084);
}

export function headingDegrees(state) {
  return (state.heading * 180) / Math.PI;
}
