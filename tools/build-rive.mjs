// Compile the shared spline poses and acting scores into an editable Rive scene.
// Rive CLI is an authoring tool only; shipped Eyes needs no account or CLI.
import {mkdir, writeFile, readFile, copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import '../vendor/sentient-eye-engine/rig.js';
import '../eyes-core.js';
import '../amethyst-acting.js';
const acting=globalThis.EyesActing;

const core = globalThis.EyesCore;
const root = new URL('../', import.meta.url);
const project = new URL('build/rive/', root);
const output = new URL('assets/eyes/', root);
await mkdir(project, {recursive: true});
await mkdir(output, {recursive: true});
let nextId = 10;
const id = () => `0:${nextId++}`;
const n = (v) => Number(v.toFixed(7));
const record = () => id();
const properties = {x:13, y:14, rotation:15, scaleX:16, scaleY:17, opacity:18,
  inRotation:84, inDistance:85, outRotation:86, outDistance:87, startY:33, endY:35};

function vertices(eye,shear=0) {
  const points = [];
  for (let i = 0; i < 5; i++) {
    const u = i / 2 - 1;
    points.push({x:u / 2, y:core.getEyeEdges(eye,u).upper / eye.height});
  }
  for (let i = 4; i >= 0; i--) {
    const u = i / 2 - 1;
    points.push({x:u / 2, y:core.getEyeEdges(eye,u).lower / eye.height});
  }
  points.forEach(p => { p.in = {x:p.x,y:p.y}; p.out = {x:p.x,y:p.y}; });
  for (let i = 0; i < 4; i++) {
    for (const upper of [true,false]) {
      const c = (upper ? eye.upper : eye.lower)[i];
      const a = {x:-.5+i/4+1/12,y:(c[0]+c[1]/3)/eye.height};
      const end = c[0]+c[1]+c[2]+c[3];
      const b = {x:-.5+i/4+1/6,y:(end-(c[1]+2*c[2]+3*c[3])/3)/eye.height};
      if (upper) { points[i].out=a; points[i+1].in=b; }
      else { points[9-i].in=a; points[8-i].out=b; }
    }
  }
  for(const p of points) for(const h of [p,p.in,p.out]) h.x+=h.y*shear*eye.height/eye.width;
  return points.map((p,i) => {
    function handle(h, leftward) {
      let angle=Math.atan2(h.y-p.y,h.x-p.x);
      if (leftward && angle<0) angle+=Math.PI*2;
      return [n(angle),n(Math.hypot(h.x-p.x,h.y-p.y))];
    }
    const incoming=handle(p.in,i>0&&i<5), outgoing=handle(p.out,i>=5&&i<9);
    return {x:n(p.x),y:n(p.y),inRotation:incoming[0],inDistance:incoming[1],
      outRotation:outgoing[0],outDistance:outgoing[1]};
  });
}

const sides=['l','r'];
const sceneId=id(), machineId=id(), blendId=id();
const weights=core.EXPRESSIONS.flatMap(e=>[e.id+'still',e.id+'act',e.id+'entry',e.id+'follow',e.id+'resolve']);
const inputIds=Object.fromEntries([...weights,'glass','sculpt','lx','ly','lw','lh','rx','ry','rw','rh',
  'reach','pressure','connect','flare','cheer','accents','flow','flowphase','lidbase','blink','rightblink','lookx','looky','lightx','lighty','propbase','propleft','propright','propup','propdown'].map(name=>[name,id()]));
const animationIds=weights.map(()=>id());
const geometryIds={};
let scene='';
for (const side of sides) {
  const pose=core.getPose('idle');
  const eye=core.getEyeGeometry(pose,side,0,0);
  const container=record();
  const attention=id(), vertical=id(), lid=id(), shape=id(), lightLook=id();
  const reflectionSurface=record();
  const points=vertices(eye);
  const vertexIds=points.map(()=>record());
  const matte=record(), main=record(), gradient=record();
  const upperShade=record(), upperShadeGrad=record(), lowerGlow=record(), warmWash=record(), coolWash=record();
  const bars=[record(),record()];
  geometryIds[side]={matte,container,attention,vertical,lid,shape,lightLook,vertexIds,main,bars,reflectionSurface,gradient,upperShade,upperShadeGrad,lowerGlow,warmWash,coolWash};
  const v=vertexIds.map((key,i)=>`<CubicDetachedVertex id="${key}" ${Object.entries(points[i]).map(([k,v])=>`${k}="${v}"`).join(' ')}/>`).join('\n');
  scene+=`<Node id="${container}" name="${side}-eye" x="${280+pose[side+'x']}" y="${170+pose[side+'y']}" scaleX="${eye.width}" scaleY="${eye.height}">
    <Node id="${attention}" name="${side}-attention">
      <Node id="${vertical}" name="${side}-vertical-attention">
      <Node id="${lid}" name="${side}-blink">
        <Shape id="${matte}" name="${side}-matte" opacity="0">
          <Rectangle width="2" height="10"/><Fill><SolidColor colorValue="FF000000"/></Fill>
          <ClippingShape sourceId="${shape}"/>
        </Shape>
        <Node id="${lightLook}" name="${side}-light-attention">
          <Shape id="${main}" name="${side}-diffuse" x="-.04" y="-.12">
            <Rectangle width="1.6" height="2.8"/>
            <Fill><RadialGradient startX="0" startY="0" endX=".52" endY="0">
              <GradientStop position="0" colorValue="2ED6B6F0"/>
              <GradientStop position=".45" colorValue="19D6B6F0"/>
              <GradientStop position="1" colorValue="00D6B6F0"/>
            </RadialGradient></Fill>
            <ClippingShape sourceId="${shape}"/>
          </Shape>
          <Node id="${reflectionSurface}" name="${side}-reflection-surface">
          ${bars.map((key,i)=>`<Shape id="${key}" name="${side}-reflection-${i}" opacity="0"><Rectangle width="${i===0?.20:.14}" height=".10"/>
            <Fill><LinearGradient startX="-.10" startY="0" endX=".10" endY="0"><GradientStop position="0" colorValue="00D6B6F0"/><GradientStop position=".4" colorValue="06D6B6F0"/><GradientStop position=".6" colorValue="06D6B6F0"/><GradientStop position="1" colorValue="00D6B6F0"/></LinearGradient></Fill><ClippingShape sourceId="${shape}"/></Shape>`).join('\n')}
          </Node>
        </Node>
        <Shape name="${side}-sheen" y="-.8">
          <Rectangle width="1.1" height="4"/>
          <Fill><LinearGradient startX="-.6" startY=".62" endX=".4" endY=".98">
            ${core.sheenStops.map(([position,alpha])=>`<GradientStop position="${position}" colorValue="${alpha.toString(16).padStart(2,'0')}E8D3FF"/>`).join('')}
          </LinearGradient></Fill>
          <ClippingShape sourceId="${shape}"/>
        </Shape>
        <Shape id="${upperShade}" name="${side}-upper-shade" opacity="0">
          <Rectangle width="1.2" height="2.6"/>
          <Fill><LinearGradient id="${upperShadeGrad}" startX="0" startY="-.5" endX="0" endY="0">
            <GradientStop position="0" colorValue="472E136C"/>
            <GradientStop position="1" colorValue="002E136C"/>
          </LinearGradient></Fill>
          <ClippingShape sourceId="${shape}"/>
        </Shape>
        <Shape id="${lowerGlow}" name="${side}-lower-glow" opacity="0">
          <Rectangle width="1.6" height="2.4"/>
          <Fill><RadialGradient startX="0" startY="0" endX=".5" endY="0">
            <GradientStop position="0" colorValue="33EBB0FF"/>
            <GradientStop position=".52" colorValue="17DA94FF"/>
            <GradientStop position="1" colorValue="00D288FF"/>
          </RadialGradient></Fill>
          <ClippingShape sourceId="${shape}"/>
        </Shape>
        <Shape id="${warmWash}" name="${side}-warm-wash" opacity="0">
          <Rectangle width="1.2" height="2.6"/>
          <Fill><LinearGradient startX="0" startY="-.5" endX="0" endY=".5">
            <GradientStop position="0" colorValue="24C06FF4"/>
            <GradientStop position="1" colorValue="24F499DD"/>
          </LinearGradient></Fill>
          <ClippingShape sourceId="${shape}"/>
        </Shape>
        <Shape id="${coolWash}" name="${side}-cool-wash" opacity="0">
          <Rectangle width="1.2" height="2.6"/>
          <Fill><LinearGradient startX="0" startY="-.5" endX="0" endY=".5">
            <GradientStop position="0" colorValue="246A4DF5"/>
            <GradientStop position="1" colorValue="24A97BFF"/>
          </LinearGradient></Fill>
          <ClippingShape sourceId="${shape}"/>
        </Shape>
        <Shape id="${shape}" name="${side}-surface"><PointsPath isClosed="true" isClockwise="true">${v}</PointsPath>
          <Fill><LinearGradient id="${gradient}" startX="0" startY="-.6" endX="0" endY=".6">
            ${core.surfaceStops.map(([position,color])=>`<GradientStop position="${position}" colorValue="FF${color.slice(1).toUpperCase()}"/>`).join('')}
          </LinearGradient></Fill>
        </Shape>
      </Node>
      </Node>
    </Node>
  </Node>`;
}

// Rive paints earlier artboard children above later siblings. Keep the eyes
// behind the accessories to match the Canvas fallback's explicit draw order.
const eyeScene=scene;
scene='';

// Use the exact same font-free paths as the fallback renderer. Cubic handles
// remain vector data on both runtimes.
function accentPath(commands) {
  const points=[];
  for(const [command,...v] of commands) {
    if(command==='Z')continue;
    const p={x:v.at(-2),y:v.at(-1)};
    p.in={x:p.x,y:p.y};p.out={x:p.x,y:p.y};
    if(command==='C') {
      points.at(-1).out={x:v[0],y:v[1]};
      p.in={x:v[2],y:v[3]};
    }
    points.push(p);
  }
  if(points.length>1 && points[0].x===points.at(-1).x && points[0].y===points.at(-1).y) {
    points[0].in=points.pop().in;
  }
  return `<PointsPath isClosed="true">${points.map(p=>{
    const attrs={x:p.x,y:p.y,
      inRotation:Math.atan2(p.in.y-p.y,p.in.x-p.x),inDistance:Math.hypot(p.in.x-p.x,p.in.y-p.y),
      outRotation:Math.atan2(p.out.y-p.y,p.out.x-p.x),outDistance:Math.hypot(p.out.x-p.x,p.out.y-p.y)};
    return `<CubicDetachedVertex ${Object.entries(attrs).map(([k,v])=>`${k}="${n(v)}"`).join(' ')}/>`;
  }).join('')}</PointsPath>`;
}
const accentRoot=id(), accentIds={}, propYaw=id(), propPitch=id();
const heldAccents=core.getAccentStates(core.getPose('idle'));
scene+=`<Node id="${accentRoot}" name="accessories" x="280" y="170">`;
// Scene-space props. The eyelid masks never compress these shapes.
const actionIds={};
const node=(name,body,attrs='')=>{
  actionIds[name]=id();
  return `<Node id="${actionIds[name]}" name="${name}" ${attrs}>${body}</Node>`;
};
const path=(commands,paint)=>`<Shape>${accentPath(commands)}<Fill>${paint}</Fill></Shape>`;
const solid=color=>`<SolidColor colorValue="FF${color}"/>`;
const gold=solid('FFE5A6'),mint=solid('A5FFED');
const trail=`<LinearGradient startX="-120" startY="0" endX="150" endY="0">
  <GradientStop position="0" colorValue="4DA050CB"/><GradientStop position=".46" colorValue="FFDC83CA"/>
  <GradientStop position="1" colorValue="FFFFD477"/></LinearGradient>`;
function star(x,y,r,paint=gold) {
  const k=.15*r;
  return path([['M',x,y-r],['C',x+k,y-k,x+k,y-k,x+r,y],['C',x+k,y+k,x+k,y+k,x,y+r],
    ['C',x-k,y+k,x-k,y+k,x-r,y],['C',x-k,y-k,x-k,y-k,x,y-r]],paint);
}
const action=(name,body,attrs='')=>node(name,body,'opacity="0" '+attrs);
scene+=`<Node id="${propPitch}" name="prop-pitch"><Node id="${propYaw}" name="prop-yaw">`;
scene+=action('editing',node('nib',node('contact',star(0,0,13))+
  path([['M',-6,-74],['L',6,-74],['L',6,-71],['L',-6,-71]],gold)+
  path([['M',0,0],['L',-6,-14],['L',-6,-78],['L',6,-78],['L',6,-14]],
    '<LinearGradient startX="-6" startY="0" endX="6" endY="0"><GradientStop position="0" colorValue="FFB468A6"/><GradientStop position=".55" colorValue="FFFFF3CF"/><GradientStop position="1" colorValue="FFFFA549"/></LinearGradient>'))+
  node('stroke',path([['M',0,0],['C',87,40,136,-21,188,17],['C',137,-3,97,46,0,0]],trail),'x="-122" y="86"'),
  'x="-17" y="2" rotation="-.1"');
scene+=action('creating',node('comet',star(0,0,19)+star(-18,-18,7))+
  node('orbit',path([['M',0,0],['C',-30,145,359,93,388,-41],['C',377,74,-28,144,0,0]],trail),'x="-202" y="6"'));
scene+=action('mcp',node('signal',star(0,0,12,mint))+
  star(-50,0,8,mint)+star(50,-18,8,mint)+
  path([['M',-50,-1],['L',-9,-1],['L',9,-19],['L',50,-19],['L',50,-17],
    ['L',9,-17],['L',-9,1],['L',-50,1]],mint));
scene+=action('delegating',sides.map(s=>node('dispatch-'+s,
  path([['M',-2,-13],['L',28,-1],['L',-2,9],['L',7,-1]],mint),
  `scaleX="${s==='l'?-1:1}" y="-23"`)).join(''));
scene+=action('planning',[0,1,2].map(i=>node('step'+i,
  path([['M',0,0],['L',18,0],['L',18,5],['L',0,5]],solid(i===1?'A786FF':'BCDDFF')),
  `x="${-34+i*22}"`)).join(''));
scene+=action('skill',node('sun',star(0,0,21)+star(21,-19,7),'x="202"')+star(-210,-36,11));
scene+=action('celebrate',sides.map(s=>node('burst-'+s,star(0,0,14)+star(s==='l'?23:-23,-7,6))).join(''));
scene+='</Node></Node>';

for(const design of core.accentDesigns.filter(d=>!d.prop).reverse()) {
  const key=record();
  accentIds[design.id]=key;
  const front=design.id==='star-main' ? trail : design.accent ? `<LinearGradient startX="0" startY="-16" endX="0" endY="16"><GradientStop position="0" colorValue="FFFFB5EC"/><GradientStop position="1" colorValue="FFD174FF"/></LinearGradient>`
    : design.colorTop && design.colorBottom ? `<LinearGradient startX="0" startY="-14" endX="0" endY="14"><GradientStop position="0" colorValue="FF${design.colorTop.slice(1).toUpperCase()}"/><GradientStop position="1" colorValue="FF${design.colorBottom.slice(1).toUpperCase()}"/></LinearGradient>`
    : `<SolidColor colorValue="FF${(design.color || '#b08add').slice(1).toUpperCase()}"/>`;
  const highlight=design.highlight ? `<Shape opacity=".38">${design.highlight.map(accentPath).join('')}<Fill><SolidColor colorValue="FFEEDCFF"/></Fill></Shape>` : '';
  const body=design.body ? `<Shape>${design.body.map(accentPath).join('')}<Fill><LinearGradient startX="-24" startY="-24" endX="24" endY="24"><GradientStop position="0" colorValue="9EA173D9"/><GradientStop position="1" colorValue="9E7046AB"/></LinearGradient></Fill></Shape>` : '';
  const depth=design.depth ? `<Shape x="${design.depth}" y="${design.depth*1.25}">${(design.body||design.paths).map(accentPath).join('')}<Fill><SolidColor colorValue="FF5E3892"/></Fill></Shape>` : '';
  scene+=`<Node id="${key}" name="accent-${design.id}" ${Object.entries(heldAccents[design.id]).map(([k,v])=>`${k}="${n(v)}"`).join(' ')}>
    ${highlight}<Shape>${design.paths.map(accentPath).join('')}<Fill>${front}</Fill></Shape>${body}${depth}</Node>`;
}
scene+='</Node>';
scene+=eyeScene;

function snapshot(emotion,moving) {
  const pose=moving===2 ? core.getEntryPose(emotion) : moving===0 ? core.getPose(emotion)
    : core.getGesturePose(emotion, moving===1 ? 0 : moving-2);
  acting.dress(pose,emotion);
  const values={};
  for (const side of sides) {
    const eye=core.getEyeGeometry(pose,side,0,0), keys=geometryIds[side];
    values[keys.container]={x:280+pose[side+'x'],y:170+pose[side+'y'],scaleX:eye.width,scaleY:eye.height};
    vertices(eye,acting.slant({[emotion]:1})*(side==="l"?1:-1)).forEach((v,i)=>{values[keys.vertexIds[i]]=v;});
    values[keys.gradient]={startY:eye.top/eye.height,endY:eye.bottom/eye.height};
    const light=core.getLight(pose,0,side);
    const field=core.getLightGeometry(light,eye);
    values[keys.main]={x:field.x/eye.width,y:field.y/eye.height,opacity:light.strength/.18,
      scaleX:field.width/eye.width,scaleY:field.height/eye.height};
    const material=core.getMaterialProfile(pose,side);
    const shadeHeight=Math.max(4,(eye.bottom-eye.top)*.44);
    values[keys.upperShade]={opacity:material.upperShade};
    values[keys.upperShadeGrad]={startY:eye.top/eye.height,endY:(eye.top+shadeHeight)/eye.height};
    const glowCenter=core.getSurfacePoint(eye,0,.34);
    const glowRy=Math.max(8,(eye.bottom-eye.top)*.44);
    values[keys.lowerGlow]={x:glowCenter.x/eye.width,y:glowCenter.y/eye.height,
      scaleX:1.12,scaleY:glowRy/eye.height*2,opacity:material.lowerGlow};
    values[keys.warmWash]={opacity:material.warmWash};
    values[keys.coolWash]={opacity:material.coolWash};
    values[keys.reflectionSurface]={y:core.getSurfacePoint(eye,0,0).y/eye.height};
  }
  const work=core.ACTIVITIES.some(a=>a.id===emotion);
  const bare=Object.assign({},pose);
  if(work) {
    for(const {id} of core.EMOTIONS) bare[id]=0;
    for(const {id} of core.ACTIVITIES) bare['activity'+id]=0;
    if(emotion==='complete') bare.happy=1;
  }
  for(const [name,state] of Object.entries(core.getAccentStates(bare))) {
    if(!accentIds[name]) continue;
    if(emotion==='curious') { state.x+=10; state.y+=51; }
    if(emotion==='surprised') state.y+=33;
    values[accentIds[name]]=state;
  }
  for(const name of ['editing','creating','mcp','delegating','planning','skill','celebrate']) {
    const show=name==='celebrate'?['happy','complete'].includes(emotion):name===emotion;
    values[actionIds[name]]={opacity:show?1:0};
  }
  values[actionIds['dispatch-l']]={x:-204-17*pose.propA};
  values[actionIds['dispatch-r']]={x:204+17*pose.propB};
  for(let i=0;i<3;i++) values[actionIds['step'+i]]={y:-51-i*16-7*pose['prop'+'ABC'[i]]};
  return values;
}
const vertexSet=new Set(sides.flatMap(side=>geometryIds[side].vertexIds));
const prop=(key,name)=>vertexSet.has(key)&&name==='x'?24:
  vertexSet.has(key)&&name==='y'?25:properties[name];

function timeline(name,animationId,values) {
  const body=Object.entries(values).map(([key,channels])=>
    `<KeyedObject objectId="${key}">${Object.entries(channels).map(([channel,value])=>
      `<KeyedProperty propertyKey="${prop(key,channel)}"><KeyFrameDouble frame="0" value="${n(value)}"/></KeyedProperty>`
    ).join('')}</KeyedObject>`).join('\n');
  return `<LinearAnimation id="${animationId}" name="${name}" fps="60" duration="60" loopValue="loop">${body}</LinearAnimation>`;
}
let timelines='';
core.EXPRESSIONS.forEach((emotion,e)=>{
  for(let variant=0;variant<5;variant++)
    timelines+=timeline(weights[e*5+variant],animationIds[e*5+variant],snapshot(emotion.id,variant));
});
let layers=`<StateMachineLayer name="Expression"><AnyState x="200" y="-120"/><ExitState x="400" y="-120"/><EntryState><StateTransition stateToId="${blendId}"/></EntryState><BlendStateDirect id="${blendId}" x="200" y="0">${weights.map((w,i)=>`<BlendAnimationDirect inputId="${inputIds[w]}" animationId="${animationIds[i]}"/>`).join('')}</BlendStateDirect></StateMachineLayer>`;
function control(name, poses) {
  const state=id(), animations=poses.map(()=>id());
  layers+=`<StateMachineLayer name="${name}"><AnyState x="200" y="-120"/><ExitState x="400" y="-120"/><EntryState><StateTransition stateToId="${state}"/></EntryState><BlendState1DInput id="${state}" inputId="${inputIds[name]}" x="200" y="0">${poses.map((p,i)=>`<BlendAnimation1D animationId="${animations[i]}" value="${p.value}"/>`).join('')}</BlendState1DInput></StateMachineLayer>`;
  poses.forEach((p,i)=>{timelines+=timeline(`${name}${i}`,animations[i],p.values);});
}
control('accents',[0,100].map(value=>({value,values:{[accentRoot]:{opacity:value/100}}})));
control('flow',[0,100].map(value=>({value,values:Object.fromEntries(sides.map(side=>
  [geometryIds[side].reflectionSurface,{opacity:value/100}]))})));
control('flowphase',Array.from({length:57},(_,index)=>{
  const values={}, time=index/4;
  for(const side of sides) core.getLightFragments(core.getPose('idle'),time,side).forEach((f,i)=>{
    values[geometryIds[side].bars[i]]={x:f.x/2,y:f.y/2,opacity:f.strength/.024};
  });
  return {value:index/56*100,values};
}));
control('lookx',[-1,0,1].map(value=>({value,values:Object.fromEntries(sides.flatMap((s,i)=>[
  [geometryIds[s].attention,{x:Math.abs(value)*(i===0?.015:-.015),
    scaleX:1+value*(i===0?-.025:.025),scaleY:1+value*(i===0?-.035:.035)}]
]))})));
control('looky',[-1,0,1].map(value=>({value,values:Object.fromEntries(sides.map(s=>[geometryIds[s].vertical,{scaleY:1-value*.04}]))})));
control('lightx',[-1,0,1].map(value=>({value,values:Object.fromEntries(sides.map(s=>[geometryIds[s].lightLook,{x:value*.07}]))})));
control('lighty',[-1,0,1].map(value=>({value,values:Object.fromEntries(sides.map(s=>[geometryIds[s].lightLook,{y:value*.06}]))})));
// Reset to the held transform every frame. Sequential 1D blends retain
// part of the preceding transform, distorting partial blinks and turns.
function directControl(name, poses) {
  const state=id(), inputs=Object.keys(poses), animations=inputs.map(()=>id());
  layers+=`<StateMachineLayer name="${name}"><AnyState x="200" y="-120"/><ExitState x="400" y="-120"/><EntryState><StateTransition stateToId="${state}"/></EntryState><BlendStateDirect id="${state}" x="200" y="0">${inputs.map((input,i)=>`<BlendAnimationDirect inputId="${inputIds[input]}" animationId="${animations[i]}"/>`).join('')}</BlendStateDirect></StateMachineLayer>`;
  inputs.forEach((input,i)=>{timelines+=timeline(name+i,animations[i],poses[input]);});
}
const live={sculpt:{}};
for(const side of sides) {
  const key=geometryIds[side].container;
  live.sculpt[key]={x:0,y:0,scaleX:0,scaleY:0};
  live[side+'x']={[key]:{x:600}};
  live[side+'y']={[key]:{y:400}};
  live[side+'w']={[key]:{scaleX:300}};
  live[side+'h']={[key]:{scaleY:300}};
}
directControl('LiveBounds',live);
const scale=v=>({scaleX:v,scaleY:v});
function drive(name,range,sample) {
  control(name,range.map(value=>({value,values:sample(value)})));
}
drive('glass',[0,1],v=>Object.fromEntries(sides.map(s=>[geometryIds[s].matte,{opacity:v}])));
drive('reach',[-1,0,1],v=>({
  [actionIds.nib]:{x:66+96*v,y:103-7*v,rotation:.94-.28*v},
  [actionIds.stroke]:{scaleX:1+96*v/188,scaleY:1-7*v/17},
  [actionIds.comet]:{x:186+33*v,y:-35-51*v},
  [actionIds.orbit]:{scaleX:1+33*v/388,rotation:-.126*v}
}));
drive('pressure',[0,1],v=>({[actionIds.contact]:scale(.3+.85*v)}));
drive('connect',[0,.29,.47,1],v=>({[actionIds.signal]:{x:-38+100*v,y:-18*Math.min(1,Math.max(0,(v-.29)/.18))}}));
drive('flare',[0,1.5],v=>({
  [actionIds.sun]:scale(1+.6*v),[actionIds.comet]:scale(1+.47*v),[actionIds.signal]:scale(.58+.5*v)
}));
drive('cheer',[0,1],v=>({
  [actionIds.sun]:{y:-45-14*v},
  [actionIds['burst-l']]:{x:-169-47*v,y:-24-75*v,opacity:v},
  [actionIds['burst-r']]:{x:169+47*v,y:-24-75*v,opacity:v}
}));
const open={scaleY:1,y:0}, closed={scaleY:.012,y:.31};
directControl('Lids',{
  lidbase:{[geometryIds.l.lid]:open,[geometryIds.r.lid]:open},
  blink:{[geometryIds.l.lid]:closed},
  rightblink:{[geometryIds.r.lid]:closed},
});
function propView(name,node,getView,negative,positive) {
  directControl(name,{
    propbase:{[node]:getView(0)},
    [negative]:{[node]:getView(-1)},
    [positive]:{[node]:getView(1)},
  });
}
propView('PropYaw',propYaw,core.getPropViewX,'propleft','propright');
propView('PropPitch',propPitch,core.getPropViewY,'propup','propdown');

const source=`<Rive version="1" kind="fragment"><Artboard id="${sceneId}" name="Eyes" width="560" height="340" defaultStateMachineId="${machineId}">${scene}<StateMachine id="${machineId}" name="Eyes">${Object.entries(inputIds).map(([name,key])=>`<StateMachineNumber id="${key}" name="${name}" value="${name==='idlestill'||name==='accents'||name==='propbase'||name==='lidbase'?100:0}"/>`).join('')}${layers}</StateMachine>${timelines}</Artboard></Rive>`;
await writeFile(new URL('scene.rml',project),source);
await writeFile(new URL('rive.yaml',project),'name: eyes\n');
const cli=process.env.EYES_RIVE_CLI || 'rive';
for (const args of [['--verify','--format=json'],['--once']]) {
  const result=spawnSync(cli,[project.pathname,...args],{stdio:'inherit',env:{...process.env,RIVE_ANALYTICS:'off'}});
  if(result.error)throw result.error;
  if(result.status!==0)process.exit(result.status||1);
}
await copyFile(new URL('build/eyes.riv',project),new URL('eyes.riv',output));
const inputs=await Promise.all(['eyes-core.js','amethyst-acting.js','vendor/sentient-eye-engine/rig.js','tools/build-rive.mjs'].map(f=>readFile(new URL(f,root))));
const bytes=await readFile(new URL('eyes.riv',output));
await writeFile(new URL('manifest.json',output),JSON.stringify({format:1,artboard:'Eyes',stateMachine:'Eyes',
  activities:core.ACTIVITIES,inputs:Object.keys(inputIds),sourceHash:createHash('sha256').update(Buffer.concat(inputs)).digest('hex'),
  assetHash:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length},null,2)+'\n');
console.log(`Built shared Rive performance: ${bytes.length} bytes`);
