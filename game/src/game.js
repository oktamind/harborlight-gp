// Race simulation: 8 karts, 3 laps, arcade physics, drift mini-turbo,
// item boxes (boost / rocket / oil / star shield), boost pads and AI rivals
// that follow the racing line with per-driver skill and mild rubber-banding.
// Pure simulation — rendering lives in render.js, input in main.js.

import { POINTS, TRACK_LENGTH, TRACK_WIDTH, ITEM_ROWS, BOOST_PADS, pointAt, nearestIndex, arcDelta, seededRandom } from './track.js';

export const LAPS = 3;
export const ITEMS = { BOOST: 'BOOST', ROCKET: 'ROCKET', OIL: 'OIL', STAR: 'STAR' };
export const RACERS = [
  { name: 'YOU', color: '#22c3ee', dark: '#0e7ea6', helmet: '#ffffff' },
  { name: 'RUBY', color: '#ef476f', dark: '#b81f47', helmet: '#ffd166' },
  { name: 'SOL', color: '#ffb703', dark: '#c47f02', helmet: '#073b4c' },
  { name: 'MINT', color: '#06d6a0', dark: '#04926d', helmet: '#ffffff' },
  { name: 'VERA', color: '#9b5de5', dark: '#6d34b8', helmet: '#f1fa8c' },
  { name: 'BRUNO', color: '#f3722c', dark: '#b54d14', helmet: '#ffffff' },
  { name: 'KIKO', color: '#4cc9f0', dark: '#2a86ad', helmet: '#ef476f' },
  { name: 'LUNA', color: '#e0aaff', dark: '#9d4edd', helmet: '#10002b' },
];

const TOP_SPEED = 430;          // world units / second on asphalt
const ACCEL = 360;
const BRAKE = 560;
const REVERSE = 130;

export const DIFFICULTIES = [
  { name: 'ROOKIE', skill: 0.94 },
  { name: 'PRO', skill: 1.0 },
  { name: 'LEGEND', skill: 1.06 },
];

export function createRace(seed = 1, difficulty = 1) {
  const rand = seededRandom(seed * 7919 + 13);
  const karts = RACERS.map((r, i) => {
    // Starting grid: two columns behind the start line, player in P5 —
    // close enough to fight for the lead, far enough to earn it.
    const slot = [4, 0, 1, 2, 3, 5, 6, 7][i];
    const row = Math.floor(slot / 2), col = slot % 2;
    const back = 14 + row * 13;
    const { x, y, angle } = pointAt(-back, col === 0 ? -42 : 42);
    return {
      ...r, id: i, isPlayer: i === 0,
      x, y, angle, vx: 0, vy: 0, speed: 0,
      index: ((POINTS.length - back) % POINTS.length), prog: -row * 86 - 40,
      lap: 1, lapStart: 0, bestLap: null, finished: false, finishTime: null,
      item: null, itemTimer: 0, boost: 0, star: 0, spin: 0, spinDir: 1,
      drift: 0, driftDir: 0, driftCharge: 0, offTrack: false, wrongWay: 0,
      skill: i === 0 ? 1 : (0.855 + rand() * 0.075) * DIFFICULTIES[difficulty].skill,
      laneBias: (rand() - 0.5) * 74, lanePhase: rand() * Math.PI * 2,
      aiItemDelay: 1 + rand() * 3, place: slot + 1, bumpCooldown: 0,
    };
  });
  for (const box of ITEM_ROWS) box.taken = 0;
  return {
    phase: 'title',           // title | countdown | race | finished
    countdown: 0, time: 0, karts, player: karts[0],
    rockets: [], oils: [], particles: [], banners: [],
    rand, seed, difficulty, cameraShake: 0, events: [],
  };
}

export function startCountdown(race) {
  race.phase = 'countdown';
  race.countdown = 3.6;
  race.events.push('countdown');
}

function banner(race, text, sub = '', color = '#ffffff') {
  race.banners.push({ text, sub, color, t: 0, life: 2.4 });
}

