import test from 'node:test';
import assert from 'node:assert/strict';
import {Direction, EyeSimulation, EXPRESSIONS, getEyeEdges, getEyeGeometry} from '../eyes.js';
import {attachAmethyst, glassField, paintAmethyst} from '../amethyst.js';
import {StageDirection, scores} from '../eyes.js';

function scene(id, options) {
  const sim = new EyeSimulation({random:()=>.71, ...options});
  sim.resize(960,600,1,true);
  sim.setEmotion(id);
  const direction = new Direction();
  function advance(n,dt=1/60) {
    let result;
    for (let i=0;i<n;i++) {
      sim.update(dt);
      result = direction.sample(sim,dt);
    }
    return result;
  }
  return {sim,advance};
}

test('all 28 studies retain finite projected faces and separated lid splines under interruption',()=>{
  const {sim,advance} = scene('idle');
  sim.energy = 1;
  for (const {id} of EXPRESSIONS) {
    sim.setEmotion(id);
    for (let i=0;i<160;i++) {
      if (i===13) sim.blink();
      if (i===22) sim.setEmotion('sleepy');
      if (i===29) sim.setEmotion(id);
      const frame = advance(1);
      assert.ok([...frame.body,...frame.light,...frame.face.matrix,...Object.values(frame.pose)]
        .every(Number.isFinite),id);
      assert.ok(Math.abs(frame.face.yaw)<=.38 && Math.abs(frame.face.pitch)<=.28);
      for (const side of ['l','r']) {
        const eye = getEyeGeometry(frame.pose,side,side==='l'?frame.blink:frame.rightBlink,frame.breathe);
        assert.ok(EyesCore.crystalAperture(eye)>0,id);
      }
    }
  }
});

test('interrupted direction, lighting and gestures never switch at zero elapsed time',()=>{
  const {sim,advance} = scene('running');
  let last = advance(86);
  for (const id of ['editing','debugging','thinking','happy','complete','mcp','sleepy']) {
    sim.setEmotion(id);
    const next = advance(1,0);
    for (const key of ['body','light','acting','face','pose']) {
      assert.deepEqual(next[key],last[key],id+' '+key);
    }
    last = advance(11);
  }
});

test('reduced motion keeps the optical role and freezes acting, plus happy bands retain thickness',()=>{
  const {sim,advance} = scene('running',{reducedMotion:true});
  const terminal = advance(200);
  assert.deepEqual(advance(60).acting,terminal.acting);
  assert.ok(terminal.light[1]>terminal.light[0]);
  sim.setEmotion('editing');
  const edit = advance(160);
  assert.ok(edit.light[0]>edit.light[2] && edit.pose.rh>edit.pose.lh*2);
  for (const id of ['happy','complete']) {
    sim.setEmotion(id);
    const {pose} = advance(200);
    for (const side of ['l','r']) {
      const eye = getEyeGeometry(pose,side,0,0);
      for (let i=0;i<=20;i++) {
        const {upper,lower} = getEyeEdges(eye,i/10-1);
        assert.ok(Math.abs(lower-upper-eye.height)<1e-5);
      }
    }
  }
});

test('attaching the preview preserves model outputs, wake timing and the default renderer',()=>{
  const {sim} = scene('idle');
  const {sim:reference} = scene('idle');
  const original = sim.draw;
  const study = attachAmethyst(sim,{dataset:{},style:{removeProperty(){}}});
  sim.wake();
  reference.wake();
  for (let i=0;i<160;i++) {
    if (i===114) {sim.setActivity('editing');reference.setActivity('editing');}
    assert.deepEqual(sim.update(1/60),reference.update(1/60));
  }
  study.destroy();
  assert.equal(sim.draw,original);
});

