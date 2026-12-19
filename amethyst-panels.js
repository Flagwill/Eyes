var EyesPanels = (function(space) {
const {camera, drawPiece, path, poly, mix, rgb} = space;
const clamp = x => Math.min(1, Math.max(0, x));
const white = [255, 255, 255];
const aqua = [95, 240, 255], amber = [255, 206, 119];
const css = c => 'rgba(' + c.join(',') + ')';

function project(panel, engine, frame) {
  const {layout: l, width, height} = engine;
  const {focus, x, y, scale, offsetX, offsetY} = panel;
  const k = frame.unit;
  const front = y > 95;
  const station = Math.min(width * .5 / k - 108, 313);
  const foot = (height - l.centerY) / k;
  const block = engine.layout.stretchY === 1;
  const w = panel.width || 132;
  const cx = l.centerX + (x * station + offsetX) * k;
  const cy = l.centerY + (front ? Math.min(foot - 72, y + 37) + offsetY * .55 : y * 1.12 + offsetY) * k;
  const factor = w * scale * k / 120 * (front ? 1 : Math.min(.94, 124 / w)) * (block ? .84 : 1);
  const aspect = front ? .83 : 1;
  const yaw = -x * (.48 - .13 * focus) + frame.face.yaw * .24;
  const pitch = (y > 95 ? .41 : .08) - focus * .1 + frame.face.pitch * .26;
  const roll = -x * (.137 - .062 * focus) + .04 * Math.sin(panel.index * 2 + panel.clock * .45);
  // A terminal has hundreds of projected corners but one camera. Keep
  // the perspective division per corner and share its rotation terms.
  const sy = Math.sin(yaw), cyaw = Math.cos(yaw);
  const sp = Math.sin(pitch), cp = Math.cos(pitch);
  const projectXY = (u, v) => {
    const a = u - 60, b = (v - 38) * aspect;
    const d = factor / (1 + (a * sy + b * sp) / 285);
    return [cx + (a * cyaw - b * roll) * d, cy + (b * cp + a * roll) * d];
  };
  const point = p => projectXY(p[0], p[1]);
  return {panel, point, projectXY, k, cx, cy, factor};
}

// Benchmark tabbed terminal trio for `running`.
function windowPane(ctx, view, frame) {
  const {panel, point, projectXY, factor} = view;
  const {color, kind, clock: t, focus: f, index} = panel;
  const night = frame.night;
  const ink = mix([47, 41, 113], [222, 233, 255], night);
  const tint = c => mix(c, [19, 23, 93], (1 - night) * .62);
  const hot = tint(color), cool = tint(aqua), warm = tint(amber);
  function draw(points, fill, stroke, size) {
    const pts = points.map(point);
    if (fill && stroke) poly(ctx, pts, fill, stroke, Math.max(.7, size * factor));
    else path(ctx, pts, fill, stroke, Math.max(.7, size * factor));
  }
  function rect(x, y, w, h, fill, stroke, size = 1) {
    const pts = [projectXY(x, y), projectXY(x + w, y),
      projectXY(x + w, y + h), projectXY(x, y + h)];
    poly(ctx, pts, fill, stroke, Math.max(.7, size * factor));
  }
  const bar = (x, y, w, h, c = ink, a = .78) => rect(x, y, w, h, rgb(c, a));
  const line = (points, c = hot, a = 1, size = 1.6) => draw(points, null, rgb(c, a), size);
  const gradient = (a, b, colors) => {
    if (ctx.mesh) return {start: point(a), end: point(b), colors};
    const g = ctx.createLinearGradient(...point(a), ...point(b));
    colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), css(c)));
    return g;
  };
  const edge = gradient([0, 0], [120, 76], [
    rgb(mix(cool, aqua, .54)), rgb(white, .9), rgb(mix(hot, color, .48)), rgb(mix(warm, amber, .59)),
  ]);
  const body = gradient([0, 0], [105, 80], [
    rgb(mix(white, [166, 194, 255], night), .55 - night * .35),
    rgb(mix([185, 201, 255], [82, 80, 146], night), .32),
    rgb(mix(white, color, night * .62), .41 - night * .25),
  ]);
  if (!ctx.mesh) ctx.save();
  ctx.globalAlpha = panel.opacity * (.72 + .28 * f);
  rect(4, -4, 119, 74, rgb(color, .055), rgb(mix(white, color, .55), .38), .8);
  rect(0, 0, 120, 76, body, edge, .85 + .7 * f);
  const tab = t * .51 + index;
  for (let i = 0; i < 3; i++) {
    const active = Math.max(0, Math.cos((tab - i) * Math.PI * 2 / 3)) ** 3;
    const left = 6 + i * 27;
    draw([[left, 0], [left + 3, -6 - 3 * active], [left + 22, -6 - 3 * active], [left + 26, 0]],
      rgb(mix(white, color, active), .15 + .36 * active), rgb(white, .53), .7);
    bar(left + 4, 5, 17, 1.9, mix(ink, hot, active), .44 + .56 * active);
  }
  for (let i = 0; i < 3; i++) bar(98 + i * 5, 4, 2.4, 2.4, i === 2 ? warm : ink);
  bar(0, 11, 120, .6, white, .65);
  bar(0, 13, 1.8, 34, color, .42 + .58 * f);
  const glint = 50 + 39 * Math.sin(t * 1.7);
  rect(glint - 17, 0, 34, 1.4, gradient([glint - 17, 0], [glint + 17, 0], [
    rgb(white, 0), rgb(white, .25 + .75 * f), rgb(white, 0),
  ]));
  const clip = [[4, 14], [116, 14], [116, 71], [4, 71]].map(point);
  if (ctx.mesh) ctx.mesh.setClip(clip);
  else {
    ctx.beginPath();
    for (const [x, y] of clip) ctx.lineTo(x, y);
    ctx.clip();
  }
  if (kind === 'meter') {
    for (let i = 0; i < 23; i++) {
      const wv = (.5 + .5 * Math.sin(t * 4 - i * .92)) * (.5 + .5 * Math.sin(t * 3 - i * .47));
      const h = 4 + wv * 39;
      bar(10 + 4.4 * i, 65 - h, 2.6, h, i % 6 ? hot : warm);
    }
  } else {
    const offset = frame.acting.output * (kind === 'terminal' ? 1 : .59) + t * .93;
    for (let j = 0; j < 7; j++) {
      const r = j + Math.floor(offset) + index;
      const y = 12 + (j - offset % 1) * 10;
      const c = r % 3 ? cool : warm;
      line([[10, y - 1], [13, y + 1.5], [10, y + 4]], c, .94, 1.65);
      let x = 20;
      for (let n = 0; n < 3 + r % 2; n++) {
        const w = 6 + (r * 7 + n * 11) % 19;
        bar(x, y, w, 3, n === 1 ? ink : c, n === 1 ? .63 : .92);
        x += w + 4;
      }
    }
  }
  if (ctx.mesh) ctx.mesh.setClip([]);
  else ctx.restore();
}