function burst(race, x, y, color, count, speed = 130, life = 0.6, size = 5) {
  for (let i = 0; i < count; i++) {
    const a = race.rand() * Math.PI * 2, v = speed * (0.3 + race.rand() * 0.8);
    race.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      t: 0, life: life * (0.6 + race.rand() * 0.7), color, size: size * (0.6 + race.rand()),
    });
  }
}

function rollItem(race, kart) {
  const r = race.rand();
  if (kart.place <= 2) return r < 0.45 ? ITEMS.OIL : r < 0.8 ? ITEMS.BOOST : ITEMS.STAR;
  if (kart.place <= 5) return r < 0.4 ? ITEMS.BOOST : r < 0.7 ? ITEMS.ROCKET : r < 0.88 ? ITEMS.OIL : ITEMS.STAR;
  return r < 0.42 ? ITEMS.ROCKET : r < 0.78 ? ITEMS.BOOST : ITEMS.STAR;
}

export function useItem(race, kart) {
  if (!kart.item || kart.spin > 0 || race.phase !== 'race') return;
  const item = kart.item;
  kart.item = null;
  if (item === ITEMS.BOOST) {
    kart.boost = Math.max(kart.boost, 2.1);
    burst(race, kart.x, kart.y, '#ffb703', 16, 160, 0.5, 6);
    if (kart.isPlayer) race.events.push('boost');
  } else if (item === ITEMS.STAR) {
    kart.star = 7;
    burst(race, kart.x, kart.y, '#ffe66d', 22, 180, 0.8, 6);
    if (kart.isPlayer) race.events.push('pickup');
  } else if (item === ITEMS.OIL) {
    race.oils.push({
      x: kart.x - Math.cos(kart.angle) * 44, y: kart.y - Math.sin(kart.angle) * 44,
      owner: kart.id, age: 0,
    });
    if (kart.isPlayer) race.events.push('click');
  } else if (item === ITEMS.ROCKET) {
    race.rockets.push({
      x: kart.x + Math.cos(kart.angle) * 40, y: kart.y + Math.sin(kart.angle) * 40,
      angle: kart.angle, speed: 640, owner: kart.id, t: 0,
    });
    if (kart.isPlayer) race.events.push('rocket');
  }
}

function spinOut(race, kart, cause) {
  if (kart.star > 0 || kart.spin > 0) return false;
  kart.spin = 1.15;
  kart.spinDir = race.rand() < 0.5 ? -1 : 1;
  kart.boost = 0; kart.drift = 0; kart.driftCharge = 0;
  burst(race, kart.x, kart.y, '#ffffff', 14, 150, 0.55, 5);
  if (kart.isPlayer) { race.events.push('spin'); race.cameraShake = 7; banner(race, cause, '', '#ef476f'); }
  return true;
}

/** AI steering: chase a point ahead on the racing line, brake for curves. */
export function aiControl(race, kart, dt) {
  const look = 16 + Math.abs(kart.speed) * 0.055;
  const lane = kart.laneBias + Math.sin(race.time * 0.35 + kart.lanePhase) * 26;
  const target = pointAt(kart.index + Math.round(look), lane);
  let want = Math.atan2(target.y - kart.y, target.x - kart.x);
  // Steer around oil slicks and slower karts directly ahead.
  for (const oil of race.oils) {
    const dx = oil.x - kart.x, dy = oil.y - kart.y;
    if (dx * dx + dy * dy < 130 ** 2 && Math.cos(Math.atan2(dy, dx) - kart.angle) > 0.6) {
      want += (Math.sin(Math.atan2(dy, dx) - kart.angle) > 0 ? -0.55 : 0.55);
    }
  }
  let diff = want - kart.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const curveAhead = POINTS[(kart.index + 30) % POINTS.length].curve;
  const playerGap = race.player.prog - kart.prog;
  const rubber = kart.isPlayer ? 1 : Math.max(0.965, Math.min(1.045, 1 + playerGap / 26000));
  const top = TOP_SPEED * kart.skill * rubber * (curveAhead > 0.62 ? 0.66 : curveAhead > 0.42 ? 0.8 : 1);
  const control = {
    steer: Math.max(-1, Math.min(1, diff * 2.4)),
    throttle: kart.speed < top ? 1 : 0,
    brake: kart.speed > top + 46,
    drift: Math.abs(diff) > 0.62 && kart.speed > 300,
  };
  if (!kart.isPlayer && kart.item) {
    kart.aiItemDelay -= dt;
    if (kart.aiItemDelay <= 0) { useItem(race, kart); kart.aiItemDelay = 2 + race.rand() * 4; }
  }
  return control;
}

