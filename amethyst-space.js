// Spatial vocabulary and 27 non-window species for the shared stage.
var EyesSpace = (function(stage) {
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const smooth = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
const pulse = (t, at, width) => Math.exp(-(((t - at) / width) ** 2));
const mix = (a, b, t) => Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t;
const rgb = (c, a = 1) => [c[0], c[1], c[2], clamp(a)];
const css = c => 'rgba(' + c.join(',') + ')';

const white = [255, 255, 255];
const cyan = [92, 243, 255], gold = [255, 200, 104], coral = [255, 115, 106];
const mint = [95, 255, 193], lilac = [211, 168, 255], rose = [255, 164, 208];
const peach = [255, 196, 170];

// Chroma-preserving jewel deepening on light backdrops so warm colors never turn muddy.
function ink(c, night) {
  const hi = Math.max(c[0], c[1], c[2]), lo = Math.min(c[0], c[1], c[2]), d = hi - lo;
  if (d <= 5) return mix(c, white, .15 * night);
  const newLo = lo * .42, newHi = hi * .86;
  const jewel = c.map(v => newLo + (v - lo) / d * (newHi - newLo));
  const bright = mix(c, white, .16);
  return mix(jewel, bright, night);
}

function inkBase(night) {
  return mix([47, 41, 113], [222, 233, 255], night);
}

function path(ctx, points, fill, stroke, width = 1) {
  if (!points || points.length < 2) return;
  if (ctx.mesh) {
    if (fill && points.length >= 3) ctx.mesh.addPath(points, fill, 0, ctx.globalAlpha);
    if (stroke) ctx.mesh.addPath(points, stroke, width, ctx.globalAlpha);
    return;
  }
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  if (fill && points.length >= 3) {
    ctx.closePath();
    ctx.fillStyle = Array.isArray(fill) ? css(fill) : fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = Array.isArray(stroke) ? css(stroke) : stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function poly(ctx, points, fill, stroke, width = 1) {
  if (fill) path(ctx, points, fill, null, 0);
  if (stroke) path(ctx, [...points, points[0]], null, stroke, width);
}

function gradient(ctx, p0, p1, colors) {
  if (ctx.mesh) return {start: p0, end: p1, colors};
  const g = ctx.createLinearGradient(p0[0], p0[1], p1[0], p1[1]);
  colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), css(c)));
  return g;
}

function camera(engine, frame) {
  const {layout: l, width, height} = engine;
  const k = frame.unit;
  const station = Math.min(width * .5 / k - 92, 306);
  const floor = (height - l.centerY) / k;
  const a = frame.face.yaw * .55;
  const b = frame.face.pitch * .5;
  const ca = Math.cos(a), sa = Math.sin(a);
  const cb = Math.cos(b), sb = Math.sin(b);
  const point = ([x, y, z = 0]) => {
    const mz = z * 200;
    const x1 = x * ca + mz * sa;
    const z1 = mz * ca - x * sa;
    const y1 = y * cb + z1 * sb;
    const z2 = z1 * cb - y * sb;
    const d = 850 / Math.max(220, 850 - z2);
    return [l.centerX + x1 * d * k, l.centerY + y1 * d * k];
  };
  const scaleAt = ([x, y, z = 0]) => {
    const mz = z * 200;
    const z1 = mz * ca - x * sa;
    const z2 = z1 * cb - y * sb;
    return 850 / Math.max(220, 850 - z2) * k;
  };
  return {point, scaleAt, k, station, floor, night: frame.night, cx: l.centerX, cy: l.centerY};
}

// Shared frosted glass polygon with directional 1px rim and sliding catchlight.
function glassSheet(ctx, cam, quad3d, color, focus, beat = 0) {
  const pts = quad3d.map(cam.point);
  const n = cam.night;
  const c = ink(color, n);
  const body = gradient(ctx, pts[0], pts[2], [
    rgb(mix(white, [166, 194, 255], n), .52 - n * .31),
    rgb(mix([185, 201, 255], [82, 80, 146], n), .3 + .06 * focus),
    rgb(mix(white, c, .35 + n * .45), .38 - n * .18),
  ]);
  const edge = gradient(ctx, pts[0], pts[2], [
    rgb(mix(c, cyan, .4), .75 + .2 * focus),
    rgb(white, .85),
    rgb(c, .65 + .25 * focus),
    rgb(mix(c, gold, .45), .7),
  ]);
  poly(ctx, pts, body, edge, (.85 + .65 * focus) * cam.k);
  const u = .5 + .32 * Math.sin(beat * 1.7);
  const g0 = mix(pts[0], pts[1], Math.max(0, u - .16));
  const g1 = mix(pts[0], pts[1], Math.min(1, u + .16));
  const gMid = mix(g0, g1, .5);
  path(ctx, [g0, gMid, g1], null, gradient(ctx, g0, g1, [
    rgb(white, 0), rgb(white, .55 + .45 * focus), rgb(white, 0),
  ]), 1.6 * cam.k);
  return pts;
}

// Fine optical line with a fainter wide companion glow.
function filament(ctx, cam, pts3d, color, alpha = .9, width = 1.4) {
  const pts = pts3d.map(cam.point);
  const c = ink(color, cam.night);
  path(ctx, pts, null, rgb(c, alpha * (.22 + .1 * cam.night)), width * 2.5 * cam.k);
  path(ctx, pts, null, rgb(mix(c, white, .32 * cam.night), alpha), width * cam.k);
  return pts;
}

// Layered concentric 20-gons approximating a soft glow without radial gradients.
function halo(ctx, cam, c3d, r, color, alpha = .6, layers = 5, squash = 1) {
  const c = ink(color, cam.night);
  const cap = cam.night < .5 ? .22 : .34;
  const peak = Math.min(cap, alpha * cap);
  for (let l = layers; l >= 1; l--) {
    const frac = l / layers;
    const rad = r * frac;
    const pts = [];
    for (let i = 0; i < 20; i++) {
      const ang = i * Math.PI * 2 / 20;
      pts.push(cam.point([c3d[0] + Math.cos(ang) * rad, c3d[1] + Math.sin(ang) * rad * squash, c3d[2] || 0]));
    }
    path(ctx, pts, rgb(c, peak * (1.2 - frac * .82) * (1.4 / layers)), null, 0);
  }
}

// Four-point star made from two crossed convex diamonds.
function glint(ctx, [sx, sy], r, color, alpha = .9, rot = 0) {
  const w = r * .24;
  const c = Math.cos(rot), s = Math.sin(rot);
  const put = (dx, dy) => [sx + dx * c - dy * s, sy + dx * s + dy * c];
  path(ctx, [put(-r, 0), put(0, -w), put(r, 0), put(0, w)], rgb(color, alpha), null, 0);
  path(ctx, [put(0, -r), put(w, 0), put(0, r), put(-w, 0)], rgb(color, alpha), null, 0);
}

// 3D diamond/octahedral crystal with lit facets and crisp edges.
function prism(ctx, cam, c3d, size, rot, color, alpha = 1) {
  const [cx, cy, cz = 0] = c3d;
  const top = [cx, cy - size * 1.15, cz];
  const bot = [cx, cy + size * 1.15, cz];
  const eq = [];
  for (let i = 0; i < 4; i++) {
    const a = rot + i * Math.PI * .5;
    eq.push([cx + Math.cos(a) * size * .82, cy, cz + Math.sin(a) * size * .82 / 200]);
  }
  const c = ink(color, cam.night);
  const faces = [];
  for (let i = 0; i < 4; i++) {
    const a = eq[i], b = eq[(i + 1) % 4];
    const midZ = (a[2] + b[2]) * .5;
    if (midZ - cz < -.02 * size / 200) continue;
    const shade = .42 + .38 * ((a[0] - cx) / (-size * 1.2) + .5);
    faces.push({pts: [top, a, b], shade: clamp(shade + .25), z: midZ + .01});
    faces.push({pts: [bot, b, a], shade: clamp(shade - .18), z: midZ});
  }
  if (!faces.length) {
    for (let i = 0; i < 2; i++) {
      faces.push({pts: [top, eq[i], eq[(i + 1) % 4]], shade: .65, z: 0});
      faces.push({pts: [bot, eq[(i + 1) % 4], eq[i]], shade: .4, z: 0});
    }
  }
  faces.sort((u, v) => u.z - v.z);
  for (const f of faces) {
    const p2 = f.pts.map(cam.point);
    const area = (p2[1][0] - p2[0][0]) * (p2[2][1] - p2[0][1]) - (p2[1][1] - p2[0][1]) * (p2[2][0] - p2[0][0]);
    if (Math.abs(area) < .5) continue;
    const fill = rgb(mix(c, white, f.shade * .55), alpha * (.48 + .35 * f.shade));
    poly(ctx, p2, fill, rgb(mix(white, c, .35), alpha * .85), .9 * cam.k);
  }
}

// Tapered 3D ribbon made of convex quads along a centerline.
function ribbon(ctx, cam, centerline3d, widthFn, color, alphaFn) {
  if (centerline3d.length < 2) return;
  const pts2 = centerline3d.map(cam.point);
  const c = ink(color, cam.night);
  const n = pts2.length;
  const edges = [];
  for (let i = 0; i < n; i++) {
    const prev = pts2[Math.max(0, i - 1)], next = pts2[Math.min(n - 1, i + 1)];
    const dx = next[0] - prev[0], dy = next[1] - prev[1];
    const len = Math.max(1e-3, Math.hypot(dx, dy));
    const nx = -dy / len, ny = dx / len;
    const w = widthFn(i / (n - 1)) * cam.k;
    edges.push([[pts2[i][0] + nx * w, pts2[i][1] + ny * w], [pts2[i][0] - nx * w, pts2[i][1] - ny * w]]);
  }
  for (let i = 0; i < n - 1; i++) {
    const u = (i + .5) / (n - 1);
    const a = alphaFn ? alphaFn(u) : 1;
    if (a < .01) continue;
    const q = [edges[i][0], edges[i + 1][0], edges[i + 1][1], edges[i][1]];
    // Guard against twisted bowties on tight curves.
    const d1 = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]);
    const d2 = (q[2][0] - q[0][0]) * (q[3][1] - q[0][1]) - (q[2][1] - q[0][1]) * (q[3][0] - q[0][0]);
    if (d1 * d2 <= 0) continue;
    path(ctx, q, rgb(mix(c, white, .25 * u * cam.night), a), null, 0);
  }
}

