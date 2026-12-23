import {defineBlock,fieldProbe} from '../../core/blocks.js'
import {
  BILLBOARD_VERT_PREFIX,PALETTE_COLOR_FRAG,blockMeta,createTracker,makeBlockMaterial,
  paletteUniforms,timeState
} from '../shared.js'

defineBlock({
  ...blockMeta('blk-spark-burst'),
  build(ctx,params){
    const tracker=createTracker(ctx)
    const T=ctx.T
    const count=Math.max(8,Math.round(params.count*ctx.lodFactor))
    const seeds=ctx.geo.seededArray(count,4,ctx.jumpRng(151))
    const geo=ctx.geo.instancedPlane({count,attributes:{aSeed:[seeds,4]}})
    const uniforms={
      ...paletteUniforms(ctx),
      uSpeed:{value:params.speed},
      uSpread:{value:params.spread},
      uGravity:{value:params.gravity},
      uDrag:{value:params.drag},
      uSize:{value:params.sparkSize},
      uWind:{value:new T.Vector2()}
    }
    uniforms.uIntensity.value=params.intensity

    const mat=makeBlockMaterial(ctx,{
      uniforms,
      vertex:`
        uniform float uTime, uPhase, uSpeed, uSpread, uGravity, uDrag, uSize;
        uniform vec2 uWind;
        attribute vec4 aSeed;
        varying vec2 vUv;
        varying float vHeat;
        ${BILLBOARD_VERT_PREFIX}
        void main(){
          vUv = uv;
          float az = aSeed.x * 6.2831853;
          float polar = aSeed.y * uSpread;
          vec3 dir = vec3(sin(polar) * cos(az), cos(polar) * 0.85 + 0.25, sin(polar) * sin(az));
          dir = normalize(dir);
          float spd = uSpeed * (0.45 + 0.8 * aSeed.z);
          float age = uTime;
          float teff = uDrag > 0.01 ? (1.0 - exp(-uDrag * age)) / uDrag : age;
          vec3 vel = dir * spd * exp(-uDrag * age) + vec3(uWind.x, -uGravity * teff, uWind.y);
          vec3 p = vec3(0.0, 1.2, 0.0) + dir * spd * teff + vec3(0.5 * uWind.x * teff * teff, -0.5 * uGravity * teff * teff, 0.5 * uWind.y * teff * teff);
          if(p.y < 0.03){
            p.y = 0.03 + abs(0.03 - p.y) * 0.35;
            vel.y = abs(vel.y) * 0.4;
          }
          vHeat = (1.0 - smoothstep(0.25, 0.96, uPhase + aSeed.w * 0.2)) * smoothstep(0.0, 0.04, uPhase);
          float sz = uSize * (0.55 + 0.7 * aSeed.w);
          gl_Position = projectionMatrix * streakMV(p, vel, position.xy, sz * 0.22, sz * (0.8 + 0.18 * length(vel)));
        }
      `,
      fragment:`
        uniform vec3 uShadow, uMid, uHigh;
        uniform float uIntensity, uLook;
        varying vec2 vUv;
        varying float vHeat;
        ${PALETTE_COLOR_FRAG}
        void main(){
          vec2 d = (vUv - 0.5) * 2.0;
          float m = exp(-dot(d, d) * 3.8);
          vec3 col = rampPalette(vHeat, uShadow, uMid, uHigh);
          gl_FragColor = vec4(col * uIntensity, sat(m * vHeat));
        }
      `
    })
    tracker.mesh('spark-burst',geo,mat,6)
    const sample=fieldProbe(ctx,1.2)

    return {
      update(t,extra={}){
        const st=timeState(t,ctx,params,'once')
        uniforms.uTime.value=st.t;uniforms.uPhase.value=st.p;uniforms.uEnv.value=st.env
        const f=sample()
        uniforms.uWind.value.set((f.wind?.[0]??0)+(extra.wx??0),(f.wind?.[1]??0)+(extra.wz??0))
      },
      dispose:()=>tracker.dispose()
    }
  }
})
