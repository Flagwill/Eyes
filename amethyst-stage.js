// Shared performance layer for the browser, live Rive inputs and Plasma.
var EyesStage = (function(EyesCore, acting) {
const {Spring, getEyeGeometry, getFaceMatrix} = EyesCore;
const {Direction} = acting;

const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const smooth = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
const cyan = [92, 243, 255], gold = [255, 200, 104], coral = [255, 115, 106];
const mint = [95, 255, 193], lilac = [211, 168, 255], rose = [255, 164, 208];
const peach = [255, 196, 170];

function station(x, y, z, color, opts = {}) {
  return {x, y, z, color, gaze: opts.gaze !== false, kind: opts.kind, width: opts.width};
}

function piece(species, {
  room = 1, stations, visits, tension = [.06, .03, .02],
  track, flash, contact = false, steer = 1, maxOpacity = 1
}) {
  return {species, room, stations, visits, tension, track, flash, contact, steer, maxOpacity};
}

const pulse = (t, at, width) => Math.exp(-(((t - at) / width) ** 2));

const scores = {
  listening: piece('ripples', {
    room: .85,
    stations: [station(-1.0, -20, .1, cyan), station(.82, 15, -.4, lilac)],
    visits: [[0, 2.6], [1, 1.2], [0, 1.9], [1, 1.5]],
    tension: [.07, .04, .05],
    flash(index, beat) {
      if (index === 1) return .25 * (.5 + .5 * Math.sin(beat * 2.4));
      let sum = 0;
      const syllable = .45 + .55 * Math.max(0, Math.sin(beat * 4.3) * Math.cos(beat * 1.7));
      for (let i = 0; i < 5; i++) {
        const p = (beat / 2.2 + i / 5) % 1;
        sum += pulse(p, .72, .08);
      }
      return clamp(sum * syllable);
    },
  }),

  planning: piece('stairs', {
    room: .95,
    stations: [station(-.75, 120, .4, lilac), station(.05, 15, -.1, cyan), station(.92, -110, -.6, gold)],
    visits: [[0, 1.4], [1, 1.3], [2, 1.9], [1, .9]],
    tension: [.06, .03, .025],
    flash(index, beat) {
      const p = (beat % 6.2) / 6.2;
      return index === 2 ? pulse(p, .78, .08) : pulse(p, .16 + index * .22, .07) * .6;
    },
  }),

  reading: piece('folio', {
    room: .92,
    stations: [station(.36, 142, .35, cyan), station(.68, 150, .3, gold)],
    visits: [[0, 2.1], [1, 2.2], [0, 1.6], [1, 2.1]],
    tension: [.045, .02, .015],
    track(index, beat) {
      const p = (beat % 4.2) / 4.2;
      const row = index === 0 ? clamp(p / .5) : clamp((p - .5) / .5);
      return {
        x: (index === 0 ? .36 : .68) + .08 * Math.sin(beat * 4.8),
        y: (index === 0 ? 128 : 134) + 28 * row,
        z: index === 0 ? .35 : .3,
      };
    },
  }),

  searching: piece('beam', {
    room: .95,
    stations: [station(0, -75, .1, cyan), station(-1.02, -60, -.2, mint), station(1.0, -95, -.3, mint)],
    visits: [[0, 1.8], [1, .9], [0, 1.6], [2, .9]],
    tension: [.07, .04, .03],
    track(index, beat) {
      if (index === 1) return {x: -1.02, y: -60, z: -.2};
      if (index === 2) return {x: 1.0, y: -95, z: -.3};
      const angle = Math.sin(beat * 1.35) * 1.15;
      return {
        x: Math.sin(angle) * 245 / 280,
        y: 175 - Math.cos(angle) * 245,
        z: .5 - .55 * Math.abs(Math.sin(angle)),
      };
    },
    flash(index, beat) {
      if (index === 0) return .2;
      const angle = Math.sin(beat * 1.35) * 1.15;
      const target = index === 1 ? -.95 : .95;
      return pulse(angle, target, .22);
    },
  }),

  creating: piece('forge', {
    room: .95,
    stations: [station(-.9, -40, .1, rose), station(-.85, -105, -.2, gold)],
    visits: [[0, 1.8], [1, 2.0], [0, 1.5], [1, 2.0]],
    tension: [.065, .03, .04],
    track(index, beat, frame) {
      if (index === 1) return {x: -.85, y: -105, z: -.2};
      const ang = beat * 1.75;
      const ex = Math.cos(ang) * .96;
      const ey = Math.sin(ang) * 138;
      const ox = ex * Math.cos(.34) - (ey / 280) * Math.sin(.34);
      const oy = 10 + ex * 280 * Math.sin(.34) + ey * Math.cos(.34);
      const oz = Math.sin(ang) * .62;
      const gather = clamp((frame?.acting?.pen || 0) * .85);
      return {
        x: ox + (-.85 - ox) * gather,
        y: oy + (-105 - oy) * gather,
        z: oz + (-.2 - oz) * gather,
      };
    },
    flash(index, beat, frame) {
      return index === 1 ? clamp((frame?.acting?.flash || 0) * .95) : .25;
    },
  }),

  editing: piece('nib', {
    room: .92,
    stations: [station(.62, 142, .3, gold), station(-.52, -108, -.2, cyan)],
    visits: [[0, 2.0], [1, 1.5], [0, 2.2], [1, 1.3]],
    tension: [.055, .03, .035],
    track(index, beat) {
      if (index === 1) return {x: -.52, y: -108, z: -.2};
      const p = (beat % 4.4) / 4.4;
      if (p < .55) {
        const w = p / .55;
        return {x: .46 + .34 * w, y: 140 + 6 * Math.sin(p * 28), z: .3};
      }
      if (p < .75) {
        const w = (p - .55) / .20;
        return {x: .62 - .14 * w, y: 137, z: .3};
      }
      const w = (p - .75) / .25;
      return {x: .48 + .28 * w, y: 140 + 4 * Math.sin(p * 24), z: .3};
    },
    flash(index, beat, frame) {
      return index === 0 ? clamp((frame?.acting?.press || 0) * .9) : 0;
    },
  }),

  running: piece('terminal', {
    room: 1,
    stations: [
      station(-1, 15, .34, cyan, {kind: 'terminal', width: 144}),
      station(1, -57, -.37, gold, {kind: 'output', width: 126}),
      station(.31, 127, .74, cyan, {kind: 'meter', width: 141}),
    ],
    visits: [[0, 1.39], [1, 1.01], [0, 1.82], [2, 1.32], [1, 1.1]],
    tension: [.05, .025, .015],
  }),

  mcp: piece('network', {
    room: 1,
    stations: [station(-1, -10, -.1, cyan), station(1, -70, -.35, mint), station(0, 150, .55, gold)],
    visits: [[0, 1.16], [2, 1.06], [1, 1.48], [2, 1.14]],
    tension: [.06, .035, .025],
    flash(index, beat, frame) {
      const link = frame?.acting?.link || 0;
      const p = (beat % 3.6) / 3.6;
      const arrival = index === 0 ? pulse(p, .85, .08) : index === 1 ? pulse(p, .45, .08) : pulse(p, .18, .08);
      return clamp(link * .65 + arrival * .7);
    },
  }),

  tool: piece('gimbal', {
    room: .9,
    stations: [station(.85, -85, -.1, gold), station(-.62, 118, .3, cyan)],
    visits: [[0, 1.8], [1, 1.0], [0, 1.5], [1, .9]],
    tension: [.04, .06, .01],
    flash(index, beat) {
      const p = (beat % 4.2) / 4.2;
      return index === 0 ? pulse(p, .82, .06) : .15;
    },
  }),

  skill: piece('carousel', {
    room: .95,
    stations: [station(0, 128, .55, lilac), station(0, -138, 0, gold)],
    visits: [[0, 1.8], [1, 2.1], [0, 1.5], [1, 1.8]],
    tension: [.055, .03, .03],
    track(index, beat) {
      if (index === 1) return {x: 0, y: -138, z: 0};
      const ang = Math.PI * .5 + .55 * Math.sin(beat * .85);
      return {x: Math.cos(ang) * .88, y: 82 + 48 * Math.sin(ang), z: .55 * Math.sin(ang)};
    },
    flash(index, beat) {
      const p = (beat % 4.8) / 4.8;
      return index === 1 ? pulse(p, .52, .12) : .15;
    },
  }),

  testing: piece('grid', {
    room: .95,
    stations: [station(-.6, 140, .3, mint), station(0, 165, .5, mint), station(.6, 140, .3, mint)],
    visits: [[0, 1.3], [1, 1.4], [2, 1.3], [1, 1.1]],
    tension: [.05, .025, .015],
    flash(index, beat) {
      const p = (beat % 4.5) / 4.5;
      return index >= 1 ? pulse(p, .78, .08) : .15;
    },
  }),

  debugging: piece('glitch', {
    room: .95,
    stations: [station(-.58, -146, -.1, coral), station(.65, -142, -.2, coral)],
    visits: [[0, 2.2], [1, 2.2], [0, 1.8], [1, 2.0]],
    tension: [.075, .04, .03],
    flash(index, beat, frame) {
      const solve = frame?.acting?.solve || 0;
      if (solve > .5) return .85;
      return .3 + .55 * Math.abs(Math.sin(beat * 9 + index * 2));
    },
  }),

  reviewing: piece('lightbox', {
    room: 1,
    stations: [station(-1.04, 0, -.1, coral), station(1.04, 0, -.1, mint)],
    visits: [[0, 1.4], [1, 1.4], [0, 1.4], [1, 1.4]],
    tension: [.05, .03, .02],
    track(index, beat) {
      const p = (beat % 5.6) / 5.6;
      const scanY = -62 + 124 * p;
      return {x: index === 0 ? -1.04 : 1.04, y: scanY, z: -.1};
    },
    flash(index, beat) {
      const scanY = -62 + 124 * ((beat % 5.6) / 5.6);
      return clamp(pulse(scanY, -35, 9) + pulse(scanY, 5, 9) + pulse(scanY, 42, 9));
    },
  }),

  saving: piece('fold', {
    room: .88,
    stations: [station(0, -130, 0, gold)],
    visits: [[0, 4.8]],
    tension: [.05, .05, .01],
    track(index, beat) {
      const u = (beat % 4.8) / 4.8;
      if (u < .45) return {x: 0, y: -130, z: 0};
      if (u < .72) {
        const d = smooth((u - .45) / .27);
        return {x: 0, y: -130 + 290 * d, z: .3 * d};
      }
      return {x: 0, y: 160, z: .3};
    },
    flash(index, beat) {
      const u = (beat % 4.8) / 4.8;
      return pulse(u, .76, .07);
    },
  }),

  delegating: piece('prism', {
    room: .95,
    stations: [station(0, -135, 0, lilac), station(-.9, 130, -.6, cyan), station(.9, 110, -.6, gold)],
    visits: [[0, 1.3], [1, 1.6], [2, 1.6], [0, 1.1]],
    tension: [.06, .03, .02],
    track(index, beat) {
      if (index === 0) return {x: 0, y: -135, z: 0};
      const phase = (beat * .62 + (index === 2 ? .33 : 0)) % 1;
      const u = phase < .75 ? phase / .75 : 1 - (phase - .75) / .25;
      const tx = index === 1 ? -1.0 : 1.0;
      const ty = index === 1 ? 145 : 115;
      return {x: tx * u, y: -115 + (ty + 115) * u, z: -.7 * u};
    },
    flash(index, beat) {
      if (index === 0) return .3;
      const phase = (beat * .62 + (index === 2 ? .33 : 0)) % 1;
      return pulse(phase, .75, .07);
    },
  }),

  waiting: piece('ember', {
    room: 0,
    stations: [station(.84, 128, .2, rose)],
    visits: [[0, 1.6], [-1, 4.2], [0, 1.2], [-1, 5.0]],
    tension: [.04, .02, .015],
    flash(index, beat, frame) {
      return .2 + .25 * (.5 + .5 * Math.sin(beat * 1.4)) + Math.abs(frame?.breathe || 0) * 20;
    },
  }),

  blocked: piece('lattice', {
    room: .85,
    contact: true,
    stations: [station(.85, -40, .15, coral), station(.85, 40, .15, coral)],
    visits: [[0, 1.7], [-1, 1.2], [1, 2.2], [-1, 1.5]],
    tension: [.075, .04, .03],
    flash(index, beat, frame) {
      return clamp(frame?.contactImpact || 0);
    },
  }),

  retrying: piece('loop', {
    room: .88,
    stations: [station(-.96, 108, .1, gold)],
    visits: [[0, 5.4]],
    tension: [.065, .035, .025],
    track(index, beat) {
      const lapTime = 1.8;
      const total = lapTime * 3;
      const cy = beat % total;
      const lap = Math.floor(cy / lapTime);
      const u = (cy % lapTime) / lapTime;
      let ang;
      if (lap < 2) {
        if (u < .72) ang = Math.PI * .5 - (u / .72) * (Math.PI * 2 - .56);
        else ang = Math.PI * .5 - (Math.PI * 2 - .56) + .12 * Math.sin((u - .72) * 30);
      } else {
        ang = Math.PI * .5 - smooth(u) * Math.PI * 2;
      }
      return {
        x: -.96 + .207 * Math.cos(ang),
        y: 108 + 54 * Math.sin(ang),
        z: .1 + .15 * Math.sin(ang),
      };
    },
    flash(index, beat) {
      const lapTime = 1.8;
      const cy = beat % (lapTime * 3);
      const lap = Math.floor(cy / lapTime);
      const u = (cy % lapTime) / lapTime;
      return lap < 2 ? pulse(u, .73, .06) : pulse(u, .5, .09);
    },
  }),

  summarizing: piece('gather', {
    room: .94,
    stations: [station(-.92, -30, -.2, cyan), station(.92, -20, -.2, lilac), station(0, 150, .4, gold)],
    visits: [[0, 1.5], [1, 1.5], [2, 2.0]],
    tension: [.055, .03, .02],
    track(index, beat) {
      if (index === 2) return {x: 0, y: 150, z: .4};
      const u = (beat % 5.6) / 5.6;
      const slide = smooth((u - .45) / .38);
      if (index === 0) return {x: -.92 * (1 - slide), y: -30 + 180 * slide, z: -.2 + .6 * slide};
      return {x: .92 * (1 - slide), y: -20 + 170 * slide, z: -.2 + .6 * slide};
    },
    flash(index, beat) {
      const u = (beat % 5.6) / 5.6;
      return index === 2 ? pulse(u, .84, .08) : .15;
    },
  }),

  complete: piece('bloom', {
    room: 0,
    steer: .5,
    stations: [station(-.92, -20, 0, gold, {gaze: false}), station(.92, -20, 0, mint, {gaze: false})],
    visits: [[-1, 4.0]],
    flash(index, beat) {
      return beat < 1.3 ? pulse(beat, .35, .45) : .22 + .1 * Math.sin(beat * 2);
    },
  }),
};

const moods = {
  happy: piece('blush', {
    room: 0, steer: 0, maxOpacity: .52,
    stations: [station(-.86, 118, .1, peach, {gaze: false}), station(.86, 118, .1, peach, {gaze: false})],
    visits: [[-1, 4.0]],
    flash(index, beat, frame) { return clamp((frame?.acting?.cheer || 0) * .85); },
  }),
  curious: piece('firefly', {
    room: 0, steer: .7, maxOpacity: .55,
    stations: [station(-.55, 132, .2, cyan)],
    visits: [[0, 4.0]],
    tension: [.04, .02, .02],
    track(index, beat) {
      return {
        x: .72 * Math.sin(beat * .71) - .16 * Math.cos(beat * 1.42),
        y: 132 + 34 * Math.sin(beat * 1.13 + .8),
        z: .2 + .25 * Math.cos(beat * .71),
      };
    },
  }),
  thinking: piece('orbit', {
    room: 0, steer: 0, maxOpacity: .5,
    stations: [station(-.92, -122, -.2, lilac, {gaze: false})],
    visits: [[-1, 4.0]],
    flash(index, beat, frame) { return clamp((frame?.acting?.flash || 0) * .8); },
  }),
  focused: piece('rails', {
    room: 0, steer: 0, maxOpacity: .45,
    stations: [station(-.9, 130, .2, cyan, {gaze: false}), station(.9, 130, .2, cyan, {gaze: false})],
    visits: [[-1, 4.0]],
  }),
  surprised: piece('shock', {
    room: 0, steer: 0, maxOpacity: .55,
    stations: [station(-.96, -10, -.1, cyan, {gaze: false}), station(.96, -10, -.1, cyan, {gaze: false})],
    visits: [[-1, 4.0]],
    flash(index, beat, frame) { return clamp(frame?.acting?.flash || 0); },
  }),
  sleepy: piece('dusk', {
    room: 0, steer: 0, maxOpacity: .48,
    stations: [station(0, 165, .2, peach, {gaze: false})],
    visits: [[-1, 4.0]],
  }),
  confused: piece('tangle', {
    room: 0, steer: 0, maxOpacity: .5,
    stations: [station(-.98, -138, -.1, rose, {gaze: false})],
    visits: [[-1, 4.0]],
  }),
};

const allScripts = Object.assign({}, scores, moods);

function visit({visits}, clock) {
  const total = visits.reduce((sum, [, duration]) => sum + duration, 0);
  let t = ((clock % total) + total) % total;
  for (const [index, duration] of visits) {
    if (t < duration) return {index, phase: t / duration, dwell: duration};
    t -= duration;
  }
  return {index: 0, phase: 0, dwell: visits[0]?.[1] || 1};
}

// Signed lift, aperture, left/right contrast, roll and bend. An intake,
// overshoot and softer return are shared, with different accents by mood.
const gestures = {
  idle:      [-3, .07, .035, -.024, 1],
  curious:   [-7, .12, .145, -.087, 4],
  thinking:  [-5, -.14, -.087, .058, -3],
  focused:   [ 4, -.15, .04, -.02,  1],
  happy:     [-9, .09, .05,  .067, 8],
  surprised: [-6, .17, -.054, -.037, 2],
  sleepy:    [ 8, -.26, .092, .074, -5],
  confused:  [ 2, .04, -.175, .094, -2],
};

// Lighting is the only bridge from stage geometry to the optical pass.
// Keep positions in model space until the final projection.
function incidentLight(frame, side) {
  const lights = [];
  for (const panel of frame.panels) {
    const gain = panel.gaze ? 1 : .35;
    const strength = panel.opacity * (panel.focus * gain + .8 * (panel.flash || 0)) * (panel.room === 0 ? .6 : 1);
    if (strength < .005) continue;
    const x = panel.x * 280 + panel.offsetX - frame.pose[side + 'x'];
    const y = panel.y + panel.offsetY - frame.pose[side + 'y'];
    const r = Math.max(1, Math.abs(x), Math.abs(y));
    lights.push({u: x / r, v: y / r, color: panel.color, power: strength * Math.min(.61, 110 / Math.hypot(x, y))});
  }
  return lights;
}

class StageDirection extends Direction {
  constructor() {
    super();
    this.tracks = new Map();
    this.windows = new Map();
  }

  follow(key, target, dt, k = 260, c = 26) {
    if (!this.tracks.has(key)) this.tracks.set(key, new Spring(target, k, c));
    return this.tracks.get(key).step(target, dt);
  }

  sample(engine, dt) {
    const frame = super.sample(engine, dt);
    frame.panels = [];
    this.direct(frame, engine, dt);
    this.optics(frame, engine, dt);
    frame.riveInputs = acting.controls(frame, frame.pose, frame.acting);
    return frame;
  }

  optics(frame, engine, dt) {
    frame.optics = {};
    const {pose: p, face} = frame;
    const time = engine.flowTime;
    const drift = Math.sin(time * 1.15) + .31 * Math.sin(time * 1.93);
    for (const side of ['l', 'r']) {
      const blink = side === 'l' ? frame.blink : frame.rightBlink;
      const eye = getEyeGeometry(p, side, blink, frame.breathe);
      const aperture = eye.height / 135;
      const lag = this.follow(side + 'lag', aperture, dt, 310, 22) - aperture;
      const bend = (eye.upperBend + eye.lowerBend) / 120;
      const curl = this.follow(side + 'curl', bend, dt, 195, 18) - bend;
      const u = -clamp(p.gazeX / 40, -1, 1) * .18 - face.yaw * .64;
      const v = -clamp(p.gazeY / 28, -1, 1) * .16 - face.pitch * .73;
      frame.optics[side] = {
        u: u + this.follow(side + 'x', u, dt, 160, 20) * .31 + .085 * drift,
        v: v + this.follow(side + 'y', v, dt, 160, 20) * .31 + .074 * Math.cos(time * 1.15) + lag * .26,
        lag, curl, drift,
        incident: engine.accents ? incidentLight(frame, side) : [],
      };
    }
  }

  direct(frame, engine, dt) {
    const {pose: p, weights, face} = frame;
    const id = engine.emotion, script = allScripts[id];
    const awake = engine.wakeState === 'idle';
    const moving = engine.autonomous && !engine.reducedMotion;
    const gain = moving ? engine.energy : 0;
    const speed = moving && awake ? gain : 0;
    const stepDt = clamp(dt, 0, .064) * speed;
    const t = engine.actingClock;
    const manual = engine.elapsed < engine.gaze.until;
    const pointing = engine.follow && (engine.pointer.active || engine.elapsed < engine.pointer.until);
    const steer = manual ? 0 : pointing ? 1 - clamp(engine.interest.value) : 1;
    const user = this.follow('user', 1 - steer, dt, 480, 39);
    p.gazeX += user * (engine.lastFrame.pose.gazeX - p.gazeX);
    p.gazeY += user * (engine.lastFrame.pose.gazeY - p.gazeY);

    // Sync piece clocks before resolving moving track targets so gaze and visual stay locked.
    if (engine.accents) {
      for (const [name, plan] of Object.entries(allScripts)) {
        const active = id === name;
        const opacity = weights[name] * frame.accents;
        if (opacity < .0001) {
          if (!active) this.windows.delete(name);
          continue;
        }
        if (!this.windows.has(name)) {
          this.windows.set(name, {
            beat: 0,
            items: plan.stations.map((mark, i) => ({
              mark, index: i, owner: name, clock: 0, attention: new Spring(i === 0 && mark.gaze ? 1 : 0, 190, 24),
            })),
          });
        }
        this.windows.get(name).beat += stepDt;
      }
    }

    const onStage = script && engine.accents && awake;
    const {index, phase, dwell} = script ? visit(script, t) : {index: -1, phase: 0, dwell: 1};
    const baseTarget = script && index >= 0 ? script.stations[index] : null;
    const target = baseTarget && baseTarget.gaze ? baseTarget : null;
    const win = this.windows.get(id);
    const tracked = target && script.track ? script.track(index, win ? win.beat : 0, frame) : null;
    const aim = target ? (tracked || target) : null;

    const stageSteer = onStage ? steer * (script.steer ?? 1) : 0;
    const drive = this.follow('drive', stageSteer, dt, 440, 37);
    const workspace = engine.accents && script ? script.room : 0;
    const focus = clamp(this.follow('focus', workspace, dt, 245, 30));
    const scan = aim ? Math.sin((phase - .5) * Math.PI) * gain : 0;
    const x = this.follow('aimX', aim ? aim.x * 32 + 5 * scan : 0, dt, 520, 36);
    const y = this.follow('aimY', aim ? aim.y * .176 + 3 * scan : 0, dt, 510, 37);
    const nod = this.follow('nod', onStage && aim ? gain * Math.sin(phase * Math.PI * 2) : 0, dt);

    // Contact push, wall impact bounce, and shudder for blocked barrier.
    let contactPush = 0, contactImp = 0;
    if (onStage && script.contact && aim) {
      const s = phase * dwell;
      const dir = Math.sign(aim.x || 1);
      contactImp = pulse(s, .35 * dwell, .08);
      if (phase <= .35) {
        contactPush = dir * 6 * smooth(phase / .35);
      } else {
        const after = s - .35 * dwell;
        contactPush = dir * (-7 * Math.exp(-after / .28) * Math.sin(Math.min(1, after / .06) * Math.PI * .5) +
          2 * Math.exp(-after / .12) * Math.sin(after * 55));
      }
    }
    const contactX = this.follow('contactX', contactPush, dt, 900, 30);
    const contactBounce = this.follow('contactBounce', .035 * contactImp, dt, 1100, 30);
    frame.contactImpact = this.follow('contactImp', contactImp, dt, 1100, 30);
    frame.bounce += contactBounce;

    p.gazeX += drive * (x + contactX - .84 * p.gazeX);
    p.gazeY += drive * (y + nod * 2 - .78 * p.gazeY);
    face.yaw += drive * (this.follow('turn', x * .008, dt, 140, 20) - face.yaw * .82);
    face.pitch += drive * (this.follow('nodAngle', y * .008 + nod * .037, dt, 155, 20) - face.pitch * .76);
    face.yaw = clamp(face.yaw, -.38, .38);
    face.pitch = clamp(face.pitch, -.28, .28);

    const beat = (at, width) => Math.exp(-(((t - at) / width) ** 2));
    const gesture = gestures[id] || [0, 0, 0, 0, 0];
    const impulse = awake ? gain * (-.41 * beat(.09, .07) + beat(.38, .21) - .24 * beat(.8, .19)
      + .28 * Math.sin(t * 1.64) * smooth(t - 1)) : 0;
    const [lift, open, split, roll, bend] = gesture.map((value, i) =>
      this.follow('gesture' + i, value * impulse, dt, 245, 19));

    // Arrival tension pulse: anticipation -> overshoot -> settle on each visit.
    let tL = 0, tR = 0, tTilt = 0;
    if (onStage && aim && gain > 0) {
      const s = phase * dwell;
      const arrive = (-.35 * pulse(s, .03, .05) + pulse(s, .16, .1) - .2 * pulse(s, .42, .16)) * gain;
      const [nearK, farK, tiltK] = script.tension;
      const sideSign = Math.abs(aim.x) < .08 ? 0 : Math.sign(aim.x);
      tL = sideSign < 0 ? arrive * nearK : sideSign > 0 ? -arrive * farK : arrive * (nearK - farK) * .5;
      tR = sideSign > 0 ? arrive * nearK : sideSign < 0 ? -arrive * farK : arrive * (nearK - farK) * .5;
      tTilt = arrive * tiltK * sideSign;
    }
    const tensionL = this.follow('tL', tL, dt, 620, 28);
    const tensionR = this.follow('tR', tR, dt, 620, 28);
    const tiltGain = this.follow('tTilt', tTilt, dt, 540, 26);

    const rise = this.follow('rise', awake ? 0 : 4 * frame.blink * (1 - frame.blink), dt, 480, 32);
    p.tilt += roll - .036 * rise + tiltGain;
    acting.flattenLids(p, weights, 1 - Object.keys(gestures).reduce((sum, key) => sum + weights[key], 0));
    for (const side of ['l', 'r']) {
      const sign = side === 'l' ? -1 : 1;
      const height = p[side + 'h'];
      p[side + 'u1'] += sign * split * 9;
      p[side + 'd3'] += sign * split * 7;
      p[side + 'a'] += bend + rise * 2;
      const sideTension = side === 'l' ? tensionL : tensionR;
      p[side + 'h'] *= (1 + open + sign * (split + .051 * rise + .05 * drive * x / 32) - .065 * nod) * (1 + sideTension);
      p[side + 'y'] += lift + (height - p[side + 'h']) * .3 + sign * roll * 26;
      const probe = getEyeGeometry(Object.assign({}, p, {[side + 'h']: 160}), side, 0, frame.breathe);
      const minHeight = (probe.height - EyesCore.crystalAperture(probe) + 5) / (1 - frame.breathe);
      p[side + 'h'] = Math.max(p[side + 'h'], minHeight);
    }
    p.gazeY -= focus * (1 - user) * 5;
    face.matrix = getFaceMatrix(face.yaw, face.pitch, p.tilt, 1 + face.lean);
    frame.stage = focus;
    const {scale} = engine.layout;
    frame.unit = Math.min(scale, engine.width / 740, engine.height / 402);
    frame.eyeScale = scale + (Math.min(.8 * scale, .81 * frame.unit) - scale) * focus;
    if (engine.accents) this.placePanels(frame, engine, dt, stepDt);
  }

  placePanels(frame, engine, dt, stepDt) {
    const {pose: p, face, weights} = frame;
    const time = engine.flowTime;
    for (const [name, plan] of Object.entries(allScripts)) {
      const opacity = weights[name] * frame.accents * (plan.maxOpacity ?? 1);
      if (opacity < .0001) continue;
      const win = this.windows.get(name);
      if (!win) continue;
      for (const panel of win.items) {
        const {mark, index, owner} = panel;
        const tracked = plan.track ? plan.track(index, win.beat, frame) : null;
        const curX = tracked ? tracked.x : mark.x;
        const curY = tracked ? tracked.y : mark.y;
        const curZ = tracked && tracked.z !== undefined ? tracked.z : mark.z;
        const dx = p.gazeX / 32 - curX, dy = p.gazeY / 24 - curY / 136;
        const alignment = mark.gaze ? Math.exp(-2.35 * (dx * dx + dy * dy)) : 0;
        const f = clamp(panel.attention.step(alignment, dt));
        panel.clock += stepDt * (.46 + f * .92);
        const depth = curZ + f * .68;
        const flashVal = plan.flash ? plan.flash(index, win.beat, frame) : 0;
        frame.panels.push(Object.assign({}, mark, {
          index, owner, species: plan.species, room: plan.room,
          x: curX, y: curY, z: curZ,
          clock: panel.clock, beat: win.beat, opacity, focus: f, flash: flashVal, depth,
          offsetX: face.yaw * (7 + depth * 23) + Math.sin(time * .87 + panel.index) * 2,
          offsetY: face.pitch * (7 + depth * 18) - depth * 6 + Math.sin(time * 1.3 + panel.index * 2) * 2.5,
          scale: (.92 + .16 * f + .055 * depth) * (.87 + .13 * opacity),
        }));
      }
    }
    frame.panels.sort((a, b) => a.depth - b.depth);
  }
}

// Optical coordinates are relative to the *current* two splines. A positive
// delay on closing pushes the reflection down the remaining aperture.
function glassField(eye, optics, side) {
  const {u, v, lag, curl, drift} = optics;
  const sign = side === 'l' ? -1 : 1;
  const slope = -.6 + .39 * u + .27 * lag + .11 * sign * curl;
  const axis = -.29 + .53 * v + .33 * u + sign * .06;
  const arc = .08 + curl * .7 + lag * .41 + .065 * drift;
  const base = .75 + .24 * v - .12 * u, tilt = u * .17 + .08;
  return {
    axis, slope, arc, base, tilt,
    dx: eye.width * (u * .42 + lag * .08 + .026 * drift),
    dy: eye.height * (v * .48 + lag * .22 + curl * .45),
    sheen: x => axis + slope * x + arc * (1 - x * x),
    caustic: x => base + tilt * x - (arc + .035) * (1 - x * x),
    rim: .39 + u * .6 + v * .34 + .12 * lag,
    intensity: .94 + .06 * drift,
  };
}

return {StageDirection, scores, moods, glassField};
})(typeof EyesCore === 'undefined' ? globalThis.EyesCore : EyesCore,
   typeof EyesActing === 'undefined' ? globalThis.EyesActing : EyesActing);
if (typeof globalThis !== 'undefined') globalThis.EyesStage = EyesStage;
