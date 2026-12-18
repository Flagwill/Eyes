import test from 'node:test';
import assert from 'node:assert/strict';
import {EyeSimulation, EXPRESSIONS, getEyeEdges, getEyeGeometry} from '../eyes.js';
import {Direction} from '../amethyst-acting.js';
import {attachAmethyst} from '../amethyst.js';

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
