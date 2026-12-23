import * as T from 'three'
import {shaderMain} from '../core/glsl/envelope.js'

// Each renderer samples one immutable copy of its opaque depth per frame.
// The active framebuffer must never be sampled by its own transparent pass.
const passes=new WeakMap()
const installed=new WeakSet()
export const depthSource=`
uniform highp sampler2D uParticleDepth;
uniform vec4 uParticleProjection;
uniform float uSoftDistance;
float particleDistance(float raw) {
  #ifdef USE_REVERSED_DEPTH_BUFFER
    float z=raw;
  #else
    float z=raw*2.-1.;
  #endif
  vec4 p=uParticleProjection;
  return (p.y-z*p.w)/(p.x-z*p.z);
}
float particleContact(){
  if(uSoftDistance<=0.)return 1.;
  float z=texelFetch(uParticleDepth,ivec2(gl_FragCoord.xy),0).r;
  #ifdef USE_REVERSED_DEPTH_BUFFER
    if(z<=0.)return 1.;
  #else
    if(z>=1.)return 1.;
  #endif
  float gap=particleDistance(z)-particleDistance(gl_FragCoord.z);
  return smoothstep(0.,uSoftDistance,gap);
}
`

export function sampleParticleDepth(renderer,camera,depth,projection){
  return passes.get(renderer)?.sample(camera,depth,projection)??false
}

export function installSoftParticles(root){
  root.traverse(obj=>{
    const mat=obj.material,g=obj.geometry
    if(!mat?.isShaderMaterial||installed.has(mat)||!mat.transparent||mat.depthWrite||!mat.depthTest||
       mat.uniforms.uParticleDepth||!shaderMain.test(mat.fragmentShader)||
       !mat.fragmentShader.includes('gl_FragColor')||mat.fragmentShader.includes('gl_FragDepth'))return
    // Keep decals, solid meshes and ray-marched volumes on their own depth rules.
    const billboard=obj.isPoints||g?.isInstancedBufferGeometry&&g.attributes.position?.count<=8
    const width=mat.userData.softDistance??(billboard?.12:0)
    if(!(width>0))return
    const depth={value:null},projection={value:new T.Vector4()},fade={value:0}
    installed.add(mat)
    const output=mat.premultipliedAlpha?'gl_FragColor':'gl_FragColor.a'
    const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey()
    mat.customProgramCacheKey=()=>key+'|particleDepth|'+output
    mat.onBeforeCompile=function(shader,renderer){
      compile.call(this,shader,renderer)
      shader.uniforms={...shader.uniforms,uParticleDepth:depth,uParticleProjection:projection,uSoftDistance:fade}
      shader.fragmentShader=depthSource+shader.fragmentShader.replace(shaderMain,'void particleSurface()')+
        '\nvoid main(){particleSurface();'+output+'*=particleContact();}\n'
    }
    const before=mat.onBeforeRender
    mat.onBeforeRender=function(renderer,scene,camera,...args){
      before.call(this,renderer,scene,camera,...args)
      fade.value=sampleParticleDepth(renderer,camera,depth,projection)?width:0
    }
  })
}

export function particlePass(renderer,frame){
  let copy,ready=false,soft=true
  const bindings=new Set()
  function sample(camera,depth,projection){
    if(!soft||renderer.getRenderTarget()!==frame||!frame.depthTexture||renderer.capabilities.logarithmicDepthBuffer)return false
    if(!ready){
      copy??=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1,frame.depthTexture.type)})
      copy.setSize(frame.width,frame.height)
      renderer.initRenderTarget(copy)
      renderer.copyTextureToTexture(frame.depthTexture,copy.depthTexture)
      renderer.setRenderTarget(frame)
      ready=true
    }
    const m=camera.projectionMatrix.elements
    projection.value.set(m[10],m[14],m[11],m[15])
    depth.value=copy.depthTexture
    bindings.add(depth)
    return true
  }
  const pass={sample}
  // Copying depth in the middle of a frame makes the tiled GPU of a phone
  // write out and reload the whole picture. Hard edges cost nothing.
  function render(scene,camera,blend=true){
    ready=false
    soft=blend
    passes.set(renderer,pass)
    try{renderer.render(scene,camera)}
    finally{
      passes.delete(renderer)
      // The copy belongs to the film. Cached emitters must never dispose it.
      for(const binding of bindings)binding.value=null
      bindings.clear()
    }
  }
  return {render,dispose:()=>copy?.dispose()}
}
