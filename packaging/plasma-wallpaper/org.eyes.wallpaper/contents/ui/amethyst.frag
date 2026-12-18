#version 440
layout(location=0) in vec2 qt_TexCoord0;
layout(location=0) out vec4 fragColor;
layout(binding=1) uniform sampler2D source;
layout(binding=2) uniform sampler2D pane;
layout(std140,binding=0) uniform buf {
    mat4 qt_Matrix;
    float qt_Opacity;
    vec4 leftEye, rightEye, leftLid, rightLid, leftKnots, rightKnots;
    vec4 lightL, lightR, fleckA, fleckB, strength;
    vec4 glassBody, incident, gaze, closure, backdrop, offset;
    vec4 beats, scan, work, actions, mood, pools;
};

float sat(float a) { return clamp(a,0.,1.); }
float band(float d,float r) { return 1.-smoothstep(r-.45,r+.45,abs(d)); }
float pool(vec2 uv, vec2 center, vec2 radius) {
    return sat(1.-length((uv-center)/radius));
}

// compileSmooth is linear. The parabolic part is exact, leaving the
// clamped five-point spline [0, a, 0, b, 0] for the two shoulder offsets.
vec2 shoulder(float u,vec4 knots) {
    vec2 a=knots.xz, b=knots.yw, d=(b-a)*(6./7.);
    vec2 z=vec2(0.);
    float t=2.*(clamp(u,-1.,1.)+1.);
    vec2 start=t<1.?z:t<2.?a:t<3.?z:b;
    vec2 end=t<1.?a:t<2.?z:t<3.?b:z;
    vec2 m=t<1.?z:t<2.?-.25*d:t<3.?d:-.25*d;
    vec2 n=t<1.?-.25*d:t<2.?d:t<3.?-.25*d:z;
    t-=min(3.,floor(t));
    return mix(start,end,t*t*(3.-2.*t))+t*(1.-t)*mix(m,-n,t);
}

float segment(vec2 p,vec2 a,vec2 b) {
    vec2 v=b-a;
    return length(p-a-v*sat(dot(p-a,v)/dot(v,v)));
}
float glint(vec2 p,float size) {
    vec2 q=abs(p)/size;
    return (1.-smoothstep(.93,1.,max(q.x,q.y)))*band(q.x*q.y*size*3.,1.2);
}

