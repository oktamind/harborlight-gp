// Harborlight circuit: a closed Catmull-Rom spline through hand-placed
// control points. Everything the race needs (centerline, tangents, arc
// length, item-box rows, boost pads, scenery anchors) is derived here once,
// deterministically, so physics, AI, minimap and rendering all agree.

export const TRACK_WIDTH = 178;
export const WORLD = { minX: -1320, maxX: 1320, minY: -1020, maxY: 1020 };

const CONTROL = [
  [-820, -500], [-320, -660], [240, -600], [700, -710], [960, -390],
  [690, -90], [960, 240], [650, 560], [150, 420], [-260, 660],
  [-720, 520], [-970, 140], [-710, -160],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

const PER_SEGMENT = 44;
export const POINTS = [];
for (let i = 0; i < CONTROL.length; i++) {
  const p0 = CONTROL[(i - 1 + CONTROL.length) % CONTROL.length];
  const p1 = CONTROL[i];
  const p2 = CONTROL[(i + 1) % CONTROL.length];
  const p3 = CONTROL[(i + 2) % CONTROL.length];
  for (let j = 0; j < PER_SEGMENT; j++) {
    const [x, y] = catmull(p0, p1, p2, p3, j / PER_SEGMENT);
    POINTS.push({ x, y, tx: 0, ty: 0, nx: 0, ny: 0, cum: 0, curve: 0 });
  }
}
const N = POINTS.length;
let total = 0;
for (let i = 0; i < N; i++) {
  const a = POINTS[i], b = POINTS[(i + 1) % N];
  a.cum = total;
  total += Math.hypot(b.x - a.x, b.y - a.y);
}
export const TRACK_LENGTH = total;
for (let i = 0; i < N; i++) {
  const prev = POINTS[(i - 2 + N) % N], next = POINTS[(i + 2) % N], p = POINTS[i];
  const dx = next.x - prev.x, dy = next.y - prev.y;
  const len = Math.hypot(dx, dy) || 1;
  p.tx = dx / len; p.ty = dy / len;
  p.nx = -p.ty; p.ny = p.tx;
  const ahead = POINTS[(i + 26) % N];
  p.curve = Math.abs(Math.atan2(ahead.ty, ahead.tx) - Math.atan2(p.ty, p.tx));
  if (p.curve > Math.PI) p.curve = 2 * Math.PI - p.curve;
}

export const pointAt = (index, lateral = 0) => {
  const p = POINTS[((index % N) + N) % N];
  return { x: p.x + p.nx * lateral, y: p.y + p.ny * lateral, angle: Math.atan2(p.ty, p.tx), p };
};

/** Nearest centerline sample near a hint index (window search, wraps). */
export function nearestIndex(x, y, hint) {
  let best = hint, bestD = Infinity;
  for (let d = -46; d <= 46; d++) {
    const i = (((hint + d) % N) + N) % N;
    const p = POINTS[i];
    const dist = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (dist < bestD) { bestD = dist; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

/** Signed arc-length delta between two sample indices, in (-L/2, L/2]. */
export function arcDelta(from, to) {
  let d = POINTS[to].cum - POINTS[from].cum;
  if (d > TRACK_LENGTH / 2) d -= TRACK_LENGTH;
  if (d < -TRACK_LENGTH / 2) d += TRACK_LENGTH;
  return d;
}

// Item boxes: rows of three across the track at five places around the lap.
export const ITEM_ROWS = [0.10, 0.31, 0.52, 0.73, 0.86].map((frac) => {
  const index = Math.floor(frac * N);
  return [-52, 0, 52].map((lateral) => {
    const { x, y } = pointAt(index, lateral);
    return { x, y, index, lateral, taken: 0 };
  });
}).flat();

// Boost pads on the racing line, chevrons painted on the asphalt.
export const BOOST_PADS = [0.205, 0.615, 0.835].map((frac) => {
  const index = Math.floor(frac * N);
  const { x, y, angle } = pointAt(index, 0);
  return { x, y, angle, index };
});

// Deterministic scenery anchors (seeded scatter, kept off the asphalt).
export function seededRandom(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const SCENERY = (() => {
  const rand = seededRandom(20261222);
  const trees = [], tires = [], flags = [], tents = [];
  for (let i = 0; i < 900 && trees.length < 150; i++) {
    const x = WORLD.minX + rand() * (WORLD.maxX - WORLD.minX);
    const y = WORLD.minY + rand() * (WORLD.maxY - WORLD.minY);
    let clear = true;
    for (let j = 0; j < N; j += 6) {
      const p = POINTS[j];
      if ((p.x - x) ** 2 + (p.y - y) ** 2 < 190 ** 2) { clear = false; break; }
    }
    if (clear) trees.push({ x, y, r: 20 + rand() * 26, tone: rand() });
  }
  for (let i = 0; i < N; i += 18) {
    const p = POINTS[i];
    if (p.curve > 0.34) {
      const side = i % 36 === 0 ? 1 : -1;
      tires.push({ x: p.x + p.nx * side * (TRACK_WIDTH / 2 + 34), y: p.y + p.ny * side * (TRACK_WIDTH / 2 + 34) });
    }
    if (i % 72 === 0) {
      flags.push({ x: p.x + p.nx * (TRACK_WIDTH / 2 + 46), y: p.y + p.ny * (TRACK_WIDTH / 2 + 46), hue: (i / 72) % 6 });
      flags.push({ x: p.x - p.nx * (TRACK_WIDTH / 2 + 46), y: p.y - p.ny * (TRACK_WIDTH / 2 + 46), hue: (i / 72 + 3) % 6 });
    }
  }
  for (const [x, y, c] of [[-1150, -820, 0], [-980, -850, 1], [1120, 760, 2], [940, 820, 3], [80, -920, 4], [-80, 920, 5]]) {
    tents.push({ x, y, c });
  }
  return { trees, tires, flags, tents };
})();
