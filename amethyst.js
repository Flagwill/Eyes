import {StageDirection,drawPanels} from './eyes.js';

const core=globalThis.EyesCore;
const rgb=(c,a=1)=>'rgba('+c.join(',')+','+a+')';
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const white=[255,252,255];

function gradient(g,stops) {
  for (const [at,color] of stops) g.addColorStop(at,color);
  return g;
}

export const glassField=globalThis.EyesStage.glassField;

function lens(ctx,engine,frame,eye,side,blink) {
  const {body,light,night,optics}=frame;
  const {width,height,extent}=eye, half=width/2;
  const o=optics[side], field=glassField(eye,o,side);
  const {dx,dy,intensity}=field;
  const m=ctx.getTransform();
  const pixel=1/Math.sqrt(Math.abs(m.a*m.d-m.b*m.c));
  const open=(1-blink)*intensity;
  const wash=mix(body,[147,95,255],.44);
  const tint=mix(light,white,.59);
  const fill=style=>{
    ctx.fillStyle=style;
    ctx.fillRect(-half,-extent,width,extent*2);
  };
  core.eyePath(ctx,eye);
  ctx.clip();
  // A narrow slice of the same cached frost is displaced a second time.
  // Source coordinates stay in wallpaper pixels, independently of DPR.
  function transmit(power) {
    const pane=engine.wallpaper;
    if (!pane) return;
    const sx=pane.width/ctx.canvas.width, sy=pane.height/ctx.canvas.height;
    const w=width*m.a*sx*(1-.16*power),h=2*extent*m.d*sy*(1-.18*power);
    ctx.drawImage(pane,m.e*sx-w/2+dx*m.a*sx*power,m.f*sy-h/2+dy*m.d*sy*power,
      w,h,-half,-extent,width,2*extent);
  }
  const points=Array.from({length:33},(_,i)=>{
    const u=i/16-1;
    const {upper,lower}=core.getEyeEdges(eye,u);
    return {x:u*half,mid:(lower+upper)*.5,r:(lower-upper)*.5,
      sheen:field.sheen(u),caustic:field.caustic(u)};
  });
  function band(key,from,to) {
    ctx.beginPath();
    for (const p of points) ctx.lineTo(p.x,p.mid+p.r*(p[key]+from));
    for (let i=points.length-1;i>=0;i--) {
      const p=points[i];
      ctx.lineTo(p.x,p.mid+p.r*(p[key]+to));
    }
    ctx.closePath();
  }
  transmit(1);
  ctx.save();
  band('sheen',-.36,.04);
  ctx.clip();
  ctx.globalAlpha*=.56*open;
  transmit(1.86);
  ctx.restore();
  fill(gradient(ctx.createLinearGradient(-half*.64+dx,-extent+dy,half*.47+dx,extent+dy),[
    [0,rgb(mix(wash,[183,159,255],.53),.69)],
    [.54,rgb(wash,.62+.11*night)],
    [1,rgb(mix(wash,[103,85,255],.42),.69)],
  ]));
  // Successively narrower, spline-bound washes create a soft broken plane
  // of reflected light without a hard bevel or a spherical hotspot.
  const sheen=gradient(ctx.createLinearGradient(-half+dx,0,half+dx,0),[
    [0,rgb(white,.24)],[.36,rgb(white)],[1,rgb(tint,.17)]]);
  const caustic=gradient(ctx.createLinearGradient(-half+dx,0,half+dx,0),[
    [0,rgb(tint,.07)],[.65,rgb(tint)],[1,rgb(tint,.13)]]);
  ctx.save();
  ctx.globalAlpha*=open*.029;
  for (let i=1;i<=9;i++) {
    ctx.fillStyle=sheen;
    band('sheen',-.051*i,.014*i);
    ctx.fill();
    ctx.fillStyle=caustic;
    band('caustic',-.031*i,.013*i);
    ctx.fill();
  }
  ctx.restore();
  ctx.save();
  ctx.globalAlpha*=open*.13;
  ctx.fillStyle=caustic;
  band('caustic',-.064,.013);
  ctx.fill();
  ctx.restore();
  // Only the incident colour and direction can enter the lens. No panel
  // geometry, glyph or content texture is sampled here.
  for (const {u,v,color,power} of o.incident) {
    const p=core.getSurfacePoint(eye,u,v);
    const g=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,width*.47);
    fill(gradient(g,[[0,rgb(color,power*open)],[.45,rgb(color,.33*power*open)],[1,rgb(color,0)]]));
  }
  const rim=Math.max(.03,Math.min(.97,field.rim));
  ctx.lineWidth=pixel*2;
  ctx.strokeStyle=gradient(ctx.createLinearGradient(-half,-extent,half,extent),[
    [0,rgb(tint,.32)],[rim*.78,rgb(white,.98)],[rim,rgb(tint,.29)],
    [rim+(1-rim)*.67,rgb(white,.12)],[1,rgb(tint,.8)]]);
  core.eyePath(ctx,eye);
  ctx.stroke();
}

