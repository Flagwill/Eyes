import {Direction} from './eyes.js';

const core = globalThis.EyesCore;
const rgb = (color, alpha = 1) => 'rgba('+color.join(',')+','+alpha+')';
const mix = (a,b,t) => a.map((v,i)=>v+(b[i]-v)*t);
const white = [255,251,255];

function stops(gradient, colors) {
  for (const [at,color] of colors) gradient.addColorStop(at,color);
  return gradient;
}

function layer(ctx, alpha, paint) {
  if (alpha < .0001) return;
  ctx.save();
  ctx.globalAlpha *= Math.min(1,alpha);
  paint();
  ctx.restore();
}

function sparkle(ctx,x,y,r,color) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(r*.83,r);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0,-1);
  for (let i=0;i<4;i++) {
    ctx.bezierCurveTo(.1,-.22,.22,-.1,1,0);
    ctx.rotate(Math.PI/2);
  }
  ctx.fill();
  ctx.restore();
}

function lens(ctx,engine,frame,eye,side,blink) {
  const {body,light,acting,night,pose,weights:w} = frame;
  const {width,height,top,bottom} = eye, half = width/2;
  const open = 1-blink;
  const narrow = Math.max(0,1-height/110);
  const gaze = pose.lightGazeX/40;
  const focal = gaze*.54+(side==='l'?.08:-.08)+acting.pen*.28;
  const mood = w.happy+w.complete;
  const hot = mix(light,white,.66);
  const ink = mix([26,6,83],body,.12);
  const wash = mix([114,52,233],body,.65);
  const pane = engine.wallpaper;
  core.eyePath(ctx,eye);
  ctx.clip();
  if (pane) {
    const m = ctx.getTransform(), sx = pane.width/ctx.canvas.width, sy = pane.height/ctx.canvas.height;
    const x = m.e*sx, y = m.f*sy, u = m.a*sx*.76, v = m.d*sy*.73;
    const sample = (sx,sy) => ctx.drawImage(pane,x-sx*width*(.5+.13*gaze),y+top*sy,
      width*sx,(bottom-top)*sy,-half,top,width,bottom-top);
    sample(u,v);
    layer(ctx,.52*open,()=>{
      core.eyePath(ctx,{width,upper:core.crystalContour(eye,.73,.16),lower:eye.lower});
      ctx.clip();
      sample(u*.69,v*.44);
    });
  }
  const fill = style => {
    ctx.fillStyle = style;
    ctx.fillRect(-half,top-10,width,bottom-top+20);
  };
  fill(stops(ctx.createLinearGradient(0,top,0,bottom),[
    [0,rgb(ink,.95)],[.21,rgb(wash,.46-night*.16)],[.49,rgb(ink,.63-night*.14)],
    [.78,rgb(wash,.56-night*.23)],[1,rgb(ink,.9)],
  ]));
  fill(stops(ctx.createLinearGradient(-half,0,half,0),[
    [0,'#20106598'],[.06,'#24037620'],[.27,'#35168200'],[.88,'#22077500'],[1,'#1a0d668c'],
  ]));
  // Tangent-aligned internal light, then caustic ribbons traced on exact
  // intermediate lid splines. All reflected imagery stays in the same clip.
  function pool(u,v,rx,ry,color,alpha) {
    const point = core.getSurfacePoint(eye,u,v);
    const slope = core.getLightGeometry({x:u,y:v,spread:1,height:1},eye).slope;
    layer(ctx,alpha*open,()=>{
      ctx.translate(point.x,point.y);
      ctx.transform(1,slope,0,1,0,0);
      ctx.scale(width*rx*(1-.53*mood),height*ry);
      ctx.fillStyle = stops(ctx.createRadialGradient(0,0,0,0,0,1),[
        [0,rgb(color)],[.42,rgb(color,.54)],[1,rgb(color,0)],
      ]);
      ctx.fillRect(-1,-1,2,2);
    });
  }
  function ribbon(a,b,sag,colors,opacity) {
    layer(ctx,opacity*open,()=>{
      core.eyePath(ctx,{width,upper:core.crystalContour(eye,a,sag),lower:core.crystalContour(eye,b)});
      ctx.fillStyle = stops(ctx.createLinearGradient(-half,0,half,0),colors);
      ctx.fill();
    });
  }
  // The pen, fault and link each cast light into the local glass.
  const near = side==='l';
  pool(near?.93:-.93,-.02,.32,.46,light,w.mcp*(near?1-acting.link:acting.link+.18));
  pool(.28-acting.lock*.46,-.13,.28,.42,light,w.debugging*(near?.55:.21)*(1+acting.flash));
  pool(.23+acting.pen*.46,.69,.21,.42,light,(near?.18:.56)*w.editing);
  pool(.34+focal,-.59,.22,.56,light,w.thinking*(.33+.25*acting.lock)+w.surprised*.3);
  pool(-.73,-.77,.39,.42,[155,180,255],.58);
  pool(.47,-.53,.44,.5,body,.48);
  pool(focal,.46,.59,.53,body,.68-night*.25);
  pool(-.55+focal,-.28,.3,.64,body,.24);
  pool(.91,-.35,.1,.66,light,.2);
  pool(-.76,.89,.25,.12,light,.55);
  pool(focal+.18,.8,.46,.29,light,.68+night*.13+acting.flash*.29);
  pool(focal+.18,.62,.3,.52,light,acting.flash*.51+acting.press*.24);
  pool(focal+.23,.86,.26,.092,hot,.84);
  pool(-.91,.74,.14,.25,[119,107,255],.79);
  core.drawLight(ctx,engine,pose,eye,side,engine.lightTime,blink);
  ribbon(.32,.33,-.15,[[0,rgb(light,0)],[.71,rgb(hot,.54)],[1,rgb(light,0)]],
    w.thinking*.67+w.surprised*.53+w.focused*.26);
  ribbon(.025,.16,.11,[[0,'#d7ffff96'],[.33,'#d2deff00'],[1,'#aba6ff00']],.55);
  ribbon(.014,.027,-.009,[[0,'#d3eaff22'],[.16,'#fbefff'],[.5,'#dacfff00'],[1,'#ffffff00']],.9);
  ribbon(.874,.99,.109,[[0,rgb(body,0)],[.13,rgb(light,.8)],[.5,rgb(body,0)],[.94,rgb(light,.84)],[1,rgb(light,0)]],.65);
  ribbon(.74,.93,.18,[[0,rgb(body,0)],[.43,rgb(light,0)],[.92,rgb(light,.25)],[1,rgb(hot,.1)]],.79);
  ribbon(.973,.991,-.014,[[0,rgb(light,0)],[.71,rgb(hot)],[1,rgb(light,0)]],.95);
  layer(ctx,night*(.16*narrow+.52*blink),()=>fill(rgb(mix(body,white,.41))));
  if (engine.accents) layer(ctx,open*frame.accents,()=>reflections(ctx,frame,eye,side,hot));
  const m = ctx.getTransform();
  ctx.lineWidth = 2.5/Math.sqrt(Math.abs(m.a*m.d-m.b*m.c));
  ctx.strokeStyle = stops(ctx.createLinearGradient(-half,top,half,bottom),[
    [0,'#ffffff'],[.24,'#c6c4ff76'],[.68,'#25085f55'],[.93,rgb(hot)],[1,'#ffffff'],
  ]);
  core.eyePath(ctx,eye);
  ctx.stroke();
}