function drawPanels(ctx, engine, frame) {
  if (!frame.panels.length) return;
  if (!ctx.mesh) {
    ctx.save();
    ctx.setTransform(engine.dpr, 0, 0, engine.dpr, 0, 0);
  }
  const groups = new Map();
  for (const panel of frame.panels) {
    if (!groups.has(panel.owner)) groups.set(panel.owner, []);
    groups.get(panel.owner).push(panel);
  }
  const ordered = [...groups.values()].map(entries => ({
    entries,
    species: entries[0].species,
    depth: entries.reduce((sum, p) => sum + p.depth, 0) / entries.length,
  })).sort((a, b) => a.depth - b.depth);
  const cam = camera(engine, frame);
  for (const group of ordered) {
    if (group.species === 'terminal') {
      const sorted = group.entries.slice().sort((a, b) => a.depth - b.depth);
      for (const p of sorted) windowPane(ctx, project(p, engine, frame), frame);
    } else {
      const byIndex = group.entries.slice().sort((a, b) => a.index - b.index);
      drawPiece(ctx, engine, frame, cam, byIndex);
    }
  }
  if (!ctx.mesh) ctx.restore();
}

return {drawPanels, project};
})(typeof EyesSpace === 'undefined' ? globalThis.EyesSpace : EyesSpace);
if (typeof globalThis !== 'undefined') globalThis.EyesPanels = EyesPanels;