test('the pen travels, pulls back for a check, and pauses with autonomous motion off',()=>{
  const {advance,sim} = scene('editing');
  const start = advance(12);
  const stroke = advance(62);
  const check = advance(169);
  assert.ok(stroke.acting.pen>start.acting.pen+.5);
  assert.ok(check.acting.pen<-.3 && check.pose.tilt<stroke.pose.tilt-.09);
  assert.ok(check.face.lean<stroke.face.lean);
  sim.autonomous = false;
  const held = advance(180);
  assert.equal(advance(120).acting.output,held.acting.output);
});

test('debugging recoils, inspects the break and opens on the fix',()=>{
  const {advance} = scene('debugging');
  const recoil = advance(37);
  const inspect = advance(73);
  const solved = advance(80);
  assert.ok(inspect.face.lean>recoil.face.lean+.08);
  assert.ok(inspect.acting.lock>.5 && solved.acting.solve>.5);
  assert.ok(solved.pose.rh>inspect.pose.rh+10);
});

test('terminal scroll integrates taps, freezes in reduced motion and resumes without a time jump',()=>{
  const {advance,sim} = scene('running');
  const first = advance(16);
  const burst = advance(60);
  const afterRead = advance(100);
  const hold = advance(60);
  assert.ok(burst.acting.output-first.acting.output>hold.acting.output-afterRead.acting.output);
  sim.reducedMotion = true;
  assert.equal(advance(240).acting.output,hold.acting.output);
  sim.reducedMotion = false;
  const resumed = advance(1);
  assert.ok(resumed.acting.output-hold.acting.output<.1);
});

function rehearsal(id,options={}) {
  const sim=new EyeSimulation({random:()=>.71,...options});
  sim.resize(960,540,1,true);
  sim.setEmotion(id);
  const stage=new StageDirection();
  const step=(frames=1,dt=1/60)=>{
    let frame;
    for (let i=0;i<frames;i++) {
      sim.update(dt);
      frame=stage.sample(sim,dt);
    }
    return frame;
  };
  return {sim,step};
}

test('all 20 scores visit every window, advancing content and lifting the attended plane',()=>{
  assert.deepEqual(Object.keys(scores).sort(),EyesCore.ACTIVITIES.map(a=>a.id).sort());
  for (const [id,score] of Object.entries(scores)) {
    const {step}=rehearsal(id);
    const seen=new Set();
    const history=score.cards.map(()=>({min:Infinity,max:0,clock:0}));
    assert.ok([2,3].includes(history.length));
    for (let i=0;i<180;i++) {
      const f=step(1,1/30);
      if (i<14) continue;
      assert.equal(f.panels.length,score.cards.length);
      for (const panel of f.panels) {
        const item=history[panel.index];
        assert.ok(panel.clock>item.clock);
        item.clock=panel.clock;
        item.min=Math.min(item.min,panel.scale);
        item.max=Math.max(item.max,panel.scale);
        if (panel.focus<.72) continue;
        // On departure the light fades after the eyes have already left.
        // Count only genuine fixations, with both gaze and focus aligned.
        if (Math.abs(f.pose.gazeX/32-panel.x)<.34 &&
            Math.abs(f.pose.gazeY/24-panel.y/136)<.4) seen.add(panel.index);
        const side=panel.x<0?'l':'r';
        assert.ok(f.optics[side].incident.some(l=>l.color===panel.color && l.power>.1),id);
      }
    }
    assert.equal(seen.size,history.length,id);
    assert.ok(history.every(h=>h.max-h.min>.1),id);
  }
});

test('eight emotional solos have no work plane, wake preserves the blink and lifts the glass',()=>{
  for (const {id} of EyesCore.EMOTIONS) {
    const {sim,step}=rehearsal(id);
    assert.equal(step(60).panels.length,0);
    sim.wake();
    assert.equal(step().blink,1);
    let opened=false;
    for (let i=0;i<120;i++) {
      const f=step();
      assert.equal(f.blink,sim.lastFrame.blink);
      assert.equal(f.panels.length,0);
      if (f.blink<.1 && f.optics.l.lag<-.04) opened=true;
      for (const side of ['l','r']) {
        const eye=getEyeGeometry(f.pose,side,f.blink,f.breathe);
        assert.ok(EyesCore.crystalAperture(eye)>0,id);
      }
    }
    assert.ok(opened,id);
  }
});