function stepKart(race, kart, control, dt) {
  const racing = race.phase === 'race';
  kart.boost = Math.max(0, kart.boost - dt);
  kart.star = Math.max(0, kart.star - dt);
  kart.bumpCooldown = Math.max(0, kart.bumpCooldown - dt);

  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += kart.spinDir * 9.5 * dt;
    kart.speed *= Math.pow(0.12, dt);
  } else if (racing && !kart.finished) {
    const speedRatio = Math.min(1, Math.abs(kart.speed) / TOP_SPEED);
    // Drift: hold drift while steering at speed to charge a mini-turbo.
    if (control.drift && Math.abs(control.steer) > 0.25 && kart.speed > 205 && !kart.offTrack) {
      if (kart.drift === 0) kart.driftDir = Math.sign(control.steer);
      kart.drift = 1;
      kart.driftCharge = Math.min(1.6, kart.driftCharge + dt * 1.3);
      if (race.rand() < 0.75) {
        race.particles.push({
          x: kart.x - Math.cos(kart.angle) * 22, y: kart.y - Math.sin(kart.angle) * 22,
          vx: -kart.vx * 0.25 + (race.rand() - 0.5) * 60, vy: -kart.vy * 0.25 + (race.rand() - 0.5) * 60,
          t: 0, life: 0.45, color: kart.driftCharge > 1.15 ? '#ff8500' : kart.driftCharge > 0.55 ? '#4cc9f0' : '#e8f6ff', size: 5,
        });
      }
    } else {
      if (kart.drift && kart.driftCharge > 0.55) {
        kart.boost = Math.max(kart.boost, kart.driftCharge > 1.15 ? 1.5 : 0.85);
        if (kart.isPlayer) race.events.push('boost');
      }
      kart.drift = 0; kart.driftCharge = 0;
    }
    const steerPower = (kart.drift ? 2.55 : 1.95) * (0.35 + 0.65 * speedRatio);
    kart.angle += control.steer * steerPower * dt * (kart.speed < 0 ? -1 : 1);
    const top = (kart.offTrack ? 205 : TOP_SPEED) * (kart.boost > 0 ? 1.34 : kart.star > 0 ? 1.12 : 1);
    if (control.throttle) kart.speed += ACCEL * (kart.boost > 0 ? 1.5 : 1) * dt;
    if (control.brake) kart.speed -= (kart.speed > 12 ? BRAKE : ACCEL * 0.7) * dt;
    kart.speed = Math.max(-REVERSE, Math.min(top, kart.speed));
    if (!control.throttle && !control.brake) kart.speed *= Math.pow(0.55, dt);
    if (kart.offTrack && kart.speed > 205) kart.speed *= Math.pow(0.35, dt);
    if (kart.drift) kart.speed *= Math.pow(0.82, dt);
  } else if (kart.finished) {
    kart.speed *= Math.pow(0.5, dt);
  }

  // Velocity blends toward heading — drift keeps sideways slide.
  const grip = kart.drift ? 3.2 : 9;
  const tx = Math.cos(kart.angle) * kart.speed, ty = Math.sin(kart.angle) * kart.speed;
  const blend = 1 - Math.exp(-grip * dt);
  kart.vx += (tx - kart.vx) * blend;
  kart.vy += (ty - kart.vy) * blend;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;

  // Track position, lap and progress.
  const near = nearestIndex(kart.x, kart.y, kart.index);
  const delta = arcDelta(kart.index, near.index);
  kart.index = near.index;
  kart.offTrack = near.dist > TRACK_WIDTH / 2 + 6;
  if (near.dist > TRACK_WIDTH / 2 + 120) {
    // Soft tire wall: push back toward the asphalt, scrub speed.
    const p = POINTS[kart.index];
    const dx = kart.x - p.x, dy = kart.y - p.y, d = Math.hypot(dx, dy) || 1;
    const limit = TRACK_WIDTH / 2 + 120;
    kart.x = p.x + (dx / d) * limit;
    kart.y = p.y + (dy / d) * limit;
    kart.speed *= 0.72;
  }
  if (racing) {
    kart.prog += delta;
    kart.wrongWay = delta < -2 && kart.speed > 60 ? kart.wrongWay + dt : 0;
    const lapNow = Math.floor(kart.prog / TRACK_LENGTH) + 1;
    if (lapNow > kart.lap && !kart.finished) {
      const lapTime = race.time - kart.lapStart;
      if (lapTime > 5 && (kart.bestLap === null || lapTime < kart.bestLap)) kart.bestLap = lapTime;
      kart.lapStart = race.time;
      kart.lap = lapNow;
      if (kart.isPlayer) {
        race.events.push('lap');
        if (lapNow === LAPS) banner(race, 'FINAL LAP!', 'Bring it home', '#ffd166');
        else if (lapNow < LAPS) banner(race, `LAP ${lapNow} / ${LAPS}`, '', '#ffffff');
      }
      if (lapNow > LAPS) {
        kart.finished = true;
        kart.finishTime = race.time;
        if (kart.isPlayer) finishRace(race);
      }
    }
  }

  // Boost pads + item boxes.
  if (racing && !kart.finished) {
    for (const pad of BOOST_PADS) {
      if ((pad.x - kart.x) ** 2 + (pad.y - kart.y) ** 2 < 62 ** 2 && kart.boost < 0.7) {
        kart.boost = 1.15;
        if (kart.isPlayer) race.events.push('boost');
      }
    }
    if (!kart.item) {
      for (const box of ITEM_ROWS) {
        if (box.taken <= 0 && (box.x - kart.x) ** 2 + (box.y - kart.y) ** 2 < 46 ** 2) {
          box.taken = 6;
          kart.item = rollItem(race, kart);
          burst(race, box.x, box.y, '#4cc9f0', 12, 120, 0.5, 5);
          if (kart.isPlayer) { race.events.push('pickup'); banner(race, kart.item === 'STAR' ? 'STAR SHIELD!' : `${kart.item}!`, 'Space to use', '#4cc9f0'); }
          break;
        }
      }
    }
    for (const oil of race.oils) {
      if (oil.age > 0.8 && oil.owner !== kart.id && (oil.x - kart.x) ** 2 + (oil.y - kart.y) ** 2 < 40 ** 2) {
        if (spinOut(race, kart, 'OIL SLICK!')) oil.age = -999;
      }
    }
  }
  if (kart.boost > 0 && race.rand() < 0.9) {
    race.particles.push({
      x: kart.x - Math.cos(kart.angle) * 30, y: kart.y - Math.sin(kart.angle) * 30,
      vx: -kart.vx * 0.45, vy: -kart.vy * 0.45, t: 0, life: 0.32,
      color: race.rand() < 0.5 ? '#ffb703' : '#fb8500', size: 8,
    });
  }
  if (kart.star > 0 && race.rand() < 0.8) {
    race.particles.push({
      x: kart.x + (race.rand() - 0.5) * 56, y: kart.y + (race.rand() - 0.5) * 56,
      vx: 0, vy: -40, t: 0, life: 0.5, color: '#ffe66d', size: 5,
    });
  }
}