function emotions(ctx,frame) {
  const {pose,weights:w,night}=frame;
  const bare={...pose,focused:w.focused,curious:w.curious,confused:w.confused,
    surprised:w.surprised,happy:w.happy,sleepy:w.sleepy};
  for (const {id} of core.ACTIVITIES) bare['activity'+id]=0;
  ctx.translate(w.curious*10,w.curious*51+w.surprised*33);
  ctx.globalAlpha*=frame.accents;
  core.drawAccents(ctx,bare,night);
}

export function paintAmethyst(ctx,engine,frame,coating=false,back) {
  if (!frame) return;
  const {pose}=frame,{layout,dpr}=engine;
  const silhouette=ctx.canvas.hasAttribute('data-silhouette');
  core.applyFaceProjection(ctx.canvas,{layout,lastFrame:frame});
  ctx.save();
  ctx.setTransform(dpr,0,0,dpr,0,0);
  if (coating) ctx.globalCompositeOperation='source-atop';
  else ctx.clearRect(0,0,engine.width,engine.height);
  if (back) {
    const c=back.canvas;
    if (c.width!==ctx.canvas.width) c.width=ctx.canvas.width;
    if (c.height!==ctx.canvas.height) c.height=ctx.canvas.height;
    back.clearRect(0,0,c.width,c.height);
  }
  if (engine.accents && !silhouette && (back || !coating)) drawPanels(back||ctx,engine,frame);
  ctx.translate(layout.centerX+layout.scale*pose.gazeX,
    layout.centerY+layout.scale*layout.stretchY*pose.gazeY*layout.gazeScaleY);
  const size=frame.eyeScale??layout.scale;
  ctx.scale(size*(1+frame.bounce),size*layout.stretchY*(1-frame.bounce));
  for (const side of ['l','r']) {
    const blink=side==='r'?frame.rightBlink:frame.blink;
    const eye=core.getEyeGeometry(pose,side,blink,frame.breathe);
    ctx.save();
    ctx.translate(pose[side+'x'],pose[side+'y']+eye.offsetY);
    ctx.rotate(pose[side+'r']);
    ctx.transform(1,0,(side==='l'?1:-1)*frame.shear*(1-blink),1,0,0);
    if (silhouette) {
      core.eyePath(ctx,eye);
      ctx.fillStyle='#000';
      ctx.fill();
    } else lens(ctx,engine,frame,eye,side,blink);
    ctx.restore();
  }
  if (!coating && engine.accents && !silhouette) emotions(ctx,frame);
  ctx.restore();
}

export function attachAmethyst(engine,canvas) {
  const direction=new StageDirection();
  const {update,draw}=engine;
  let back;
  if (canvas.parentElement && !canvas.classList.contains('mini-face')) {
    const layer=document.createElement('canvas');
    layer.className='work-plane';
    layer.setAttribute('aria-hidden','true');
    canvas.before(layer);
    back=layer.getContext('2d');
  }
  let frame=engine.lastFrame && direction.sample(engine,0);
  engine.update=dt=>{
    const base=update.call(engine,dt);
    if (!engine.paused) frame=direction.sample(engine,dt);
    return base;
  };
  engine.draw=ctx=>paintAmethyst(ctx,engine,frame,false,back);
  canvas.dataset.renderer='amethyst';
  return {get frame() { return frame; },coat(ctx) {paintAmethyst(ctx,engine,frame,true,back);},destroy() {
    engine.update=update;
    engine.draw=draw;
    back?.canvas.remove();
    canvas.style.removeProperty('transform');
    canvas.style.removeProperty('transform-origin');
  }};
}