function reflections(ctx,frame,eye,side,hot) {
  const {weights:w,acting,pose,light} = frame;
  const left = side==='l';

  function line(u,v,end,thickness,color) {
    const start = core.getSurfacePoint(eye,u,v);
    ctx.beginPath();
    ctx.moveTo(start.x,start.y);
    for (let i=1;i<=16;i++) {
      const p = core.getSurfacePoint(eye,u+(end-u)*i/16,v);
      ctx.lineTo(p.x,p.y);
    }
    ctx.lineWidth = thickness;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  // The two eyes see different columns of the same terminal.
  layer(ctx,w.running,()=>{
    for (let row=0;row<10;row++) {
      const y = ((row-acting.output%10+10)%10)/5-1;
      const alpha = (1-y*y)**2;
      const start = -.87+((row+(left?1:2))%3)*.08;
      line(start,y,start+.09,2,rgb(hot,alpha*.8));
      const segments = [ .28, .13, .16, .34 ];
      let cursor = start+.19;
      for (let i=0;i<2+(row%3);i++) {
        const end = cursor+segments[(i+row+Number(left))%4];
        line(cursor,y,end,1.65,rgb(i%2?hot:light,alpha*(.47+.23*acting.flash)));
        cursor = end+.055;
      }
    }
  });
  layer(ctx,w.reading+w.reviewing+w.summarizing,()=>{
    for (let row=0;row<5;row++) {
      const y = (row-2)*.29;
      const focus = Math.max(0,1-Math.abs(row-1-acting.scan));
      line(-.77,y,.71-((row+Number(left))%3)*.14,1.4+focus,rgb(hot,.18+.57*focus));
    }
  });
  // Trace both ends of a break, close the gap, then check the repair.
  layer(ctx,w.debugging+w.blocked,()=>{
    const x = (left?.28:-.14)-acting.lock*.46;
    const split = (.15+.07*acting.flash)*(1-acting.solve);
    const y = -.12+.26*acting.lock;
    for (let row=-1;row<=1;row++) {
      const v = y+row*.28;
      const tint = rgb(row===0 ? hot : light,row===0 ? .87 : .41);
      line(-.96,v,x-split,1.8,tint);
      line(x+split,v+split,.91,1.8,tint);
    }
    const p = core.getSurfacePoint(eye,x,y);
    ctx.translate(p.x,p.y);
    if (left) {
      const r = 22-acting.lock*9+acting.solve*6;
      ctx.rotate(.785);
      ctx.scale(r,r);
      ctx.strokeStyle = rgb(hot,.93);
      ctx.lineWidth = 2/r;
      for (let i=0;i<4;i++) {
        ctx.beginPath();
        ctx.moveTo(-.4,-1);ctx.lineTo(-1,-1);ctx.lineTo(-1,-.4);ctx.stroke();
        ctx.rotate(Math.PI/2);
      }
    } else {
      sparkle(ctx,0,0,3+acting.flash*6,rgb(hot,.87));
    }
  });
  layer(ctx,(left?0:w.searching)+w.tool*(left?.85:0)+w.retrying*.45,()=>{
    const p = core.getSurfacePoint(eye,pose.lightGazeX*.016,0);
    ctx.translate(p.x,p.y);
    ctx.scale(1,.8);
    for (const r of [27,37,45]) {
      ctx.beginPath();
      ctx.arc(0,0,r,-2.95+pose.propA,1.92+pose.propA);
      ctx.lineWidth = r===37 ? 3 : 1;
      ctx.strokeStyle = rgb(hot,r===37?.75:.52);
      ctx.stroke();
    }
  });
  layer(ctx,w.testing*(left ? 1-pose.propB*.62 : .4+pose.propB*.6),()=>{
    const p = core.getSurfacePoint(eye,0,-.06);
    ctx.translate(p.x,p.y);
    const amount = left ? pose.propA : pose.propB;
    ctx.scale(1+amount*.4,.78+amount*.3);
    ctx.beginPath();
    ctx.moveTo(-18,0);ctx.lineTo(-6,12);ctx.lineTo(20,-16);
    ctx.strokeStyle = rgb(hot,.85);
    ctx.lineWidth = 5;
    ctx.stroke();
  });
  layer(ctx,w.saving,()=>{
    for (let i=0;i<3;i++) line(-.63+i*.14,.4-i*.31,.63-i*.14,2.4,rgb(hot,.78-i*.23));
  });
  layer(ctx,w.skill+w.creating+w.happy+w.complete,()=>{
    const p = core.getSurfacePoint(eye,left?.42:-.37,-.16);
    sparkle(ctx,p.x,p.y,Math.min(17,eye.height*.23),rgb(hot,.84));
  });
}

function stage(ctx,frame) {
  const {weights:w,pose:p,night,light,acting} = frame;
  const bright = rgb(mix(light,white,.42));
  const ink = rgb(mix([82,34,166],light,night*.82));
  const accent = stops(ctx.createLinearGradient(-50,0,170,0),[[0,ink],[.7,rgb(light)],[1,bright]]);
  layer(ctx,w.creating,()=>{
    // The leading star sketches a loop across the foreground and releases
    // over the far corner. Its twin is refracted inside the left lens.
    const x = 186+acting.pen*33;
    const y = -35-acting.pen*51;
    ctx.fillStyle = stops(ctx.createLinearGradient(-186,70,x,y),[
      [0,rgb(light,0)],[.32,ink],[.72,rgb(light)],[1,bright],
    ]);
    ctx.beginPath();
    ctx.moveTo(-202,6);
    ctx.bezierCurveTo(-232,151,x-29,99,x,y);
    ctx.bezierCurveTo(x-11,80,-230,150,-202,6);
    ctx.fill();
    sparkle(ctx,x,y,19+acting.flash*9,bright);
    sparkle(ctx,x-18,y-18,7,ink);
  });
  layer(ctx,w.editing,()=>{
    // The tail stays planted. Only the nib and the end tangent travel.
    const reach = 66+acting.pen*96+frame.face.yaw*32;
    const tip = 103-acting.pen*7;
    ctx.translate(-17,2);
    ctx.rotate(-.1);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(-122,86);ctx.bezierCurveTo(-16,126,reach-52,tip-38,reach,tip);
    ctx.bezierCurveTo(reach-51,tip-20,-9,132,-122,86);ctx.fill();
    ctx.translate(reach,tip-3+acting.press*5);
    ctx.rotate(.94-.28*acting.pen+frame.face.yaw*.36);
    ctx.fillStyle = stops(ctx.createLinearGradient(-6,0,6,0),[[0,ink],[.48,rgb(light)],[.55,bright],[1,ink]]);
    ctx.beginPath();
    ctx.moveTo(0,0);ctx.lineTo(-6,-14);ctx.lineTo(-6,-78);ctx.lineTo(6,-78);ctx.lineTo(6,-14);
    ctx.closePath();ctx.fill();
    ctx.fillStyle = bright;
    ctx.fillRect(-6,-72,12,3);
    sparkle(ctx,0,0,4+acting.press*11,bright);
  });
  layer(ctx,w.planning,()=>{
    for (let i=0;i<3;i++) {
      ctx.fillStyle = i===1 ? ink : bright;
      ctx.fillRect(-34+i*22,-51-i*16-7*p['prop'+'ABC'[i]],18,5);
    }
  });
  layer(ctx,w.delegating,()=>{
    for (const sign of [-1,1]) {
      ctx.save();
      ctx.scale(sign,1);
      ctx.translate(204+17*(sign===1?p.propB:p.propA),-23);
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-2,-13);ctx.lineTo(28,-1);ctx.lineTo(-2,9);ctx.lineTo(7,-1);
      ctx.fill();
      ctx.restore();
    }
  });
  layer(ctx,w.mcp,()=>{
    const a = p.lx+p.lw/2-8, b = p.rx-p.rw/2+8;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    const travel = a+(b-a)*(.12+acting.link);
    sparkle(ctx,travel,-18*Math.max(0,Math.min(1,(travel+9)/18)),7+acting.flash*6,bright);
    ctx.beginPath();ctx.moveTo(a,0);ctx.lineTo(-9,0);ctx.lineTo(9,-18);ctx.lineTo(b,-18);ctx.stroke();
    for (const [x,y] of [[a,0],[-9,0],[9,-18],[b,-18]]) {
      ctx.fillStyle = bright;
      ctx.beginPath();ctx.arc(x,y,4+acting.flash*2,0,Math.PI*2);ctx.fill();
    }
  });
  layer(ctx,w.happy+w.complete+w.skill,()=>{
    sparkle(ctx,202,-45-acting.cheer*14,21+acting.flash*13,accent);
    sparkle(ctx,223,-64,7+acting.flash*3,bright);
    sparkle(ctx,-210,-36,11+acting.flash*6,accent);
  });
  layer(ctx,w.happy+w.complete,()=>{
    for (const sign of [-1,1]) {
      ctx.save();
      ctx.translate(sign*151,29-acting.cheer*6);
      ctx.transform(1,0,-.48,1,0,0);
      ctx.fillStyle = rgb(mix([204,69,141],[255,152,198],night));
      for (let i=-1;i<=1;i++) ctx.fillRect(i*12,-6+Math.abs(i)*2,5,14-Math.abs(i)*4);
      ctx.restore();
    }
  });
  layer(ctx,(w.complete+w.happy)*acting.cheer,()=>{
    for (const sign of [-1,1]) {
      const x = sign*(169+acting.cheer*47);
      const y = -24-acting.cheer*75;
      sparkle(ctx,x,y,9+acting.cheer*6,bright);
      sparkle(ctx,x-sign*23,y-7,6,accent);
    }
  });
  // Only the emotional accents survive. No activity calls the legacy prop pass.
  const bare = {...p,focused:w.focused,curious:w.curious,confused:w.confused,
    surprised:w.surprised,happy:0,sleepy:w.sleepy};
  for (const {id} of core.ACTIVITIES) bare['activity'+id] = 0;
  ctx.translate(w.curious*10,w.curious*51+w.surprised*33);
  core.drawAccents(ctx,bare,night);
}

