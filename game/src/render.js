// Rendering: a pre-rendered harbor circuit (mown grass, pond, grandstand,
// tents, trees, kerbed asphalt) with dynamic karts, items, particles and a
// full race HUD — position, lap counter, item slot, speed, minimap.

import { POINTS, TRACK_WIDTH, WORLD, ITEM_ROWS, BOOST_PADS, SCENERY } from './track.js';
import { LAPS, ordinal, standings, formatTime } from './game.js';

export const VIEW = { width: 1280, height: 720 };
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const FLAG_COLORS = ['#ef476f', '#ffd166', '#06d6a0', '#4cc9f0', '#9b5de5', '#fb8500'];

let backdrop = null;

function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function trackPath(ctx, offset = 0) {
  ctx.beginPath();
  POINTS.forEach((p, i) => {
    const x = p.x + p.nx * offset, y = p.y + p.ny * offset;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath();
}

function buildBackdrop() {
  const scale = 0.62;
  const w = Math.ceil((WORLD.maxX - WORLD.minX) * scale);
  const h = Math.ceil((WORLD.maxY - WORLD.minY) * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.translate(-WORLD.minX, -WORLD.minY);

  // Harbor water framing the island circuit.
  const water = ctx.createLinearGradient(WORLD.minX, WORLD.minY, WORLD.maxX, WORLD.maxY);
  water.addColorStop(0, '#14608c'); water.addColorStop(0.55, '#0d4a70'); water.addColorStop(1, '#093a5c');
  ctx.fillStyle = water;
  ctx.fillRect(WORLD.minX, WORLD.minY, WORLD.maxX - WORLD.minX, WORLD.maxY - WORLD.minY);
  ctx.strokeStyle = 'rgba(255,255,255,0.13)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 46; i++) {
    const x = WORLD.minX + ((i * 379) % 2640), y = WORLD.minY + ((i * 613) % 2040);
    ctx.beginPath(); ctx.arc(x, y, 26 + (i % 4) * 12, 0.2, 2.4); ctx.stroke();
  }
  // Island grass with mowing stripes.
  ctx.fillStyle = '#3f9e4d';
  rounded(ctx, WORLD.minX + 70, WORLD.minY + 70, WORLD.maxX - WORLD.minX - 140, WORLD.maxY - WORLD.minY - 140, 260);
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let x = WORLD.minX; x < WORLD.maxX; x += 150) {
    ctx.fillStyle = ((x / 150) % 2 === 0) ? 'rgba(255,255,255,0.055)' : 'rgba(0,60,20,0.06)';
    ctx.fillRect(x, WORLD.minY, 150, WORLD.maxY - WORLD.minY);
  }
  // Infield pond + sandy shore.
  ctx.fillStyle = '#e9d8a6';
  ctx.beginPath(); ctx.ellipse(-60, 30, 300, 185, -0.25, 0, Math.PI * 2); ctx.fill();
  const pond = ctx.createRadialGradient(-120, -30, 40, -60, 30, 300);
  pond.addColorStop(0, '#5ec8e6'); pond.addColorStop(1, '#1d7fb8');
  ctx.fillStyle = pond;
  ctx.beginPath(); ctx.ellipse(-60, 30, 272, 160, -0.25, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 4;
  for (const [x, y, r] of [[-170, -10, 46], [30, 70, 60], [-40, -60, 34]]) {
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.42, -0.25, 0.3, 4.6); ctx.stroke();
  }
  ctx.restore();

  // Trees under the track edges, then asphalt stack: runoff, kerbs, surface.
  for (const tree of SCENERY.trees) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(tree.x + 7, tree.y + 10, tree.r, tree.r * 0.72, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = tree.tone < 0.5 ? '#2b7a3b' : '#35934a';
    ctx.beginPath(); ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = tree.tone < 0.5 ? '#3f9e4d' : '#4cb05e';
    ctx.beginPath(); ctx.arc(tree.x - tree.r * 0.28, tree.y - tree.r * 0.3, tree.r * 0.62, 0, Math.PI * 2); ctx.fill();
  }
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  trackPath(ctx); ctx.strokeStyle = '#d9c9a3'; ctx.lineWidth = TRACK_WIDTH + 64; ctx.stroke();
  // Red/white kerbs.
  for (let i = 0; i < POINTS.length; i += 4) {
    const a = POINTS[i], b = POINTS[(i + 4) % POINTS.length];
    ctx.strokeStyle = (i / 4) % 2 === 0 ? '#e63946' : '#f8f9fa';
    ctx.lineWidth = TRACK_WIDTH + 26;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  trackPath(ctx); ctx.strokeStyle = '#3d4451'; ctx.lineWidth = TRACK_WIDTH; ctx.stroke();
  trackPath(ctx); ctx.strokeStyle = '#454e5e'; ctx.lineWidth = TRACK_WIDTH - 26; ctx.stroke();
  // Edge lines + dashed center line.
  for (const side of [-1, 1]) {
    trackPath(ctx, side * (TRACK_WIDTH / 2 - 9));
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5; ctx.stroke();
  }
  ctx.setLineDash([34, 42]);
  trackPath(ctx); ctx.strokeStyle = 'rgba(255,209,102,0.55)'; ctx.lineWidth = 6; ctx.stroke();
  ctx.setLineDash([]);

  // Start/finish checker band + gantry posts.
  const s = POINTS[0];
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.atan2(s.ty, s.tx));
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 12; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(-13 + row * 13, -TRACK_WIDTH / 2 + col * (TRACK_WIDTH / 12), 13, TRACK_WIDTH / 12);
    }
  }
  ctx.fillStyle = '#17324a';
  ctx.fillRect(-9, -TRACK_WIDTH / 2 - 58, 18, 46);
  ctx.fillRect(-9, TRACK_WIDTH / 2 + 12, 18, 46);
  // Start gantry banner spanning the track.
  ctx.fillStyle = '#17324a';
  ctx.fillRect(-16, -TRACK_WIDTH / 2 - 40, 32, TRACK_WIDTH + 80);
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 ? '#ffffff' : '#111111';
    ctx.fillRect(-16, -TRACK_WIDTH / 2 - 40 + i * ((TRACK_WIDTH + 80) / 14), 9, (TRACK_WIDTH + 80) / 14);
    ctx.fillStyle = i % 2 ? '#111111' : '#ffffff';
    ctx.fillRect(7, -TRACK_WIDTH / 2 - 40 + i * ((TRACK_WIDTH + 80) / 14), 9, (TRACK_WIDTH + 80) / 14);
  }
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#ffd166'; ctx.font = `900 25px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('HARBORLIGHT GP', 0, 0);
  ctx.restore();
  ctx.restore();

  // Boost pads: glowing chevrons.
  for (const pad of BOOST_PADS) {
    ctx.save(); ctx.translate(pad.x, pad.y); ctx.rotate(pad.angle);
    ctx.fillStyle = 'rgba(255,133,0,0.30)';
    rounded(ctx, -46, -58, 92, 116, 14); ctx.fill();
    ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    for (const dx of [-26, 2, 30]) {
      ctx.beginPath(); ctx.moveTo(dx - 16, -36); ctx.lineTo(dx + 14, 0); ctx.lineTo(dx - 16, 36); ctx.stroke();
    }
    ctx.restore();
  }

  // Tire stacks on corner outsides.
  for (const tire of SCENERY.tires) {
    for (const [dx, dy, c] of [[0, 0, '#e63946'], [17, 9, '#f8f9fa'], [-15, 11, '#264653']]) {
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(tire.x + dx, tire.y + dy, 15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#22262e';
      ctx.beginPath(); ctx.arc(tire.x + dx, tire.y + dy, 7, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Festival tents + bunting flags.
  for (const tent of SCENERY.tents) {
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(tent.x + 8, tent.y + 34, 74, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f8f9fa'; ctx.fillRect(tent.x - 62, tent.y - 6, 124, 42);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#f8f9fa' : FLAG_COLORS[tent.c];
      ctx.beginPath();
      ctx.moveTo(tent.x - 72 + i * 24, tent.y - 4);
      ctx.lineTo(tent.x - 60 + i * 24, tent.y - 52);
      ctx.lineTo(tent.x - 48 + i * 24, tent.y - 4);
      ctx.closePath(); ctx.fill();
    }
  }
  for (const flag of SCENERY.flags) {
    ctx.strokeStyle = '#5b4632'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(flag.x, flag.y); ctx.lineTo(flag.x, flag.y - 54); ctx.stroke();
    ctx.fillStyle = FLAG_COLORS[flag.hue];
    ctx.beginPath();
    ctx.moveTo(flag.x, flag.y - 54); ctx.lineTo(flag.x + 34, flag.y - 45); ctx.lineTo(flag.x, flag.y - 35);
    ctx.closePath(); ctx.fill();
  }
  // Grandstand by the start line, dotted with a crowd.
  ctx.save(); ctx.translate(-820, -820);
  ctx.fillStyle = '#8d99ae'; rounded(ctx, -240, -70, 480, 140, 16); ctx.fill();
  ctx.fillStyle = '#6c7a90'; rounded(ctx, -240, -70, 480, 34, 16); ctx.fill();
  for (let i = 0; i < 260; i++) {
    const x = -222 + ((i * 67) % 444), y = -24 + ((i * 41) % 82);
    ctx.fillStyle = FLAG_COLORS[i % 6];
    ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#ffffff'; ctx.font = `900 30px ${FONT}`;
  ctx.textAlign = 'center'; ctx.fillText('HARBORLIGHT GP', 0, -44);
  ctx.restore();

  return { canvas, scale };
}

function drawKart(ctx, kart, time) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  ctx.rotate(kart.angle);
  if (kart.star > 0) {
    ctx.fillStyle = `rgba(255,230,109,${0.35 + Math.sin(time * 14) * 0.15})`;
    ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(4, 7, 34, 24, 0, 0, Math.PI * 2); ctx.fill();
  // Wheels.
  ctx.fillStyle = '#171a20';
  for (const [x, y] of [[17, -24], [17, 24], [-19, -25], [-19, 25]]) {
    rounded(ctx, x - 11, y - 7, 22, 14, 5); ctx.fill();
    ctx.fillStyle = '#cfd8dc'; ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#171a20';
  }
  // Body: nose, side pods, rear wing, seat.
  ctx.fillStyle = kart.dark;
  rounded(ctx, -30, -27, 20, 54, 7); ctx.fill();
  ctx.fillStyle = kart.color;
  ctx.beginPath();
  ctx.moveTo(38, 0); ctx.lineTo(18, -17); ctx.lineTo(-14, -21); ctx.lineTo(-26, -12);
  ctx.lineTo(-26, 12); ctx.lineTo(-14, 21); ctx.lineTo(18, 17); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.moveTo(38, 0); ctx.lineTo(16, -6); ctx.lineTo(16, 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = kart.dark;
  rounded(ctx, -8, -15, 24, 30, 8); ctx.fill();
  // Driver: suit, arms, helmet with visor.
  ctx.fillStyle = kart.color;
  ctx.beginPath(); ctx.arc(2, 0, 13, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = kart.dark; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(4, -9); ctx.lineTo(17, -13); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4, 9); ctx.lineTo(17, 13); ctx.stroke();
  ctx.fillStyle = kart.helmet;
  ctx.beginPath(); ctx.arc(3, 0, 11.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.color;
  ctx.fillRect(-8, -3.5, 22, 7);
  ctx.fillStyle = '#14202e';
  ctx.beginPath(); ctx.arc(9, 0, 6.5, -1.15, 1.15); ctx.fill();
  ctx.restore();

  // Name tag + player marker.
  ctx.save();
  ctx.translate(kart.x, kart.y - 52);
  if (kart.isPlayer) {
    const bob = Math.sin(time * 6) * 4;
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.moveTo(-11, -16 + bob); ctx.lineTo(11, -16 + bob); ctx.lineTo(0, -2 + bob); ctx.closePath(); ctx.fill();
  }
  ctx.font = `800 15px ${FONT}`;
  const label = `${kart.place} ${kart.name}`;
  const w = ctx.measureText(label).width + 16;
  ctx.fillStyle = kart.isPlayer ? 'rgba(255,209,102,0.95)' : 'rgba(13,32,46,0.72)';
  rounded(ctx, -w / 2, -2, w, 21, 10); ctx.fill();
  ctx.fillStyle = kart.isPlayer ? '#17324a' : '#ffffff';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 9);
  ctx.restore();
}

function drawItemBox(ctx, box, time) {
  if (box.taken > 0) return;
  const bob = Math.sin(time * 3.4 + box.x * 0.01) * 5;
  ctx.save(); ctx.translate(box.x, box.y + bob);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(0, 26 - bob, 22, 8, 0, 0, Math.PI * 2); ctx.fill();
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 42);
  glow.addColorStop(0, 'rgba(76,201,240,0.75)'); glow.addColorStop(1, 'rgba(76,201,240,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, 42, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(Math.sin(time * 2.2 + box.y * 0.01) * 0.16);
  const grad = ctx.createLinearGradient(-20, -20, 20, 20);
  grad.addColorStop(0, '#7ee8fa'); grad.addColorStop(0.5, '#4cc9f0'); grad.addColorStop(1, '#4361ee');
  ctx.fillStyle = grad;
  rounded(ctx, -21, -21, 42, 42, 10); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.5; ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = `900 30px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 2);
  ctx.restore();
}

function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(10,30,46,${alpha})`;
  rounded(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2; ctx.stroke();
}

function drawMinimap(ctx, race, x, y, w, h) {
  panel(ctx, x, y, w, h, 0.66);
  const sx = (v) => x + 14 + ((v - WORLD.minX) / (WORLD.maxX - WORLD.minX)) * (w - 28);
  const sy = (v) => y + 12 + ((v - WORLD.minY) / (WORLD.maxY - WORLD.minY)) * (h - 24);
  ctx.beginPath();
  POINTS.forEach((p, i) => { if (i === 0) ctx.moveTo(sx(p.x), sy(p.y)); else ctx.lineTo(sx(p.x), sy(p.y)); });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke();
  for (const kart of race.karts) {
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(sx(kart.x), sy(kart.y), kart.isPlayer ? 7 : 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
  }
}

const ITEM_LABEL = { BOOST: 'BOOST', ROCKET: 'ROCKET', OIL: 'OIL', STAR: 'STAR' };
const ITEM_COLOR = { BOOST: '#ffb703', ROCKET: '#ef476f', OIL: '#8d99ae', STAR: '#ffe66d' };

function drawHud(ctx, race, time) {
  const p = race.player;
  ctx.textBaseline = 'alphabetic';
  // Position + lap, top-left.
  panel(ctx, 22, 20, 218, 104);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166'; ctx.font = `900 56px ${FONT}`;
  ctx.fillText(ordinal(p.place), 40, 78);
  ctx.fillStyle = '#ffffff'; ctx.font = `800 21px ${FONT}`;
  ctx.fillText(`of ${race.karts.length}`, 132, 78);
  ctx.font = `900 27px ${FONT}`;
  ctx.fillStyle = p.lap >= LAPS ? '#ffd166' : '#ffffff';
  ctx.fillText(`LAP ${Math.min(p.lap, LAPS)} / ${LAPS}`, 40, 112);
  // Race clock + best lap, top-center.
  panel(ctx, VIEW.width / 2 - 118, 20, 236, 64);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff'; ctx.font = `900 34px ${FONT}`;
  ctx.fillText(formatTime(race.time), VIEW.width / 2, 62);
  ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = `700 15px ${FONT}`;
  ctx.fillText(`BEST LAP ${formatTime(p.bestLap)}`, VIEW.width / 2, 80);
  // Item slot, top-right.
  panel(ctx, VIEW.width - 196, 20, 174, 104);
  ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = `800 15px ${FONT}`;
  ctx.fillText('ITEM · SPACE', VIEW.width - 109, 44);
  if (p.item) {
    const pulse = 1 + Math.sin(time * 7) * 0.05;
    ctx.save(); ctx.translate(VIEW.width - 109, 86); ctx.scale(pulse, pulse);
    ctx.fillStyle = ITEM_COLOR[p.item];
    rounded(ctx, -66, -26, 132, 48, 13); ctx.fill();
    ctx.fillStyle = '#17324a'; ctx.font = `900 26px ${FONT}`;
    ctx.fillText(ITEM_LABEL[p.item], 0, 10);
    ctx.restore();
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3; ctx.setLineDash([8, 7]);
    rounded(ctx, VIEW.width - 175, 60, 132, 48, 13); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = `800 17px ${FONT}`;
    ctx.fillText('grab a ?', VIEW.width - 109, 90);
  }
  // Speed + drift charge, bottom-right.
  panel(ctx, VIEW.width - 216, VIEW.height - 118, 194, 96);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff'; ctx.font = `900 46px ${FONT}`;
  ctx.fillText(String(Math.round(Math.abs(p.speed) * 0.42)), VIEW.width - 92, VIEW.height - 62);
  ctx.font = `800 17px ${FONT}`; ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('km/h', VIEW.width - 42, VIEW.height - 62);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  rounded(ctx, VIEW.width - 196, VIEW.height - 48, 154, 13, 7); ctx.fill();
  if (p.driftCharge > 0) {
    ctx.fillStyle = p.driftCharge > 1.15 ? '#ff8500' : '#4cc9f0';
    rounded(ctx, VIEW.width - 196, VIEW.height - 48, 154 * Math.min(1, p.driftCharge / 1.5), 13, 7); ctx.fill();
  }
  ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = `800 13px ${FONT}`;
  ctx.fillText('DRIFT TURBO', VIEW.width - 196, VIEW.height - 54);
  // Live standings, left edge.
  panel(ctx, 22, 140, 158, 8 * 27 + 16, 0.62);
  standings(race).forEach((kart, i) => {
    const y = 140 + 30 + i * 27;
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(46, y - 6, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = kart.isPlayer ? '#ffd166' : '#ffffff';
    ctx.font = `${kart.isPlayer ? 900 : 700} 17px ${FONT}`;
    ctx.fillText(`${i + 1}. ${kart.name}`, 62, y);
  });
  drawMinimap(ctx, race, 22, VIEW.height - 178, 238, 156);
  // Banners.
  const banner = race.banners[race.banners.length - 1];
  if (banner && race.phase !== 'finished') {
    const a = Math.min(1, banner.t * 5, (banner.life - banner.t) * 2.5);
    ctx.save(); ctx.globalAlpha = Math.max(0, a); ctx.textAlign = 'center';
    ctx.font = `900 64px ${FONT}`;
    ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(10,30,46,0.85)';
    ctx.strokeText(banner.text, VIEW.width / 2, 218);
    ctx.fillStyle = banner.color;
    ctx.fillText(banner.text, VIEW.width / 2, 218);
    if (banner.sub) {
      ctx.font = `800 24px ${FONT}`; ctx.fillStyle = '#ffffff';
      ctx.strokeText(banner.sub, VIEW.width / 2, 254);
      ctx.fillText(banner.sub, VIEW.width / 2, 254);
    }
    ctx.restore();
  }
  if (p.wrongWay > 0.5 && race.phase === 'race') {
    ctx.textAlign = 'center'; ctx.font = `900 40px ${FONT}`;
    ctx.fillStyle = Math.sin(time * 10) > 0 ? '#ef476f' : '#ffffff';
    ctx.fillText('⚠ WRONG WAY', VIEW.width / 2, 320);
  }
}

function drawTitle(ctx, race, time) {
  ctx.fillStyle = 'rgba(6,24,38,0.42)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.font = `900 96px ${FONT}`;
  ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(10,30,46,0.9)';
  ctx.strokeText('HARBORLIGHT GP', VIEW.width / 2, 168);
  const grad = ctx.createLinearGradient(0, 90, 0, 175);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.55, '#ffd166'); grad.addColorStop(1, '#fb8500');
  ctx.fillStyle = grad;
  ctx.fillText('HARBORLIGHT GP', VIEW.width / 2, 168);
  ctx.font = `800 27px ${FONT}`; ctx.fillStyle = '#ffffff';
  ctx.fillText('8 karts · 3 laps · items, drift turbos and one harbor trophy', VIEW.width / 2, 214);
  panel(ctx, VIEW.width / 2 - 330, 448, 660, 150, 0.82);
  ctx.font = `700 22px ${FONT}`; ctx.fillStyle = '#ffffff';
  ctx.fillText('WASD / arrows — drive        SHIFT — drift for mini-turbo', VIEW.width / 2, 492);
  ctx.fillText('SPACE — use item        P pause · M mute · R restart', VIEW.width / 2, 528);
  ctx.fillStyle = '#4cc9f0'; ctx.font = `800 20px ${FONT}`;
  ctx.fillText('Grab ? boxes: BOOST · ROCKET · OIL · STAR shield', VIEW.width / 2, 564);
  ctx.font = `900 21px ${FONT}`;
  ['1 ROOKIE', '2 PRO', '3 LEGEND'].forEach((label, i) => {
    const x = VIEW.width / 2 - 190 + i * 190;
    const active = race.difficulty === i;
    ctx.fillStyle = active ? '#ffd166' : 'rgba(255,255,255,0.16)';
    rounded(ctx, x - 78, 606, 156, 38, 12); ctx.fill();
    ctx.fillStyle = active ? '#17324a' : '#ffffff';
    ctx.fillText(label, x, 632);
  });
  if (Math.sin(time * 4) > -0.25) {
    ctx.font = `900 34px ${FONT}`; ctx.fillStyle = '#ffd166';
    ctx.fillText('PRESS ENTER OR CLICK TO RACE', VIEW.width / 2, 692);
  }
}

function drawCountdown(ctx, race) {
  const n = Math.ceil(race.countdown - 0.6);
  ctx.textAlign = 'center';
  // Start lights.
  panel(ctx, VIEW.width / 2 - 132, 96, 264, 84, 0.85);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = n <= 3 - i ? '#ef476f' : 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(VIEW.width / 2 - 72 + i * 72, 138, 27, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
  }
  if (n >= 1 && n <= 3) {
    ctx.font = `900 130px ${FONT}`;
    ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(10,30,46,0.9)';
    ctx.strokeText(String(n), VIEW.width / 2, 360);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(n), VIEW.width / 2, 360);
  }
}

function drawResults(ctx, race) {
  ctx.fillStyle = 'rgba(6,24,38,0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const p = race.player;
  panel(ctx, VIEW.width / 2 - 300, 92, 600, 500, 0.9);
  ctx.textAlign = 'center';
  ctx.font = `900 58px ${FONT}`;
  ctx.fillStyle = p.place === 1 ? '#ffd166' : '#ffffff';
  ctx.fillText(p.place === 1 ? '🏆 YOU WIN!' : `FINISHED ${ordinal(p.place).toUpperCase()}`, VIEW.width / 2, 168);
  ctx.font = `800 21px ${FONT}`; ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(`Race time ${formatTime(p.finishTime)} · Best lap ${formatTime(p.bestLap)}`, VIEW.width / 2, 202);
  standings(race).forEach((kart, i) => {
    const y = 252 + i * 38;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,209,102,0.22)';
      rounded(ctx, VIEW.width / 2 - 258, y - 27, 516, 36, 10); ctx.fill();
    }
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(VIEW.width / 2 - 218, y - 8, 11, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = kart.isPlayer ? '#ffd166' : '#ffffff';
    ctx.font = `${kart.isPlayer ? 900 : 700} 24px ${FONT}`;
    ctx.fillText(`${i + 1}.  ${kart.name}`, VIEW.width / 2 - 192, y);
    ctx.textAlign = 'right';
    ctx.font = `700 21px ${FONT}`; ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText(kart.finished ? formatTime(kart.finishTime) : `Lap ${Math.min(kart.lap, LAPS)}`, VIEW.width / 2 + 238, y);
    ctx.textAlign = 'center';
  });
  ctx.font = `900 26px ${FONT}`; ctx.fillStyle = '#ffd166';
  ctx.fillText('PRESS R OR CLICK TO RACE AGAIN', VIEW.width / 2, 562);
}

export function render(ctx, race, camera, time, paused) {
  if (!backdrop) backdrop = buildBackdrop();
  ctx.fillStyle = '#0d4a70';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const zoom = 0.86;
  const shakeX = race.cameraShake ? (Math.random() - 0.5) * race.cameraShake : 0;
  const shakeY = race.cameraShake ? (Math.random() - 0.5) * race.cameraShake : 0;
  ctx.save();
  ctx.translate(VIEW.width / 2 + shakeX, VIEW.height / 2 + shakeY);
  ctx.scale(zoom, zoom);
  ctx.translate(-camera.x, -camera.y);
  ctx.drawImage(
    backdrop.canvas,
    (camera.x - VIEW.width / zoom / 2 - WORLD.minX) * backdrop.scale,
    (camera.y - VIEW.height / zoom / 2 - WORLD.minY) * backdrop.scale,
    (VIEW.width / zoom) * backdrop.scale,
    (VIEW.height / zoom) * backdrop.scale,
    camera.x - VIEW.width / zoom / 2,
    camera.y - VIEW.height / zoom / 2,
    VIEW.width / zoom,
    VIEW.height / zoom,
  );
  // Oil slicks.
  for (const oil of race.oils) {
    ctx.fillStyle = 'rgba(18,18,28,0.88)';
    ctx.beginPath(); ctx.ellipse(oil.x, oil.y, 30, 21, oil.x * 0.01, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(120,90,200,0.5)';
    ctx.beginPath(); ctx.ellipse(oil.x - 7, oil.y - 5, 13, 7, 0.4, 0, Math.PI * 2); ctx.fill();
  }
  for (const box of ITEM_ROWS) drawItemBox(ctx, box, time);
  // Particles under karts, then karts sorted by y.
  for (const part of race.particles) {
    ctx.globalAlpha = Math.max(0, 1 - part.t / part.life);
    ctx.fillStyle = part.color;
    ctx.beginPath(); ctx.arc(part.x, part.y, part.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const kart of [...race.karts].sort((a, b) => a.y - b.y)) drawKart(ctx, kart, time);
  // Rockets.
  for (const rocket of race.rockets) {
    ctx.save(); ctx.translate(rocket.x, rocket.y); ctx.rotate(rocket.angle);
    ctx.fillStyle = '#f8f9fa'; rounded(ctx, -16, -7, 30, 14, 7); ctx.fill();
    ctx.fillStyle = '#ef476f';
    ctx.beginPath(); ctx.moveTo(14, -7); ctx.lineTo(28, 0); ctx.lineTo(14, 7); ctx.closePath(); ctx.fill();
    ctx.fillRect(-20, -13, 9, 7); ctx.fillRect(-20, 6, 9, 7);
    ctx.fillStyle = '#ffb703';
    ctx.beginPath(); ctx.moveTo(-16, -5); ctx.lineTo(-34 - Math.random() * 12, 0); ctx.lineTo(-16, 5); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  if (race.phase === 'title') drawTitle(ctx, race, time);
  else {
    drawHud(ctx, race, time);
    if (race.phase === 'countdown') drawCountdown(ctx, race);
    if (race.phase === 'finished') drawResults(ctx, race);
  }
  if (paused) {
    ctx.fillStyle = 'rgba(6,24,38,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center'; ctx.font = `900 64px ${FONT}`; ctx.fillStyle = '#ffffff';
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
    ctx.font = `800 24px ${FONT}`;
    ctx.fillText('P to resume · R to restart', VIEW.width / 2, VIEW.height / 2 + 46);
  }
}