test('reflection, refraction, caustic and pixel rim move with gaze, lag closure and breathe at rest',()=>{
  const {sim,step}=rehearsal('idle');
  const sample=f=>glassField(getEyeGeometry(f.pose,'l',f.blink,f.breathe),f.optics.l,'l');
  const still=sample(step(80)),breath=sample(step(100));
  assert.ok(Math.abs(still.intensity-breath.intensity)>.03);
  assert.ok(Math.abs(still.caustic(.7)-breath.caustic(.7))>.02);
  sim.look(-1,-.6);
  const left=sample(step(45));
  sim.look(1,.6);
  const right=sample(step(45));
  assert.ok(left.dx-right.dx>24 && left.dy-right.dy>12);
  assert.ok(left.rim-right.rim>.25);
  assert.ok(Math.abs(left.sheen(.6)-right.sheen(.6))>.3);
  sim.blink();
  const trace=Array.from({length:26},()=>step());
  const lag=trace.map(f=>f.optics.l.lag);
  assert.ok(Math.max(...lag)>.3 && Math.min(...lag)<-.15);
  const curvature=f=>f.sheen(-1)+f.sheen(1)-2*f.sheen(0);
  assert.ok(trace.some(f=>Math.abs(curvature(sample(f))-curvature(right))>.22));
});

test('manual gaze wins, motion settings freeze the content clock and changes keep spring continuity',()=>{
  const {sim,step}=rehearsal('running');
  step(58);
  sim.look(1,-.45);
  const manual=step(46);
  assert.ok(manual.panels.find(p=>p.index===1).focus>.6);
  sim.setActivity('editing');
  const interrupt=step(1,0);
  for (const key of ['pose','face','panels','optics']) assert.deepEqual(interrupt[key],manual[key],key);
  for (const mode of ['autonomous','reducedMotion']) {
    sim[mode]=mode==='reducedMotion';
    const held=step(145);
    const next=step(60);
    assert.deepEqual(next.panels.map(p=>p.clock),held.panels.map(p=>p.clock));
    assert.equal(held.optics.l.drift,next.optics.l.drift);
    sim[mode]=!sim[mode];
  }
  assert.equal(rehearsal('editing',{accents:false}).step(120).optics.l.incident.length,0);
});

// Record actual Canvas commands on each plane separately. Changing the
// content clock must not affect even one drawing command in the lens.
function recorder() {
  const log=[];
  const target={mesh:null,canvas:{width:960,height:540,hasAttribute:()=>false},globalAlpha:1,
    getTransform:()=>({a:1,b:0,c:0,d:1,e:480,f:250})};
  const ctx=new Proxy(target,{get(obj,key) {
    if (key in obj) return obj[key];
    return (...args)=>{
      log.push([key,...args]);
      if (key.startsWith('create')) return {addColorStop:(...stop)=>log.push(stop)};
    };
  }});
  return {ctx,log};
}

test('no activity glyphs or window content can be drawn into either lens',()=>{
  for (const id of Object.keys(scores)) {
    const {sim,step}=rehearsal(id);
    const frame=step(60);
    function paint(panels) {
      const face=recorder(),stage=recorder();
      paintAmethyst(face.ctx,sim,{...frame,panels},false,stage.ctx);
      return {face:face.log,stage:stage.log};
    }
    const before=paint(frame.panels);
    const after=paint(frame.panels.map(p=>({...p,clock:p.clock+.65})));
    assert.notDeepEqual(after.stage,before.stage,id);
    assert.deepEqual(after.face,before.face,id);
    assert.deepEqual(before.face,paint([]).face,id);
    assert.equal(before.face.filter(([op])=>op==='stroke').length,2,id);
    assert.ok(!before.face.some(([op])=>['arc','fillText','strokeText','drawImage'].includes(op)),id);
  }
});
