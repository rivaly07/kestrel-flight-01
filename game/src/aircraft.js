// The aircraft as the chase camera sees it: from behind, so the frame holds tail fin, both wings,
// the propeller disc at the nose and the nav lights. All local coordinates, origin at the fuselage
// centre, nose up-screen. The bank angle rolls the whole sprite and slides it across the frame, so
// a hard turn reads instantly.
import { PALETTE } from './config.js';
import { clamp } from './random.js';

const BODY = '#dfe6ea';
const BODY_DARK = '#a9b7c0';
const ACCENT = '#e0574a';

function poly(context, points, fill, stroke, lineWidth) {
  context.beginPath();
  context.moveTo(points[0][0], points[0][1]);
  for (let index = 1; index < points.length; index += 1) context.lineTo(points[index][0], points[index][1]);
  context.closePath();
  context.fillStyle = fill;
  context.fill();
  if (stroke) {
    context.strokeStyle = stroke;
    context.lineWidth = lineWidth ?? 1;
    context.stroke();
  }
}

export function drawAircraft(context, state, time, center, scale = 1) {
  const roll = clamp(state.roll, -1.1, 1.1);
  const x = center.x + roll * 12;
  const y = center.y + Math.sin(state.pitch) * 26 + Math.sin(time * 0.9) * 1.6;

  context.save();
  context.translate(x, y);
  context.rotate(roll * 0.82);
  context.scale(scale, scale);
  context.lineJoin = 'round';

  // Far wing tip shadow first, so the wings read as one solid aerofoil pair.
  poly(context, [[6, -6], [104, 26], [104, 42], [6, 12]], BODY_DARK);
  poly(context, [[-6, -6], [-104, 26], [-104, 42], [-6, 12]], '#eef3f6');

  // Horizontal tail.
  poly(context, [[4, 44], [42, 58], [42, 66], [4, 58]], BODY_DARK);
  poly(context, [[-4, 44], [-42, 58], [-42, 66], [-4, 58]], '#eef3f6');

  // Fuselage: a tapered spine from the nose ring to the tail cone.
  poly(context, [[0, -56], [9, -34], [11, 6], [8, 44], [0, 62], [-8, 44], [-11, 6], [-9, -34]], BODY, 'rgba(30,52,62,0.45)', 1);

  // Fin, with the squadron stripe.
  poly(context, [[0, 10], [0, 64], [9, 62], [10, 16]], ACCENT);
  poly(context, [[0, 40], [0, 64], [9, 62], [9, 42]], BODY);

  // Canopy: behind the wings we only see its back, a dark glass lozenge.
  context.fillStyle = 'rgba(24, 60, 74, 0.9)';
  context.beginPath();
  context.ellipse(0, -18, 7, 15, 0, 0, Math.PI * 2);
  context.fill();

  // Gear: two legs swinging out of the wing roots, wheels barely under the belly.
  if (state.gear > 0.04) {
    const drop = 10 + state.gear * 16;
    context.strokeStyle = '#7d8a92';
    context.lineWidth = 3;
    for (const side of [-1, 1]) {
      context.beginPath();
      context.moveTo(side * 14, 12);
      context.lineTo(side * (20 + state.gear * 8), drop);
      context.stroke();
      context.fillStyle = '#242a2f';
      context.beginPath();
      context.ellipse(side * (20 + state.gear * 8), drop + 3, 6, 5, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  // Navigation lights: red to port, green to starboard, a white strobe at the tail.
  const blink = Math.floor(time * 1.6) % 2 === 0;
  context.shadowBlur = 10;
  context.fillStyle = '#ff5a4a';
  context.shadowColor = '#ff5a4a';
  context.beginPath();
  context.arc(-104, 34, 2.6, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#54f0a0';
  context.shadowColor = '#54f0a0';
  context.beginPath();
  context.arc(104, 34, 2.6, 0, Math.PI * 2);
  context.fill();
  if (blink) {
    context.fillStyle = '#ffffff';
    context.shadowColor = '#ffffff';
    context.beginPath();
    context.arc(0, 62, 2.2, 0, Math.PI * 2);
    context.fill();
  }
  context.shadowBlur = 0;

  // Propeller: a translucent disc, two blades caught at an angle, a bright hub.
  context.fillStyle = 'rgba(226, 244, 248, 0.16)';
  context.beginPath();
  context.ellipse(0, -58, 30, 7, 0, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = 'rgba(240, 252, 255, 0.55)';
  context.lineWidth = 1.4;
  const spin = time * 34;
  for (let blade = 0; blade < 2; blade += 1) {
    const angle = spin + blade * Math.PI;
    context.beginPath();
    context.moveTo(Math.cos(angle) * 4, -58 + Math.sin(angle) * 1.2);
    context.lineTo(Math.cos(angle) * 29, -58 + Math.sin(angle) * 6.5);
    context.stroke();
  }
  context.fillStyle = PALETTE.sun;
  context.beginPath();
  context.arc(0, -58, 3.4, 0, Math.PI * 2);
  context.fill();

  context.restore();
}
