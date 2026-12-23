import {defineBlock} from '../../core/blocks.js'
import {
  DEG,PALETTE_COLOR_FRAG,blockMeta,createTracker,makeBlockMaterial,
  paletteUniforms,timeState
} from '../shared.js'

defineBlock({
  ...blockMeta('blk-shockwave-ring'),
  build(ctx,params){
    const tracker=createTracker(ctx)
    const T=ctx.T
    const tSegs=Math.max(16,Math.round(48*ctx.lodFactor))
    const rSegs=Math.max(8,Math.round(14*ctx.lodFactor))
    const uniforms={
      ...paletteUniforms(ctx),
      uMaxR:{value:params.maxRadius},
      uTubeR:{value:params.tubeRadius}
    }
    uniforms.uIntensity.value=params.intensity

    const holder=new T.Group()
    holder.position.set(0,1.2,0)
    holder.rotation.set(params.tiltX*DEG,0,params.tiltZ*DEG)
    tracker.add(holder)

    const torusGeo=new T.TorusGeometry(1,0.12,rSegs,tSegs)
    const torusMat=makeBlockMaterial(ctx,{
      uniforms,
      vertex:`
        uniform float uPhase, uMaxR, uTubeR;
        varying vec2 vUv;
        varying vec3 vNorm, vView;
        void main(){
          vUv = uv;
          float expand = 0.15 + 0.85 * (1.0 - pow(1.0 - sat(uPhase), 2.8));
          float r = uMaxR * expand;
          float thick = uTubeR * (1.2 - 0.7 * sat(uPhase));
          // Re-extrude torus ring smoothly around unit circle
          vec3 ringPos = normalize(vec3(position.x, position.y, 0.0));
          vec3 offset = position - ringPos;
          vec3 p = ringPos * r + offset * (thick / 0.12);
          vNorm = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragment:`
        uniform vec3 uShadow, uMid, uHigh;
        uniform float uTime, uPhase, uEnv, uIntensity, uLook;
        varying vec2 vUv;
        varying vec3 vNorm, vView;
        ${PALETTE_COLOR_FRAG}
        void main(){
          float fres = 1.0 - abs(dot(normalize(vNorm), normalize(vView)));
          float ripple = 0.75 + 0.25 * sin(vUv.x * 37.699 - uTime * 8.0);
          float fade = (1.0 - smoothstep(0.45, 1.0, uPhase)) * smoothstep(0.0, 0.06, uPhase);
          vec3 col = rampPalette(sat(fres * 0.7 + 0.3), uShadow, uMid, uHigh);
          gl_FragColor = vec4(col * uIntensity, sat((0.4 + 0.6 * fres) * ripple * fade * uEnv));
        }
      `
    })
    tracker.mesh('shockwave-torus',torusGeo,torusMat,5,holder)

    const discGeo=new T.PlaneGeometry(2,2)
    const discMat=makeBlockMaterial(ctx,{
      uniforms,
      vertex:`
        uniform float uPhase, uMaxR;
        varying vec2 vUv;
        void main(){
          vUv = uv;
          float r = uMaxR * (0.2 + 0.9 * (1.0 - pow(1.0 - sat(uPhase), 2.8)));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy * r, 0.0, 1.0);
        }
      `,
      fragment:`
        uniform vec3 uShadow, uMid, uHigh;
        uniform float uPhase, uEnv, uIntensity, uLook;
        varying vec2 vUv;
        ${PALETTE_COLOR_FRAG}
        void main(){
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          float ring = exp(-pow((r - 0.85) * 12.0, 2.0));
          float fade = 1.0 - smoothstep(0.4, 1.0, uPhase);
          vec3 col = rampPalette(ring, uShadow, uMid, uHigh);
          gl_FragColor = vec4(col * uIntensity, sat(ring * 0.75 * fade * uEnv));
        }
      `
    })
    tracker.mesh('shockwave-mach-disc',discGeo,discMat,4,holder)

    return {
      update(t){
        const st=timeState(t,ctx,params,'once')
        uniforms.uTime.value=st.t;uniforms.uPhase.value=st.p;uniforms.uEnv.value=st.env
      },
      dispose:()=>tracker.dispose()
    }
  }
})
