// The three flights are data plus a little bookkeeping. A mission owns its gates (world positions
// in metres: lateral, altitude, along-track), its weather, its wind and its ending — gates passed,
// or a touchdown graded on sink, centreline and speed. Nothing here draws anything.
import { FLIGHT, RUNWAY, WIND } from './config.js';
import { clamp } from './random.js';

export const MISSIONS = [
  {
    id: 'gates',
    name: 'CANYON GATES',
    tag: '01',
    subtitle: 'Six rings above the ridge',
    brief: 'Hold the ridge line, roll through six target rings, keep the prop turning.',
    weather: 'Clear · 12 kt surface',
  },
  {
    id: 'storm',
    name: 'STORM APPROACH',
    tag: '02',
    subtitle: 'Crosswind, low cloud, runway ahead',
    brief: 'Rain and a shifting crosswind. Thread three approach gates and hold the centreline.',
    weather: 'Storm · crosswind 18 kt',
  },
  {
    id: 'landing',
    name: 'RUNWAY NINE',
    tag: '03',
    subtitle: 'Gear down, flare, touchdown',
    brief: 'Gear down before the threshold, cut the power, flare, and put it on the numbers.',
    weather: 'Clear · runway 09 in use',
  },
];

const GATE_PLAN = [
  { s: 380, lat: -18, alt: 128 },
  { s: 700, lat: 26, alt: 118 },
  { s: 1010, lat: -44, alt: 134 },
  { s: 1330, lat: 8, alt: 112 },
  { s: 1650, lat: 34, alt: 126 },
  { s: 1950, lat: -10, alt: 108 },
];

const STORM_PLAN = [
  { s: 360, lat: 0, alt: 92 },
  { s: 700, lat: 0, alt: 76 },
  { s: 1040, lat: 0, alt: 58 },
];

/** A grade letter and its colour for a 0..100 score. */
export function gradeFor(score) {
  if (score >= 90) return { letter: 'A', color: '#7ef0b8' };
  if (score >= 75) return { letter: 'B', color: '#b6f5e4' };
  if (score >= 60) return { letter: 'C', color: '#f5b64a' };
  if (score >= 40) return { letter: 'D', color: '#f2895a' };
  return { letter: 'E', color: '#f2645a' };
}

export function createMission(id, terrain) {
  const definition = MISSIONS.find((mission) => mission.id === id) ?? MISSIONS[0];
  const mission = {
    id: definition.id,
    definition,
    time: 0,
    score: 0,
    gates: [],
    passed: 0,
    missed: 0,
    message: '',
    messageTimer: 0,
    done: false,
    touchdown: null,
    sinkTrack: [],
    grade: null,
    rows: [],
    rain: definition.id === 'storm' ? 1 : 0,
    cloud: definition.id === 'storm' ? 1 : definition.id === 'landing' ? 0.35 : 0.22,
    landing: definition.id === 'landing',
    base: terrain,
  };

  if (definition.id === 'storm') {
    mission.gates = STORM_PLAN.map((gate, index) => ({ ...gate, radius: 30, index, state: 'open' }));
  } else if (definition.id === 'gates') {
    mission.gates = GATE_PLAN.map((gate, index) => ({ ...gate, radius: FLIGHT.gateRadius, index, state: 'open' }));
  }

  return mission;
}

/** The gate the pilot is flying for: the first one still open, or null when the run is over them. */
export function nextGate(mission) {
  for (let index = 0; index < mission.gates.length; index += 1) {
    if (mission.gates[index].state === 'open') return mission.gates[index];
  }
  return null;
}

/** The sideways wind this mission is pushing with, in metres a second, at `time`. */
export function windAt(mission, time) {
  if (mission.id !== 'storm') return 0;
  return WIND.push * Math.sin(time * 0.62) + WIND.gust * Math.sin(time * 2.1 + 1.3);
}

function crossGate(gate, state) {
  const lateral = state.lat - gate.lat;
  const vertical = state.alt - gate.alt;
  return Math.sqrt(lateral * lateral + vertical * vertical);
}

/**
 * Advance the mission's own clock: gates are judged on the step that crosses their plane, the
 * landing is judged the step the wheels touch. Returns an event name or null.
 */
