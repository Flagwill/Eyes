var EyesPanels=(function() {
// Independent camera plane for the work surface. All marks, including tabs
// and moving cursors, use the same perspective divide as the card corners.
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const rgb=(c,a=1)=>[c[0],c[1],c[2],a];
const css=c=>'rgba('+c.join(',')+')';
const clamp=x=>Math.min(1,Math.max(0,x));
const white=[255,255,255];
const aqua=[95,240,255], amber=[255,206,119];
function path(ctx,points,fill,stroke,width=1) {
  if (ctx.mesh) {
    if (fill) ctx.mesh.addPath(points,fill,0,ctx.globalAlpha);
    if (stroke) ctx.mesh.addPath(points,stroke,width,ctx.globalAlpha);
    return;
  }
  ctx.beginPath();
  for (const [x,y] of points) ctx.lineTo(x,y);
  if (fill) {ctx.closePath();ctx.fillStyle=Array.isArray(fill)?css(fill):fill;ctx.fill();}
  if (stroke) {ctx.strokeStyle=Array.isArray(stroke)?css(stroke):stroke;ctx.lineWidth=width;ctx.stroke();}
}

function project(panel,engine,frame) {
  const {layout:l,width,height}=engine;
  const {focus,x,y,scale,offsetX,offsetY}=panel;
  const k=frame.unit;
  const front=y>95;
  const station=Math.min(width*.5/k-108,313);
  const foot=(height-l.centerY)/k;
  const block=engine.layout.stretchY===1;
  const cx=l.centerX+(x*station+offsetX)*k;
  const cy=l.centerY+(front ? Math.min(foot-72,y+37)+offsetY*.55 : y*1.12+offsetY)*k;
  const factor=panel.width*scale*k/120*(front?1:Math.min(.94,124/panel.width))*(block?.84:1);
  const tall=['pages','deck','book','cases','notes','index','tests'].includes(panel.kind);
  const aspect=tall?1.32:front?.83:1;
  const yaw=-x*(.48-.13*focus)+frame.face.yaw*.24;
  const pitch=(y>95?.41:.08)-focus*.1+frame.face.pitch*.26;
  const roll=-x*(.137-.062*focus)+.04*Math.sin(panel.index*2+panel.clock*.45);
  const point=([u,v])=>{
    const a=u-60,b=(v-38)*aspect;
    const d=factor/(1+(a*Math.sin(yaw)+b*Math.sin(pitch))/285);
    return [cx+(a*Math.cos(yaw)-b*roll)*d,cy+(b*Math.cos(pitch)+a*roll)*d];
  };
  return {panel,point,k,cx,cy,factor};
}

function windowPane(ctx,view,frame) {
  const {panel,point,factor}=view;
  const {color,kind,clock:t,focus:f,index}=panel;
  const night=frame.night;
  const ink=mix([47,41,113],[222,233,255],night);
  const tint=c=>mix(c,[19,23,93],(1-night)*.62);
  const hot=tint(color),cool=tint(aqua),warm=tint(amber);
  function draw(points,fill,stroke,size) {
    path(ctx,points.map(point),fill,stroke,Math.max(.7,size*factor));
  }
  function rect(x,y,w,h,fill,stroke,size=1) {
    draw([[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]],fill,stroke,size);
  }
  const bar=(x,y,w,h,c=ink,a=.78)=>rect(x,y,w,h,rgb(c,a));
  const line=(points,c=hot,a=1,size=1.6)=>draw(points,null,rgb(c,a),size);
  const gem=(x,y,r,c=hot,a=1)=>draw([[x-r,y],[x,y-r],[x+r,y],[x,y+r]],rgb(c,a));
  const gradient=(a,b,colors)=>{
    if (ctx.mesh) return {start:point(a),end:point(b),colors};
    const g=ctx.createLinearGradient(...point(a),...point(b));
    colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),css(c)));
    return g;
  };
  const edge=gradient([0,0],[120,76],[rgb(mix(cool,aqua,.54)),rgb(white,.88),rgb(mix(hot,color,.48)),rgb(mix(warm,amber,.59))]);
  const body=gradient([0,0],[105,80],[
    rgb(mix(white,[166,194,255],night),.55-night*.35),
    rgb(mix([185,201,255],[82,80,146],night),.32),
    rgb(mix(white,color,night*.62),.41-night*.25)]);
  if (!ctx.mesh) ctx.save();
  ctx.globalAlpha=panel.opacity*(.72+.28*f);
  const stack=['book','deck','pages','save','summary'].includes(kind);
  const page=(t*.57)%1;
  const turn=clamp((page-.56)/.44);
  for (let j=stack?2:1;j>=1;j--) {
    const d=j*(stack?7:4)*(1+.33*f);
    rect(d,-d,119,74,rgb(color,.055),rgb(mix(white,color,.55),.38),.8);
  }
  rect(0,0,120,76,body,edge,.8+.65*f);
  const tab=stack?Math.floor(t*.57)+turn+index:t*.51+index;
  for (let i=0;i<3;i++) {
    const active=Math.max(0,Math.cos((tab-i)*Math.PI*2/3))**3;
    const left=6+i*27;
    draw([[left,0],[left+3,-6-3*active],[left+22,-6-3*active],[left+26,0]],
      rgb(mix(white,color,active),.15+.36*active),rgb(white,.53),.7);
    bar(left+4,5,17,1.9,mix(ink,hot,active),.44+.56*active);
  }
  for (let i=0;i<3;i++) bar(98+i*5,4,2.4,2.4,i===2?warm:ink);
  bar(0,11,120,.6,white,.65);
  bar(0,13,1.7,31,color,.38+.62*f);
  // A short moving catchlight along the illuminated lip.
  const glint=50+39*Math.sin(t*1.7);
  rect(glint-17,0,34,1.3,gradient([glint-17,0],[glint+17,0],
    [rgb(white,0),rgb(white,f),rgb(white,0)]));
  const clip=[[4,14],[116,14],[116,71],[4,71]].map(point);
  if (ctx.mesh) ctx.mesh.setClip(clip);
  else {
    ctx.beginPath();
    for (const [x,y] of clip) ctx.lineTo(x,y);
    ctx.clip();
  }
  const wave=(i,speed=4)=>.5+.5*Math.sin(t*speed-i);
  const sweep=(t*.62)%1;
  const rowScan=(y)=>Math.exp(-(((14+sweep*57-y)/7)**2));
  const cursor=(x,y)=>gem(x,y,3.4,warm);
  function stream() {
    const offset=frame.acting.output*(kind==='terminal'?1:.59)+t*.93;
    for (let j=0;j<7;j++) {
      const r=j+Math.floor(offset)+index;
      const y=12+(j-offset%1)*10;
      const c=r%3?cool:warm;
      line([[10,y-1],[13,y+1.5],[10,y+4]],c,.94,1.65);
      let x=20;
      for (let n=0;n<3+r%2;n++) {
        const w=6+(r*7+n*11)%19;
        bar(x,y,w,3,n===1?ink:c,n===1?.63:.92);
        x+=w+4;
      }
    }
  }
  function textRows() {
    for (let i=0;i<5;i++) {
      const y=20+i*10, scan=rowScan(y), indented=i===1||i===2;
      if (kind==='diff') {
        bar(7,y-2,105,8,hot,.1+.3*scan);
        bar(10,y+1,6,1.5,hot);
        if (index) bar(12,y-1,1.5,6,hot);
      }
      const x=kind==='diff'?21:11+(indented?10:0);
      const length=[76,53,69,82,42][i];
      const write=['code','summary'].includes(kind)?clamp(t*2.7%7-i):1;
      bar(x,y,length,3,ink,.17);
      bar(x,y,length*.64*write,3,i%2?ink:hot,.62+.36*scan);
      bar(x+length*.64*write+3,y,length*.3*write,3,i%2?warm:ink,.75);
      if (write>0&&write<1) bar(x+length*write+5,y-1,2,6,warm,1);
    }
  }
  function nodes() {
    const hub=kind==='hub'||kind==='branch';
    const pts=hub?[[16,28],[16,58],[60,42],[103,26],[103,59]]:[[15,43],[45,26],[47,58],[79,44],[104,32]];
    const links=hub?[[0,2],[1,2],[2,3],[2,4]]:[[0,1],[0,2],[1,3],[2,3],[3,4]];
    for (const [i,j] of links) {
      line([pts[i],pts[j]],ink,.56,1.2);
      gem(...mix(pts[i],pts[j],(sweep+i*.37)%1),2.2,hot);
    }
    pts.forEach(([x,y],i)=>gem(x,y,(hub&&i===2?8:4)+wave(i)*2,i%2?warm:cool));
  }
  switch (kind) {
    case 'terminal': case 'output': stream(); break;
    case 'wave': case 'meter':
      for (let i=0;i<23;i++) {
        const h=4+wave(i*.92)*wave(i*.47,3)*39;
        bar(10+4.4*i,kind==='wave'?43-h/2:65-h,2.6,h,i%6?hot:warm);
      }
      break;
    case 'map': case 'branch': case 'ports': case 'hub': nodes(); break;
    case 'code': case 'summary': case 'notes': case 'diff': textRows(); break;
    case 'book': case 'deck': case 'pages': case 'index': case 'search':
      textRows();
      bar(7,14+54*sweep,104,5,hot,.23);
      if (kind==='search'||kind==='index') {
        const x=25+58*wave(0,2.5);
        bar(x,16,2,51,cool,.86);
        rect(x-7,20+sweep*34,17,13,null,rgb(warm),1.7);
      } else {
        const x=112-106*turn;
        draw([[x,16],[112,16],[112,69],[x,69],[x-22*Math.sin(turn*Math.PI),36]],
          rgb(mix(white,color,.45),.45*Math.sin(turn*Math.PI)),rgb(white,Math.sin(turn*Math.PI)*.8),1);
      }
      break;
    case 'swatches': case 'sliders':
      [cool,hot,warm].forEach((c,i)=>{
        const y=23+i*17;
        bar(12,y,96,kind==='sliders'?2:9,c,.24);
        bar(12,y,20+64*wave(i,2),kind==='sliders'?2:9,c);
        if (kind==='sliders') gem(32+64*wave(i,2),y+1,5,c);
      });
      break;
    case 'sketch': case 'ink': {
      const sketch=kind==='sketch';
      const drawTime=(t*.5+.38)%1;
      const curve=u=>sketch
        ? [58+40*Math.sin(u*6.28),42+22*Math.cos(u*12.56+.75)]
        : [13+88*u+7*Math.sin(22*u),48-9*u+Math.sin(22*u)*10-6*Math.cos(36*u)];
      if (!sketch) {
        bar(11,23,64,2.5,ink,.48);bar(11,29,43,2,ink,.37);bar(11,62,94,1,ink,.55);
      }
      const progress=clamp(drawTime*1.28);
      const pts=Array.from({length:65},(_,i)=>curve(progress*i/64));
      line(pts,hot,clamp((1-drawTime)*7),2.5);
      const [x,y]=curve(progress);
      if (sketch) cursor(x,y);
      else {
        draw([[x,y],[x+4,y-11],[x+22,y-34],[x+28,y-29],[x+10,y-6]],rgb(warm));
        line([[x+6,y-11],[x+11,y-7]],white,.92);
      }
      break;
    }
    case 'cases':
      for (let i=0;i<12;i++) {
        const x=10+i%4*26,y=19+Math.floor(i/4)*16;
        rect(x,y,20,12,rgb(hot,.12),rgb(hot,.59),.8);
        const done=clamp(sweep*14-i);
        bar(x+3,y+3,14*done,6,hot,.9);
      }
      break;
    case 'pass':
      line([[12,36],[21,44],[35,25]],hot,.95,4);
      bar(45,26,61,4,ink);bar(45,35,42,3,hot);
      for (let i=0;i<10;i++) bar(12+i*10,55,8,5,i<9?hot:warm,.24+.74*wave(i*.54,3));
      break;
    case 'tests':
      for (let i=0;i<4;i++) {
        const y=19+i*13;
        const done=clamp((t*.59%1)*5-i);
        rect(11,y,7,7,rgb(hot,.16),rgb(hot),1);
        line([[12,y+3],[14.5,y+6],[20,y-1]],hot,done,1.9);
        bar(26,y+2,69-i%3*12,3,ink,.24);
        bar(26,y+2,(69-i%3*12)*done,3,hot,.94);
        gem(105,y+3,3.7,warm,1-done*.8);
      }
      break;
    case 'break': case 'trace': case 'barrier': {
      const gap=kind==='barrier'?12:11*(1-frame.acting.solve);
      for (let i=0;i<3;i++) {
        const y=24+i*17;
        const stress=i===1?1:.45;
        const d=i===1?gap:0;
        bar(9,y-5,102,12,hot,rowScan(y)*.26);
        line([[10,y],[34,y],[42,y-6],[58-d,y-6]],i===1?hot:ink,stress,2.6);
        line([[58+d,y-6],[74,y-6],[82,y],[108,y]],i===1?hot:ink,stress,2.6);
        if (i===1) gem(58,y-6,4+wave(0)*3,frame.acting.solve>.5?cool:hot);
      }
      bar(10,15+54*sweep,99,1.7,hot,.82);
      break;
    }
    case 'message': case 'dots':
      if (kind==='message') {bar(11,24,75,4);bar(11,34,48,4,hot);}
      for (let i=0;i<3;i++) gem(44+i*16,kind==='message'?55:42,4+3*wave(i),hot);
      break;
    case 'finish': case 'seal':
      line([[34,42],[51,57],[84,23]],hot,.97,5);
      for(let i=0;i<6;i++) gem(12+i*19,23+(i%2)*36,1+3*wave(i),i%2?warm:cool);
      break;
    case 'steps': case 'plan': case 'queue': case 'retry': case 'save':
      for(let i=0;i<3;i++) {
        const y=21+16*i,x=kind==='steps'||kind==='plan'?11+i*21:12;
        const w=kind==='steps'||kind==='plan'?56:92;
        bar(x,y,w,8,ink,.18);
        const progress=kind==='retry'?wave(i,3):clamp((t*.44%1)*4-i);
        bar(x,y,w*progress,8,i===1?warm:hot,.85);
        if (kind==='queue') gem(x+w+5,y+4,3,cool);
      }
      break;
    default: throw Error('Unknown panel '+kind);
  }
  if (ctx.mesh) ctx.mesh.setClip([]);
  else ctx.restore();
}

