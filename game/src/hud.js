// The glass cockpit: one lit strip along the bottom of the frame. Everything on it is read from
// the flight state and the mission — airspeed, altitude, the heading tape, throttle and fuel bars,
// the bank scale, gear lamps and the distance to the next gate. Nothing here mutates the state.
import { FIELD, FONT, PALETTE } from './config.js';
import { airspeedKts, altitudeFt, headingDegrees } from './flight.js';
import { clamp } from './random.js';
import { nextGate, windAt } from './missions.js';

const STRIP = { x: 12, y: 378, w: 1256, h: 92 };
const LABEL = 9;

function rounded(context, x, y, width, height, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.lineTo(x + width - radius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + radius);
  context.lineTo(x + width, y + height - radius);
  context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  context.lineTo(x + radius, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - radius);
  context.lineTo(x, y + radius);
  context.quadraticCurveTo(x, y, x + radius, y);
  context.closePath();
}

function label(context, value, x, y, align = 'left') {
  context.font = `${LABEL}px ${FONT}`;
  context.fillStyle = PALETTE.hudDim;
  context.textAlign = align;
  context.fillText(value, x, y);
}

function digits(context, value, x, y, size, color = PALETTE.hud, align = 'left') {
  context.font = `${size}px ${FONT}`;
  context.fillStyle = color;
  context.shadowColor = color;
  context.shadowBlur = size * 0.35;
  context.textAlign = align;
  context.fillText(value, x, y);
  context.shadowBlur = 0;
}

function lamp(context, x, y, on, color) {
  context.beginPath();
  context.arc(x, y, 3.2, 0, Math.PI * 2);
  context.fillStyle = on ? color : 'rgba(120, 150, 150, 0.25)';
  if (on) {
    context.shadowColor = color;
    context.shadowBlur = 9;
  }
  context.fill();
  context.shadowBlur = 0;
}

/** A horizontal bar with a lit fill, a scale of ticks and a value at its right. */
function bar(context, x, y, width, value, color, caption, readout, alpha = 1) {
  context.save();
  // A dimmed bar is how a warning blinks without moving anything: same geometry, less light.
  context.globalAlpha = alpha;
  label(context, caption, x, y - 4);
  context.fillStyle = 'rgba(150, 220, 215, 0.13)';
  context.fillRect(x, y, width, 9);
  context.fillStyle = color;
  context.shadowColor = color;
  context.shadowBlur = 7;
  context.fillRect(x, y, width * clamp(value, 0, 1), 9);
  context.shadowBlur = 0;
  context.strokeStyle = 'rgba(163, 232, 224, 0.35)';
  context.lineWidth = 1;
  for (let tick = 0; tick <= 4; tick += 1) {
    const tx = x + Math.round((width * tick) / 4) + 0.5;
    context.beginPath();
    context.moveTo(tx, y);
    context.lineTo(tx, y + 9);
    context.stroke();
  }
  context.font = `${10}px ${FONT}`;
  context.fillStyle = PALETTE.hud;
  context.textAlign = 'left';
  context.fillText(readout, x + width + 8, y + 9);
  context.restore();
}