function finishRace(race) {
  race.phase = 'finished';
  race.events.push('fanfare');
  const p = race.player;
  banner(race, p.place === 1 ? 'YOU WIN!' : `FINISH — ${ordinal(p.place)}`, p.place === 1 ? 'Harborlight champion' : 'Press R to race again', '#ffd166');
  for (let i = 0; i < 5; i++) {
    burst(race, p.x + (race.rand() - 0.5) * 420, p.y - 120 - race.rand() * 160,
      ['#ef476f', '#ffd166', '#06d6a0', '#4cc9f0', '#9b5de5'][i], 42, 260, 1.3, 6);
  }
}

export const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 10 > 3 || (n % 100 >= 11 && n % 100 <= 13) ? 0 : n % 10]}`;

export function standings(race) {
  return [...race.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.prog - a.prog;
  });
}

export function stepRace(race, playerControl, dt) {
  race.events.length = 0;
  for (const b of race.banners) b.t += dt;
  race.banners = race.banners.filter((b) => b.t < b.life);
  for (const p of race.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; }
  race.particles = race.particles.filter((p) => p.t < p.life);
  race.cameraShake = Math.max(0, race.cameraShake - dt * 22);
  for (const box of ITEM_ROWS) box.taken = Math.max(0, box.taken - dt);
  for (const oil of race.oils) oil.age += dt;
  race.oils = race.oils.filter((o) => o.age > -100 && o.age < 26);

  if (race.phase === 'countdown') {
    const before = Math.ceil(race.countdown);
    race.countdown -= dt;
    const after = Math.ceil(race.countdown);
    if (after !== before && after >= 1) race.events.push('beep');
    if (race.countdown <= 0.6 && race.phase === 'countdown') {
      race.phase = 'race';
      race.events.push('go');
      banner(race, 'GO!', '', '#06d6a0');
      for (const k of race.karts) k.lapStart = 0;
    }
    return;
  }
  if (race.phase !== 'race' && race.phase !== 'finished') return;
  if (race.phase === 'race') race.time += dt;

  for (const kart of race.karts) {
    const control = kart.isPlayer && !kart.finished
      ? playerControl
      : aiControl(race, kart, dt);
    stepKart(race, kart, control, dt);
  }

  // Kart-to-kart bumps; a star kart spins anyone it touches.
  for (let i = 0; i < race.karts.length; i++) {
    for (let j = i + 1; j < race.karts.length; j++) {
      const a = race.karts[i], b = race.karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 52 ** 2 || d2 === 0) continue;
      const d = Math.sqrt(d2), push = (52 - d) / 2;
      a.x -= (dx / d) * push; a.y -= (dy / d) * push;
      b.x += (dx / d) * push; b.y += (dy / d) * push;
      if (a.star > 0 && b.star <= 0) spinOut(race, b, 'STAR HIT!');
      else if (b.star > 0 && a.star <= 0) spinOut(race, a, 'STAR HIT!');
      else if (a.bumpCooldown === 0 && Math.abs(a.speed - b.speed) > 130) {
        const slower = a.speed < b.speed ? a : b;
        slower.speed *= 0.82;
        a.bumpCooldown = b.bumpCooldown = 0.5;
        if (a.isPlayer || b.isPlayer) { race.events.push('bump'); race.cameraShake = Math.max(race.cameraShake, 3); }
      }
    }
  }

  // Rockets home toward the nearest kart ahead of their owner.
  for (const rocket of race.rockets) {
    rocket.t += dt;
    let target = null, best = Infinity;
    for (const kart of race.karts) {
      if (kart.id === rocket.owner || kart.finished) continue;
      const d = (kart.x - rocket.x) ** 2 + (kart.y - rocket.y) ** 2;
      if (d < best) { best = d; target = kart; }
    }
    if (target && best < 620 ** 2) {
      let diff = Math.atan2(target.y - rocket.y, target.x - rocket.x) - rocket.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rocket.angle += Math.max(-2.6 * dt, Math.min(2.6 * dt, diff));
    }
    rocket.x += Math.cos(rocket.angle) * rocket.speed * dt;
    rocket.y += Math.sin(rocket.angle) * rocket.speed * dt;
    race.particles.push({ x: rocket.x, y: rocket.y, vx: 0, vy: 0, t: 0, life: 0.3, color: '#ffd166', size: 5 });
    if (target && best < 44 ** 2) {
      if (spinOut(race, target, 'ROCKETED!')) burst(race, target.x, target.y, '#fb8500', 26, 220, 0.7, 7);
      rocket.t = 99;
    }
    const near = nearestIndex(rocket.x, rocket.y, race.karts[rocket.owner].index);
    if (near.dist > TRACK_WIDTH / 2 + 130) rocket.t = 99;
  }
  race.rockets = race.rockets.filter((r) => r.t < 4);

  standings(race).forEach((kart, i) => { kart.place = i + 1; });
}

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined) return '--:--.-';
  const m = Math.floor(seconds / 60), s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
