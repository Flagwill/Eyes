import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {Direction, EyeSimulation, EXPRESSIONS, getEyeEdges, getEyeGeometry, drawPanels} from '../eyes.js';
import {attachAmethyst, glassField, paintAmethyst} from '../amethyst.js';
import {StageDirection, scores, moods} from '../eyes.js';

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

test('all 20 scores visit every gaze station, advancing clocks and emitting station light',()=>{
  assert.deepEqual(Object.keys(scores).sort(),EyesCore.ACTIVITIES.map(a=>a.id).sort());
  for (const [id,score] of Object.entries(scores)) {
    const {step}=rehearsal(id);
    const seen=new Set();
    const gazeIndices=score.stations.map((s,i)=>s.gaze?i:-1).filter(i=>i>=0);
    const history=score.stations.map(()=>({minFocus:Infinity,maxFocus:0,clock:0,beat:0}));
    for (let i=0;i<210;i++) {
      const f=step(1,1/30);
      if (i<14) continue;
      assert.equal(f.panels.length,score.stations.length,id);
      for (const panel of f.panels) {
        const item=history[panel.index];
        assert.ok(panel.clock>item.clock,id);
        assert.ok(panel.beat>item.beat,id);
        item.clock=panel.clock;
        item.beat=panel.beat;
        item.minFocus=Math.min(item.minFocus,panel.focus);
        item.maxFocus=Math.max(item.maxFocus,panel.focus);
        if (!panel.gaze || panel.focus<=.6) continue;
        // Count only genuine fixations with gaze aligned to the station's current position.
        if (Math.abs(f.pose.gazeX/32-panel.x)<.5 &&
            Math.abs(f.pose.gazeY/24-panel.y/136)<.55) {
          seen.add(panel.index);
          const sides=Math.abs(panel.x)<.15?['l','r']:[panel.x<0?'l':'r'];
          assert.ok(sides.some(side=>f.optics[side].incident.some(l=>l.color===panel.color && l.power>.08)),id);
        }
      }
    }
    assert.equal(seen.size,gazeIndices.length,id+' seen='+[...seen]+' expected='+gazeIndices);
    if (gazeIndices.length>=2 || score.visits.some(([idx])=>idx===-1)) {
      for (const idx of gazeIndices) {
        assert.ok(history[idx].maxFocus-history[idx].minFocus>.1,id+' focus swing on '+idx);
      }
    }
  }
});

test('anti-template guard: 20 distinct species, terminal only on running, sheets limited to 3 states',()=>{
  const speciesList=Object.values(scores).map(s=>s.species);
  assert.equal(new Set(speciesList).size,20);
  const terminals=Object.entries(scores).filter(([,s])=>s.species==='terminal').map(([id])=>id);
  assert.deepEqual(terminals,['running']);
  const sheets=Object.entries(scores)
    .filter(([,s])=>s.species==='terminal'||Boolean(globalThis.EyesSpace.species[s.species]?.sheet))
    .map(([id])=>id).sort();
  assert.deepEqual(sheets,['reading','reviewing','running']);
});

function isConvex(pts) {
  if (!Array.isArray(pts) || pts.length<3) return false;
  for (const p of pts) if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) return false;
  let sign=0;
  for (let i=0;i<pts.length;i++) {
    const a=pts[i], b=pts[(i+1)%pts.length], c=pts[(i+2)%pts.length];
    const cross=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);
    if (Math.abs(cross)<1e-6) continue;
    const s=Math.sign(cross);
    if (sign && s!==sign) return false;
    sign=s;
  }
  return true;
}

function validPaint(paint) {
  const isRgba=c=>Array.isArray(c)&&c.length===4&&c.every(Number.isFinite);
  if (isRgba(paint)) return true;
  return Boolean(paint && Array.isArray(paint.start) && Array.isArray(paint.end) &&
    paint.start.length===2 && paint.end.length===2 &&
    Array.isArray(paint.colors) && paint.colors.length>=2 && paint.colors.every(isRgba));
}