function ring3d(c3d, r, plane = 'xy', tilt = 0, n = 20, a0 = 0, a1 = Math.PI * 2) {
  const [cx, cy, cz = 0] = c3d;
  const ct = Math.cos(tilt), st = Math.sin(tilt);
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + (a1 - a0) * i / n;
    const u = Math.cos(a) * r, v = Math.sin(a) * r;
    if (plane === 'xy') {
      pts.push([cx + u * ct, cy + v, cz + u * st / 200]);
    } else if (plane === 'xz') {
      pts.push([cx + u, cy + v * st, cz + v * ct / 200]);
    } else {
      pts.push([cx + v * st, cy + u, cz + v * ct / 200]);
    }
  }
  return pts;
}

// Clip a 2D point pair against [-1,1]^2 for the blocked barrier lattice.
function clipUnitSegment(a, b) {
  let t0 = 0, t1 = 1;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  for (const [p, q] of [[-dx, a[0] + 1], [dx, 1 - a[0]], [-dy, a[1] + 1], [dy, 1 - a[1]]]) {
    if (Math.abs(p) < 1e-8) { if (q < 0) return null; }
    else {
      const r = q / p;
      if (p < 0) t0 = Math.max(t0, r);
      else t1 = Math.min(t1, r);
      if (t0 > t1) return null;
    }
  }
  return [[a[0] + dx * t0, a[1] + dy * t0], [a[0] + dx * t1, a[1] + dy * t1]];
}