vec3 reflectWork(vec3 color,vec3 hot,vec2 uv,vec2 q,float h,bool left,float open) {
    float u=uv.x,v=uv.y;
    float mask=0.;
    if(work.x>0.) {
        float t=(v+1.)*5.+scan.x;
        float row=mod(floor(t+.5),10.);
        float head=-.87+mod(row+(left?1.:2.),3.)*.08;
        float x=u-head;
        float pattern=mod(row+(left?1.:0.),4.);
        float cursor=.19;
        float bars=x>=0. && x<.09?.8:0.;
        for(int j=0;j<4;j++) {
            float span=pattern<1.?.28:pattern<2.?.13:pattern<3.?.16:.34;
            if(float(j)<2.+mod(row,3.) && x>=cursor && x<cursor+span) bars=.47+.23*beats.x;
            cursor+=span+.055;
            pattern=mod(pattern+1.,4.);
        }
        float fade=sat(1.-v*v);
        mask+=work.x*bars*fade*fade*band((fract(t+.5)-.5)*h/10.,.92);
    }
    if(work.y>0.) {
        float row=clamp(floor(v/.29+2.5),0.,4.);
        float focus=sat(1.-abs(row-1.-scan.y));
        if(u>-.77 && u<.71-mod(row+(left?1.:0.),3.)*.14)
            mask+=work.y*(.18+.57*focus)*band((v-(row-2.)*.29)*h*.5,.7+.5*focus);
    }
    if(work.z>0.) {
        float x=(left?.28:-.14)-scan.z*.46;
        float gap=(.15+.07*beats.x)*(1.-scan.w);
        float y=-.12+.26*scan.z;
        float dy=v-y-(u>x?gap:0.);
        float row=clamp(floor(dy/.28+.5),-1.,1.);
        if(abs(u-x)>gap && abs(u)<.94)
            mask+=work.z*(.87-.46*abs(row))*band((dy-row*.28)*h*.5,.9);
        vec2 r=(uv-vec2(x,y))*vec2(left?leftEye.z:rightEye.z,h)*.5;
        vec2 box=abs(vec2(r.x+r.y,r.y-r.x)*.7071);
        float size=22.-scan.z*9.+scan.w*6.;
        mask+=work.z*(left?band(max(box.x,box.y)-size,1.)*step(.4*size,min(box.x,box.y)):
            glint(r,3.+beats.x*6.));
    }
    float search=(left?.85*actions.y:actions.x)+.45*actions.z;
    if(search>0.) {
        vec2 r=vec2(q.x-gaze.x*.32*(left?leftEye.z:rightEye.z),q.y*1.25);
        float d=length(r);
        if(dot(r,vec2(cos(2.63+gaze.z),sin(2.63+gaze.z)))<.76*d)
            mask+=search*(.75*band(d-37.,1.5)+.52*(band(d-27.,.6)+band(d-45.,.6)));
    }
    if(work.w>0.) {
        vec2 r=(q+vec2(0.,.03*h))/(vec2(1.,.78)+(left?gaze.z:gaze.w)*vec2(.4,.3));
        vec2 joint=vec2(-6.,12.);
        float check=min(segment(r,vec2(-18.,0.),joint),segment(r,joint,vec2(20.,-16.)));
        mask+=work.w*(left?1.-gaze.w*.62:.4+gaze.w*.6)*.85*band(check,2.5);
    }
    if(actions.w>0.) for(int i=0;i<3;i++) {
        float k=float(i);
        if(abs(u)<.63-k*.14) mask+=actions.w*(.78-.23*k)*band((v-.4+k*.31)*h*.5,1.2);
    }
    if(mood.x+mood.y>0.) {
        vec2 r=q-vec2(left?.21*leftEye.z:-.185*rightEye.z,-.08*h);
        mask+=(mood.x+mood.y)*.84*glint(r,max(1.,min(17.,h*.23)));
    }
    return mix(color,hot,sat(mask)*open*closure.w);
}