test('all 27 stage states are WorkPlane mesh compatible across beats and frozen at beat=0',()=>{
  const states=[...Object.keys(scores),...Object.keys(moods)];
  for (const id of states) {
    const {sim,step}=rehearsal(id);
    const frame=step(80);
    for (const beat of [0,1.6,3.7]) {
      let paths=0;
      const mesh={
        setClip(pts) {
          assert.ok(pts.length===0 || isConvex(pts),id+' clip convex at beat='+beat);
        },
        addPath(points,paint,strokeWidth) {
          paths++;
          assert.ok(validPaint(paint),id+' valid paint at beat='+beat);
          if (strokeWidth<=0) assert.ok(isConvex(points),id+' convex fill at beat='+beat+': '+JSON.stringify(points));
          else {
            assert.ok(points.length>=2,id+' stroke points');
            for (const p of points) assert.ok(Number.isFinite(p[0])&&Number.isFinite(p[1]),id+' finite stroke');
          }
        },
      };
      const patched={...frame,panels:frame.panels.map(p=>({...p,beat,clock:beat}))};
      drawPanels({mesh,globalAlpha:1},sim,patched);
      assert.ok(paths<=600,id+' paths='+paths);
      if (beat===0) assert.ok(paths>=20,id+' frozen beat=0 paths='+paths);
    }
  }
});

test('CMake QML classic bundle runs drawPanels cleanly with WorkPlane mesh stub',()=>{
  const context=vm.createContext({});
  const files=['vendor/sentient-eye-engine/rig.js','eyes-core.js','amethyst-acting.js',
    'amethyst-stage.js','amethyst-space.js','amethyst-panels.js'];
  vm.runInContext(files.map(f=>readFileSync(f,'utf8')).join('\n'),context);
  for (const id of ['running','blocked']) {
    const sim=new context.EyesCore.EyeSimulation({random:()=>.5});
    sim.resize(1280,720,1,true);
    sim.setEmotion(id);
    const dir=new context.EyesStage.StageDirection();
    let frame;
    for (let i=0;i<90;i++) { sim.update(1/60); frame=dir.sample(sim,1/60); }
    let count=0;
    const mesh={setClip(){},addPath(){count++;}};
    context.EyesPanels.drawPanels({mesh,globalAlpha:1},sim,frame);
    assert.ok(count>20,id+' bundle drawPanels count='+count);
  }
});

test('idle is pure and 7 mood ambients keep room=0, full eye scale, and no sheet/terminal species',()=>{
  for (const {id} of EyesCore.EMOTIONS) {
    const {sim,step}=rehearsal(id);
    const f60=step(60);
    if (id==='idle') assert.equal(f60.panels.length,0);
    else {
      assert.ok(f60.panels.length>0,id);
      assert.equal(moods[id].room,0,id);
      assert.ok(Math.abs(f60.eyeScale-sim.layout.scale)<1e-6,id);
      for (const p of f60.panels) {
        assert.equal(p.owner,id);
        assert.notEqual(p.species,'terminal');
        assert.ok(!globalThis.EyesSpace.species[p.species]?.sheet,id);
      }
    }
    sim.wake();
    const w0=step();
    assert.equal(w0.blink,1);
    assert.equal(w0.panels.length,0);
    let opened=false;
    for (let i=0;i<120;i++) {
      const f=step();
      assert.equal(f.blink,sim.lastFrame.blink);
      if (id==='idle') assert.equal(f.panels.length,0);
      else if (f.accents===0) assert.equal(f.panels.length,0);
      else assert.ok(Math.abs(f.eyeScale-sim.layout.scale)<1e-6,id);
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
  for (const id of [...Object.keys(scores),...Object.keys(moods)]) {
    const {sim,step}=rehearsal(id);
    const frame=step(60);
    function paint(panels) {
      const face=recorder(),stage=recorder();
      paintAmethyst(face.ctx,sim,{...frame,panels},false,stage.ctx);
      return {face:face.log,stage:stage.log};
    }
    const before=paint(frame.panels);
    const after=paint(frame.panels.map(p=>({...p,clock:p.clock+.65,beat:p.beat+.65})));
    assert.notDeepEqual(after.stage,before.stage,id);
    assert.deepEqual(after.face,before.face,id);
    assert.deepEqual(before.face,paint([]).face,id);
    if (scores[id]) assert.equal(before.face.filter(([op])=>op==='stroke').length,2,id);
    assert.ok(!before.face.some(([op])=>['arc','fillText','strokeText','drawImage'].includes(op)),id);
  }
});