// --- 20 Activity Species + 7 Mood Species ---
const species = {
  // 1. listening: acoustic ripples from left source + quiet right echo
  ripples(ctx, engine, frame, cam, entries) {
    const src = entries[0], echo = entries[1];
    const t = src.beat;
    const sx = src.x * cam.station, sy = src.y, sz = src.z;
    const syllable = .45 + .55 * Math.max(0, Math.sin(t * 4.3) * Math.cos(t * 1.7));
    halo(ctx, cam, [sx, sy, sz], 30 + 8 * src.focus, cyan, .65 + .35 * src.focus, 5);
    glint(ctx, cam.point([sx, sy, sz]), (7 + 3 * src.focus) * cam.k, ink(white, cam.night), .95, t * .4);
    for (let i = 0; i < 5; i++) {
      const p = (t / 2.2 + i / 5) % 1;
      const r = 18 + p * 145;
      const fade = Math.sin(p * Math.PI) * (.45 + .55 * syllable) * (.65 + .35 * src.focus);
      const col = mix(cyan, lilac, p * .45);
      const pts = ring3d([sx, sy, sz], r, 'xy', -.38, 16, -.95, .95);
      filament(ctx, cam, pts, col, fade, 1.3 + 1.1 * syllable);
    }
    for (let j = -1; j <= 1; j++) {
      const h = 7 + 11 * Math.abs(Math.sin(t * 5.2 + j * 1.1)) * syllable;
      filament(ctx, cam, [[sx - 24 + j * 7, sy - h, sz], [sx - 24 + j * 7, sy + h, sz]], cyan, .65, 1.4);
    }
    if (echo) {
      const ex = echo.x * cam.station, ey = echo.y, ez = echo.z;
      const eGain = .28 + .72 * echo.focus;
      halo(ctx, cam, [ex, ey, ez], 22, lilac, .45 * eGain, 4);
      glint(ctx, cam.point([ex, ey, ez]), (5 + 2 * echo.focus) * cam.k, ink(lilac, cam.night), .85 * eGain);
      for (let i = 0; i < 3; i++) {
        const p = (t / 2.5 + i / 3) % 1;
        const pts = ring3d([ex, ey, ez], 14 + p * 82, 'xy', .35, 12, Math.PI - .8, Math.PI + .8);
        filament(ctx, cam, pts, lilac, Math.sin(p * Math.PI) * .65 * eGain, 1.1);
      }
    }
  },

  // 2. planning: 5 floating diamond glass steps rising diagonally to a golden prism
  stairs(ctx, engine, frame, cam, entries) {
    const t = entries[0].beat;
    const cyc = (t % 6.2) / 6.2;
    const fadeOut = cyc > .86 ? 1 - (cyc - .86) / .14 : 1;
    const stepCoords = [];
    for (let i = 0; i < 5; i++) {
      const u = i / 4;
      const appear = clamp((cyc - i * .12) / .14);
      const drop = (1 - appear) * 14 - Math.sin(appear * Math.PI) * 5;
      const bx = mix(-.84 * cam.station, .88 * cam.station, u);
      const by = mix(142, -108, u) + drop;
      const bz = mix(.48, -.55, u);
      stepCoords.push([bx, by, bz, appear * fadeOut]);
    }
    for (let i = 0; i < 4; i++) {
      const a = stepCoords[i], b = stepCoords[i + 1];
      const alpha = Math.min(a[3], b[3]) * .65;
      if (alpha < .02) continue;
      for (let d = 1; d <= 2; d++) {
        const m = mix(a.slice(0, 3), b.slice(0, 3), d / 3);
        glint(ctx, cam.point(m), 2.4 * cam.k, ink(gold, cam.night), alpha);
      }
    }
    for (let i = 0; i < 5; i++) {
      const [bx, by, bz, vis] = stepCoords[i];
      const col = i < 2 ? lilac : i < 4 ? cyan : gold;
      const focus = entries[Math.min(2, Math.floor(i / 2))]?.focus || 0;
      const w = 44 + 4 * focus, h = 17 + 2 * focus;
      const top = [[bx - w, by, bz], [bx, by - h, bz - .08], [bx + w, by, bz], [bx, by + h, bz + .08]];
      const bevel = [[bx - w, by, bz], [bx, by + h, bz + .08], [bx, by + h + 8, bz + .08], [bx - w, by + 8, bz]];
      const bevelR = [[bx, by + h, bz + .08], [bx + w, by, bz], [bx + w, by + 8, bz], [bx, by + h + 8, bz + .08]];
      const c = ink(col, cam.night);
      const prevA = ctx.globalAlpha;
      ctx.globalAlpha = prevA * Math.max(.34, vis);
      poly(ctx, bevel.map(cam.point), rgb(mix(c, [19, 23, 93], .3), .45), rgb(c, .68), .8 * cam.k);
      poly(ctx, bevelR.map(cam.point), rgb(c, .32), rgb(c, .58), .8 * cam.k);
      glassSheet(ctx, cam, top, col, Math.max(.3, focus), t + i * .7);
      ctx.globalAlpha = prevA;
    }
    const [gx, gy, gz] = stepCoords[4];
    const topEnt = entries[2];
    halo(ctx, cam, [gx, gy - 22, gz], 28, gold, .58 + .4 * topEnt.focus, 4);
    prism(ctx, cam, [gx, gy - 22, gz], 16 + 3 * topEnt.focus, t * .9, gold, .96);
    glint(ctx, cam.point([gx, gy - 22, gz]), (9 + 3 * topEnt.focus) * cam.k, ink(white, cam.night), .95, t);
  },

  // 3. reading: open V-shaped glass folio with sweeping reading line and 3D page turn
  folio(ctx, engine, frame, cam, entries) {
    const leftE = entries[0], rightE = entries[1];
    const t = leftE.beat;
    const p = (t % 4.2) / 4.2;
    const sx = .52 * cam.station, sy = 148, sz = .32;
    const pw = 80, ph = 88;
    const spineTop = [sx, sy - ph * .52, sz], spineBot = [sx, sy + ph * .52, sz];
    const lx = sx - Math.cos(.42) * pw, lz = sz - Math.sin(.42) * pw / 200;
    const rx = sx + Math.cos(.36) * pw, rz = sz - Math.sin(.36) * pw / 200;
    const lQuad = [[lx, sy - ph * .52, lz], spineTop, spineBot, [lx, sy + ph * .52, lz]];
    const rQuad = [spineTop, [rx, sy - ph * .52, rz], [rx, sy + ph * .52, rz], spineBot];
    // Thin backing page behind right wing
    glassSheet(ctx, cam, [spineTop, [rx + 7, sy - ph * .52 - 5, rz - .04], [rx + 7, sy + ph * .52 - 5, rz - .04], spineBot], gold, .24, t);
    glassSheet(ctx, cam, lQuad, cyan, leftE.focus, t);
    glassSheet(ctx, cam, rQuad, gold, rightE.focus, t + 1);
    const barCol = inkBase(cam.night);
    for (let i = 0; i < 6; i++) {
      const fy = .16 + i * .135;
      const yRow = sy - ph * .52 + ph * fy;
      const len = .55 + ((i * 3) % 4) * .1;
      const activeL = p < .5 && Math.abs(p * 2 - i / 5) < .18;
      const activeR = p >= .5 && Math.abs((p - .5) * 2 - i / 5) < .18;
      filament(ctx, cam, [
        [lx + 10, yRow, mix(lz, sz, 10 / pw)],
        [lx + 10 + (sx - lx - 18) * len, yRow, mix(lz, sz, (10 + (sx - lx - 18) * len) / pw)],
      ], activeL ? gold : barCol, activeL ? .95 : .52, activeL ? 2.2 : 1.35);
      filament(ctx, cam, [
        [sx + 8, yRow, sz],
        [sx + 8 + (rx - sx - 16) * len, yRow, mix(sz, rz, len)],
      ], activeR ? gold : barCol, activeR ? .95 : .52, activeR ? 2.2 : 1.35);
    }
    // Reading line indicator
    const onLeft = p < .5;
    const rowU = onLeft ? p * 2 : (p - .5) * 2;
    const lineY = sy - ph * .38 + rowU * ph * .72;
    filament(ctx, cam, onLeft ? [[lx + 8, lineY, lz], [sx - 6, lineY, sz]] : [[sx + 6, lineY, sz], [rx - 8, lineY, rz]], gold, .95, 2.3);
    // 3D turning leaf on last 28% of cycle
    if (p > .72) {
      const u = (p - .72) / .28;
      const ang = .36 - u * (Math.PI - .06);
      const ca = Math.cos(ang), sa = Math.sin(ang);
      if (Math.abs(ca) < .07) {
        filament(ctx, cam, [spineTop, spineBot], white, .85, 2.2);
      } else {
        const tx = sx + ca * pw, tz = sz + sa * pw / 200;
        const turnQuad = ca > 0
          ? [spineTop, [tx, sy - ph * .52, tz], [tx, sy + ph * .52, tz], spineBot]
          : [[tx, sy - ph * .52, tz], spineTop, spineBot, [tx, sy + ph * .52, tz]];
        glassSheet(ctx, cam, turnQuad, mix(gold, cyan, u), .85, t);
      }
    }
  },

  // 4. searching: lighthouse beam sweeping across scattered micro-data and matched mint locks
  beam(ctx, engine, frame, cam, entries) {
    const beamE = entries[0];
    const t = beamE.beat;
    const angle = Math.sin(t * 1.35) * 1.15;
    const ox = 0, oy = 175, oz = .5;
    const len = 248;
    // 4 nested fan slices (half-angle <= 9 deg each, strictly convex triangles)
    for (let s = 3; s >= 0; s--) {
      const spread = .05 + s * .038;
      const aL = angle - spread, aR = angle + spread;
      const pL = [ox + Math.sin(aL) * len, oy - Math.cos(aL) * len, oz - .55 * Math.abs(Math.sin(aL))];
      const pR = [ox + Math.sin(aR) * len, oy - Math.cos(aR) * len, oz - .55 * Math.abs(Math.sin(aR))];
      const pts = [cam.point([ox, oy, oz]), cam.point(pL), cam.point(pR)];
      const alpha = (.07 + (3 - s) * .06) * (cam.night < .5 ? .7 : 1);
      path(ctx, pts, gradient(ctx, pts[0], mix(pts[1], pts[2], .5), [
        rgb(ink(cyan, cam.night), alpha * 1.3),
        rgb(ink(mint, cam.night), 0),
      ]), null, 0);
    }
    const tip = [ox + Math.sin(angle) * len, oy - Math.cos(angle) * len, oz - .55 * Math.abs(Math.sin(angle))];
    filament(ctx, cam, [[ox, oy, oz], tip], cyan, .82, 1.8);
    prism(ctx, cam, [ox, oy, oz], 15, t * .7, cyan, .96);
    halo(ctx, cam, [ox, oy, oz], 28, cyan, .68, 4);
    // 9 scattered data motes across the wings
    const motes = [
      [-.95, -135, -.4], [-.75, -10, -.25], [-.55, 95, .1], [-.32, -148, -.35], [0, -155, -.4],
      [.38, -145, -.3], [.66, 85, .1], [.82, -20, -.2], [.98, -135, -.45],
    ];
    for (let i = 0; i < motes.length; i++) {
      const [mxR, my, mz] = motes[i];
      const mx = mxR * cam.station;
      const mAng = Math.atan2(mx - ox, oy - my);
      const hit = Math.exp(-(((angle - mAng) / .24) ** 2));
      glint(ctx, cam.point([mx, my, mz]), (3.5 + 4.5 * hit) * cam.k, ink(hit > .4 ? mint : cyan, cam.night), .3 + .7 * hit);
    }
    // 2 matched mint targets with rotating square lock reticles
    for (const m of entries.slice(1)) {
      const px = m.x * cam.station, py = m.y, pz = m.z;
      const f = m.focus;
      halo(ctx, cam, [px, py, pz], 20 + 10 * f, mint, .4 + .6 * f, 4);
      glint(ctx, cam.point([px, py, pz]), (7 + 4 * f) * cam.k, ink(mint, cam.night), .65 + .35 * f, t * .5);
      const r = 20 - 6 * f;
      const rot = t * .6 + (1 - f) * .8;
      for (let c = 0; c < 4; c++) {
        const a = rot + c * Math.PI * .5;
        const corner = [px + Math.cos(a) * r, py + Math.sin(a) * r, pz];
        const a1 = [px + Math.cos(a - .35) * r, py + Math.sin(a - .35) * r, pz];
        const a2 = [px + Math.cos(a + .35) * r, py + Math.sin(a + .35) * r, pz];
        filament(ctx, cam, [a1, corner, a2], mint, .4 + .6 * f, 1.4);
      }
    }
  },

  // 5. creating: rose-to-gold orbital comet ribbon forging a top-left octahedron
  forge(ctx, engine, frame, cam, entries) {
    const comet = entries[0], crystal = entries[1];
    const t = comet.beat;
    const gather = clamp((frame.acting?.pen || 0) * .85);
    const flash = clamp((frame.acting?.flash || 0));
    const orbitPt = ang => {
      const ex = Math.cos(ang) * .96 * cam.station;
      const ey = Math.sin(ang) * 138;
      return [
        ex * Math.cos(.34) - ey * Math.sin(.34),
        10 + ex * Math.sin(.34) + ey * Math.cos(.34),
        Math.sin(ang) * .62,
      ];
    };
    const fx = crystal.x * cam.station, fy = crystal.y, fz = crystal.z;
    // Dotted subtle orbital guide around face
    for (let i = 0; i < 16; i++) {
      const p = orbitPt(i * Math.PI * 2 / 16);
      glint(ctx, cam.point(p), 2 * cam.k, ink(rose, cam.night), .26);
    }
    const headAng = t * 1.75;
    const trail = [];
    for (let i = 0; i <= 18; i++) {
      const u = i / 18;
      const pt = orbitPt(headAng - (1 - u) * Math.PI * .78);
      trail.push(mix(pt, [fx, fy, fz], gather * u));
    }
    ribbon(ctx, cam, trail, u => 1.5 + 7 * (u ** 1.4), mix(rose, gold, .4 + .5 * gather), u => .12 + .82 * u);
    const head = trail[trail.length - 1];
    halo(ctx, cam, head, 18, rose, .65, 4);
    glint(ctx, cam.point(head), 9 * cam.k, ink(gold, cam.night), .95, t * 1.4);
    // Forging crystal shards flying in & locking at top-left
    const sc = (1 - gather) * 26;
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + t * .6;
      const sh = [fx + Math.cos(a) * sc, fy + Math.sin(a) * sc * .7, fz];
      const p0 = cam.point(sh), p1 = cam.point([sh[0] + 9, sh[1] - 6, sh[2]]), p2 = cam.point([sh[0] + 3, sh[1] + 9, sh[2]]);
      poly(ctx, [p0, p1, p2], rgb(ink(i % 2 ? gold : rose, cam.night), .35 + .5 * crystal.focus), rgb(white, .6), .7 * cam.k);
    }
    halo(ctx, cam, [fx, fy, fz], 28 + 14 * flash, gold, .52 + .48 * Math.max(crystal.focus, flash), 4);
    prism(ctx, cam, [fx, fy, fz], 16 + 4 * crystal.focus + 3 * flash, t * .85, gold, .95);
    glint(ctx, cam.point([fx, fy, fz]), (9 + 5 * flash) * cam.k, ink(white, cam.night), .72 + .28 * flash, t);
  },

  // 6. editing: invisible perspective rule lines, glass nib writing & striking through
  nib(ctx, engine, frame, cam, entries) {
    const penE = entries[0], ghostE = entries[1];
    const t = penE.beat;
    const p = (t % 4.4) / 4.4;
    const bx = .62 * cam.station, by = 142, bz = .3;
    // 4 perspective rule lines (no border box!)
    for (let i = -1; i <= 2; i++) {
      const y = by + i * 15;
      const inset = i * 4;
      filament(ctx, cam, [[bx - 74 + inset, y, bz - .05], [bx + 78 - inset, y, bz + .05]],
        inkBase(cam.night), i === 0 ? .55 : .28, 1.0);
    }
    // Cursive gold stroke along row 0 (y = by)
    const write = clamp(p / .55);
    const rewrite = p >= .75 ? clamp((p - .75) / .25) : 0;
    const pts = [];
    for (let i = 0; i <= 18; i++) {
      const u = i / 18 * write;
      pts.push([bx - 52 + 104 * u, by - 3 + Math.sin(u * 16) * 4.5, bz]);
    }
    filament(ctx, cam, pts, gold, .92, 1.8);
    // Coral strikethrough & 3 rising deleted fragments on check beat
    if (p >= .55 && p < .85) {
      const cu = clamp((p - .55) / .18);
      const lift = smooth((p - .58) / .24);
      filament(ctx, cam, [[bx - 20, by - 3, bz + .02], [bx - 20 + 48 * cu, by - 3, bz + .02]], coral, .95, 2.0);
      for (let d = 0; d < 3; d++) {
        glint(ctx, cam.point([bx - 10 + d * 15, by - 6 - lift * 22, bz]), (3.5 * (1 - lift * .7)) * cam.k, ink(coral, cam.night), .9 * (1 - lift));
      }
    }
    if (rewrite > 0) {
      const rpts = [];
      for (let i = 0; i <= 10; i++) {
        const u = i / 10 * rewrite;
        rpts.push([bx - 20 + 54 * u, by - 4 + Math.sin(u * 12) * 3.5, bz + .03]);
      }
      filament(ctx, cam, rpts, mint, .9, 1.9);
    }
    // Glass stylus crystal tracking pen tip (strictly convex kite + bright spine)
    const tipX = penE.x * cam.station, tipY = penE.y, tipZ = penE.z;
    const press = clamp(frame.acting?.press || 0);
    const body = [[tipX, tipY, tipZ], [tipX + 10, tipY - 30, tipZ + .01], [tipX + 32, tipY - 56, tipZ - .03], [tipX + 23, tipY - 22, tipZ + .03]];
    poly(ctx, body.map(cam.point), rgb(ink(gold, cam.night), .58 + .32 * penE.focus), rgb(white, .88), 1.05 * cam.k);
    filament(ctx, cam, [[tipX, tipY, tipZ], [tipX + 32, tipY - 56, tipZ - .03]], white, .7, 1.0);
    glint(ctx, cam.point([tipX, tipY, tipZ]), (6 + 6 * press) * cam.k, ink(gold, cam.night), .78 + .22 * press, t * 2);
    // Upper-left cyan ghost original phrase
    if (ghostE) {
      const gx = ghostE.x * cam.station, gy = ghostE.y, gz = ghostE.z;
      const gF = .4 + .6 * ghostE.focus;
      filament(ctx, cam, [[gx - 34, gy, gz], [gx + 34, gy, gz]], cyan, .65 * gF, 1.5);
      filament(ctx, cam, [[gx - 24, gy + 8, gz], [gx + 16, gy + 8, gz]], cyan, .4 * gF, 1.1);
      glint(ctx, cam.point([gx - 42, gy, gz]), (4 + 2 * ghostE.focus) * cam.k, ink(cyan, cam.night), .75 * gF);
    }
  },

  // 8. mcp: triangle of 3 hex nodes, overhead arch above eyes, signal pulses & handshakes
  network(ctx, engine, frame, cam, entries) {
    const t = entries[0].beat;
    const pts3 = entries.map(e => [e.x * cam.station, e.y, e.z]);
    const links = [
      {a: pts3[0], b: pts3[2], ctrl: [mix(pts3[0], pts3[2], .5)[0] - 35, 115, .2], col: cyan, phase: 0},
      {a: pts3[1], b: pts3[2], ctrl: [mix(pts3[1], pts3[2], .5)[0] + 35, 95, .15], col: mint, phase: .33},
      {a: pts3[0], b: pts3[1], ctrl: [0, -182, -.25], col: gold, phase: .66},
    ];
    const linkAct = clamp(frame.acting?.link || 0);
    for (const l of links) {
      const arc = [];
      for (let i = 0; i <= 16; i++) {
        const u = i / 16, iu = 1 - u;
        arc.push([
          iu * iu * l.a[0] + 2 * iu * u * l.ctrl[0] + u * u * l.b[0],
          iu * iu * l.a[1] + 2 * iu * u * l.ctrl[1] + u * u * l.b[1],
          iu * iu * l.a[2] + 2 * iu * u * l.ctrl[2] + u * u * l.b[2],
        ]);
      }
      const glowCol = linkAct > .2 ? mix(l.col, mint, linkAct * .7) : l.col;
      filament(ctx, cam, arc, glowCol, .5 + .35 * linkAct, 1.3 + .6 * linkAct);
      // Signal bead with short tail
      const bp = (t * .55 + l.phase) % 1;
      const tail = [];
      for (let j = 0; j <= 5; j++) {
        const u = clamp(bp - (5 - j) * .03);
        const iu = 1 - u;
        tail.push([
          iu * iu * l.a[0] + 2 * iu * u * l.ctrl[0] + u * u * l.b[0],
          iu * iu * l.a[1] + 2 * iu * u * l.ctrl[1] + u * u * l.b[1],
          iu * iu * l.a[2] + 2 * iu * u * l.ctrl[2] + u * u * l.b[2],
        ]);
      }
      ribbon(ctx, cam, tail, u => 1.2 + 3.8 * u, glowCol, u => .25 + .75 * u);
      glint(ctx, cam.point(tail[tail.length - 1]), 5.5 * cam.k, ink(white, cam.night), .95);
    }
    // 3 hex crystal nodes with thickness & handshake ripple
    entries.forEach((e, i) => {
      const c3 = pts3[i];
      const rad = (i === 2 ? 24 : 18) + 4 * e.focus;
      const col = e.flash > .4 ? mix(e.color, mint, e.flash * .7) : e.color;
      halo(ctx, cam, c3, rad * 1.5, col, .45 + .45 * Math.max(e.focus, e.flash), 4);
      const front = [], back = [];
      for (let h = 0; h < 6; h++) {
        const ang = h * Math.PI / 3 + t * .25;
        front.push([c3[0] + Math.cos(ang) * rad, c3[1] + Math.sin(ang) * rad, c3[2] + .04]);
        back.push([c3[0] + Math.cos(ang) * rad, c3[1] + Math.sin(ang) * rad + 7, c3[2] - .06]);
      }
      poly(ctx, back.map(cam.point), rgb(ink(col, cam.night), .24), rgb(ink(col, cam.night), .45), .7 * cam.k);
      poly(ctx, front.map(cam.point), rgb(ink(col, cam.night), .36 + .24 * e.focus), rgb(mix(white, col, .4), .85), (1.0 + .5 * e.focus) * cam.k);
      glint(ctx, cam.point(c3), (6 + 2 * e.focus) * cam.k, ink(white, cam.night), .9);
      if (e.flash > .15) {
        filament(ctx, cam, ring3d(c3, rad + 18 * e.flash, 'xy', .2, 16), mint, (1 - e.flash * .6) * .8, 1.3);
      }
    });
  },

  // 9. tool: 3 concentric 3D gimbal rings snapping into alignment + bottom-left arc gauge
  gimbal(ctx, engine, frame, cam, entries) {
    const gimb = entries[0], gauge = entries[1];
    const t = gimb.beat;
    const gx = gimb.x * cam.station, gy = gimb.y, gz = gimb.z;
    const p = (t % 4.2) / 4.2;
    const snap = pulse(p, .82, .06);
    halo(ctx, cam, [gx, gy, gz], 44 + 14 * snap, gold, .35 + .55 * Math.max(gimb.focus, snap), 4);
    const speeds = [1, 1.7, -1.3];
    const tilts = [.35, -.55, .85];
    const radii = [48, 35, 22];
    for (let r = 0; r < 3; r++) {
      // Align notches when p approaches .82
      const rot = t * speeds[r] + snap * (.1 - (t * speeds[r]) % (Math.PI * 2)) * .4;
      const pts = ring3d([gx, gy, gz], radii[r], 'xy', tilts[r], 24);
      const col = r === 1 ? cyan : gold;
      filament(ctx, cam, pts, col, .78 + .22 * gimb.focus, r === 0 ? 2.1 : 1.7);
      for (let k = 0; k < 6; k++) {
        const a = rot + k * Math.PI / 3;
        const pIn = [gx + Math.cos(a) * (radii[r] - 5) * Math.cos(tilts[r]), gy + Math.sin(a) * (radii[r] - 5), gz + Math.cos(a) * (radii[r] - 5) * Math.sin(tilts[r]) / 200];
        const pOut = [gx + Math.cos(a) * (radii[r] + 5) * Math.cos(tilts[r]), gy + Math.sin(a) * (radii[r] + 5), gz + Math.cos(a) * (radii[r] + 5) * Math.sin(tilts[r]) / 200];
        filament(ctx, cam, [pIn, pOut], k === 0 ? white : col, k === 0 ? .95 : .72, k === 0 ? 2.3 : 1.3);
      }
    }
    // Tuning diamond orbiting outer ring
    const handA = t * 1.4;
    const hand = [gx + Math.cos(handA) * 52 * Math.cos(.35), gy + Math.sin(handA) * 52, gz + Math.cos(handA) * 52 * Math.sin(.35) / 200];
    glint(ctx, cam.point(hand), 6.5 * cam.k, ink(cyan, cam.night), .95, t);
    if (snap > .1) {
      for (let s = 0; s < 8; s++) {
        const a = s * Math.PI / 4;
        const r0 = 52 + 12 * (1 - snap), r1 = r0 + 12 * snap;
        filament(ctx, cam, [[gx + Math.cos(a) * r0, gy + Math.sin(a) * r0, gz], [gx + Math.cos(a) * r1, gy + Math.sin(a) * r1, gz]], gold, snap, 1.5);
      }
    }
    // Bottom-left 120-deg arc gauge
    if (gauge) {
      const ax = gauge.x * cam.station, ay = gauge.y, az = gauge.z;
      const gF = .5 + .5 * gauge.focus;
      filament(ctx, cam, ring3d([ax, ay, az], 44, 'xy', .2, 16, -2.6, -.54), cyan, .75 * gF, 1.6);
      for (let i = 0; i <= 6; i++) {
        const a = -2.6 + i * 2.06 / 6;
        filament(ctx, cam, [[ax + Math.cos(a) * 38, ay + Math.sin(a) * 38, az], [ax + Math.cos(a) * 48, ay + Math.sin(a) * 48, az]], i === 4 ? gold : cyan, .7 * gF, 1.2);
      }
      const nAng = -1.6 + .75 * Math.sin(t * 2.1);
      filament(ctx, cam, [[ax, ay, az], [ax + Math.cos(nAng) * 36, ay + Math.sin(nAng) * 36, az]], gold, .95 * gF, 1.9);
      glint(ctx, cam.point([ax, ay, az]), 4.5 * cam.k, ink(gold, cam.night), .9 * gF);
    }
  },

  // 10. skill: equatorial carousel of 6 crystals + top-center summoned geometric emblem
  carousel(ctx, engine, frame, cam, entries) {
    const ringE = entries[0], embE = entries[1];
    const t = ringE.beat;
    const rx = .92 * cam.station, cy = 82, rz = .55, ry = 48;
    const orbit = a => [Math.cos(a) * rx, cy + Math.sin(a) * ry, Math.sin(a) * rz];
    const frontPts = [], backPts = [];
    for (let i = 0; i <= 16; i++) {
      frontPts.push(orbit(i * Math.PI / 16));
      backPts.push(orbit(Math.PI + i * Math.PI / 16));
    }
    filament(ctx, cam, backPts, lilac, .24, 1.0);
    filament(ctx, cam, frontPts, lilac, .55 + .25 * ringE.focus, 1.3);
    for (let i = 0; i < 6; i++) {
      const a = t * .55 + i * Math.PI / 3;
      const p = orbit(a);
      const col = i % 2 ? gold : lilac;
      prism(ctx, cam, p, i === 0 ? 11 : 8, t * .9 + i, col, p[2] > 0 ? .95 : .55);
    }
    // Summoned top-center geometric emblem
    const ex = embE.x * cam.station, ey = embE.y, ez = embE.z;
    const eF = .45 + .55 * embE.focus;
    halo(ctx, cam, [ex, ey, ez], 42, lilac, .52 * eF, 4);
    for (let layer = 0; layer < 3; layer++) {
      const rad = 34 - layer * 8.5;
      const rot = t * (.4 + layer * .25) * (layer % 2 ? -1 : 1) + layer * .4;
      const sq = [];
      for (let c = 0; c <= 4; c++) {
        const a = rot + c * Math.PI * .5;
        sq.push([ex + Math.cos(a) * rad, ey + Math.sin(a) * rad * .85, ez + layer * .03]);
      }
      filament(ctx, cam, sq, layer === 1 ? gold : lilac, (.65 + .35 * eF) * (1 - layer * .1), 1.65);
    }
    prism(ctx, cam, [ex, ey, ez], 13 + 3 * embE.focus, t, gold, .96);
    for (let c = 0; c < 4; c++) {
      const a = t * .4 + c * Math.PI * .5;
      glint(ctx, cam.point([ex + Math.cos(a) * 34, ey + Math.sin(a) * 28, ez]), (4 + 2 * embE.focus) * cam.k, ink(gold, cam.night), .85 * eF);
    }
  },

  // 11. testing: 3x5 perspective floor grid with flipping mint tiles & scanner ring
  grid(ctx, engine, frame, cam, entries) {
    const t = entries[0].beat;
    const p = (t % 4.5) / 4.5;
    const scanIdx = Math.floor(p * 15);
    const flakyIdx = 11;
    let scanPos = [0, 150, .3];
    for (let row = 0; row < 3; row++) {
      const y = 122 + row * 28;
      const z = .1 + row * .2;
      const span = 185 + row * 24;
      for (let col = 0; col < 5; col++) {
        const idx = row * 5 + col;
        const x = (col - 2) * (span / 2.3);
        const w = 28 + row * 2, h = 9 + row * 1.2;
        const passed = idx < scanIdx || (p > .88);
        const flipping = idx === scanIdx;
        const flipU = flipping ? (p * 15) % 1 : 0;
        const tilt = flipping ? Math.cos(flipU * Math.PI) : 1;
        const isFlaky = idx === flakyIdx && p > .52 && p < .82;
        const tileCol = isFlaky ? gold : passed ? mint : cyan;
        if (flipping) scanPos = [x, y, z + .05];
        if (Math.abs(tilt) < .09) {
          filament(ctx, cam, [[x - w, y, z], [x + w, y, z]], tileCol, .95, 2.0);
        } else {
          const hy = h * Math.abs(tilt);
          const q = [[x - w, y - hy, z - .02], [x + w, y - hy, z - .02], [x + w, y + hy, z + .02], [x - w, y + hy, z + .02]];
          const fillA = isFlaky ? .48 : passed ? .34 : .12;
          poly(ctx, q.map(cam.point), rgb(ink(tileCol, cam.night), fillA), rgb(ink(tileCol, cam.night), passed || isFlaky ? .9 : .45), (passed ? 1.3 : .9) * cam.k);
        }
      }
    }
    halo(ctx, cam, scanPos, 24, mint, .6, 4);
    filament(ctx, cam, ring3d(scanPos, 22, 'xz', .25, 16), mint, .92, 1.7);
  },

  // 12. debugging: full-width upper glitch wave with alternating coral faults & calipers
  glitch(ctx, engine, frame, cam, entries) {
    const t = entries[0].beat;
    const solve = clamp(frame.acting?.solve || 0);
    const lock = clamp(frame.acting?.lock || 0);
    const activeIdx = entries[1].focus > entries[0].focus ? 1 : 0;
    const faultX = (activeIdx === 0 ? entries[0].x : entries[1].x) * cam.station;
    const yBase = -146;
    const makeWave = (jitterX, jitterY, amp) => {
      const pts = [];
      for (let i = 0; i <= 26; i++) {
        const u = i / 26;
        const x = mix(-cam.station * 1.05, cam.station * 1.05, u);
        const z = -.35 * Math.pow((u - .5) * 2, 2);
        const env = Math.exp(-(((x - faultX) / 52) ** 2)) * (1 - solve);
        const jag = env * amp * Math.sin(i * 2.4 + t * 14 + jitterX);
        pts.push([x + jitterX * env, yBase + jag + jitterY * env, z]);
      }
      return pts;
    };
    const baseCol = solve > .5 ? cyan : coral;
    if (solve < .85) {
      filament(ctx, cam, makeWave(5, -4, 16), cyan, .45 * (1 - solve), 1.0);
      filament(ctx, cam, makeWave(-5, 5, 14), coral, .55 * (1 - solve), 1.1);
    }
    filament(ctx, cam, makeWave(0, 0, 22), baseCol, .95, 1.8);
    // Flowing signal dashes along wave
    for (let d = 0; d < 6; d++) {
      const u = ((t * .55 + d / 6) % 1);
      const x = mix(-cam.station, cam.station, u);
      glint(ctx, cam.point([x, yBase, -.1]), 3.5 * cam.k, ink(solve > .5 ? mint : white, cam.night), .85);
    }
    // L-shaped caliper brackets closing around active fault
    const spread = 56 - 22 * Math.max(lock, entries[activeIdx].focus);
    for (const sign of [-1, 1]) {
      const cx = faultX + sign * spread;
      filament(ctx, cam, [[cx - sign * 10, yBase - 22, -.1], [cx, yBase - 22, -.1], [cx, yBase + 22, -.1], [cx - sign * 10, yBase + 22, -.1]],
        solve > .5 ? mint : gold, .85, 1.6);
    }
    halo(ctx, cam, [faultX, yBase, -.1], 28, baseCol, .5 + .4 * entries[activeIdx].focus, 4);
  },

  // 13. reviewing: symmetric tall L/R comparison glass sheets + arched diff light bridges
  lightbox(ctx, engine, frame, cam, entries) {
    const L = entries[0], R = entries[1];
    const t = L.beat;
    const scanY = -62 + 124 * ((t % 5.6) / 5.6);
    const diffRows = [-35, 5, 42];
    const sheets = [
      {e: L, sx: -1.04 * cam.station, ang: .42, col: coral},
      {e: R, sx: 1.04 * cam.station, ang: -.42, col: mint},
    ];
    const hw = 48, hh = 84;
    for (const s of sheets) {
      const dx = Math.cos(s.ang) * hw, dz = Math.sin(s.ang) * hw / 200;
      const quad = [[s.sx - dx, -hh, -dz - .1], [s.sx + dx, -hh, dz - .1], [s.sx + dx, hh, dz - .1], [s.sx - dx, hh, -dz - .1]];
      glassSheet(ctx, cam, quad, s.col, s.e.focus, t);
      const base = inkBase(cam.night);
      for (let r = 0; r < 7; r++) {
        const ry = -56 + r * 19;
        const isDiff = diffRows.some(d => Math.abs(d - ry) < 10);
        const lit = Math.abs(ry - scanY) < 13;
        const col = isDiff ? s.col : base;
        filament(ctx, cam, [[s.sx - dx * .7, ry, -dz * .7 - .08], [s.sx + dx * .7, ry, dz * .7 - .08]],
          col, lit ? .95 : isDiff ? .78 : .38, lit ? 2.4 : isDiff ? 1.8 : 1.2);
      }
      // Horizontal scan bar
      filament(ctx, cam, [[s.sx - dx * .9, scanY, -dz * .9 - .06], [s.sx + dx * .9, scanY, dz * .9 - .06]], white, .9, 1.5);
    }
    // Arched light bridges behind the eyes connecting matching diff rows
    for (const dy of diffRows) {
      const near = Math.exp(-(((scanY - dy) / 14) ** 2));
      const arc = [];
      for (let i = 0; i <= 12; i++) {
        const u = i / 12;
        arc.push([mix(-.95 * cam.station, .95 * cam.station, u), dy - Math.sin(u * Math.PI) * 140, -.45]);
      }
      filament(ctx, cam, arc, mix(coral, mint, .5), .15 + .75 * near, 1.0 + 1.1 * near);
    }
  },

  // 14. saving: top glass sheet folding twice into gem, dropping through center into mint tray
  fold(ctx, engine, frame, cam, entries) {
    const e = entries[0];
    const t = e.beat;
    const u = (t % 4.8) / 4.8;
    const sealPulse = pulse(u, .76, .08);
    // Mint receiving ring at bottom center
    const tx = 0, ty = 160, tz = .3;
    halo(ctx, cam, [tx, ty, tz], 32 + 18 * sealPulse, mint, .48 + .52 * sealPulse, 4, .42);
    filament(ctx, cam, ring3d([tx, ty, tz], 46 + 10 * sealPulse, 'xz', .25, 20), mint, .85 + .15 * sealPulse, 2.2);
    filament(ctx, cam, ring3d([tx, ty, tz], 28, 'xz', .25, 16), gold, .6 + .4 * sealPulse, 1.4);
    // Subtle vertical drop guide dots between top & bottom
    for (let d = 0; d < 4; d++) {
      glint(ctx, cam.point([0, -70 + d * 62, .12]), 2.5 * cam.k, ink(gold, cam.night), .28);
    }
    if (u < .45) {
      const f1 = smooth(u / .22), f2 = smooth((u - .22) / .23);
      const w = 38 * (1 - .45 * f1), h = 28 * (1 - .45 * f2);
      const q = [[-w, -130 - h, 0], [w, -130 - h, 0], [w, -130 + h, 0], [-w, -130 + h, 0]];
      glassSheet(ctx, cam, q, gold, e.focus, t);
      if (f1 < .92) {
        const ang = f1 * Math.PI;
        const fx = Math.cos(ang) * w;
        if (Math.abs(Math.cos(ang)) > .08) {
          const fq = fx > 0
            ? [[0, -130 - h, 0], [fx, -130 - h, Math.sin(ang) * .12], [fx, -130 + h, Math.sin(ang) * .12], [0, -130 + h, 0]]
            : [[fx, -130 - h, Math.sin(ang) * .12], [0, -130 - h, 0], [0, -130 + h, 0], [fx, -130 + h, Math.sin(ang) * .12]];
          glassSheet(ctx, cam, fq, mix(gold, mint, f1), .8, t);
        }
      }
    } else {
      const gy = u < .72 ? -130 + 290 * smooth((u - .45) / .27) : 160;
      const gz = u < .72 ? .3 * smooth((u - .45) / .27) : .3;
      const fade = u > .88 ? 1 - (u - .88) / .12 : 1;
      prism(ctx, cam, [0, gy, gz], 13, t * 1.2, mix(gold, mint, clamp((u - .6) * 3)), fade);
      glint(ctx, cam.point([0, gy, gz]), 8 * cam.k, ink(white, cam.night), fade * .9, t);
    }
  },

  // 15. delegating: top prism splitting incoming beam into 3 receding rays with couriers
  prism(ctx, engine, frame, cam, entries) {
    const pE = entries[0];
    const t = pE.beat;
    const px = 0, py = -135, pz = 0;
    // Incoming white-lilac beam from upper-left
    filament(ctx, cam, [[-170, -210, -.25], [px, py, pz]], white, .7, 1.8);
    const rays = [
      {to: [-cam.station * 1.04, 145, -.75], col: cyan, off: 0, e: entries[1]},
      {to: [cam.station * 1.04, 115, -.75], col: gold, off: .33, e: entries[2]},
      {to: [62, 198, .55], col: lilac, off: .66, e: pE},
    ];
    for (const r of rays) {
      filament(ctx, cam, [[px, py + 14, pz], r.to], r.col, .72 + .28 * (r.e?.focus || 0), 2.1);
      const phase = (t * .62 + r.off) % 1;
      const out = phase < .75;
      const u = out ? phase / .75 : 1 - (phase - .75) / .25;
      const pos = mix([px, py + 14, pz], r.to, u);
      const tail = [mix([px, py + 14, pz], r.to, Math.max(0, u - (out ? .18 : -.14))), pos];
      ribbon(ctx, cam, tail, k => (out ? 6.0 : 2.8) * k, r.col, () => out ? .94 : .52);
      glint(ctx, cam.point(pos), (out ? 8 : 5) * cam.k, ink(r.col, cam.night), out ? .98 : .6);
      glint(ctx, cam.point(r.to), 5 * cam.k, ink(r.col, cam.night), .58);
    }
    // Triangular glass prism at top center
    const tri = [[px, py - 22, pz], [px + 24, py + 18, pz + .06], [px - 24, py + 18, pz - .04]];
    halo(ctx, cam, [px, py, pz], 30, lilac, .45 + .45 * pE.focus, 4);
    poly(ctx, tri.map(cam.point), rgb(ink(lilac, cam.night), .36 + .25 * pE.focus), rgb(white, .9), 1.2 * cam.k);
    filament(ctx, cam, [[px, py - 22, pz], [px + 3, py + 18, pz + .04]], white, .55, .9);
  },

  // 16. waiting: minimalist single soft rose ember breathing in bottom-right corner
  ember(ctx, engine, frame, cam, entries) {
    const e = entries[0];
    const t = e.beat;
    const ex = e.x * cam.station, ey = e.y, ez = e.z;
    const pulseAmt = .65 + .35 * Math.sin(t * 1.4);
    halo(ctx, cam, [ex, ey, ez], 32 * (.9 + .18 * pulseAmt), rose, (.5 + .4 * e.focus) * pulseAmt, 6);
    glint(ctx, cam.point([ex, ey, ez]), (6.5 + 2.5 * e.focus) * cam.k, ink(rose, cam.night), .92, t * .3);
    filament(ctx, cam, ring3d([ex, ey, ez], 16 + 5 * pulseAmt, 'xy', .2, 16), rose, .28 * pulseAmt, .9);
    // Slow rising mote every ~5.5s
    const mp = (t / 5.5) % 1;
    const my = ey - 10 - mp * 62;
    const ma = Math.sin(mp * Math.PI);
    halo(ctx, cam, [ex + Math.sin(mp * 5) * 4, my, ez], 10, rose, .4 * ma, 3);
    glint(ctx, cam.point([ex + Math.sin(mp * 5) * 4, my, ez]), 3.2 * cam.k, ink(peach, cam.night), .7 * ma);
    // Ultra-faint distant dust motes for calm spatial depth & static freeze balance
    for (let i = 0; i < 4; i++) {
      const dx = ex + (i - 1.5) * 28, dy = ey - 28 - i * 16;
      glint(ctx, cam.point([dx, dy, ez - .1]), 2.0 * cam.k, ink(lilac, cam.night), .16);
    }
  },

  // 17. blocked: tall angled crystal lattice barrier wall on right with impact ripple
  lattice(ctx, engine, frame, cam, entries) {
    const e0 = entries[0], e1 = entries[1];
    const t = e0.beat;
    const imp = Math.max(e0.flash, e1.flash);
    const wx = .88 * cam.station, wy = -5, wz = .15;
    const hw = 54, hh = 118, ang = -.48;
    const hitV = e1.focus > e0.focus ? .36 : -.32;
    const wallPt = (u, v) => {
      let du = 0, dv = 0;
      if (imp > .02) {
        const d = Math.hypot(u, v - hitV);
        const w = imp * Math.exp(-d * 2.2) * Math.sin(d * 10 - imp * 4) * .08;
        du = u * w; dv = (v - hitV) * w;
      }
      const lx = (u + du) * hw;
      return [wx + lx * Math.cos(ang), wy + (v + dv) * hh, wz + lx * Math.sin(ang) / 200];
    };
    const quad = [wallPt(-1, -1), wallPt(1, -1), wallPt(1, 1), wallPt(-1, 1)];
    // Extruded outer back edge thickness so the slab reads solidly without crossing front face
    const thick = [
      wallPt(1, -1),
      [wallPt(1, -1)[0] + 12, wallPt(1, -1)[1] - 3, wallPt(1, -1)[2] - .08],
      [wallPt(1, 1)[0] + 12, wallPt(1, 1)[1] - 3, wallPt(1, 1)[2] - .08],
      wallPt(1, 1),
    ];
    poly(ctx, thick.map(cam.point), rgb(ink(coral, cam.night), .26 + .28 * imp), rgb(ink(coral, cam.night), .78), 1.0 * cam.k);
    glassSheet(ctx, cam, quad, mix(lilac, coral, .45 + .55 * imp), Math.max(e0.focus, e1.focus), t);
    filament(ctx, cam, [wallPt(-1, -1), wallPt(-1, 1)], white, .55 + .45 * imp, 1.8);
    // Analytic 3-family triangular crystal lattice inside [-1,1]^2 (no setClip)
    const latCol = mix(lilac, coral, .4 + .6 * imp);
    for (let k = -4; k <= 4; k++) {
      const y = k * .24;
      const hSeg = clipUnitSegment([-1, y], [1, y]);
      if (hSeg) filament(ctx, cam, [wallPt(...hSeg[0]), wallPt(...hSeg[1])], latCol, .45 + .4 * imp, .9);
      const d1 = clipUnitSegment([-1, k * .4 - 1.2], [1, k * .4 + 1.2]);
      if (d1) filament(ctx, cam, [wallPt(...d1[0]), wallPt(...d1[1])], latCol, .42 + .4 * imp, .9);
      const d2 = clipUnitSegment([-1, k * .4 + 1.2], [1, k * .4 - 1.2]);
      if (d2) filament(ctx, cam, [wallPt(...d2[0]), wallPt(...d2[1])], latCol, .42 + .4 * imp, .9);
    }
    // Highlighted coral triangles around impact point
    const hp = wallPt(0, hitV);
    for (let s = 0; s < 4; s++) {
      const a0 = s * Math.PI * .5, a1 = a0 + Math.PI * .5;
      const tri = [hp, wallPt(.34 * Math.cos(a0), hitV + .28 * Math.sin(a0)), wallPt(.34 * Math.cos(a1), hitV + .28 * Math.sin(a1))];
      poly(ctx, tri.map(cam.point), rgb(ink(coral, cam.night), .15 + .42 * imp), null, 0);
    }
    halo(ctx, cam, hp, 28 + 16 * imp, coral, .45 + .55 * imp, 4);
  },

  // 18. retrying: slotted circular track on bottom-left with golden comet failing twice then bridging
  loop(ctx, engine, frame, cam, entries) {
    const e = entries[0];
    const t = e.beat;
    const cx = -.96 * cam.station, cy = 108, cz = .1, r = 56;
    const lapTime = 1.8;
    const cyc = t % (lapTime * 3);
    const lap = Math.floor(cyc / lapTime);
    const u = (cyc % lapTime) / lapTime;
    const bridged = lap === 2 && u > .42 && u < .68;
    // Slotted ring (-PI/2 + .28 to +3*PI/2 - .28) + companion glow & tick marks
    const ringPts = ring3d([cx, cy, cz], r, 'xy', .18, 28, -Math.PI * .5 + .28, Math.PI * 1.5 - .28);
    filament(ctx, cam, ringPts, bridged ? mint : gold, .65 + .3 * e.focus, 1.5);
    for (let k = 0; k < 8; k++) {
      const a = -Math.PI * .25 + k * Math.PI * .22;
      const p0 = [cx + Math.cos(a) * (r - 4) * Math.cos(.18), cy + Math.sin(a) * (r - 4), cz];
      const p1 = [cx + Math.cos(a) * (r + 4) * Math.cos(.18), cy + Math.sin(a) * (r + 4), cz];
      filament(ctx, cam, [p0, p1], bridged ? mint : gold, .35, 1.0);
    }
    // Gap spark nodes at top opening
    for (const s of [-1, 1]) {
      const a = -Math.PI * .5 + s * .28;
      const gp = [cx + Math.cos(a) * r * Math.cos(.18), cy + Math.sin(a) * r, cz + Math.cos(a) * r * Math.sin(.18) / 200];
      glint(ctx, cam.point(gp), 5 * cam.k, ink(bridged ? mint : coral, cam.night), .9);
    }
    if (bridged) {
      filament(ctx, cam, ring3d([cx, cy, cz], r, 'xy', .18, 8, -Math.PI * .5 - .28, -Math.PI * .5 + .28), mint, .98, 2.4);
    }
    // Comet head + 12-segment tapered tail (wrapped so beat=0 shows full tail)
    const headPos = [e.x * cam.station, e.y, e.z];
    const total = lapTime * 3;
    const tailPts = [];
    for (let i = 0; i <= 11; i++) {
      const bt = ((t - (11 - i) * .038) % total + total) % total;
      const bLap = Math.floor(bt / lapTime);
      const bu = (bt % lapTime) / lapTime;
      let ang;
      if (bLap < 2) ang = bu < .72 ? Math.PI * .5 - (bu / .72) * (Math.PI * 2 - .56) : Math.PI * .5 - (Math.PI * 2 - .56);
      else ang = Math.PI * .5 - smooth(bu) * Math.PI * 2;
      tailPts.push([cx + Math.cos(ang) * r, cy + Math.sin(ang) * 54, cz + .15 * Math.sin(ang)]);
    }
    const failSpark = lap < 2 && u > .68 ? pulse(u, .75, .08) : 0;
    const comCol = failSpark > .3 ? coral : bridged ? mint : gold;
    ribbon(ctx, cam, tailPts, k => 1 + 4.8 * k, comCol, k => .15 + .8 * k);
    halo(ctx, cam, headPos, 16 + 8 * e.flash, comCol, .6 + .4 * e.flash, 4);
    glint(ctx, cam.point(headPos), 8 * cam.k, ink(white, cam.night), .95, t * 2);
    if (failSpark > .15) {
      const topGap = [cx, cy - r, cz];
      for (let s = 0; s < 5; s++) {
        const a = -Math.PI * .5 + (s - 2) * .45;
        filament(ctx, cam, [topGap, [topGap[0] + Math.cos(a) * 16 * failSpark, topGap[1] + Math.sin(a) * 16 * failSpark, cz]], coral, failSpark, 1.3);
      }
    }
  },

  // 19. summarizing: shards on left & right wings threaded by a gold line into a bottom summary bead
  gather(ctx, engine, frame, cam, entries) {
    const t = entries[0].beat;
    const u = (t % 5.6) / 5.6;
    const slide = smooth((u - .45) / .38);
    const beadPulse = pulse(u, .86, .08);
    const shards = [
      [-1.02, -62, -.3, 14, cyan], [-.82, -15, -.1, 11, lilac], [-.96, 38, .1, 13, cyan], [-.68, 72, .2, 10, gold],
      [.98, -58, -.25, 13, lilac], [.8, -5, -.15, 11, cyan], [.94, 52, .15, 14, gold],
    ];
    const dest = [0, 150, .4];
    const threadPts = [];
    shards.forEach(([sxR, sy, sz, szize, col], i) => {
      const base = [sxR * cam.station, sy, sz];
      const pos = mix(base, dest, slide);
      threadPts.push(pos);
      const a = t * (.6 + i * .12) + i;
      const r = szize * (1 - .65 * slide);
      const tri = [
        [pos[0] + Math.cos(a) * r, pos[1] + Math.sin(a) * r, pos[2]],
        [pos[0] + Math.cos(a + 2.1) * r, pos[1] + Math.sin(a + 2.1) * r, pos[2] + .02],
        [pos[0] + Math.cos(a + 4.2) * r, pos[1] + Math.sin(a + 4.2) * r, pos[2] - .02],
      ];
      poly(ctx, tri.map(cam.point), rgb(ink(col, cam.night), (.32 + .3 * (1 - slide))), rgb(ink(col, cam.night), .85 * (1 - slide * .6)), .9 * cam.k);
    });
    const threadProg = clamp(u / .5);
    const shown = Math.max(2, Math.round(threadPts.length * threadProg));
    filament(ctx, cam, threadPts.slice(0, shown), gold, .78, 1.3);
    // Bottom summary bead & 3 aligned summary strokes
    halo(ctx, cam, dest, 26 + 14 * beadPulse, gold, .52 + .48 * Math.max(entries[2].focus, beadPulse), 4);
    prism(ctx, cam, dest, 14 + 4 * beadPulse, t * .7, gold, .96);
    for (let i = 0; i < 3; i++) {
      const w = (40 - i * 8) * (.5 + .5 * clamp((u - .25) * 2));
      filament(ctx, cam, [[-w, 176 + i * 9, .4], [w, 176 + i * 9, .4]], i === 0 ? gold : cyan, .75 + .25 * beadPulse, 1.9);
    }
  },

  // 20. complete: minimalist celebrating luminous gold-mint aura arcs & rising 4-point sparkles
  bloom(ctx, engine, frame, cam, entries) {
    const t = entries[0].beat;
    const entry = t < 1.3 ? t / 1.3 : ((t - 1.3) % 3.6) / 3.6;
    const ringAlpha = (1 - entry) * .78;
    const rr = 148 + entry * 165;
    for (let q = 0; q < 4; q++) {
      const a0 = q * Math.PI * .5 + .2 + t * .08;
      filament(ctx, cam, ring3d([0, -10, -.1], rr, 'xy', 0, 10, a0, a0 + Math.PI * .38), q % 2 ? mint : gold, ringAlpha, 1.8);
    }
    halo(ctx, cam, [-.95 * cam.station, -10, 0], 40, gold, .42, 4);
    halo(ctx, cam, [.95 * cam.station, -10, 0], 40, mint, .42, 4);
    const stars = [
      [-1.02, -88, 11, gold], [-.94, 48, 8.5, mint], [-1.1, -18, 7.5, rose], [-.86, 118, 6.5, gold],
      [1.02, -92, 11.5, mint], [.95, 42, 8.5, gold], [1.1, -22, 7.5, rose], [.86, 115, 6.5, mint],
    ];
    stars.forEach(([sxR, sy, r, col], i) => {
      const drift = (t * .35 + i * .13) % 1;
      const py = sy - drift * 22;
      const tw = .6 + .4 * Math.sin(t * 2.8 + i * 1.4);
      glint(ctx, cam.point([sxR * cam.station, py, 0]), r * (.75 + .35 * tw) * cam.k, ink(col, cam.night), .95 * tw, t * .4 * (i % 2 ? 1 : -1));
    });
  },

  // --- 7 Emotional Ambient Moods (room: 0, low opacity, clear of Rive/core accents) ---
  blush(ctx, engine, frame, cam, entries) {
    const cheer = clamp(frame.acting?.cheer || 0);
    const t = entries[0].beat;
    for (const e of entries) {
      const cx = e.x * cam.station, cy = e.y, cz = e.z;
      halo(ctx, cam, [cx, cy, cz], 48 + 12 * cheer, peach, .62 + .38 * cheer, 7, .55);
      halo(ctx, cam, [cx, cy, cz], 26 + 8 * cheer, rose, .5 + .45 * cheer, 5, .52);
      glint(ctx, cam.point([cx - 20, cy + 5, cz]), (3.5 + 2 * cheer) * cam.k, ink(rose, cam.night), .48 + .4 * cheer, t * .3);
      glint(ctx, cam.point([cx + 18, cy - 5, cz]), (3.2 + 2 * cheer) * cam.k, ink(peach, cam.night), .42 + .4 * cheer, -t * .3);
    }
  },

  firefly(ctx, engine, frame, cam, entries) {
    const e = entries[0];
    const t = e.beat;
    const trail = [];
    for (let i = 0; i <= 14; i++) {
      const bt = t - (14 - i) * .08;
      trail.push([
        (.72 * Math.sin(bt * .71) - .16 * Math.cos(bt * 1.42)) * cam.station,
        132 + 34 * Math.sin(bt * 1.13 + .8),
        .2 + .25 * Math.cos(bt * .71),
      ]);
    }
    ribbon(ctx, cam, trail, k => .8 + 3.4 * k, cyan, k => .15 + .8 * k);
    const head = [e.x * cam.station, e.y, e.z];
    halo(ctx, cam, head, 20 + 6 * e.focus, cyan, .55 + .4 * e.focus, 5);
    glint(ctx, cam.point(head), (6.5 + 2 * e.focus) * cam.k, ink(white, cam.night), .95, t);
  },

  orbit(ctx, engine, frame, cam, entries) {
    const e = entries[0];
    const t = e.beat;
    const cx = e.x * cam.station, cy = e.y, cz = e.z;
    const flash = clamp(frame.acting?.flash || 0);
    filament(ctx, cam, ring3d([cx, cy, cz], 42, 'xz', .45, 22), lilac, .62 + .35 * flash, 1.5);
    filament(ctx, cam, ring3d([cx, cy, cz], 26, 'xz', .45, 16), lilac, .36, 1.0);
    for (let i = 0; i < 3; i++) {
      const a = t * .75 + i * Math.PI * 2 / 3;
      const orb = [cx + Math.cos(a) * 42, cy + Math.sin(a) * 16, cz + Math.sin(a) * .12];
      const aligned = [cx + (i - 1) * 26, cy, cz];
      const pos = mix(orb, aligned, flash);
      halo(ctx, cam, pos, 14 + 5 * flash, i === 1 ? cyan : lilac, .6 + .35 * flash, 4);
      glint(ctx, cam.point(pos), (5.5 + 2.5 * flash) * cam.k, ink(i === 1 ? cyan : lilac, cam.night), .95);
    }
  },

  rails(ctx, engine, frame, cam, entries) {
    const t = entries[0].beat;
    for (const s of [-1, 1]) {
      const a = [s * 1.08 * cam.station, 205, .35];
      const b = [s * .76 * cam.station, 102, -.2];
      filament(ctx, cam, [a, b], cyan, .62, 1.35);
      for (let k = 0; k < 6; k++) {
        const p = mix(a, b, k / 5);
        filament(ctx, cam, [[p[0] - s * 8, p[1], p[2]], [p[0], p[1], p[2]]], cyan, .48, 1.15);
      }
      const u = (t * .45 + (s > 0 ? .5 : 0)) % 1;
      const seg = [mix(a, b, u), mix(a, b, Math.min(1, u + .14))];
      ribbon(ctx, cam, seg, () => 3.2, gold, () => .85);
    }
  },

  shock(ctx, engine, frame, cam, entries) {
    const e = entries[0];
    const t = e.beat;
    const f = clamp(frame.acting?.flash || 0);
    const rx = 1.04 * cam.station * (1 + .08 * f), ry = 148 * (1 + .08 * f);
    const alpha = .24 + .72 * f;
    halo(ctx, cam, [-1.02 * cam.station, -10, -.1], 24, cyan, .3 + .5 * f, 4);
    halo(ctx, cam, [1.02 * cam.station, -10, -.1], 24, cyan, .3 + .5 * f, 4);
    const ell = [];
    for (let i = 0; i <= 24; i++) {
      const a = i * Math.PI * 2 / 24;
      ell.push([Math.cos(a) * rx, Math.sin(a) * ry, -.1]);
    }
    filament(ctx, cam, ell, cyan, alpha, 1.1 + 1.1 * f);
    for (let i = 0; i < 14; i++) {
      const a = i * Math.PI * 2 / 14 + t * .08;
      const r0 = 1.0, r1 = 1.06 + .06 * f;
      filament(ctx, cam, [[Math.cos(a) * rx * r0, Math.sin(a) * ry * r0, -.1],
        [Math.cos(a) * rx * r1, Math.sin(a) * ry * r1, -.1]], i % 2 ? gold : cyan, alpha * .85, 1.2);
    }
  },

  dusk(ctx, engine, frame, cam, entries) {
    const t = entries[0].beat;
    halo(ctx, cam, [0, 178, .2], 155, peach, .58, 6, .28);
    halo(ctx, cam, [0, 190, .25], 102, lilac, .44, 6, .24);
    const motes = [[-.95, 118, 0], [.92, 132, .33], [.48, 165, .66]];
    for (const [mxR, my, off] of motes) {
      const p = (t * .18 + off) % 1;
      const pos = [mxR * cam.station - p * 18, my + p * 34, .15];
      const a = Math.sin(p * Math.PI) * .72 + .26;
      halo(ctx, cam, pos, 16, peach, a * .62, 3);
      glint(ctx, cam.point(pos), 4.4 * cam.k, ink(peach, cam.night), a);
    }
  },

  tangle(ctx, engine, frame, cam, entries) {
    const e = entries[0];
    const t = e.beat;
    const cx = e.x * cam.station, cy = e.y, cz = e.z;
    const pts = [];
    for (let i = 0; i <= 22; i++) {
      const a = i * Math.PI * 2 / 22;
      const w = Math.sin(t * 2.5 + i) * 1.4;
      pts.push([cx + Math.sin(a) * 34 + w, cy + Math.sin(a * 2) * 18, cz + Math.cos(a) * .08]);
    }
    ribbon(ctx, cam, pts, () => 1.8, rose, () => .55);
    filament(ctx, cam, pts, rose, .82, 1.35);
    const u = Math.sin(t * 1.35) * Math.PI;
    const dot = [cx + Math.sin(u) * 34, cy + Math.sin(u * 2) * 18, cz + Math.cos(u) * .08];
    halo(ctx, cam, dot, 14, rose, .75, 4);
    glint(ctx, cam.point(dot), 5 * cam.k, ink(white, cam.night), .95);
  },
};

species.folio.sheet = true;
species.lightbox.sheet = true;

function drawPiece(ctx, engine, frame, cam, entries) {
  const fn = species[entries[0].species];
  if (!fn) throw new Error('Unknown stage species: ' + entries[0].species);
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * entries[0].opacity;
  fn(ctx, engine, frame, cam, entries);
  ctx.globalAlpha = prev;
}

return {camera, species, drawPiece, path, poly, gradient, glassSheet, filament, halo, glint, prism, ribbon, ring3d, ink, mix, rgb, clamp};
})(typeof EyesStage === 'undefined' ? globalThis.EyesStage : EyesStage);
if (typeof globalThis !== 'undefined') globalThis.EyesSpace = EyesSpace;
