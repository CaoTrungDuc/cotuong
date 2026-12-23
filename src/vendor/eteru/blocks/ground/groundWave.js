import {defineBlock} from '../../core/blocks.js'
import {
  PALETTE_COLOR_FRAG,blockMeta,createTracker,makeBlockMaterial,paletteUniforms,
  timeState
} from '../shared.js'

defineBlock({
  ...blockMeta('blk-ground-wave'),
  build(ctx,params){
    const tracker=createTracker(ctx)
    const T=ctx.T
    const segR=Math.max(16,Math.round(48*ctx.lodFactor))
    const segRad=Math.max(6,Math.round(14*ctx.lodFactor))
    const uniforms={
      ...paletteUniforms(ctx),
      uMaxR:{value:params.maxRadius},
      uBand:{value:params.bandWidth},
      uHeight:{value:params.height},
      uLobes:{value:params.lobes}
    }
    uniforms.uIntensity.value=params.intensity

    // Radial displaced floor crest ring
    const ringGeo=new T.RingGeometry(0.15,1,segR,segRad).rotateX(-Math.PI*0.5)
    const waveMat=makeBlockMaterial(ctx,{
      uniforms,
      vertex:`
        uniform float uPhase, uMaxR, uBand, uHeight, uLobes;
        varying vec2 vPosXZ;
        varying float vDist;
        void main(){
          float front = 0.25 + (uMaxR - 0.25) * (1.0 - pow(1.0 - sat(uPhase), 2.1));
          float r = length(position.xz);
          float a = atan(position.z, position.x);
          float lobe = 1.0 + 0.14 * sin(a * uLobes + uPhase * 4.0);
          float worldR = r * uMaxR * lobe;
          float dFront = abs(worldR - front) / max(0.1, uBand);
          float crest = exp(-dFront * dFront * 2.2);
          vDist = (worldR - front) / max(0.1, uBand);
          vec3 p = vec3(position.x * uMaxR * lobe, 0.04 + crest * uHeight * (1.0 - uPhase * 0.4), position.z * uMaxR * lobe);
          vPosXZ = p.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragment:`
        uniform vec3 uShadow, uMid, uHigh;
        uniform float uTime, uPhase, uEnv, uIntensity, uLook, uSeed;
        varying vec2 vPosXZ;
        varying float vDist;
        ${PALETTE_COLOR_FRAG}
        void main(){
          float n = fbm(vPosXZ * 1.4 - normalize(vPosXZ + 0.001) * uTime * 2.0 + uSeed);
          float frontGlow = exp(-vDist * vDist * 2.8);
          float wake = smoothstep(-2.4, 0.15, vDist) * (1.0 - smoothstep(0.15, 0.85, vDist));
          float ragged = smoothstep(0.18, 0.85, wake * (0.65 + 0.65 * n));
          vec3 col = rampPalette(sat(frontGlow * 0.85 + n * 0.25), uShadow, uMid, uHigh);
          gl_FragColor = vec4(col * uIntensity, sat((frontGlow * 0.8 + ragged * 0.7) * uEnv));
        }
      `
    })
    tracker.mesh('ground-wave',ringGeo,waveMat,3)

    return {
      update(t,extra={}){
        const st=timeState(t,ctx,params,'once')
        uniforms.uTime.value=st.t;uniforms.uPhase.value=st.p;uniforms.uEnv.value=st.env
        const radius=.25+(params.maxRadius-.25)*(1-(1-st.p)**2.1)
        extra.mist?.wave(ctx.group,radius,st.env*Math.min(1,params.intensity))
      },
      dispose:()=>tracker.dispose()
    }
  }
})
