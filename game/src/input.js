// Keyboard and mouse. Keys are read as a set every frame (so two keys held at once just work),
// the pointer drives a small camera offset and, on the title screen, picks a mission card. Actions
// (confirm, gear, back) are latched and taken once, so a key press is never handled twice.
import { FIELD } from './config.js';
import { clamp } from './random.js';

const KEY_ROLL_LEFT = ['KeyA'];
const KEY_ROLL_RIGHT = ['KeyD'];

export function createInput(canvas) {
  const keys = new Set();
  const look = { x: 0, y: 0, targetX: 0, targetY: 0 };
  const actions = { confirm: false, gear: false, back: false, picked: -1 };
  let hover = -1;

  function fieldPoint(event) {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * FIELD.width;
    const y = ((event.clientY - rect.top) / rect.height) * FIELD.height;
    return { x, y };
  }

  function cardAt(x, y) {
    if (x < 48 || x > 500) return -1;
    for (let index = 0; index < 3; index += 1) {
      const top = 184 + index * 54;
      if (y >= top && y <= top + 46) return index;
    }
    return -1;
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'Space'].includes(event.code)) event.preventDefault();
    keys.add(event.code);
    if (event.code === 'Enter' || event.code === 'Space') actions.confirm = true;
    if (event.code === 'KeyG') actions.gear = true;
    if (event.code === 'Escape') actions.back = true;
    if (event.code === 'KeyR') actions.confirm = true;
    if (event.code === 'Digit1') actions.picked = 0;
    if (event.code === 'Digit2') actions.picked = 1;
    if (event.code === 'Digit3') actions.picked = 2;
  });

  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });

  canvas.addEventListener('pointermove', (event) => {
    const point = fieldPoint(event);
    look.targetX = clamp((point.x / FIELD.width - 0.5) * 2, -1, 1);
    look.targetY = clamp((point.y / FIELD.height - 0.5) * 2, -1, 1);
    hover = cardAt(point.x, point.y);
  });

  canvas.addEventListener('pointerdown', (event) => {
    const point = fieldPoint(event);
    const card = cardAt(point.x, point.y);
    if (card >= 0) actions.picked = card;
    actions.confirm = true;
  });

  window.addEventListener('blur', () => keys.clear());

  /** Smooth the camera look toward the pointer, so a fast mouse does not snap the frame. */
  function update(dt) {
    look.x += (look.targetX - look.x) * Math.min(1, dt * 5);
    look.y += (look.targetY - look.y) * Math.min(1, dt * 5);
  }

  function controls() {
    const held = (codes) => codes.some((code) => keys.has(code));
    return {
      throttleUp: held(['KeyW']),
      throttleDown: held(['KeyS']),
      roll: (held(KEY_ROLL_RIGHT) ? 1 : 0) - (held(KEY_ROLL_LEFT) ? 1 : 0),
      pitch: (held(['ArrowUp']) ? 1 : 0) - (held(['ArrowDown']) ? 1 : 0),
      rudder: (held(['KeyE']) ? 1 : 0) - (held(['KeyQ']) ? 1 : 0),
    };
  }

  function take() {
    const taken = { ...actions };
    actions.confirm = false;
    actions.gear = false;
    actions.back = false;
    actions.picked = -1;
    return taken;
  }

  return {
    update,
    controls,
    take,
    look,
    get hover() {
      return hover;
    },
  };
}
