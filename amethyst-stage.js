// Shared performance layer for the browser, live Rive inputs and Plasma.
var EyesStage = (function(EyesCore,acting) {
const {Spring,getEyeGeometry,getFaceMatrix}=EyesCore;
const {Direction}=acting;

const clamp = (x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x));
const smooth = x=>clamp(x)**2*(3-2*clamp(x));
const cyan=[92,243,255], gold=[255,200,104], coral=[255,115,106];
const mint=[95,255,193], lilac=[211,168,255], rose=[255,164,208];

// Each mark names a panel, its light, lateral station (-1..1), elevation,
// width and depth. Durations are dwell times, in seconds, in visit order.
function card(kind,color,x,y,width,z) {return {kind,color,x,y,width,z};}
function score(visits,...cards) {return {visits,cards};}
const scores = {
  listening:score([[0,2.3],[1,1.1],[0,1.6],[1,1.8]],
    card('wave',cyan,-1,-38,132,.2),card('notes',lilac,1,42,102,-.6)),
  planning:score([[0,1.3],[2,1.8],[1,1.4],[2,1.1]],
    card('steps',lilac,-1,-64,112,-.3),card('map',cyan,1,-27,124,-.5),card('plan',gold,-.22,130,149,.8)),
  reading:score([[0,2.15],[1,1.65],[0,1.45],[1,2.4]],
    card('book',cyan,-1,19,127,.25),card('pages',gold,1,-45,114,-.35)),
  searching:score([[0,.92],[1,1.12],[2,1.37],[1,1.6]],
    card('index',cyan,-1,-67,110,-.6),card('search',mint,1,7,138,.2),card('pages',cyan,-.34,126,122,.55)),
  creating:score([[0,1.12],[1,2.5],[0,1.46],[1,2.16]],
    card('swatches',rose,-1,-35,111,-.45),card('sketch',gold,1,65,150,.72)),
  editing:score([[0,1.55],[2,1.62],[1,1.55],[0,2.5]],
    card('code',gold,1,24,140,.32),card('diff',cyan,-1,-52,116,-.53),card('ink',gold,-.19,138,148,.85)),
  saving:score([[0,1.48],[1,2.32],[0,1.05],[1,1.76]],
    card('pages',gold,-1,51,112,-.3),card('save',mint,1,46,138,.38)),
  running:score([[0,1.39],[1,1.01],[0,1.82],[2,1.32],[1,1.1]],
    card('terminal',cyan,-1,15,144,.34),card('output',gold,1,-57,126,-.37),card('meter',cyan,.31,127,141,.74)),
  mcp:score([[0,1.16],[2,1.06],[1,1.48],[2,1.14]],
    card('ports',cyan,-1,-27,109,-.2),card('map',mint,1,-27,109,-.45),card('hub',gold,0,139,125,.7)),
  tool:score([[0,1.2],[1,1.8],[0,1.05],[1,1.22]],
    card('sliders',gold,-1,48,133,.36),card('meter',cyan,1,-45,116,-.2)),
  skill:score([[0,1.65],[1,2.22],[0,1.12],[1,1.58]],
    card('deck',lilac,-1,-47,128,-.3),card('book',gold,1,33,131,.53)),
  testing:score([[0,1.35],[1,1.6],[2,1.3],[1,1.08]],
    card('cases',mint,-1,4,128,.28),card('tests',cyan,1,-48,123,-.2),card('pass',mint,.18,135,133,.78)),
  debugging:score([[1,.98],[0,1.8],[1,1.43],[2,1.1],[0,2.56],[1,1.61]],
    card('break',coral,-1,-19,141,.56),card('trace',gold,1,33,117,-.15),card('diff',coral,-.26,140,125,.71)),
  reviewing:score([[0,1.52],[1,1.31],[0,1.04],[1,1.97]],
    card('diff',coral,-1,13,129,-.2),card('diff',mint,1,13,129,.24)),
  retrying:score([[0,.95],[1,1.18],[0,1.33],[1,1.86]],
    card('retry',gold,-1,43,128,.2),card('output',coral,1,9,119,-.3)),
  delegating:score([[2,1.1],[0,1.24],[2,1.15],[1,1.55]],
    card('queue',cyan,-1,-65,115,-.4),card('queue',lilac,1,-56,119,-.24),card('branch',gold,0,137,140,.72)),
  waiting:score([[0,2.44],[1,2.05],[0,1.5],[1,2.92]],
    card('message',rose,-1,44,114,-.2),card('dots',lilac,1,-40,105,-.6)),
  blocked:score([[0,1.71],[1,1.23],[0,2.59],[1,1.56]],
    card('barrier',coral,-1,18,133,.3),card('queue',gold,1,54,107,-.47)),
  summarizing:score([[0,1.23],[1,1.4],[2,2.25],[0,1.54],[2,1.77]],
    card('notes',cyan,-1,-46,106,-.5),card('pages',lilac,1,-28,102,-.42),card('summary',gold,.04,128,158,.8)),
  complete:score([[0,1.25],[1,1.25],[2,2]],
    card('pass',mint,-1,-15,107,-.45),card('seal',gold,1,-38,114,-.1),card('finish',gold,0,108,149,.56)),
};

function visit({visits},clock) {
  let t = clock % visits.reduce((sum,[,duration])=>sum+duration,0);
  for (const [index,duration] of visits) {
    if (t<duration) return {index,phase:t/duration};
    t-=duration;
  }
  return {index:0,phase:0};
}

// Signed lift, aperture, left/right contrast, roll and bend. An intake,
// overshoot and softer return are shared, with different accents by mood.
const gestures = {
  idle:      [-3, .07, .035,-.024, 1],
  curious:   [-7, .12, .145,-.087, 4],
  thinking:  [-5,-.14,-.087, .058,-3],
  focused:   [ 4,-.15, .04, -.02,  1],
  happy:     [-9, .09, .05,  .067, 8],
  surprised: [-6, .17,-.054,-.037, 2],
  sleepy:    [ 8,-.26, .092, .074,-5],
  confused:  [ 2, .04,-.175, .094,-2],
};

// Lighting is the only bridge from panel content to the optical pass.
// Keep positions in model space until the final projection.
function incidentLight(frame,side) {
  const lights=[];
  for (const panel of frame.panels) {
    const strength=panel.focus*panel.opacity;
    if (strength<.005) continue;
    const x=panel.x*280+panel.offsetX-frame.pose[side+'x'];
    const y=panel.y+panel.offsetY-frame.pose[side+'y'];
    const r=Math.max(1,Math.abs(x),Math.abs(y));
    lights.push({u:x/r,v:y/r,color:panel.color,power:strength*Math.min(.61,110/Math.hypot(x,y))});
  }
  return lights;
}

class StageDirection extends Direction {
  constructor() {
    super();
    this.tracks=new Map();
    this.windows=new Map();
  }

  follow(key,target,dt,k=260,c=26) {
    if (!this.tracks.has(key)) this.tracks.set(key,new Spring(target,k,c));
    return this.tracks.get(key).step(target,dt);
  }

  sample(engine,dt) {
    const frame=super.sample(engine,dt);
    frame.panels=[];
    this.direct(frame,engine,dt);
    this.optics(frame,engine,dt);
    frame.riveInputs=acting.controls(frame,frame.pose,frame.acting);
    return frame;
  }

  optics(frame,engine,dt) {
    frame.optics={};
    const {pose:p,face}=frame;
    const time=engine.flowTime;
    const drift=Math.sin(time*1.15)+.31*Math.sin(time*1.93);
    for (const side of ['l','r']) {
      const blink=side==='l'?frame.blink:frame.rightBlink;
      const eye=getEyeGeometry(p,side,blink,frame.breathe);
      const aperture=eye.height/135;
      const lag=this.follow(side+'lag',aperture,dt,310,22)-aperture;
      const bend=(eye.upperBend+eye.lowerBend)/120;
      const curl=this.follow(side+'curl',bend,dt,195,18)-bend;
      const u=-clamp(p.gazeX/40,-1,1)*.18-face.yaw*.64;
      const v=-clamp(p.gazeY/28,-1,1)*.16-face.pitch*.73;
      frame.optics[side]={
        u:u+this.follow(side+'x',u,dt,160,20)*.31+.085*drift,
        v:v+this.follow(side+'y',v,dt,160,20)*.31+.074*Math.cos(time*1.15)+lag*.26,
        lag,curl,drift,
        incident:engine.accents ? incidentLight(frame,side) : [],
      };
    }
  }
  direct(frame,engine,dt) {
    const {pose:p,weights,face}=frame;
    const id=engine.emotion, script=scores[id];
    const awake=engine.wakeState==='idle';
    const moving=engine.autonomous && !engine.reducedMotion;
    const gain=moving ? engine.energy : 0;
    const t=engine.actingClock;
    const manual=engine.elapsed<engine.gaze.until;
    const pointing=engine.follow && (engine.pointer.active || engine.elapsed<engine.pointer.until);
    const steer=manual ? 0 : pointing ? 1-clamp(engine.interest.value) : 1;
    // User gaze is already sprung in the simulation. Fade out the authored
    // pose bias (notably the terminal's downward lift) while it has priority.
    const user=this.follow('user',1-steer,dt,480,39);
    p.gazeX+=user*(engine.lastFrame.pose.gazeX-p.gazeX);
    p.gazeY+=user*(engine.lastFrame.pose.gazeY-p.gazeY);
    const onStage=script && engine.accents && awake;
    const {index,phase}=script ? visit(script,t) : {index:0,phase:0};
    const target=script?.cards[index];
    const drive=this.follow('drive',onStage ? steer : 0,dt,440,37);
    const workspace=engine.accents && script ? 1 : 0;
    const focus=clamp(this.follow('focus',workspace,dt,245,30));
    const scan=Math.sin((phase-.5)*Math.PI)*gain;
    const x=this.follow('aimX',target ? target.x*32+5*scan : 0,dt,520,36);
    const y=this.follow('aimY',target ? target.y*.176+3*scan : 0,dt,510,37);
    const nod=this.follow('nod',onStage ? gain*Math.sin(phase*Math.PI*2) : 0,dt);
    p.gazeX+=drive*(x-.84*p.gazeX);
    p.gazeY+=drive*(y+nod*2-.78*p.gazeY);
    face.yaw+=drive*(this.follow('turn',x*.008,dt,140,20)-face.yaw*.82);
    face.pitch+=drive*(this.follow('nodAngle',y*.008+nod*.037,dt,155,20)-face.pitch*.76);
    face.yaw=clamp(face.yaw,-.38,.38);
    face.pitch=clamp(face.pitch,-.28,.28);

    const beat=(at,width)=>Math.exp(-(((t-at)/width)**2));
    const gesture=gestures[id] || [0,0,0,0,0];
    const impulse=awake ? gain*(-.41*beat(.09,.07)+beat(.38,.21)-.24*beat(.8,.19)
      +.28*Math.sin(t*1.64)*smooth(t-1)) : 0;
    const [lift,open,split,roll,bend]=gesture.map((value,i)=>
      this.follow('gesture'+i,value*impulse,dt,245,19));
    const rise=this.follow('rise',awake ? 0 : 4*frame.blink*(1-frame.blink),dt,480,32);
    p.tilt+=roll-.036*rise;
    acting.flattenLids(p,weights,1-Object.keys(gestures).reduce((sum,key)=>sum+weights[key],0));
    for (const side of ['l','r']) {
      const sign=side==='l' ? -1 : 1;
      const height=p[side+'h'];
      p[side+'u1']+=sign*split*9;
      p[side+'d3']+=sign*split*7;
      p[side+'a']+=bend+rise*2;
      p[side+'h']*=1+open+sign*(split+.051*rise+.05*drive*x/32)-.065*nod;
      p[side+'y']+=lift+(height-p[side+'h'])*.3+sign*roll*26;
      const probe=getEyeGeometry(Object.assign({},p,{[side+'h']:160}),side,0,frame.breathe);
      const minHeight=(probe.height-EyesCore.crystalAperture(probe)+5)/(1-frame.breathe);
      p[side+'h']=Math.max(p[side+'h'],minHeight);
    }
    p.gazeY-=focus*(1-user)*5;
    face.matrix=getFaceMatrix(face.yaw,face.pitch,p.tilt,1+face.lean);
    frame.stage=focus;
    const {scale}=engine.layout;
    frame.unit=Math.min(scale,engine.width/740,engine.height/402);
    frame.eyeScale=scale+(Math.min(.8*scale,.81*frame.unit)-scale)*focus;
    if (engine.accents) this.placePanels(frame,engine,dt,moving && awake ? gain : 0);
  }

  placePanels(frame,engine,dt,speed) {
    const {pose:p,face,weights}=frame;
    const id=engine.emotion,time=engine.flowTime;
    for (const [name,plan] of Object.entries(scores)) {
      const active=id===name;
      const opacity=weights[name]*frame.accents;
      if (opacity<.0001) {
        if (!active) this.windows.delete(name);
        continue;
      }
      if (!this.windows.has(name)) this.windows.set(name,plan.cards.map((mark,i)=>({
        mark,index:i,owner:name,clock:0,attention:new Spring(i===0?1:0,190,24),
      })));
      for (const panel of this.windows.get(name)) {
        const {mark,index,owner}=panel;
        const dx=p.gazeX/32-mark.x, dy=p.gazeY/24-mark.y/136;
        const alignment=Math.exp(-2.35*(dx*dx+dy*dy));
        const f=clamp(panel.attention.step(alignment,dt));
        panel.clock+=clamp(dt,0,.064)*speed*(.46+f*.92);
        const depth=mark.z+f*.68;
        frame.panels.push(Object.assign({},mark,{index,owner,clock:panel.clock,opacity,focus:f,depth,
          offsetX:face.yaw*(7+depth*23)+Math.sin(time*.87+panel.index)*2,
          offsetY:face.pitch*(7+depth*18)-depth*6+Math.sin(time*1.3+panel.index*2)*2.5,
          scale:(.92+.16*f+.055*depth)*(.87+.13*opacity)}));
      }
    }
    frame.panels.sort((a,b)=>a.depth-b.depth);
  }
}

// Optical coordinates are relative to the *current* two splines. A positive
// delay on closing pushes the reflection down the remaining aperture.
function glassField(eye,optics,side) {
  const {u,v,lag,curl,drift}=optics;
  const sign=side==='l' ? -1 : 1;
  const slope=-.6+.39*u+.27*lag+.11*sign*curl;
  const axis=-.29+.53*v+.33*u+sign*.06;
  const arc=.08+curl*.7+lag*.41+.065*drift;
  const base=.75+.24*v-.12*u, tilt=u*.17+.08;
  return {
    axis,slope,arc,base,tilt,
    dx:eye.width*(u*.42+lag*.08+.026*drift),
    dy:eye.height*(v*.48+lag*.22+curl*.45),
    sheen:x=>axis+slope*x+arc*(1-x*x),
    caustic:x=>base+tilt*x-(arc+.035)*(1-x*x),
    rim:.39+u*.6+v*.34+.12*lag,
    intensity:.94+.06*drift,
  };
}

return {StageDirection,scores,glassField};
})(typeof EyesCore==='undefined'?globalThis.EyesCore:EyesCore,
   typeof EyesActing==='undefined'?globalThis.EyesActing:EyesActing);
if (typeof globalThis!=='undefined') globalThis.EyesStage=EyesStage;