export function paintAmethyst(ctx,engine,frame,coating=false) {
  if (!frame) return;
  const {pose} = frame, {layout,dpr} = engine;
  const silhouette = ctx.canvas.hasAttribute('data-silhouette');
  core.applyFaceProjection(ctx.canvas,{layout,lastFrame:frame});
  ctx.save();
  ctx.setTransform(dpr,0,0,dpr,0,0);
  if (coating) ctx.globalCompositeOperation = 'source-atop';
  else ctx.clearRect(0,0,engine.width,engine.height);
  ctx.translate(layout.centerX+layout.scale*pose.gazeX,
    layout.centerY+layout.scale*layout.stretchY*pose.gazeY*layout.gazeScaleY);
  ctx.scale(layout.scale*(1+frame.bounce),layout.scale*layout.stretchY*(1-frame.bounce));
  for (const side of ['l','r']) {
    const blink = side==='r' ? frame.rightBlink : frame.blink;
    const eye = core.getEyeGeometry(pose,side,blink,frame.breathe);
    ctx.save();
    ctx.translate(pose[side+'x'],pose[side+'y']+eye.offsetY);
    ctx.rotate(pose[side+'r']);
    const shear = frame.shear;
    ctx.transform(1,0,(side==='l'?1:-1)*shear*(1-blink),1,0,0);
    if (silhouette) {
      core.eyePath(ctx,eye);
      ctx.fillStyle = '#000';
      ctx.fill();
    } else {
      lens(ctx,engine,frame,eye,side,blink);
    }
    ctx.restore();
  }
  if (!coating && engine.accents && !silhouette) layer(ctx,frame.accents,()=>stage(ctx,frame));
  ctx.restore();
}

export function attachAmethyst(engine,canvas) {
  const direction = new Direction();
  const {update,draw} = engine;
  let frame = engine.lastFrame && direction.sample(engine,0);
  engine.update = dt => {
    const base = update.call(engine,dt);
    if (!engine.paused) frame = direction.sample(engine,dt);
    return base;
  };
  engine.draw = ctx => paintAmethyst(ctx,engine,frame);
  canvas.dataset.renderer = 'amethyst';
  return {get frame() { return frame; },destroy() {
    engine.update = update;
    engine.draw = draw;
    canvas.style.removeProperty('transform');
    canvas.style.removeProperty('transform-origin');
  }};
}