void main() {
    vec4 pixel=texture(source,qt_TexCoord0);
    // Rive draws a black matte inside its eyelids. Keep the original
    // premultiplied coverage everywhere, including the coloured stage.
    float front=max(pixel.r,max(pixel.g,pixel.b));
    if(pixel.a<.001 || front>=pixel.a*.5) {
        fragColor=pixel*qt_Opacity;
        return;
    }
    vec2 p=qt_TexCoord0*vec2(560.,340.)-vec2(280.,170.);
    bool left=p.x<0.;
    vec4 eye=left?leftEye:rightEye, lid=left?leftLid:rightLid;
    float blink=left?closure.x:closure.y;
    float open=1.-blink;
    vec2 q=p-eye.xy;
    q.y=(q.y-.31*eye.w*blink)/(1.-.988*blink);
    q.x-=q.y*closure.z*(left?1.:-1.);
    float u=clamp(q.x*2./eye.z,-1.,1.);
    float arch=1.-u*u;
    vec2 edges=vec2(-.5,.5)*eye.w-arch*lid.xy+lid.zw*u+shoulder(u,left?leftKnots:rightKnots);
    float h=max(1.,edges.y-edges.x);
    float t=sat((q.y-edges.x)/h);
    vec2 uv=vec2(u,t*2.-1.);
    float focus=.54*gaze.x+(left?.08:-.08)+beats.y*.28;
    vec3 body=glassBody.rgb, light=incident.rgb, hot=mix(light,vec3(1.),.66);
    vec2 center=vec2(.5,backdrop.z)+(offset.xy+eye.xy)*backdrop.xy;
    vec2 ray=(q-vec2(.13*gaze.x*eye.z,0.))*backdrop.xy*vec2(.76,.73);
    vec3 wall=vec3(.48,.44,.64);
    if(backdrop.w>.5) {
        wall=texture(pane,center+ray).rgb;
        wall=mix(wall,texture(pane,center+ray*vec2(.69,.44)).rgb,.52*open*smoothstep(.7,.76,t-.16*arch));
    }
    float dark=1.-smoothstep(.16,.84,dot(wall,vec3(.2126,.7152,.0722)));
    vec3 ink=mix(vec3(.102,.024,.325),body,.12);
    vec3 wash=mix(vec3(.447,.204,.914),body,.65);
    vec3 a=mix(wall,ink,.95), b=mix(wall,wash,.46-.16*dark);
    vec3 c=mix(wall,ink,.63-.14*dark), d=mix(wall,wash,.56-.23*dark);
    vec3 col=t<.21?mix(a,b,t/.21):t<.49?mix(b,c,(t-.21)/.28):
        t<.78?mix(c,d,(t-.49)/.29):mix(d,a,(t-.78)/.22);
    col=mix(col,vec3(.12,.04,.39),.58*smoothstep(.78,1.,abs(u)));
    float nearLink=left?1.-beats.w:beats.w+.18;
    float bounce=pools.x*nearLink*pool(uv,vec2(left?.93:-.93,-.02),vec2(.64,.92))
        +pools.y*(left?.55:.21)*(1.+beats.x)*pool(uv,vec2(.28-scan.z*.46,-.13),vec2(.56,.84))
        +pools.z*(left?.18:.56)*pool(uv,vec2(.23+beats.y*.46,.69),vec2(.42,.84))
        +mood.z*(.33+.25*scan.z)*pool(uv,vec2(.34+focus,-.59),vec2(.44,1.12));
    col=mix(col,light,sat(bounce)*open);
    uv.x/=1.-.53*mood.x;
    col=mix(col,vec3(.61,.71,1.),.58*open*pool(uv,vec2(-.73,-.77),vec2(.78,.84)));
    col=mix(col,body,open*(.48*pool(uv,vec2(.47,-.53),vec2(.88,1.))
        +(.68-.25*dark)*pool(uv,vec2(focus,.46),vec2(1.18,1.06))));
    float energy=.55*pool(uv,vec2(-.76,.89),vec2(.5,.24))
        +(.68+dark*.13+beats.x*.29)*pool(uv,vec2(focus+.18,.8),vec2(.92,.58))
        +(beats.x*.51+beats.z*.24)*pool(uv,vec2(focus+.18,.62),vec2(.6,1.04));
    col=mix(col,light,open*sat(energy));
    col=mix(col,hot,open*.84*pool(uv,vec2(focus+.23,.86),vec2(.52,.184)));
    uv.x=u;
    vec4 field=left?lightL:lightR;
    vec2 f1=abs((uv-fleckA.xy)/fleckA.zw),f2=abs((uv-fleckB.xy)/fleckB.zw);
    float shimmer=strength.z*(1.-smoothstep(.68,1.,max(f1.x,f1.y)))
        +strength.w*(1.-smoothstep(.68,1.,max(f2.x,f2.y)));
    float diffuse=(left?strength.x:strength.y)*pool(uv,field.xy,field.zw);
    col=mix(col,vec3(.84,.72,.98),open*(diffuse+offset.w*shimmer));
    float crest=band((t-.021+.004*arch)*h,.009*h)*sat(1.-abs(u+.68)*1.6);
    float base=band((t-.98+.007*arch)*h,.012*h)*sat(1.-abs(u-.42)*.83);
    float arc=mood.w*.35*sat(1.-abs(u-.42))*step(.32-.15*arch,t)*step(t,.33);
    col=mix(col,hot,open*sat(crest*.87+base*.95+arc));
    col=mix(col,light,.38*open*step(.874+.109*arch,t)*step(t,.99)*abs(u));
    col=mix(col,mix(body,vec3(1.),.41),dark*(.16*sat(1.-h/110.)+.52*blink));
    col=reflectWork(col,hot,uv,vec2(q.x,(t-.5)*h),h,left,open);
    fragColor=vec4(pixel.rgb+col*max(0.,pixel.a-front),pixel.a)*qt_Opacity;
}
