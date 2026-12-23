import {sampleParticleDepth} from '../engine/particleDepth.js'
import {createTracker,paletteUniforms,smoothstep,timeState} from './shared.js'
import {plumeShaders} from './volumePlumeShaders.js'

// A single, periodic 128 KiB tile. Texture clones share the source and sampler
// on the GPU, but have independent dispose events when a layer changes LOD.
let tile
function flowTexture(T){
  if(!tile){
    const bytes=new Uint8Array(32*32*32*4)
    let seed=0x5ca17829
    for(let i=0;i<bytes.length;i++){
      seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5
      bytes[i]=seed>>>24
    }
    tile=new T.Data3DTexture(bytes,32,32,32)
    tile.format=T.RGBAFormat
    tile.minFilter=tile.magFilter=T.LinearFilter
    tile.wrapS=tile.wrapT=tile.wrapR=T.RepeatWrapping
    tile.unpackAlignment=1
  }
  return tile.clone()
}

export function buildPlume(ctx,p){
  const {T,lod}=ctx
  const tracker=createTracker(ctx)
  const texture=flowTexture(T)
  const medium={steam:1,dust:2,haze:3}[p.medium]??0
  const {samples,vertex,fragment}=plumeShaders[lod]
  const height=Math.max(.1,p.height||p.rise)
  const uniforms={
    ...paletteUniforms(ctx),uCloud:{value:texture},uRim:{value:p.rimGlow},
    uTurbulence:{value:p.turbulence},uDrift:{value:new T.Vector2()},
    uDensity:{value:p.density*[1,.68,.85,.39][medium]},uMedium:{value:medium},
    uFrequency:{value:2.41+.082*p.puffCount},
    uParticleDepth:{value:null},uParticleProjection:{value:new T.Vector4()},uSoftDistance:{value:0}
  }
  const material=ctx.material({vertex,fragment,uniforms,
    side:T.BackSide,transparent:true,depthWrite:false,forceSinglePass:true,blending:T.NormalBlending})
  material.userData.volumeSamples=samples
  material.onBeforeRender=(renderer,scene,camera)=>{
    const ready=sampleParticleDepth(renderer,camera,uniforms.uParticleDepth,uniforms.uParticleProjection)
    uniforms.uSoftDistance.value=ready?.16:0
  }
  const box=new T.BoxGeometry(2,2,2)
  box.computeBoundingBox()
  box.computeBoundingSphere()
  const mesh=tracker.mesh('volume-plume',box,material,3)
  mesh.frustumCulled=true
  const light={position:[0,0,0],color:ctx.palette[1],distance:p.radius*2.7,intensity:0}
  function update(seconds,{wx=0,wz=0}={}){
    const {p:phase,t,env}=timeState(seconds,ctx,p)
    mesh.visible=env>.0001
    const age=1-Math.pow(1-phase,p.speed)
    const spread=.27+.73*smoothstep(0,.61,age)
    const lift=smoothstep(0,.77,age)
    const radius=p.radius*spread
    const half=height*(.13+.37*lift)
    const detach=smoothstep(.45,1,age)
    mesh.scale.set(radius,half,radius)
    mesh.position.y=half+detach*height*.22
    uniforms.uDrift.value.set(wx,wz).multiplyScalar(.121*lift).clampLength(0,.32)
    uniforms.uTime.value=t*p.speed
    uniforms.uPhase.value=age
    uniforms.uEnv.value=env*(1-.83*detach)
    if(!medium&&env>0){
      light.position[1]=mesh.position.y-.57*half
      light.intensity=2.3*p.density*env*(1-smoothstep(.33,.86,age))
      ctx.emitLight(light)
    }
  }
  update(0)
  return {update,dispose:()=>tracker.dispose()}
}
buildPlume.handlesMedium=true
