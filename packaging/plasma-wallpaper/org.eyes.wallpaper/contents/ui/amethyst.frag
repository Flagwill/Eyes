#version 440
layout(location=0) in vec2 qt_TexCoord0;
layout(location=0) out vec4 fragColor;
layout(binding=1) uniform sampler2D source;
layout(binding=2) uniform sampler2D pane;
layout(std140,binding=0) uniform buf {
    mat4 qt_Matrix;
    float qt_Opacity;
    vec4 leftEye, rightEye, leftLid, rightLid, leftKnots, rightKnots;
    vec4 shiftL, shiftR, bandL, bandR, lampL, lampR, hueL, hueR;
    vec4 glassBody, incident, closure, backdrop, offset;
};

float sat(float a) { return clamp(a,0.,1.); }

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
    vec4 shift=left?shiftL:shiftR, band=left?bandL:bandR;
    vec4 lamp=left?lampL:lampR;
    vec3 hue=left?hueL.rgb:hueR.rgb;
    float sheen=uv.y-(band.x+band.y*u+band.z*arch);
    float caustic=uv.y-(band.w+lamp.w*u-(band.z+.035)*arch);
    vec2 scale=backdrop.xy*offset.zw*closure.w;
    vec2 center=vec2(.5,backdrop.z)+offset.xy*backdrop.xy+eye.xy*scale;
    vec2 ray=p-eye.xy;
    vec3 wall=vec3(.5,.49,.73);
    if (backdrop.w>.5) {
        vec2 a=ray*vec2(.84,.82)+shift.xy;
        vec2 b=ray*vec2(.7024,.6652)+shift.xy*1.86;
        float facet=smoothstep(-.38,-.34,sheen)*(1.-smoothstep(.02,.06,sheen));
        wall=mix(texture(pane,center+a*scale).rgb,texture(pane,center+b*scale).rgb,
                 facet*.56*open);
    }
    float night=1.-smoothstep(.16,.84,dot(wall,vec3(.2126,.7152,.0722)));
    vec3 wash=mix(glassBody.rgb,vec3(147.,95.,255.)/255.,.44);
    vec3 crown=mix(wall,mix(wash,vec3(183.,159.,255.)/255.,.53),.69);
    vec3 mid=mix(wall,wash,.62+.11*night);
    vec3 base=mix(wall,mix(wash,vec3(103.,85.,255.)/255.,.42),.69);
    vec2 local=uv-2.*shift.xy/eye.zw;
    float fade=sat(.5+.35*local.y+.15*local.x);
    vec3 col=fade<.54?mix(crown,mid,fade/.54):mix(mid,base,(fade-.54)/.46);
    vec3 tint=mix(incident.rgb,vec3(1.),.59);
    float broad=sat(1.-abs(sheen)/(sheen<0.?.46:.13));
    float pool=sat(1.-abs(caustic)/(caustic<0.?.28:.12));
    float edge=1.-smoothstep(.015,.065,abs(caustic+.023));
    col=mix(col,vec3(1.),.23*open*shift.w*broad*sat(1.-abs(local.x+.28)*.7));
    col=mix(col,tint,open*shift.w*(.21*pool+.11*edge)*sat(1.-abs(local.x-.3)*.68));
    float distanceToLamp=length((uv-lamp.xy)*vec2(.5,.5*h/eye.z));
    col=mix(col,hue,open*lamp.z*pow(sat(1.-distanceToLamp/.47),1.6));
    // Derivatives track the physical target, including perspective and DPR.
    vec2 gap=(1.-abs(uv))/max(fwidth(uv),vec2(.00001));
    float rim=1.-smoothstep(.35,1.25,min(gap.x,gap.y));
    float axis=.5+.25*(u+uv.y);
    float highlight=sat(1.-abs(axis-.78*clamp(shift.z,.03,.97))*4.);
    col=mix(col,tint,rim*(.16+.72*highlight)*open);
    fragColor=vec4(pixel.rgb+col*max(0.,pixel.a-front),pixel.a)*qt_Opacity;
}
