// Painting, and only painting. The world is a coastline in metres: lateral across the track, along
// the track, height above the sea. render.js projects a point (lat, dist, alt) through a chase camera
// behind the aircraft, so the ridges, the beach, the surf lines and the airstrip all share one
// perspective. The aircraft is drawn last, in the frame, on top of the world.
import { CAMERA, FIELD, FONT, PALETTE, RUNWAY } from './config.js';
import { clamp, lerp, sampleProfile } from './random.js';
import { drawAircraft } from './aircraft.js';
import { drawHud } from './hud.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_FLY = 'fly';
export const SCREEN_DEBRIEF = 'debrief';

const AIRCRAFT_X = 704;
const AIRCRAFT_Y = 246;

function mix(a, b, t) {
  const pa = Number.parseInt(a.slice(1), 16);
  const pb = Number.parseInt(b.slice(1), 16);
  const r = Math.round(lerp((pa >> 16) & 255, (pb >> 16) & 255, t));
  const g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t));
  const bl = Math.round(lerp(pa & 255, pb & 255, t));
  return `rgb(${r}, ${g}, ${bl})`;
}

export function createRenderer(canvas, terrain) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function sky(horizonY, mission) {
    const storm = clamp(mission.cloud, 0, 1);
    const top = mix(PALETTE.skyTop, '#39474f', storm * 0.85);
    const mid = mix(PALETTE.skyMid, '#647684', storm * 0.8);
    const low = mix(PALETTE.skyLow, '#9aa9ae', storm * 0.75);
    const gradient = context.createLinearGradient(0, -160, 0, horizonY + 40);
    gradient.addColorStop(0, top);
    gradient.addColorStop(0.55, mid);
    gradient.addColorStop(1, low);
    context.fillStyle = gradient;
    context.fillRect(-200, -260, FIELD.width + 400, horizonY + 300);
  }

  function sun(horizonY, yaw, mission) {
    if (mission.cloud > 0.7) return;
    const x = 968 - Math.sin(yaw) * 360;
    const y = horizonY - 118;
    const halo = context.createRadialGradient(x, y, 2, x, y, 132);
    halo.addColorStop(0, 'rgba(255, 250, 214, 0.95)');
    halo.addColorStop(0.18, 'rgba(255, 243, 190, 0.55)');
    halo.addColorStop(0.55, 'rgba(255, 236, 175, 0.14)');
    halo.addColorStop(1, 'rgba(255, 236, 175, 0)');
    context.fillStyle = halo;
    context.fillRect(x - 140, y - 140, 280, 280);
    context.beginPath();
    context.arc(x, y, 17, 0, Math.PI * 2);
    context.fillStyle = 'rgba(255, 252, 232, 0.96)';
    context.fill();

    // The glare: one wide wash down the sky, then a thin anamorphic streak across the sun.
    const wash = context.createLinearGradient(x, y, x - 90, horizonY + 30);
    wash.addColorStop(0, 'rgba(255, 244, 200, 0.30)');
    wash.addColorStop(1, 'rgba(255, 244, 200, 0)');
    context.fillStyle = wash;
    context.beginPath();
    context.moveTo(x - 16, y);
    context.lineTo(x + 16, y);
    context.lineTo(x + 124, horizonY + 26);
    context.lineTo(x - 150, horizonY + 26);
    context.closePath();
    context.fill();
    const streak = context.createLinearGradient(x - 210, y, x + 210, y);
    streak.addColorStop(0, 'rgba(255, 248, 214, 0)');
    streak.addColorStop(0.5, 'rgba(255, 250, 226, 0.5)');
    streak.addColorStop(1, 'rgba(255, 248, 214, 0)');
    context.fillStyle = streak;
    context.fillRect(x - 210, y - 1.5, 420, 3);

    // A wider, softer secondary streak plus two bloom rings: the lens in the windscreen, not the sky.
    const wide = context.createLinearGradient(x - 330, y, x + 330, y);
    wide.addColorStop(0, 'rgba(255, 246, 208, 0)');
    wide.addColorStop(0.5, 'rgba(255, 248, 218, 0.18)');
    wide.addColorStop(1, 'rgba(255, 246, 208, 0)');
    context.fillStyle = wide;
    context.fillRect(x - 330, y - 5, 660, 10);
    for (let ring = 0; ring < 2; ring += 1) {
      const radius = 34 + ring * 26;
      context.strokeStyle = `rgba(255, 244, 206, ${0.16 - ring * 0.06})`;
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function clouds(horizonY, yaw, time, mission) {
    const storm = mission.cloud > 0.7;

    // Drifting bands: long, soft strips crossing the sky at their own pace, so even a still frame
    // reads as moving air. Three layers at different speeds give the sky depth behind the puffs.
    for (let band = 0; band < 3; band += 1) {
      const speed = 9 + band * 7;
      const span = 1900;
      const drift = ((time * speed + band * 380) % span + span) % span;
      const y = horizonY - 156 + band * 46;
      const strip = context.createLinearGradient(0, y - 24, 0, y + 26);
      strip.addColorStop(0, storm ? 'rgba(52, 64, 72, 0)' : 'rgba(255, 255, 255, 0)');
      strip.addColorStop(0.55, storm ? 'rgba(52, 64, 72, 0.34)' : 'rgba(255, 255, 255, 0.17)');
      strip.addColorStop(1, storm ? 'rgba(52, 64, 72, 0)' : 'rgba(255, 255, 255, 0)');
      context.fillStyle = strip;
      for (let copy = 0; copy < 2; copy += 1) {
        context.beginPath();
        context.ellipse(drift + copy * -span - 120 + 420, y, 450 - band * 60, 25, 0, 0, Math.PI * 2);
        context.fill();
      }
    }

    for (let index = 0; index < terrain.clouds.length; index += 1) {
      const cloud = terrain.clouds[index];
      const span = 1640;
      const x = ((cloud.x - time * cloud.speed - yaw * 300) % span + span) % span - 180;
      const y = cloud.y + (horizonY - FIELD.horizon) * 0.55;
      const alpha = cloud.alpha * (storm ? 1.5 : 1);
      context.fillStyle = storm ? `rgba(52, 64, 72, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
      context.beginPath();
      context.ellipse(x, y, cloud.width / 2, cloud.height / 2, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = storm ? `rgba(38, 48, 56, ${alpha * 0.8})` : `rgba(206, 226, 234, ${alpha * 0.7})`;
      context.beginPath();
      context.ellipse(x + 18, y + cloud.height * 0.32, cloud.width * 0.42, cloud.height * 0.38, 0, 0, Math.PI * 2);
      context.fill();
      // Sunlit crown along the top of the puff: one bright arc, no gradient to pay for.
      context.strokeStyle = storm ? `rgba(158, 176, 184, ${alpha * 0.5})` : `rgba(255, 255, 255, ${alpha * 1.2})`;
      context.lineWidth = 1.6;
      context.beginPath();
      context.ellipse(x, y - cloud.height * 0.04, cloud.width * 0.44, cloud.height * 0.4, 0, Math.PI * 1.12, Math.PI * 1.88);
      context.stroke();
    }
    if (storm) {
      // A low scud band sitting on the ridge: the reason the approach is hard.
      const band = context.createLinearGradient(0, horizonY - 96, 0, horizonY + 34);
      band.addColorStop(0, 'rgba(58, 70, 78, 0)');
      band.addColorStop(0.4, 'rgba(58, 70, 78, 0.72)');
      band.addColorStop(1, 'rgba(44, 56, 64, 0.28)');
      context.fillStyle = band;
      context.fillRect(-60, horizonY - 96, FIELD.width + 120, 132);
    }
  }

  function ridges(horizonY, yaw, mission) {
    const storm = mission.cloud > 0.7;
    for (let band = 0; band < terrain.ridges.length; band += 1) {
      const layer = terrain.ridges[band];
      const scroll = -yaw * layer.parallax;
      const step = 7;
      context.beginPath();
      context.moveTo(-40, horizonY + 40);
      for (let x = -40; x <= FIELD.width + 40; x += step) {
        const h = sampleProfile(layer.profile, (x - scroll) * 0.42) * layer.amplitude + layer.base;
        context.lineTo(x, horizonY - h + 2);
      }
      context.lineTo(FIELD.width + 40, horizonY + 40);
      context.closePath();
      const base = PALETTE[layer.color];
      context.fillStyle = storm ? mix(base, '#2f3c45', 0.62) : base;
      context.globalAlpha = layer.alpha;
      context.fill();
      context.globalAlpha = 1;
      // A pale rim on the crest reads as haze caught on the ridge line.
      context.strokeStyle = storm ? 'rgba(190, 205, 210, 0.10)' : 'rgba(236, 250, 250, 0.22)';
      context.lineWidth = 1.2;
      context.stroke();
    }
  }

  function sea(horizonY, time, yaw, mission) {
    const storm = mission.cloud > 0.7;
    const gradient = context.createLinearGradient(0, horizonY, 0, FIELD.height);
    gradient.addColorStop(0, storm ? '#2c4b56' : PALETTE.seaFar);
    gradient.addColorStop(0.45, storm ? '#1d3b46' : '#1a6a7e');
    gradient.addColorStop(1, storm ? '#12262f' : PALETTE.seaNear);
    context.fillStyle = gradient;
    context.fillRect(-200, horizonY + 1, FIELD.width + 400, FIELD.height - horizonY + 60);

    // Swell: near lines sit further apart than far ones, and all of them drift with the clock.
    for (let line = 0; line < 26; line += 1) {
      const depth = (line + 1) / 26;
      const y = horizonY + depth * depth * (FIELD.height - horizonY) * 1.05;
      const drift = ((time * (10 + depth * 22) + line * 37 - yaw * 90 * depth) % 240 + 240) % 240;
      context.strokeStyle = `rgba(216, 246, 246, ${0.05 + depth * 0.10})`;
      context.lineWidth = 1 + depth * 1.4;
      context.beginPath();
      for (let x = -40; x <= FIELD.width + 40; x += 26) {
        const wobble = Math.sin((x + drift) * 0.014 + line) * (1.5 + depth * 3);
        if (x === -40) context.moveTo(x, y + wobble);
        else context.lineTo(x, y + wobble);
      }
      context.stroke();
    }
  }

  function coast(project, state, time, mission) {
    const storm = mission.cloud > 0.7;
    const shore = (dist) => terrain.shore(dist);
    const steps = 110;
    const near = state.s + 6;
    const far = state.s + 1150;

    // Land: a polygon from the left edge out to the shoreline, drawn per 10 m of distance.
    context.beginPath();
    context.moveTo(-160, FIELD.height + 60);
    let started = false;
    for (let index = steps; index >= 0; index -= 1) {
      const dist = near + ((far - near) * index) / steps;
      const point = project(shore(dist), dist, 0);
      if (!point) continue;
      if (!started) {
        context.lineTo(point.x, point.y);
        started = true;
      } else context.lineTo(point.x, point.y);
    }
    context.lineTo(-160, -40);
    context.closePath();
    const grass = context.createLinearGradient(0, FIELD.horizon, 0, FIELD.height);
    grass.addColorStop(0, storm ? '#3c503a' : PALETTE.landDry);
    grass.addColorStop(0.5, storm ? '#33472f' : PALETTE.land);
    grass.addColorStop(1, storm ? '#26361f' : '#3f6132');
    context.fillStyle = grass;
    context.fill();

    // Field stripes, following the same projection, to give the grass a scale.
    for (let index = 0; index < 12; index += 1) {
      const dist = near + index * 42;
      const a = project(shore(dist) - 160, dist, 0);
      const b = project(shore(dist) - 12, dist + 18, 0);
      if (!a || !b) continue;
      context.fillStyle = index % 2 === 0 ? 'rgba(226, 240, 200, 0.07)' : 'rgba(24, 48, 30, 0.10)';
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
      context.lineTo(b.x, b.y + 2.5);
      context.lineTo(a.x, a.y + 2.5);
      context.closePath();
      context.fill();
    }

    // The beach: a sand ribbon along the waterline.
    context.beginPath();
    let beachStarted = false;
    for (let index = steps; index >= 0; index -= 1) {
      const dist = near + ((far - near) * index) / steps;
      const point = project(shore(dist) - 9, dist, 0);
      if (!point) continue;
      if (!beachStarted) {
        context.moveTo(point.x, point.y);
        beachStarted = true;
      } else context.lineTo(point.x, point.y);
    }
    for (let index = 0; index <= steps; index += 1) {
      const dist = near + ((far - near) * index) / steps;
      const point = project(shore(dist) + 1, dist, 0);
      if (point) context.lineTo(point.x, point.y);
    }
    context.closePath();
    context.fillStyle = storm ? '#a89a72' : PALETTE.sand;
    context.fill();

    // Surf: foam lines that scroll up the beach with the clock, breaking into dashes as they run.
    for (let line = 0; line < terrain.surf.length; line += 1) {
      const surf = terrain.surf[line];
      const travel = (time * surf.speed * 6 + surf.offset * 70) % 56;
      const offset = 2 + travel;
      context.beginPath();
      let drawn = 0;
      for (let index = steps; index >= 0; index -= 1) {
        const dist = near + ((far - near) * index) / steps;
        const point = project(shore(dist) + offset, dist, 0);
        if (!point) continue;
        if (drawn === 0) context.moveTo(point.x, point.y);
        else context.lineTo(point.x, point.y);
        drawn += 1;
      }
      context.strokeStyle = `rgba(236, 252, 250, ${surf.alpha * (1 - travel / 70)})`;
      context.lineWidth = surf.width;
      // The dashes ride the beach with the clock: foam that is moving, not a painted line.
      context.setLineDash([9 + line * 5, 6 + line * 3]);
      context.lineDashOffset = -time * (14 + line * 6);
      context.stroke();
      context.setLineDash([]);

      // The backwash: the same wave running the other way, thinner and dimmer, a beat behind.
      const back = 1 + ((travel + 30) % 56) * 0.45;
      context.beginPath();
      let backDrawn = 0;
      for (let index = steps; index >= 0; index -= 1) {
        const dist = near + ((far - near) * index) / steps;
        const point = project(shore(dist) + back, dist, 0);
        if (!point) continue;
        if (backDrawn === 0) context.moveTo(point.x, point.y);
        else context.lineTo(point.x, point.y);
        backDrawn += 1;
      }
      context.strokeStyle = `rgba(214, 244, 246, ${surf.alpha * 0.34})`;
      context.lineWidth = Math.max(0.8, surf.width * 0.55);
      context.stroke();
    }
  }

  function runway(project, state) {
    const near = Math.max(RUNWAY.start, state.s - 10);
    const far = RUNWAY.end;
    if (far < state.s + 6) return;
    const left = (dist) => terrain.centreline(dist) - RUNWAY.halfWidth;
    const right = (dist) => terrain.centreline(dist) + RUNWAY.halfWidth;
    const steps = 22;

    // Mown grass either side of the strip, then the asphalt.
    for (const [inset, colour] of [[RUNWAY.halfWidth + 26, 'rgba(96, 132, 72, 0.55)'], [RUNWAY.halfWidth + 1, '#4a4d52']]) {
      context.beginPath();
      let first = true;
      for (let index = 0; index <= steps; index += 1) {
        const dist = near + ((far - near) * index) / steps;
        const point = project(terrain.centreline(dist) - inset, dist, 0);
        if (!point) continue;
        if (first) {
          context.moveTo(point.x, point.y);
          first = false;
        } else context.lineTo(point.x, point.y);
      }
      for (let index = steps; index >= 0; index -= 1) {
        const dist = near + ((far - near) * index) / steps;
        const point = project(terrain.centreline(dist) + inset, dist, 0);
        if (point) context.lineTo(point.x, point.y);
      }
      context.closePath();
      context.fillStyle = colour;
      context.fill();
    }

    // Edge lines and the dashed centreline.
    for (const side of [-1, 1]) {
      context.beginPath();
      let first = true;
      for (let index = 0; index <= steps; index += 1) {
        const dist = near + ((far - near) * index) / steps;
        const point = project(terrain.centreline(dist) + side * (RUNWAY.halfWidth - 0.8), dist, 0);
        if (!point) continue;
        if (first) {
          context.moveTo(point.x, point.y);
          first = false;
        } else context.lineTo(point.x, point.y);
      }
      context.strokeStyle = 'rgba(238, 236, 226, 0.72)';
      context.lineWidth = 1.6;
      context.stroke();
    }

    for (let dash = 0; dash < RUNWAY.dashes; dash += 1) {
      const from = RUNWAY.threshold + dash * 46;
      const to = from + 22;
      context.beginPath();
      let first = true;
      for (const dist of [from, to]) {
        const point = project(terrain.centreline(dist), dist, 0);
        if (!point) continue;
        if (first) {
          context.moveTo(point.x, point.y);
          first = false;
        } else context.lineTo(point.x, point.y);
      }
      context.strokeStyle = 'rgba(244, 242, 232, 0.85)';
      context.lineWidth = 2.4;
      context.stroke();
    }

    // Threshold bars: the piano keys a landing pilot aims between.
    const threshold = RUNWAY.threshold;
    for (let key = 0; key < 8; key += 1) {
      const lat = terrain.centreline(threshold) - 7 + key * 2;
      const a = project(lat, threshold + 4, 0);
      const b = project(lat + 1, threshold + 16, 0);
      if (!a || !b) continue;
      context.strokeStyle = 'rgba(246, 244, 234, 0.9)';
      context.lineWidth = Math.max(1, 1.6 * a.k * 0.6);
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
      context.stroke();
    }

    // A windsock on the left of the threshold, standing in the grass.
    const pole = project(-26, threshold + 30, 0);
    const sock = project(-26, threshold + 30, 7);
    if (pole && sock) {
      context.strokeStyle = '#d8d2c4';
      context.lineWidth = 1.6;
      context.beginPath();
      context.moveTo(pole.x, pole.y);
      context.lineTo(sock.x, sock.y);
      context.stroke();
      context.fillStyle = PALETTE.amber;
      context.beginPath();
      context.moveTo(sock.x, sock.y);
      context.lineTo(sock.x + 9, sock.y + 1.5);
      context.lineTo(sock.x + 9, sock.y + 5);
      context.lineTo(sock.x, sock.y + 4.5);
      context.closePath();
      context.fill();
    }
  }

  function buildings(project, mission) {
    const storm = mission.cloud > 0.7;
    for (let index = 0; index < terrain.hangars.length; index += 1) {
      const hangar = terrain.hangars[index];
      const foot = project(hangar.lat, hangar.dist, 0);
      const top = project(hangar.lat, hangar.dist, hangar.height);
      if (!foot || !top) continue;
      const height = foot.y - top.y;
      const half = hangar.width * foot.k;
      context.fillStyle = storm ? '#5d666b' : '#8b969b';
      context.beginPath();
      context.moveTo(foot.x - half, foot.y);
      context.lineTo(foot.x - half, foot.y - height);
      context.lineTo(foot.x + half, foot.y - height);
      context.lineTo(foot.x + half, foot.y);
      context.closePath();
      context.fill();
      // The arched roof: a shallow half barrel of a lighter shade.
      context.fillStyle = storm ? '#6d767b' : '#a9b4b7';
      context.beginPath();
      context.moveTo(foot.x - half, foot.y - height);
      context.quadraticCurveTo(foot.x, foot.y - height - half * 0.5, foot.x + half, foot.y - height);
      context.closePath();
      context.fill();
      context.fillStyle = 'rgba(30, 42, 48, 0.65)';
      context.fillRect(foot.x - half * 0.35, foot.y - height * 0.7, half * 0.7, height * 0.7);
    }

    const tower = terrain.tower;
    const base = project(tower.lat, tower.dist, 0);
    const top = project(tower.lat, tower.dist, tower.height);
    if (base && top) {
      const height = base.y - top.y;
      const half = 3.4 * base.k;
      context.fillStyle = storm ? '#6f777c' : '#b9c3c5';
      context.fillRect(base.x - half, top.y, half * 2, height);
      context.fillStyle = '#2f4f5c';
      context.fillRect(base.x - half * 1.5, top.y - height * 0.16, half * 3, height * 0.2);
    }

    // The lighthouse on the headland: white with two red bands and a lamp that always burns.
    const light = terrain.lighthouse;
    const lightBase = project(light.lat, light.dist, 0);
    const lightTop = project(light.lat, light.dist, light.height);
    const lightRock = project(light.lat, light.dist, -6);
    if (lightBase && lightTop && lightRock) {
      const height = lightBase.y - lightTop.y;
      const bottomHalf = Math.max(1.2, 3.2 * lightBase.k);
      const topHalf = bottomHalf * 0.62;
      context.fillStyle = '#5b6569';
      context.beginPath();
      context.ellipse(lightRock.x, lightRock.y, bottomHalf * 2.6, bottomHalf * 1.1, 0, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.moveTo(lightBase.x - bottomHalf, lightBase.y);
      context.lineTo(lightTop.x - topHalf, lightTop.y);
      context.lineTo(lightTop.x + topHalf, lightTop.y);
      context.lineTo(lightBase.x + bottomHalf, lightBase.y);
      context.closePath();
      context.fillStyle = '#eef1ee';
      context.fill();
      context.fillStyle = '#d0553f';
      const bands = [[0.18, 0.34], [0.52, 0.68]];
      for (const [from, to] of bands) {
        context.beginPath();
        context.moveTo(lightBase.x - lerp(bottomHalf, topHalf, from), lerp(lightBase.y, lightTop.y, from));
        context.lineTo(lightBase.x - lerp(bottomHalf, topHalf, to), lerp(lightBase.y, lightTop.y, to));
        context.lineTo(lightBase.x + lerp(bottomHalf, topHalf, to), lerp(lightBase.y, lightTop.y, to));
        context.lineTo(lightBase.x + lerp(bottomHalf, topHalf, from), lerp(lightBase.y, lightTop.y, from));
        context.closePath();
        context.fill();
      }
      context.fillStyle = '#22303a';
      context.fillRect(lightTop.x - topHalf * 1.05, lightTop.y - 4, topHalf * 2.1, 4);
      context.fillStyle = 'rgba(255, 236, 160, 0.9)';
      context.shadowColor = '#ffe9a6';
      context.shadowBlur = 12;
      context.fillRect(lightTop.x - topHalf * 0.7, lightTop.y - 7, topHalf * 1.4, 3);
      context.shadowBlur = 0;
    }
  }

  function islets(project, time) {
    for (let index = 0; index < terrain.islets.length; index += 1) {
      const islet = terrain.islets[index];
      const base = project(islet.lat, islet.dist, 0);
      const top = project(islet.lat, islet.dist, islet.height);
      if (!base || !top) continue;
      const height = Math.max(1, base.y - top.y);
      const width = Math.max(1.5, islet.radius * base.k);
      context.fillStyle = 'rgba(72, 84, 84, 0.9)';
      context.beginPath();
      context.moveTo(base.x - width, base.y);
      context.quadraticCurveTo(base.x - width * 0.4, top.y, base.x, top.y);
      context.quadraticCurveTo(base.x + width * 0.4, top.y, base.x + width, base.y);
      context.closePath();
      context.fill();
      context.strokeStyle = 'rgba(232, 250, 248, 0.35)';
      context.lineWidth = 1;
      context.beginPath();
      context.ellipse(base.x, base.y, width * (1.1 + Math.sin(time + index) * 0.06), height * 0.18, 0, 0, Math.PI);
      context.stroke();
    }
  }

  function gates(project, mission, time) {
    for (let index = 0; index < mission.gates.length; index += 1) {
      const gate = mission.gates[index];
      const centre = project(gate.lat, gate.s, gate.alt);
      if (!centre || centre.x < -280 || centre.x > FIELD.width + 280) continue;
      const radius = gate.radius * centre.k;
      if (radius < 2) continue;
      const open = gate.state === 'open';
      const first = open && isNext(mission, gate);
      const colour = gate.state === 'hit' ? 'rgba(126, 240, 184, 0.55)' : gate.state === 'miss' ? 'rgba(242, 100, 90, 0.5)' : first ? '#5fe6d6' : 'rgba(182, 245, 228, 0.65)';
      context.strokeStyle = colour;
      context.lineWidth = Math.max(1.4, radius * 0.055);
      context.shadowColor = colour;
      context.shadowBlur = first ? 18 : 6;
      context.beginPath();
      context.arc(centre.x, centre.y, radius, 0, Math.PI * 2);
      context.stroke();
      context.shadowBlur = 0;

      // Four aim ticks and a slow inner ring, so the target reads as a target.
      for (let tick = 0; tick < 4; tick += 1) {
        const angle = tick * (Math.PI / 2) + time * 0.25;
        context.beginPath();
        context.moveTo(centre.x + Math.cos(angle) * radius * 1.06, centre.y + Math.sin(angle) * radius * 1.06);
        context.lineTo(centre.x + Math.cos(angle) * radius * 1.24, centre.y + Math.sin(angle) * radius * 1.24);
        context.stroke();
      }
      context.strokeStyle = gate.state === 'open' ? 'rgba(182, 245, 228, 0.35)' : colour;
      context.lineWidth = 1;
      context.setLineDash([radius * 0.16, radius * 0.14]);
      context.beginPath();
      context.arc(centre.x, centre.y, radius * 0.82, time * 0.4, time * 0.4 + Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
      if (gate.state === 'miss') {
        context.beginPath();
        context.moveTo(centre.x - radius * 0.4, centre.y - radius * 0.4);
        context.lineTo(centre.x + radius * 0.4, centre.y + radius * 0.4);
        context.moveTo(centre.x + radius * 0.4, centre.y - radius * 0.4);
        context.lineTo(centre.x - radius * 0.4, centre.y + radius * 0.4);
        context.stroke();
      }
    }
  }

  function isNext(mission, gate) {
    for (let index = 0; index < mission.gates.length; index += 1) {
      if (mission.gates[index].state === 'open') return mission.gates[index] === gate;
    }
    return false;
  }

  function birds(project, time) {
    for (let index = 0; index < terrain.birds.length; index += 1) {
      const bird = terrain.birds[index];
      const dist = bird.dist + Math.sin(time * 0.4 + bird.phase) * 6;
      const lat = bird.lat + Math.cos(time * 0.3 + bird.phase) * 14;
      const point = project(lat, dist, bird.height);
      if (!point) continue;
      const span = Math.max(1.2, bird.span * point.k * 0.4);
      const flap = Math.sin(time * 6 + bird.phase) * span * 0.4;
      context.strokeStyle = 'rgba(32, 48, 54, 0.55)';
      context.lineWidth = 1.1;
      context.beginPath();
      context.moveTo(point.x - span, point.y + flap);
      context.lineTo(point.x, point.y);
      context.lineTo(point.x + span, point.y + flap);
      context.stroke();
    }
  }

  function rain(mission, time) {
    if (mission.rain < 0.4) return;
    context.save();
    context.strokeStyle = 'rgba(206, 234, 238, 0.26)';
    context.lineWidth = 1;
    for (let drop = 0; drop < 150; drop += 1) {
      const speed = 620 + (drop % 5) * 90;
      const x = ((drop * 149 + time * speed * 0.42) % 1400) - 60;
      const y = ((drop * 71 + time * speed) % 520) - 20;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x - 5, y + 17);
      context.stroke();
    }
    // Two curtains of spray over a wet lens.
    context.fillStyle = 'rgba(196, 224, 228, 0.05)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.restore();
  }

  function vignette() {
    const shade = context.createRadialGradient(FIELD.width / 2, FIELD.height * 0.42, 180, FIELD.width / 2, FIELD.height * 0.45, 760);
    shade.addColorStop(0, 'rgba(0, 0, 0, 0)');
    shade.addColorStop(1, 'rgba(2, 12, 18, 0.42)');
    context.fillStyle = shade;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function drawTitle(state, mission, frame, time, best) {
    const scrim = context.createLinearGradient(0, 0, 620, 0);
    scrim.addColorStop(0, 'rgba(4, 18, 24, 0.88)');
    scrim.addColorStop(0.72, 'rgba(4, 18, 24, 0.55)');
    scrim.addColorStop(1, 'rgba(4, 18, 24, 0)');
    context.fillStyle = scrim;
    context.fillRect(0, 0, 660, FIELD.hudTop);

    context.textAlign = 'left';
    context.font = `700 62px ${FONT}`;
    context.fillStyle = PALETTE.text;
    context.shadowColor = 'rgba(95, 230, 214, 0.6)';
    context.shadowBlur = 22;
    context.fillText('KESTREL', 46, 108);
    context.shadowBlur = 0;

    context.font = `700 15px ${FONT}`;
    context.fillStyle = PALETTE.cyan;
    context.fillText('R U N W A Y   N I N E', 48, 134);
    context.strokeStyle = 'rgba(163, 232, 224, 0.45)';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(48, 146);
    context.lineTo(392, 146);
    context.stroke();

    context.font = `10px ${FONT}`;
    context.fillStyle = PALETTE.hudDim;
    context.fillText('MISSION SELECT', 48, 172);
    context.font = `10px ${FONT}`;
    context.textAlign = 'right';
    context.fillText(best > 0 ? `BEST ${best}` : 'NO RUNS YET', 512, 172);
    context.textAlign = 'left';

    for (let index = 0; index < missionOptions.length; index += 1) {
      const option = missionOptions[index];
      const y = 184 + index * 54;
      const selected = index === frame.selected;
      context.beginPath();
      context.moveTo(48, y);
      context.lineTo(500, y);
      context.lineTo(500, y + 46);
      context.lineTo(48, y + 46);
      context.closePath();
      context.fillStyle = selected ? 'rgba(28, 78, 84, 0.82)' : 'rgba(8, 28, 34, 0.55)';
      context.fill();
      if (selected) {
        context.strokeStyle = PALETTE.cyan;
        context.lineWidth = 1.6;
        context.shadowColor = PALETTE.cyan;
        context.shadowBlur = 12;
      } else {
        context.strokeStyle = 'rgba(163, 232, 224, 0.18)';
        context.lineWidth = 1;
      }
      context.stroke();
      context.shadowBlur = 0;

      context.font = `700 11px ${FONT}`;
      context.fillStyle = selected ? PALETTE.cyan : PALETTE.hudDim;
      context.fillText(option.tag, 62, y + 20);
      context.font = `700 16px ${FONT}`;
      context.fillStyle = selected ? PALETTE.text : 'rgba(234, 246, 244, 0.72)';
      context.fillText(option.name, 92, y + 21);
      context.font = `10px ${FONT}`;
      context.fillStyle = PALETTE.hudDim;
      context.fillText(option.subtitle, 92, y + 36);
      context.textAlign = 'right';
      context.fillText(option.weather, 488, y + 36);
      context.textAlign = 'left';
      if (selected) {
        context.font = `12px ${FONT}`;
        context.fillStyle = PALETTE.cyan;
        context.textAlign = 'right';
        context.fillText('▶', 488, y + 20);
        context.textAlign = 'left';
      }
    }

    context.font = `10px ${FONT}`;
    context.fillStyle = 'rgba(234, 246, 244, 0.62)';
    context.fillText('W/S THROTTLE · A/D ROLL · ↑↓ PITCH · Q/E RUDDER · G GEAR', 48, 352);
    context.fillStyle = PALETTE.cyan;
    context.fillText('CLICK OR PRESS ENTER TO LAUNCH', 48, 368);
  }

  const missionOptions = [];

  function drawDebrief(debrief, frame) {
    const panel = { x: 330, y: 40, w: 620, h: 306 };
    context.fillStyle = 'rgba(4, 18, 24, 0.86)';
    context.fillRect(panel.x, panel.y, panel.w, panel.h);
    context.strokeStyle = 'rgba(163, 232, 224, 0.4)';
    context.lineWidth = 1.4;
    context.strokeRect(panel.x + 0.5, panel.y + 0.5, panel.w - 1, panel.h - 1);

    context.textAlign = 'left';
    context.font = `10px ${FONT}`;
    context.fillStyle = PALETTE.hudDim;
    context.fillText('DEBRIEF', panel.x + 30, panel.y + 34);
    context.font = `700 26px ${FONT}`;
    context.fillStyle = PALETTE.text;
    context.fillText(debrief.title, panel.x + 30, panel.y + 66);

    context.textAlign = 'right';
    context.font = `700 78px ${FONT}`;
    context.fillStyle = debrief.grade.color;
    context.shadowColor = debrief.grade.color;
    context.shadowBlur = 26;
    context.fillText(debrief.grade.letter, panel.x + panel.w - 44, panel.y + 96);
    context.shadowBlur = 0;
    context.font = `10px ${FONT}`;
    context.fillStyle = PALETTE.hudDim;
    context.fillText('GRADE', panel.x + panel.w - 44, panel.y + 114);
    context.textAlign = 'left';

    context.strokeStyle = 'rgba(163, 232, 224, 0.22)';
    context.beginPath();
    context.moveTo(panel.x + 30, panel.y + 90);
    context.lineTo(panel.x + panel.w - 30, panel.y + 90);
    context.stroke();

    for (let index = 0; index < debrief.rows.length; index += 1) {
      const row = debrief.rows[index];
      const y = panel.y + 124 + index * 34;
      context.font = `10px ${FONT}`;
      context.fillStyle = PALETTE.hudDim;
      context.fillText(row.label, panel.x + 30, y);
      context.font = `15px ${FONT}`;
      context.fillStyle = PALETTE.text;
      context.fillText(row.value, panel.x + 168, y + 3);
      context.textAlign = 'right';
      context.font = `700 16px ${FONT}`;
      context.fillStyle = row.grade === 'A' ? '#7ef0b8' : row.grade === 'F' ? PALETTE.red : PALETTE.amber;
      context.fillText(row.grade, panel.x + panel.w - 44, y + 3);
      context.textAlign = 'left';
      context.strokeStyle = 'rgba(163, 232, 224, 0.10)';
      context.beginPath();
      context.moveTo(panel.x + 30, y + 14);
      context.lineTo(panel.x + panel.w - 30, y + 14);
      context.stroke();
    }

    context.font = `700 13px ${FONT}`;
    context.fillStyle = PALETTE.cyan;
    context.fillText(`SCORE ${debrief.score}`, panel.x + 30, panel.y + panel.h - 46);
    context.font = `10px ${FONT}`;
    context.fillStyle = 'rgba(234, 246, 244, 0.7)';
    context.fillText('R OR CLICK TO FLY AGAIN · ESC FOR MISSIONS', panel.x + 30, panel.y + panel.h - 24);
  }

  function draw(state, mission, screen, frame, time, debrief, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#071018';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    const yaw = state.heading + frame.lookX;
    const horizonY = FIELD.horizon + state.pitch * 220 + frame.lookY * 300;
    const camAlt = state.alt + CAMERA.height;
    const focal = CAMERA.focal;
    const centreX = FIELD.width / 2;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    const project = (lat, dist, alt) => {
      const dx = lat - state.lat;
      const dz = dist - state.s;
      const rx = dx * cosY - dz * sinY;
      const rz = dx * sinY + dz * cosY;
      if (rz <= 5) return null;
      const k = focal / rz;
      return { x: centreX + rx * k, y: horizonY + (camAlt - alt) * k, k, rz };
    };

    context.save();
    context.translate(centreX, horizonY + 70);
    context.rotate(-state.roll * 0.4);
    context.translate(-centreX, -(horizonY + 70));

    sky(horizonY, mission);
    sun(horizonY, yaw, mission);
    clouds(horizonY, yaw, time, mission);
    ridges(horizonY, yaw, mission);
    sea(horizonY, time, yaw, mission);
    coast(project, state, time, mission);
    runway(project, state);
    buildings(project, mission);
    islets(project, time);
    gates(project, mission, time);
    birds(project, time);
    context.restore();

    const aircraftY = AIRCRAFT_Y + state.pitch * 70 + Math.sin(time * 0.7) * 2;
    drawAircraft(context, state, time, { x: AIRCRAFT_X, y: aircraftY }, 1);
    rain(mission, time);
    vignette();

    drawHud(context, state, mission, time);

    if (screen === SCREEN_TITLE) drawTitle(state, mission, frame, time, best ?? 0);
    else if (screen === SCREEN_DEBRIEF && debrief) drawDebrief(debrief, frame);
  }

  /** The title screen's mission cards come from the same data the missions do. */
  function setMissionOptions(options) {
    missionOptions.length = 0;
    for (const option of options) missionOptions.push(option);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, setMissionOptions };
}
