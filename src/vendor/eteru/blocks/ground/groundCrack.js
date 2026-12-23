import {defineBlock} from '../../core/blocks.js'
import {
  PALETTE_COLOR_FRAG,blockMeta,createTracker,makeBlockMaterial,paletteUniforms,
  timeState
} from '../shared.js'

defineBlock({
  ...blockMeta('blk-ground-crack'),
  build(ctx,params){
    const tracker=createTracker(ctx)
    const T=ctx.T
    const rng=ctx.jumpRng(201)
    const branches=Math.max(3,Math.round(params.branches*ctx.lodFactor))
    const segs=Math.max(8,Math.round(20*ctx.lodFactor))
    const pos=[],uv=[]
    const indices=[]
    let vOffset=0

    for(let b=0;b<branches;b++){
      const baseA=(b/branches)*Math.PI*2+(rng()-0.5)*0.38
      const reach=params.radius*(0.65+0.35*rng())
      let x=0,z=0,a=baseA
      for(let i=0;i<=segs;i++){
        const u=i/segs
        const step=reach/segs
        a+=(rng()-0.5)*0.55
        if(i>0){x+=Math.cos(a)*step;z+=Math.sin(a)*step}
        const nx=-Math.sin(a),nz=Math.cos(a)
        const w=params.crackWidth*(1-u*0.72)*Math.min(1,u*5+0.25)
        pos.push(x-nx*w,0.04,z-nz*w,x+nx*w,0.04,z+nz*w)
        uv.push(u,0,u,1)
      }
      indices.push(...ctx.geo.stripIndices(segs,vOffset))
      vOffset+=(segs+1)*2
    }

    const crackGeo=ctx.geo.buildGeometry({position:[pos,3],uv:[uv,2]},indices)
    const uniforms={
      ...paletteUniforms(ctx),
      uHeat:{value:params.glowHeat},
      uFadeTail:{value:params.fadeTail?1:0},
      uRadius:{value:params.radius}
    }
    uniforms.uIntensity.value=params.glowHeat

    const crackMat=makeBlockMaterial(ctx,{
      uniforms,
      vertex:`
        varying vec2 vUv;
        void main(){
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragment:`
        uniform vec3 uShadow, uMid, uHigh;
        uniform float uTime, uPhase, uEnv, uIntensity, uLook, uFadeTail, uSeed;
        varying vec2 vUv;
        ${PALETTE_COLOR_FRAG}
        void main(){
          float etch = smoothstep(0.0, 0.35, uPhase) * 1.08;
          float reveal = 1.0 - smoothstep(etch - 0.08, etch, vUv.x);
          if(reveal <= 0.005) discard;
          float across = 1.0 - abs(vUv.y - 0.5) * 2.0;
          float n = fbm(vec2(vUv.x * 10.0, vUv.y * 4.0) + uSeed);
          float fissure = pow(sat(across), 1.6);
          float pulse = 0.8 + 0.2 * sin(uTime * 4.5 - vUv.x * 8.0);
          float fade = uFadeTail > 0.5 ? uEnv : smoothstep(0.0, 0.08, uPhase);
          vec3 col = rampPalette(sat(fissure * 0.85 + n * 0.2), uShadow, uMid, uHigh);
          gl_FragColor = vec4(col * uIntensity * pulse, sat(fissure * reveal * fade));
        }
      `
    })
    tracker.mesh('ground-cracks',crackGeo,crackMat,4)

    // Scorched floor halo
    const scorchGeo=new T.PlaneGeometry(2,2).rotateX(-Math.PI*0.5)
    const scorchMat=makeBlockMaterial(ctx,{
      uniforms,
      blending:T.NormalBlending,
      vertex:`
        uniform float uRadius;
        varying vec2 vUv;
        void main(){
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x * uRadius, 0.035, position.z * uRadius, 1.0);
        }
      `,
      fragment:`
        uniform vec3 uShadow, uMid, uHigh;
        uniform float uPhase, uEnv, uFadeTail, uSeed;
        varying vec2 vUv;
        void main(){
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if(r > 1.0) discard;
          float n = fbm(p * 4.0 + uSeed);
          float fade = uFadeTail > 0.5 ? uEnv : smoothstep(0.0, 0.1, uPhase);
          float alpha = exp(-r * r * 3.2) * (0.45 + 0.35 * n) * fade;
          gl_FragColor = vec4(uShadow * 0.25, sat(alpha));
        }
      `
    })
    tracker.mesh('ground-scorch',scorchGeo,scorchMat,2)

    return {
      update(t){
        const st=timeState(t,ctx,params,'once')
        uniforms.uTime.value=st.t;uniforms.uPhase.value=st.p;uniforms.uEnv.value=st.env
      },
      dispose:()=>tracker.dispose()
    }
  }
})