export function drawHud(context, state, mission, time) {
  context.save();
  context.textBaseline = 'alphabetic';

  // The strip itself: dark glass, a bright rim, one reflection line along the top edge.
  rounded(context, STRIP.x, STRIP.y, STRIP.w, STRIP.h, 10);
  const glass = context.createLinearGradient(0, STRIP.y, 0, STRIP.y + STRIP.h);
  glass.addColorStop(0, 'rgba(26, 66, 74, 0.93)');
  glass.addColorStop(0.42, 'rgba(9, 30, 38, 0.95)');
  glass.addColorStop(1, 'rgba(5, 18, 24, 0.97)');
  context.fillStyle = glass;
  context.fill();
  context.strokeStyle = 'rgba(120, 210, 205, 0.32)';
  context.lineWidth = 1.5;
  context.stroke();
  context.beginPath();
  context.moveTo(STRIP.x + 16, STRIP.y + 1.5);
  context.lineTo(STRIP.x + STRIP.w - 16, STRIP.y + 1.5);
  context.strokeStyle = 'rgba(220, 255, 250, 0.22)';
  context.lineWidth = 1;
  context.stroke();

  // Airspeed, left-most: the number a pilot flies by.
  label(context, 'IAS', 30, 398);
  digits(context, String(airspeedKts(state)), 30, 434, 32);
  context.font = `${11}px ${FONT}`;
  context.fillStyle = PALETTE.hudDim;
  context.fillText('KT', 96, 434);

  // Altitude beside it, thousands and hundreds stacked like a real altimeter readout.
  label(context, 'ALT', 168, 398);
  digits(context, String(altitudeFt(state)).padStart(4, '0'), 168, 434, 30);
  context.font = `${11}px ${FONT}`;
  context.fillStyle = PALETTE.hudDim;
  context.fillText('FT', 240, 434);
  context.fillRect(158, 388, 1, 66);
  context.fillStyle = 'rgba(150, 220, 215, 0.18)';

  // Compass tape: ±55 degrees of heading, a caret at the nose, labels every 30 degrees.
  const heading = headingDegrees(state);
  const tape = { x: 288, y: 388, w: 300, h: 26 };
  context.save();
  context.beginPath();
  context.rect(tape.x, tape.y, tape.w, tape.h);
  context.clip();
  context.font = `${12}px ${FONT}`;
  context.textAlign = 'center';
  for (let step = -70; step <= 70; step += 5) {
    const deg = Math.round(heading) + step;
    const x = tape.x + tape.w / 2 + step * 2.7;
    const major = ((deg % 30) + 30) % 30 === 0;
    context.strokeStyle = major ? PALETTE.hud : PALETTE.hudDim;
    context.lineWidth = major ? 1.5 : 1;
    context.beginPath();
    context.moveTo(x + 0.5, tape.y + tape.h);
    context.lineTo(x + 0.5, tape.y + tape.h - (major ? 11 : 6));
    context.stroke();
    if (major) {
      const normalised = ((deg % 360) + 360) % 360;
      const shown = Number.isFinite(normalised) ? Math.round(normalised / 10).toString().padStart(2, '0') : '00';
      context.fillStyle = PALETTE.hud;
      context.fillText(shown, x, tape.y + 11);
    }
  }
  context.restore();
  context.beginPath();
  context.moveTo(tape.x + tape.w / 2, tape.y + 2);
  context.lineTo(tape.x + tape.w / 2 - 6, tape.y - 7);
  context.lineTo(tape.x + tape.w / 2 + 6, tape.y - 7);
  context.closePath();
  context.fillStyle = PALETTE.cyan;
  context.fill();
  label(context, 'HDG', tape.x + tape.w + 12, 398);
  digits(context, `${Math.round(((heading % 360) + 360) % 360).toString().padStart(3, '0')}`, tape.x + tape.w + 12, 418, 15);

  // Bank scale under the tape: ticks either side of level, a pointer that leans with the wings.
  const bankX = 288;
  const bankY = 452;
  const bankDeg = (state.roll * 180) / Math.PI;
  label(context, 'BANK', bankX, 424);
  for (let tick = -45; tick <= 45; tick += 15) {
    const x = bankX + 46 + (tick / 45) * 62;
    const major = tick === 0;
    context.strokeStyle = major ? PALETTE.hud : PALETTE.hudDim;
    context.lineWidth = major ? 1.6 : 1;
    context.beginPath();
    context.moveTo(x, bankY - (major ? 9 : 6));
    context.lineTo(x, bankY);
    context.stroke();
  }
  context.beginPath();
  context.arc(bankX + 46 + (clamp(bankDeg, -60, 60) / 45) * 62, bankY + 1, 3, 0, Math.PI * 2);
  context.fillStyle = bankDeg > 45 || bankDeg < -45 ? PALETTE.amber : PALETTE.cyan;
  context.shadowColor = context.fillStyle;
  context.shadowBlur = 8;
  context.fill();
  context.shadowBlur = 0;

  // Turn-and-slip beside the bank scale: the needle shows the rate the wings are actually turning
  // (tan of bank over airspeed, so a slow aeroplane turns harder on the same angle), and the ball
  // rides off-centre while the crosswind pushes the tail out of line.
  const turnX = 424;
  const turnY = 442;
  const turnRate = (Math.tan(clamp(state.roll, -1.2, 1.2)) * 9.81) / Math.max(20, state.speed);
  const needle = clamp(turnRate * 5.5, -1, 1);
  label(context, 'TURN', turnX, 424);
  context.strokeStyle = PALETTE.hudDim;
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(turnX, turnY);
  context.lineTo(turnX + 132, turnY);
  context.stroke();
  for (let mark = -1; mark <= 1; mark += 1) {
    const x = turnX + 66 + mark * 60;
    context.strokeStyle = mark === 0 ? PALETTE.hud : PALETTE.hudDim;
    context.beginPath();
    context.moveTo(x, turnY - (mark === 0 ? 7 : 5));
    context.lineTo(x, turnY);
    context.stroke();
  }
  const nx = turnX + 66 + needle * 60;
  context.beginPath();
  context.moveTo(nx, turnY - 1);
  context.lineTo(nx - 4, turnY - 11);
  context.lineTo(nx + 4, turnY - 11);
  context.closePath();
  context.fillStyle = Math.abs(needle) > 0.8 ? PALETTE.amber : PALETTE.cyan;
  context.fill();

  // The slip ball: a short curved tube with the ball offset by the crosswind and the bank.
  const slip = clamp((windAt(mission, time) + Math.sin(state.roll) * 5) / 5, -1, 1);
  const slipY = turnY + 14;
  const ballX = turnX + 66 + slip * 44;
  context.strokeStyle = 'rgba(150, 220, 215, 0.32)';
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(turnX + 18, slipY - 4);
  context.quadraticCurveTo(turnX + 66, slipY + 5, turnX + 114, slipY - 4);
  context.stroke();
  context.beginPath();
  context.arc(ballX, slipY, 3.4, 0, Math.PI * 2);
  context.fillStyle = Math.abs(slip) > 0.66 ? PALETTE.amber : PALETTE.hud;
  context.fill();

  // Throttle and fuel bars. Fuel goes amber under a quarter full and blinks past the amber line,
  // which is the one warning the pilot has to act on before the wheels are down.
  bar(context, 620, 414, 110, state.throttle, PALETTE.cyan, 'THR', `${Math.round(state.throttle * 100)}%`);
  const fuelLow = state.fuel < 25;
  const fuelCritical = state.fuel < 12;
  bar(
    context,
    620,
    448,
    110,
    state.fuel / 100,
    fuelLow ? PALETTE.amber : PALETTE.hud,
    fuelCritical ? 'FUEL LOW' : 'FUEL',
    `${Math.round(state.fuel)}%`,
    fuelCritical ? 0.55 + 0.45 * Math.abs(Math.sin(time * 5)) : 1
  );

  // Lamps: gear in transit or locked, and the load the wings are carrying.
  const gearText = state.gear > 0.9 ? 'DN' : state.gear > 0.1 ? '···' : 'UP';
  label(context, 'GEAR', 776, 398);
  lamp(context, 786, 412, state.gear > 0.9, PALETTE.cyan);
  digits(context, gearText, 796, 416, 14, state.gear > 0.9 ? PALETTE.cyan : PALETTE.hudDim);
  label(context, 'G', 776, 438);
  digits(context, state.gLoad.toFixed(1), 796, 458, 14);
  label(context, 'FUEL', 776, 470, 'left');

  // Next gate, and what the flight is called.
  const gate = nextGate(mission);
  label(context, 'NEXT GATE', 1136, 398);
  if (gate) {
    const metres = Math.max(0, gate.s - state.s);
    const shown = metres > 950 ? `${(metres / 1000).toFixed(2)} KM` : `${Math.round(metres)} M`;
    digits(context, shown, 1136, 428, 22);
    digits(context, `${gate.index + 1} / ${mission.gates.length}`, 1136, 448, 13, PALETTE.hudDim);
  } else {
    digits(context, mission.landing ? 'THRESHOLD' : 'CLEAR', 1136, 428, 20);
    digits(context, mission.landing ? `${Math.max(0, Math.round(300 - state.s))} M` : 'ALL GATES', 1136, 448, 13, PALETTE.hudDim);
  }

  context.fillStyle = 'rgba(150, 220, 215, 0.16)';
  context.fillRect(1100, 388, 1, 66);
  label(context, `M${mission.definition.tag}`, 1230, 398, 'right');
  context.font = `${13}px ${FONT}`;
  context.fillStyle = PALETTE.text;
  context.textAlign = 'right';
  context.fillText(mission.definition.name, 1230, 418);
  context.font = `${10}px ${FONT}`;
  context.fillStyle = PALETTE.hudDim;
  context.fillText(state.gear > 0.9 ? 'GEAR DOWN · FLAPS 30' : 'CLEAN · FLAPS UP', 1230, 432);
  context.fillText(`T+${Math.floor(time)}s`, 1230, 448);

  // A message banner (gate judged, go around) rides just above the glass.
  if (mission.messageTimer > 0 && mission.message) {
    const alpha = clamp(mission.messageTimer / 0.6, 0, 1);
    context.globalAlpha = alpha;
    context.font = `${16}px ${FONT}`;
    context.textAlign = 'center';
    context.fillStyle = 'rgba(4, 18, 24, 0.72)';
    const width = context.measureText(mission.message).width + 34;
    context.fillRect(FIELD.width / 2 - width / 2, STRIP.y - 34, width, 26);
    context.fillStyle = PALETTE.cyan;
    context.fillText(mission.message, FIELD.width / 2, STRIP.y - 16);
    context.globalAlpha = 1;
  }

  context.restore();
}