function drawPanels(ctx,engine,frame) {
  if (!ctx.mesh) {
    ctx.save();
    ctx.setTransform(engine.dpr,0,0,engine.dpr,0,0);
  }
  const views=frame.panels.map(p=>project(p,engine,frame));
  for (const {panel,cx,cy,k} of views) {
    if (panel.index===2 || !['delegating','mcp'].includes(panel.owner)) continue;
    const hub=views.find(v=>v.panel.owner===panel.owner && v.panel.index===2);
    if (!hub) continue;
    const route=[[cx,cy],[cx,hub.cy-24*k],[cx+Math.sign(hub.cx-cx)*25*k,hub.cy],[hub.cx,hub.cy]];
    if (panel.owner==='delegating'||panel.index===1) route.reverse();
    const color=mix(panel.color,[54,51,125],(1-frame.night)*.51);
    path(ctx,route,null,rgb(color,panel.opacity*.53),1.2*k);
    // Constant speed through the short diagonal and both long runs.
    const lengths=route.slice(1).map(([x,y],i)=>Math.hypot(x-route[i][0],y-route[i][1]));
    let distance=(panel.clock*.63%1)*lengths.reduce((a,b)=>a+b,0);
    let i=0;
    while (i<2 && distance>lengths[i]) distance-=lengths[i++];
    const [x,y]=mix(route[i],route[i+1],distance/lengths[i]);
    const r=3*k;
    path(ctx,[[x-r,y-r],[x+r,y-r],[x+r,y+r],[x-r,y+r]],rgb(color,panel.opacity));
  }
  for (const v of views) windowPane(ctx,v,frame);
  if (!ctx.mesh) ctx.restore();
}

return {drawPanels,project};
})();
if (typeof globalThis!=='undefined') globalThis.EyesPanels=EyesPanels;
