import {depthSource} from '../engine/particleDepth.js'

const vertex=`
  varying vec3 vEye,vBack;
  void main(){
    vEye=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz;
    vBack=position;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`

const sampleCloud=detail=>`
  uniform highp sampler3D uCloud;
  uniform mat4 modelViewMatrix,projectionMatrix;
  uniform vec3 uShadow,uMid,uHigh;
  uniform vec2 uDrift;
  uniform float uTime,uPhase,uSeed,uEnv,uDensity,uRim,uTurbulence,uFrequency,uMedium;
  varying vec3 vEye,vBack;
  vec4 field(vec3 p){return texture(uCloud,p*(1./32.));}

  // The head rolls around a thin rising feeder. Coarse velocity displaces
  // both the silhouette and the coordinates of the smaller turbulent folds.
  vec4 sampleCloud(vec3 p,vec3 sun){
    float h=p.y*.5+.5;
    float edge=max(abs(p.y),max(abs(p.x),abs(p.z)));
    p.xz-=uDrift*h*h;
    vec3 advect=vec3(.39,-2.86,.33)*uTime;
    vec3 q=p*uFrequency+advect+uSeed;
    vec4 curl=field(q*.64)-.5;
    vec3 folded=q+curl.xyz*(1.68*uTurbulence);
    vec4 billow=field(folded);
    vec3 v=p+curl.xyz*(.32*uTurbulence);
    float column=.247+.21*h+.052*sin(q.y*2.7)-length(v.xz);
    float cap=.62-length(vec3(v.x,(v.y-.29)*1.08,v.z));
    float fold=.36-length(vec3(length(v.xz)-.37,v.y-.16-.19*curl.r,0.));
    cap=max(cap,fold);
    float stem=min(column,.39-v.y);
    float d=max(stem,cap);
    if(d<-.34)return vec4(0.);
    vec4 flecks=${detail?'field(folded*2.71+billow.xyz*1.82-advect*.73)':'billow.gbar'};
    float turbulence=(billow.r-.5)*.48+(flecks.r-.5)*.34+curl.w*.36;
    d+=turbulence*(.61+.46*uTurbulence);
    float weight=smoothstep(-.07,.15,d)*(1.-smoothstep(.832,.998,edge));
    if(weight<.003)return vec4(0.);

    // Probe optical density a short distance towards the incident light.
    float lit=field(folded+sun*.49).r;
    float sunlight=clamp(.39+1.83*(billow.r-lit)+.62*dot(v,sun)-d*.76,.0,1.);
    float air=1.-smoothstep(-.03,.22,d);
    float scatter=clamp(.71*sunlight+.49*(flecks.g-.43)+.42*curl.g,.0,1.);
    float rim=(.095+.905*scatter)*air*uRim;
    vec3 shadow=mix(uShadow,vec3(.016,.022,.035),.33);
    vec3 soot=mix(shadow*.55,uMid,.018+.17*scatter);
    vec3 color=soot*(.21+.84*scatter)+uHigh*(rim*.31+scatter*scatter*.36);
    if(uMedium<.5){
      float fire=h+.42*turbulence+.29*length(v.xz)+.16*flecks.b;
      float heat=(1.-smoothstep(.25,.68,fire))*(1.-smoothstep(.37,.88,uPhase));
      color+=uMid*(1.49*heat*heat+.17*heat)+uHigh*(.42*pow(heat,5.));
      color+=uMid*.31*rim*(1.-h);
    }
    else if(uMedium<1.5)color=mix(color,uHigh,.32+.33*scatter);
    else if(uMedium<2.5)color=mix(color,uMid,.18+.14*air);
    else color=mix(soot,uHigh,.21+.35*sunlight);
    return vec4(color,weight);
  }
`

const integrate=samples=>`
  void main(){
    vec3 ray=normalize(vBack-vEye);
    vec3 inv=1./(ray+vec3(.000001));
    vec3 nearFace=min((-1.-vEye)*inv,(1.-vEye)*inv);
    float start=max(0.,max(nearFace.x,max(nearFace.y,nearFace.z)));
    float finish=length(vBack-vEye);
    float viewRate=max(.00001,-(modelViewMatrix*vec4(ray,0.)).z);
    float occluder=finish+1.;
    if(uSoftDistance>0.){
      float z=texelFetch(uParticleDepth,ivec2(gl_FragCoord.xy),0).r;
      occluder=particleDistance(z)/viewRate;
      finish=min(finish,occluder);
    }
    if(finish<=start)discard;
    float stride=(finish-start)/${samples}.;
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    float t=start+stride*(.28+.44*jitter);
    float extinction=stride*6.4*uDensity*uEnv;
    vec3 sun=normalize(vec3(-.69,.84,.38));
    vec4 volume=vec4(0.);
    float surface=finish;
    for(int i=0;i<${samples};i++,t+=stride){
      vec4 cloud=sampleCloud(vEye+ray*t,sun);
      if(cloud.a<=0.)continue;
      float contact=smoothstep(.0,max(.0001,uSoftDistance),(occluder-t)*viewRate);
      float absorb=1.-exp(-cloud.a*extinction*contact);
      if(absorb>.001)surface=min(surface,t);
      volume+=(1.-volume.a)*absorb*vec4(cloud.rgb,1.);
      if(volume.a>.986)break;
    }
    if(volume.a<.004)discard;
    vec4 clip=projectionMatrix*modelViewMatrix*vec4(vEye+ray*surface,1.);
    #ifdef USE_REVERSED_DEPTH_BUFFER
      gl_FragDepth=clip.z/clip.w;
    #else
      gl_FragDepth=.5+.5*clip.z/clip.w;
    #endif
    gl_FragColor=vec4(volume.rgb/volume.a,volume.a);
  }`

// Share the four source pairs. Uniform cells and depth samplers belong to each material.
export const plumeShaders=[22,15,10,6].map((samples,lod)=>({
  samples,vertex,fragment:depthSource+sampleCloud(lod<2)+integrate(samples)
}))