export function stepMission(mission, state, dt, previousS) {
  mission.time += dt;
  if (mission.messageTimer > 0) mission.messageTimer = Math.max(0, mission.messageTimer - dt);
  if (mission.done) return null;

  for (let index = 0; index < mission.gates.length; index += 1) {
    const gate = mission.gates[index];
    if (gate.state !== 'open') continue;
    if (previousS < gate.s && state.s >= gate.s) {
      const miss = crossGate(gate, state);
      if (miss <= gate.radius) {
        gate.state = 'hit';
        gate.miss = miss;
        mission.passed += 1;
        mission.score += Math.round(70 + (1 - miss / gate.radius) * 30);
        mission.message = `GATE ${index + 1} CLEAN  ·  ${miss.toFixed(1)} m`;
      } else {
        gate.state = 'miss';
        gate.miss = miss;
        mission.missed += 1;
        mission.score = Math.max(0, mission.score - 15);
        mission.message = `GATE ${index + 1} MISSED  ·  ${miss.toFixed(0)} m off`;
      }
      mission.messageTimer = 2.2;
    } else if (gate.state === 'open' && state.s > gate.s + 60) {
      gate.state = 'miss';
      mission.missed += 1;
      mission.message = `GATE ${index + 1} LOST`;
      mission.messageTimer = 2.2;
    }
  }

  if (mission.landing && !mission.done) {
    // Watch the last three seconds of the approach. A flare is a descent the pilot arrested just
    // before the wheels touched, so the touchdown sink has to be gentler than the recent minimum.
    mission.sinkTrack.push(state.vertical);
    if (mission.sinkTrack.length > 180) mission.sinkTrack.shift();
    const overRunway = state.s > RUNWAY.threshold - 80 && state.s < RUNWAY.end;
    if (state.onGround && overRunway) {
      const sink = state.touchdown ? state.touchdown.sink : 1.2;
      const centre = Math.abs(state.lat);
      const speedKts = state.speed * 1.94384;
      const gearOk = state.gear > 0.85;
      const history = mission.sinkTrack.slice(0, -1);
      const steepest = history.length > 20 ? Math.min(...history) : -sink;
      const arrest = Math.max(0, -sink - steepest);
      const flareGrade = arrest > 2.5 ? 12 : arrest > 0.8 ? 6 : 0;
      const sinkGrade = sink < 1.4 ? 34 : sink < 2.6 ? 26 : sink < 4.2 ? 15 : 5;
      const centreGrade = centre < 2.5 ? 26 : centre < 6 ? 19 : centre < 12 ? 10 : 3;
      const speedGrade = speedKts > 88 && speedKts < 132 ? 18 : speedKts > 74 && speedKts < 146 ? 11 : 4;
      const gearPenalty = gearOk ? 0 : 40;
      mission.score = clamp(sinkGrade + centreGrade + speedGrade + flareGrade + 10 - gearPenalty, 0, 100);
      mission.touchdown = { sink, centre, speedKts, gearOk, overRunway, arrest };
      mission.done = true;
      mission.grade = gradeFor(mission.score);
      mission.rows = [
        { label: 'SINK RATE', value: `${sink.toFixed(1)} m/s`, grade: sink < 2.6 ? 'A' : sink < 4.2 ? 'B' : 'D' },
        { label: 'CENTRELINE', value: `${centre.toFixed(1)} m off`, grade: centre < 6 ? 'A' : centre < 12 ? 'B' : 'C' },
        { label: 'SPEED', value: `${Math.round(speedKts)} kt`, grade: speedGrade >= 18 ? 'A' : speedGrade >= 11 ? 'B' : 'C' },
        { label: 'FLARE', value: arrest > 0.8 ? `${arrest.toFixed(1)} m/s eased` : 'none', grade: flareGrade >= 12 ? 'A' : flareGrade >= 6 ? 'B' : 'C' },
        { label: 'GEAR', value: gearOk ? 'DOWN · LOCKED' : 'NOT DOWN', grade: gearOk ? 'A' : 'F' },
      ];
      return 'touchdown';
    }
    if (state.s > RUNWAY.end + 80) {
      mission.score = Math.max(0, mission.score - 20);
      mission.done = true;
      mission.grade = gradeFor(mission.score);
      mission.message = 'GO AROUND — RUNWAY BEHIND';
      mission.rows = [{ label: 'TOUCHDOWN', value: 'none in the zone', grade: 'F' }];
      return 'done';
    }
    return null;
  }

  if (mission.gates.length > 0 && nextGate(mission) === null) {
    const perfect = mission.gates.length * 100;
    mission.score = clamp(Math.round((mission.score / perfect) * 100), 0, 100);
    mission.done = true;
    mission.grade = gradeFor(mission.score);
    mission.rows = [
      { label: 'GATES CLEAN', value: `${mission.passed} / ${mission.gates.length}`, grade: mission.passed === mission.gates.length ? 'A' : mission.passed >= mission.gates.length - 1 ? 'B' : 'C' },
      { label: 'OFF LINE', value: `${(mission.gates.length - mission.passed) * 1}`, grade: mission.missed === 0 ? 'A' : mission.missed === 1 ? 'B' : 'C' },
      { label: 'TIME', value: `${mission.time.toFixed(1)} s`, grade: mission.time < 45 ? 'A' : mission.time < 70 ? 'B' : 'C' },
      { label: 'FUEL LEFT', value: `${Math.round(state.fuel)} %`, grade: state.fuel > 40 ? 'A' : state.fuel > 20 ? 'B' : 'C' },
    ];
    return 'done';
  }
  return null;
}

/** What the debrief prints for a finished run. */
export function debriefOf(mission) {
  return {
    title: mission.definition.name,
    rows: mission.rows,
    score: Math.round(mission.score),
    grade: mission.grade ?? gradeFor(mission.score),
    touchdown: mission.touchdown,
  };
}
