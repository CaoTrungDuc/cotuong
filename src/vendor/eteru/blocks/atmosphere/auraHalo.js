import {defineBlock} from '../../core/blocks.js'
import {
  BILLBOARD_VERT_PREFIX,PALETTE_COLOR_FRAG,blockMeta,createTracker,makeBlockMaterial,
  paletteUniforms,timeState
} from '../shared.js'

defineBlock({
  ...blockMeta('blk-aura-halo'),
  build(ctx,params){
    const tracker=createTracker(ctx)
    const T=ctx.T
    const segX=Math.max(14,Math.round(32*ctx.lodFactor))
    const segY=Math.max(6,Math.round(12*ctx.lodFactor))
    const uniforms={
      ...paletteUniforms(ctx),
      uRadius:{value:params.radius},
      uHeight:{value:params.height},
      uRise:{value:params.riseSpeed}
    }
    uniforms.uIntensity.value=params.intensity

    const cylGeo=new T.CylinderGeometry(1.18,0.85,1,segX,segY,true).translate(0,0.5,0)
    const cylMat=makeBlockMaterial(ctx,{
      uniforms,
      vertex:`
        uniform float uTime, uRadius, uHeight, uRise;
        varying vec2 vUv;
        varying vec3 vNorm, vView;
        void main(){
          vUv = uv;
          float flare = 1.0 + 0.1 * sin(uv.y * 8.0 - uTime * uRise * 4.0 + uv.x * 12.566);
          vec3 p = vec3(position.x * uRadius * flare, position.y * uHeight, position.z * uRadius * flare);
          vNorm = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragment:`
        uniform vec3 uShadow, uMid, uHigh;
        uniform float uTime, uEnv, uIntensity, uLook, uRise, uSeed;
        varying vec2 vUv;
        varying vec3 vNorm, vView;
        ${PALETTE_COLOR_FRAG}
        void main(){
          float fres = pow(1.0 - abs(dot(normalize(vNorm), normalize(vView))), 1.5);
          float n = fbm(vec2(vUv.x * 7.0, vUv.y * 4.5 - uTime * uRise * 2.2) + uSeed);
          float streaks = smoothstep(0.25, 0.85, n + 0.25 * sin(vUv.x * 24.0 + n * 3.0));
          float vFade = smoothstep(0.0, 0.18, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
          vec3 col = rampPalette(sat(1.0 - vUv.y * 0.6 + n * 0.25), uShadow, uMid, uHigh);
          gl_FragColor = vec4(col * uIntensity, sat(streaks * vFade * (0.45 + 0.65 * fres) * uEnv));
        }
      `
    })
    tracker.mesh('aura-cylinder',cylGeo,cylMat,4)

    const wispCount=Math.max(4,Math.round(params.wispCount*ctx.lodFactor))
    const seeds=ctx.geo.seededArray(wispCount,4,ctx.jumpRng(241))
    const wispGeo=ctx.geo.instancedPlane({count:wispCount,attributes:{aSeed:[seeds,4]}})
    const wispMat=makeBlockMaterial(ctx,{
      uniforms,
      vertex:`
        uniform float uTime, uRadius, uHeight, uRise;
        attribute vec4 aSeed;
        varying vec2 vUv;
        varying float vFade;
        ${BILLBOARD_VERT_PREFIX}
        void main(){
          vUv = uv;
          float h = fract(aSeed.x + uTime * uRise * (0.32 + 0.25 * aSeed.y));
          float a = aSeed.z * 6.2831853 + uTime * 0.7;
          float r = uRadius * (0.7 + 0.45 * aSeed.w);
          vec3 p = vec3(cos(a) * r, h * uHeight, sin(a) * r);
          vFade = sin(h * 3.14159265);
          float sz = 0.06 + 0.06 * aSeed.w;
          gl_Position = projectionMatrix * streakMV(p, vec3(0.0, 1.0, 0.0), position.xy, sz * 0.65, sz * 2.8);
        }
      `,
      fragment:`
        uniform vec3 uShadow, uMid, uHigh;
        uniform float uEnv, uIntensity, uLook;
        varying vec2 vUv;
        varying float vFade;
        ${PALETTE_COLOR_FRAG}
        void main(){
          vec2 d = (vUv - 0.5) * 2.0;
          float m = exp(-dot(d, d) * 3.6);
          vec3 col = rampPalette(vFade, uShadow, uMid, uHigh);
          gl_FragColor = vec4(col * uIntensity, sat(m * vFade * uEnv));
        }
      `
    })
    tracker.mesh('aura-wisps',wispGeo,wispMat,5)

    return {
      update(t){
        const st=timeState(t,ctx,params,'loop')
        uniforms.uTime.value=st.t;uniforms.uPhase.value=st.p;uniforms.uEnv.value=st.env
      },
      dispose:()=>tracker.dispose()
    }
  }
})
