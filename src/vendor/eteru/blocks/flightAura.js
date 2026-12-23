import {makeBlockMaterial,paletteUniforms,resolvePoint,smoothstep} from './shared.js'

// A socket leaves a continuous volume in world space. Transport the cross
// section around bends instead of facing the camera or using a fixed up axis.
export function flightAura(ctx,p,tracker){
  const {T}=ctx,span=p.trailSpan
  const steps=Math.max(12,Math.ceil(span*36*ctx.lodFactor))
  const sides=Math.max(10,Math.round(22*ctx.lodFactor))
  const path=Array.from({length:steps+1},()=>new T.Vector3())
  const tangent=new T.Vector3(),prior=new T.Vector3(),normal=new T.Vector3(),cross=new T.Vector3()
  const transport=new T.Quaternion(),offset=new T.Vector3()
  const inverse=new T.Matrix4(),point=new T.Vector3()
  const sections=Array.from({length:sides+1},(_,j)=>{
    const angle=2*Math.PI*j/sides
    return {cos:Math.cos(angle),sin:Math.sin(angle),third:angle*3,seventh:angle*7}
  })
  const geo=new T.BufferGeometry(),indices=[]
  const n=(steps+1)*(sides+1)
  const pos=ctx.geo.dynamicAttribute(n,3)
  const radial=ctx.geo.dynamicAttribute(n,3)
  const uv=new T.BufferAttribute(new Float32Array(2*n),2)
  for(let i=0;i<=steps;i++)for(let j=0;j<=sides;j++){
    const a=i*(sides+1)+j,b=a+sides+1
    uv.setXY(a,i/steps,j/sides)
    if(i<steps&&j<sides)indices.push(a,b,a+1,b,b+1,a+1)
  }
  geo.setAttribute('position',pos).setAttribute('uv',uv).setAttribute('radial',radial).setIndex(indices)
  const uniforms=paletteUniforms(ctx)
  uniforms.uIntensity.value=p.intensity
  const mat=makeBlockMaterial(ctx,{
    uniforms,
    vertex:`
      attribute vec3 radial;
      varying vec2 coord;
      varying float facing;
      void main(){
        coord=uv;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        facing=abs(dot(normalize(normalMatrix*radial),normalize(-mv.xyz)));
        gl_Position=projectionMatrix*mv;
      }`,
    fragment:`
      uniform vec3 uShadow,uMid,uHigh;
      uniform float uEnv,uIntensity,uSeed,uTime;
      varying vec2 coord;
      varying float facing;
      void main(){
        float age=coord.x;
        float a=coord.y*6.2831853+age*2.7+.23*sin(age*7.-uTime*4.);
        vec2 ring=vec2(cos(a),sin(a));
        float n=fbm(3.2*ring+vec2(age*2.-uTime*1.6,uSeed+age*1.7));
        float stream=.5+.5*cos(a*8.+5.*n+age*3.);
        float line=pow(stream,14.);
        float rim=pow(1.-sat(facing),2.2);
        float tendril=smoothstep(.15,.55,n+.18*line-.57*age);
        float life=(1.-smoothstep(.58,1.,age))*(.64+.36*smoothstep(.0,.063,age));
        vec3 col=mix(uShadow,uMid,.56+.42*n);
        col=mix(col,uHigh,.42*line+.33*rim);
        float density=(.11+.95*rim+.58*line+.18*stream)*(.25+.75*tendril);
        gl_FragColor=vec4(col*uIntensity,density*life*uEnv*(1.-age*.64));
      }`
  })
  const mesh=tracker.mesh('flight-aura',geo,mat,4)
  let lastTime
  return {
    update(t,extra={}){
      const time=extra.tScene??t
      ctx.group.updateWorldMatrix(true,false)
      inverse.copy(ctx.group.matrixWorld).invert()
      let dirty=lastTime!==time
      let length=0
      for(let i=0;i<=steps;i++){
        const ts=time-span*i/steps
        const sample=resolvePoint(ctx,p.from,Math.max(0,ts))
        if(sample)point.fromArray(sample).applyMatrix4(inverse)
        else point.set(2.4*Math.sin(ts*2.6),1.6+.7*Math.sin(ts*5.2),1.3*Math.cos(ts*2.6))
        if(!dirty&&!path[i].equals(point))dirty=true
        path[i].copy(point)
        if(i)length+=path[i].distanceTo(path[i-1])
      }
      const speed=length/span
      const phase=t/ctx.duration
      const fade=extra.actor?smoothstep(0,.045,phase)*(1-smoothstep(.89,1,phase)):1
      uniforms.uTime.value=time
      uniforms.uEnv.value=smoothstep(.09,1.8,speed)*fade
      mesh.visible=uniforms.uEnv.value>.0001
      if(!mesh.visible){lastTime=undefined;return}
      if(!dirty)return
      lastTime=time
      prior.set(0,0,1)
      normal.set(0,1,0)
      const baseWidth=p.width*(.7+.3*smoothstep(.5,8,speed))
      for(let i=0;i<=steps;i++){
        tangent.subVectors(path[Math.min(steps,i+1)],path[Math.max(0,i-1)])
        if(tangent.lengthSq()<1e-8)tangent.copy(prior)
        else tangent.normalize()
        transport.setFromUnitVectors(prior,tangent)
        normal.applyQuaternion(transport).normalize()
        cross.crossVectors(normal,tangent).normalize()
        prior.copy(tangent)
        const age=i/steps
        const width=baseWidth*(.67+.39*smoothstep(0,.15,age))*(1-.83*age)
        const spread=p.spread*(.15+.52*age)
        for(let j=0;j<=sides;j++){
          const index=i*(sides+1)+j
          const section=sections[j]
          const wave=Math.sin(section.third+time*5-age*8)+.54*Math.sin(section.seventh-time*7+age*13)
          offset.copy(normal).multiplyScalar(section.cos).addScaledVector(cross,section.sin)
          radial.setXYZ(index,offset.x,offset.y,offset.z)
          offset.multiplyScalar(width*(1+spread*wave)).add(path[i])
          pos.setXYZ(index,offset.x,offset.y,offset.z)
        }
      }
      pos.needsUpdate=radial.needsUpdate=true
    },
    dispose:()=>tracker.dispose()
  }
}
