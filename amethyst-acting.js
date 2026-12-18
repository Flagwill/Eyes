// Shared by the Rive author, browser and Plasma's classic JS bundle.
var EyesActing = (function (core) {
const {Spring, EXPRESSIONS, getEyeGeometry, getFaceMatrix} = core;
const clamp = (x, min = 0, max = 1) => Math.min(max, Math.max(min, x));
const smooth = x => clamp(x) ** 2 * (3 - 2 * clamp(x));

// Deltas in model units. 'a' bends both edges together. 'uc' and 'lc'
// sculpt the aperture independently. The second colour is the incident light.
const roles = {
  idle:        ['#7042ed','#deafff',{lw:-8,rw:-8,lh:-13,rh:-13,luc:8,ruc:8,llc:-7,rlc:-7}],
  happy:       ['#d234ee','#ffb697',{la:11,ra:11,lh:3,rh:3,ly:11,ry:11}],
  curious:     ['#6045fb','#6ffff8',{lh:-24,rh:-11,ry:14,lw:-20,rw:8,lu:8,ld:6,ruc:9,rlc:-6,tilt:-.078}],
  thinking:    ['#4646ed','#81dfff',{lh:5,rh:-14,la:-10,ra:6,lu:4,ld:6,ru:10,rd:7,tilt:-.038}],
  focused:     ['#6331ef','#9dcdff',{lx:7,rx:-7,lw:8,rw:8,lu:14,ru:-14,ld:10,rd:-10,luc:6,ruc:6,lh:-7,rh:-7}],
  surprised:   ['#765aff','#a7fffd',{lh:-11,rh:-11,ly:7,ry:7,lw:-26,rw:-26,luc:11,ruc:11,llc:-10,rlc:-10,lx:11,rx:-11}],
  sleepy:      ['#9959d9','#ffd0bd',{la:-14,ra:-17,ly:-3,lu:-4,ld:-4,ru:5,rd:4,tilt:.048}],
  confused:    ['#8f36ec','#ff99cc',{lw:6,rw:-10,lh:-13,rh:-6,lu:-11,ld:-9,ru:-5,rd:-9,tilt:.081}],
  listening:   ['#7550ff','#c9b7ff',{lw:-20,rw:-14,rh:-15,lh:3,ly:5,luc:14,ruc:10,tilt:.056}],
  planning:    ['#6341f7','#9acfff',{la:6,ra:12,lh:-14,rh:6,ly:9,ry:-9,tilt:-.052}],
  reading:     ['#5a4eef','#97efff',{lw:9,rw:9,lh:15,rh:15,la:8,ra:8,lu:-10,ru:10,ld:-6,rd:6,luc:13,ruc:13,llc:-6,rlc:-6,lx:9,rx:-9,gazeY:-9}],
  searching:   ['#4551fc','#56ffea',{lh:-64,lu:11,ld:5,rw:16,rh:-12,ry:10,ruc:12,rlc:-10,tilt:-.04}],
  creating:    ['#b93fe8','#ffda75',{la:19,ra:15,lh:9,rh:-27,ry:11,ly:9,rw:-14,tilt:.076,gazeY:-12}],
  editing:     ['#9a42ed','#ffc15b',{lh:-12,rh:19,lu:12,ld:8,ru:9,rd:8,ruc:15,rlc:-9,tilt:.114,gazeX:4,gazeY:-6}],
  running:     ['#3939da','#32ffef',{lw:23,rw:23,lh:1,rh:0,lu:10,ru:-10,ld:5,rd:-5,luc:8,ruc:8,llc:-7,rlc:-7,gazeY:-13}],
  mcp:         ['#7142f4','#64ffdf',{lx:-18,rx:18,lw:-10,rh:-15,ry:10,rw:-18,lu:-11,ru:8,lh:9,ruc:11,tilt:-.045,gazeY:-10}],
  tool:        ['#644adc','#ffa164',{lh:21,rh:-18,lu:6,ru:-5,ld:8,rd:-7,tilt:-.069}],
  skill:       ['#983dec','#ffda8f',{la:24,ra:12,lw:-12,lh:-17,rh:12,ry:-7,tilt:-.051,gazeY:-17}],
  testing:     ['#4836db','#67ffb2',{lh:23,rh:-21,lw:-12,rw:5,lu:-9,ru:-7,rd:-6,luc:9,ruc:6}],
  debugging:   ['#c62790','#ff694e',{lh:29,rh:-9,lu:25,ru:-10,ld:7,rd:-6,luc:11,llc:-8,rw:-19,tilt:-.085}],
  reviewing:   ['#5743f3','#92e3ff',{lh:-34,rh:23,lu:-12,ru:-13,ld:-7,rd:-6,tilt:.04}],
  saving:      ['#7d3cef','#90ffdc',{la:19,ra:19,luc:6,ruc:6,lh:-10,rh:-10,lx:8,rx:-8}],
  delegating:  ['#7844fe','#66ecff',{lx:-17,rx:17,lw:-21,rw:-11,lh:10,rh:-21,lu:-9,ru:9,tilt:.043}],
  waiting:     ['#9549f0','#fcb4ff',{lh:10,rh:-20,lw:-14,rw:-12,lu:-10,ru:8,tilt:.052}],
  blocked:     ['#bf258d','#ff6757',{lu:-15,ru:15,ld:-9,rd:9,la:-13,ra:-13,lh:-14,rh:6}],
  retrying:    ['#9836da','#ffab62',{lu:17,ru:-17,ld:8,rd:-8,la:9,ra:9,tilt:.015}],
  summarizing: ['#7445df','#ffcf9d',{lw:13,rw:13,lh:-18,rh:-8,la:9,ra:10,tilt:-.035}],
  complete:    ['#ea39df','#ffcf74',{la:15,ra:15,lh:5,rh:5,ly:13,ry:13,lw:7,rw:7}],
};

const palette = {};
for (const id of Object.keys(roles)) {
  palette[id] = (roles[id][0].slice(1)+roles[id][1].slice(1))
    .match(/../g).map(value => parseInt(value,16));
}

function dress(pose,id,weight=1) {
  for (const [key,delta] of Object.entries(roles[id][2])) pose[key] += weight*delta;
  return pose;
}

const shear = {focused:.14,running:.105,blocked:-.09,searching:.08};

function slant(weights) {
  let result = 0;
  for (const key of Object.keys(shear)) result += shear[key]*(weights[key] || 0);
  return result;
}

// The live layer sets absolute eye bounds after blending the authored knots.
// Reset each property before applying its fraction to avoid feedback at rest.
// Bake the same softened crown into each authored pose that the stage uses
// at runtime. The shoulder controls stay live on the reference splines.
function flattenLids(p,w,work) {
  const factor=1-.68*(w.idle||0)-.46*(w.surprised||0)-.33*(w.curious||0)-.19*work;
  for (const side of ['l','r']) {
    p[side+'uc']*=factor;
    p[side+'lc']*=factor;
  }
}

function controls(frame,p,a) {
  const values = Object.assign({},frame.riveInputs,{
    sculpt:100,lookx:0,looky:0,cheer:a.cheer,glass:0,
    propleft:100*clamp(-p.gazeX/40),propright:100*clamp(p.gazeX/40),
    propup:100*clamp(-p.gazeY/28),propdown:100*clamp(p.gazeY/28)
  });
  for (const side of ['l','r']) {
    values[side+'x'] = (280+p[side+'x'])/6;
    values[side+'y'] = (170+p[side+'y'])/4;
    values[side+'w'] = p[side+'w']*(1+frame.breathe)/3;
    values[side+'h'] = p[side+'h']*(1-frame.breathe)/3;
  }
  return values;
}

// Hold targets in performance time. Eyes track the action first, the skull
// follows with a slower spring, then the reflected light settles.
function score(id, time) {
  const t = time % core.getPerformanceDuration(id);
  const beat = (at, rise, hold, fall) =>
    smooth((t-at)/rise) * (1-smooth((t-at-rise-hold)/fall));
  const take = time < .3 ? beat(0,.09,.03,.13) : 0;
  const land = time < 1 ? beat(.16,.14,.06,.48) : 0;
  const cue = {squint:.24*take-.12*land, lift:6*take-4*land, zoom:-.036*take+.03*land};
  const [a,b,c] = core.getActingCues(id,time);
  switch (id) {
    case 'reading':
    case 'summarizing':
    case 'reviewing':
      cue.x = -12+13*a+21*b+11*c;
      cue.lift += -8*a+8*c;
      cue.scan = b+2*c;
      break;
    case 'running': {
      const tap = [.35,.57,.95,1.12,2.2,4.35,4.6,7.1,7.26,7.53].reduce(
        (sum,at)=>sum+beat(at,.035,.025,.09),0);
      const read = beat(1.34,.13,.58,.16)+beat(4.9,.15,1.05,.3)+beat(7.7,.18,.5,.37);
      cue.x = -14*a+19*read-12*c;
      cue.lift += 3.7*tap-6*read;
      cue.squint += .09*tap-.2*read;
      cue.flash = tap+.4*read;
      cue.sweep = 4*tap+2*read;
      cue.zoom += .052*read;
      break;
    }
    case 'skill':
    case 'creating': {
      const wind = beat(.22,.55,.37,.42)+beat(4.8,.35,.3,.48);
      const cast = beat(1.21,.65,.45,1.2)+beat(5.63,.54,.7,1.6);
      cue.roll = .066*wind-.16*cast;
      cue.lift += 9*wind-13*cast;
      cue.zoom += -.043*wind+.064*cast;
      cue.x = -21*wind+22*cast;
      cue.pen = cast-.65*wind;
      cue.flash = cast;
      break;
    }
    case 'editing': {
      const stroke = beat(.3,.73,.3,.43)+beat(1.83,.57,.39,.24)+beat(5.67,.85,.27,.55);
      const check = beat(3.38,.24,.79,.7);
      cue.pen = stroke-.62*check;
      cue.press = beat(.12,.12,.78,.19)+beat(1.56,.22,.76,.22)+beat(5.41,.23,.92,.29);
      cue.x = 18*stroke-23*check;
      cue.roll = .043*stroke-.167*check;
      cue.lift += 6*stroke-15*check;
      cue.split = .18*stroke-.37*check;
      cue.zoom += .05*stroke-.07*check;
      break;
    }
    case 'blocked':
      cue.roll = .071*a-.082*b;
      cue.squint += .29*beat(.28,.18,.1,.57)-.17*c;
      cue.flash = a+b;
      cue.zoom -= .059*a;
      break;
    case 'debugging': {
      const flinch = beat(.36,.09,.16,.48)+beat(4.87,.11,.11,.27);
      const inspect = beat(1.2,.37,1.14,.42)+beat(5.52,.64,1.63,.83);
      const found = beat(2.62,.11,.64,.6)+beat(8.18,.19,.54,.97);
      cue.flash = flinch+.51*inspect+found;
      cue.lock = inspect;
      cue.solve = found;
      cue.squint += .22*inspect-.4*found;
      cue.zoom += -.105*flinch+.105*inspect;
      cue.roll = .093*flinch-.058*inspect;
      cue.split = .34*flinch-.27*inspect;
      cue.x = 9*flinch-20*inspect+24*found;
      break;
    }
    case 'thinking':
      cue.roll = -.066*a+.106*b;
      cue.squint += .17*a-.63*c;
      cue.split = -.21*b;
      cue.x = -13*a+9*b-26*c;
      cue.lift += -6*a+3*b-12*c;
      cue.zoom += -.05*a+.05*c;
      cue.flash = c;
      cue.lock = a+.8*b;
      break;
    case 'complete':
    case 'happy':
      cue.roll = -.072*land+.105*beat(1.63,.19,.3,.55)-.056*b;
      cue.lift += -11*land-6*a-8*b;
      cue.flash = land+.7*a+.6*c;
      cue.cheer = beat(.24,.24,.16,.72)+beat(1.7,.15,.27,.73)+beat(6.25,.27,.21,.93);
      break;
    case 'testing':
      cue.split = -.15*a+.54*b;
      cue.lift += 7*c;
      cue.flash = c;
      break;
    case 'mcp':
      cue.split = .21*a-.36*b;
      cue.zoom += .07*c;
      cue.flash = b+c;
      cue.link = beat(.31,.71,.63,.86)+beat(4.6,.5,.6,1.1);
      break;
    case 'searching':
    case 'curious':
      cue.roll = .093*a-.053*b;
      cue.zoom += .066*b-.05*c;
      cue.split = -.32*a+.17*b;
      break;
    default:
      cue.roll = .032*(a-b);
      cue.zoom += .033*(a-c);
  }
  return cue;
}

class Direction {
  constructor() {
    this.channels = {};
    this.output = 0;
    this.attention = new Spring(0,490,36);
    this.turn = new Spring(0,144,19);
    this.nod = new Spring(0,138,19);
    for (const key of ['squint','lift','zoom','x','roll','split','flash','pen','scan','sweep','press','lock','cheer','link','solve']) {
      this.channels[key] = key === 'zoom' || key === 'roll' ? new Spring(0, 115, 17)
        : new Spring(0, key === 'flash' || key === 'lift' ? 650 : 330, 28);
    }
  }

  sample(engine, dt) {
    const frame = engine.lastFrame;
    const pose = Object.assign({},frame.pose);
    const weights = {};
    const rgb = [0,0,0,0,0,0];
    let total = 0;
    for (const {id} of EXPRESSIONS) total += Math.max(0,engine.expressionWeights[id].value);
    for (const {id} of EXPRESSIONS) {
      const weight = weights[id] = Math.max(0,engine.expressionWeights[id].value)/total;
      if (!weight) continue;
      dress(pose,id,weight);
      for (let i=0;i<6;i++) rgb[i] += weight*palette[id][i];
    }
    const live = engine.autonomous && !engine.reducedMotion && engine.wakeState === 'idle';
    const target = live ? score(engine.emotion,engine.actingClock) : {};
    const pointing = engine.follow && (engine.pointer.active || engine.elapsed < engine.pointer.until);
    const attention = pointing ? engine.interest.value : 0;
    pose.attentionAccent = this.attention.step(pose.attentionAccent,dt);
    const acting = {};
    for (const [key,spring] of Object.entries(this.channels)) {
      const gain = key === 'x' ? (engine.elapsed < engine.gaze.until ? 0 : 1-attention) : 1;
      acting[key] = spring.step((target[key] || 0)*gain*engine.energy,dt);
    }
    // Integrate output speed. Multiplying absolute time by a fading state
    // weight would fast-forward the stream during a late interruption.
    if (live) this.output += clamp(dt,0,.064)*engine.energy*(.62+acting.sweep*4);
    acting.output = this.output;
    pose.gazeX += acting.x;
    pose.gazeY += acting.lift;
    pose.lightGazeX += acting.x;
    pose.lightGazeY += acting.lift;
    pose.tilt += acting.roll;
    for (const side of ['l','r']) {
      const height = side+'h';
      const old = pose[height];
      pose[height] *= 1-acting.squint+(side==='l' ? -1 : 1)*acting.split;
      pose[side+'y'] += (old-pose[height])*.33;
      // Keep even the most compressed expression open at every cubic
      // control point, including during interrupted blends.
      const probe = getEyeGeometry(Object.assign({},pose,{[height]:160}),side,0,frame.breathe);
      const loss = probe.height-core.crystalAperture(probe);
      pose[height] = Math.max(pose[height],(loss+5)/(1-frame.breathe));
    }
    const yaw = clamp(frame.face.yaw+this.turn.step(acting.x*.005,dt),-.38,.38);
    const pitch = clamp(frame.face.pitch+this.nod.step(acting.lift*.006,dt),-.28,.28);
    const lean = frame.face.lean+acting.zoom;
    const face = {yaw,pitch,lean,matrix:getFaceMatrix(yaw,pitch,pose.tilt,1+lean)};
    reserveHeadroom(pose,face.matrix,engine.layout,frame);
    return Object.assign({},frame,{pose,face,weights,acting,body:rgb.slice(0,3),light:rgb.slice(3),
      shear:slant(weights),riveInputs:controls(frame,pose,acting)});
  }
}

// Follow the upper lids through projection at full opening. Using the blink
// here would make the whole face kick back up each time the eyes close.
function reserveHeadroom(pose,m,layout,frame) {
  const room = layout.centerY/(layout.stretchY*layout.scale);
  let top = 0;
  for (const side of ['l','r']) {
    const eye = getEyeGeometry(pose,side,0,frame.breathe);
    for (let i=-8;i<=8;i++) {
      const u = i/8;
      const x = (pose[side+'x']+u*eye.width/2)*(1+frame.bounce);
      const y = (pose[side+'y']+core.getEyeEdges(eye,u).upper)*(1-frame.bounce);
      top = Math.min(top,(x*m[4]+y*m[5])/(1+x*m[12]+y*m[13]));
    }
  }
  const overflow = 9-room-top-pose.gazeY*layout.gazeScaleY;
  pose.gazeY += 4*Math.log1p(Math.exp(overflow/4))/layout.gazeScaleY;
}

return {Direction,dress,slant,controls,flattenLids};
})(typeof EyesCore === 'undefined' ? globalThis.EyesCore : EyesCore);
if (typeof globalThis !== 'undefined') globalThis.EyesActing = EyesActing;
