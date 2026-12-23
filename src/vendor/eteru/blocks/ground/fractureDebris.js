import {defineBlock,fieldProbe} from '../../core/blocks.js'
import {
  PALETTE_COLOR_FRAG,blockMeta,createShardBase,createTracker,makeBlockMaterial,
  paletteUniforms,timeState
} from '../shared.js'

defineBlock({
  ...blockMeta('blk-fracture-debris'),
  build(ctx,params){
    const tracker=createTracker(ctx)
    const T=ctx.T
    const count=Math.max(4,Math.round(params.count*ctx.lodFactor))
    const baseShard=createShardBase(ctx,1.4,221)
    const seeds=ctx.geo.seededArray(count,4,ctx.jumpRng(223))
    const geo=ctx.geo.instancedFromOwned(baseShard,count,{aSeed:[seeds,4]})
    const uniforms={
      ...paletteUniforms(ctx),
      uRadius:{value:params.radius},
      uBlast:{value:params.blastSpeed},
      uLevitate:{value:params.levitate},
      uSize:{value:params.shardSize},
      uSpin:{value:params.spinRate},
      uGravity:{value:-9.81},
      uVortexPos:{value:new T.Vector3(0,1.5,0)},
      uVortexStrength:{value:0}
    }

    const mat=makeBlockMaterial(ctx,{
      uniforms,
      blending:T.NormalBlending,
      depthWrite:true,
      vertex:`
        uniform float uTime, uPhase, uRadius, uBlast, uLevitate, uSize, uSpin, uGravity, uVortexStrength;
        uniform vec3 uVortexPos;
        attribute vec4 aSeed;
        varying vec3 vNorm;
        varying float vRim;
        void main(){
          float a = aSeed.x * 6.2831853;
          float r0 = uRadius * (0.2 + 0.8 * aSeed.y);
          vec3 p0 = vec3(cos(a) * r0, 0.15 + 0.4 * aSeed.z, sin(a) * r0);
          vec3 dir = normalize(vec3(cos(a), 0.7 + 0.9 * aSeed.w, sin(a)));
          float t = uTime;
          // Ballistic path
          vec3 pBall = p0 + dir * (uBlast * (0.5 + 0.6 * aSeed.z)) * t + vec3(0.0, 0.5 * uGravity * t * t, 0.0);
          if(pBall.y < 0.08) pBall.y = 0.08;
          // Levitated / vortex orbital path
          float isLev = step(aSeed.w, uLevitate + clamp(uVortexStrength * 0.25, 0.0, 0.75));
          float orbitA = a + t * (1.2 + uVortexStrength * 0.8);
          float orbitR = mix(r0, max(0.35, r0 * 0.65), smoothstep(0.0, 0.6, uPhase));
          vec3 pOrbit = uVortexPos + vec3(cos(orbitA) * orbitR, (aSeed.z - 0.3) * 1.4 + sin(t * 2.2 + aSeed.x * 8.0) * 0.25, sin(orbitA) * orbitR);
          vec3 center = mix(pBall, pOrbit, isLev);
          float ang = t * uSpin * (0.5 + aSeed.y);
          float c = cos(ang), s = sin(ang);
          float sz = uSize * (0.65 + 0.7 * aSeed.z) * (1.0 - smoothstep(0.84, 1.0, uPhase));
          vec3 lp = position * sz;
          lp = vec3(lp.x * c - lp.z * s, lp.y, lp.x * s + lp.z * c);
          vNorm = normalize(normalMatrix * normal);
          vRim = isLev;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(center + lp, 1.0);
        }
      `,
      fragment:`
        uniform vec3 uShadow, uMid, uHigh;
        uniform float uEnv, uLook;
        varying vec3 vNorm;
        varying float vRim;
        ${PALETTE_COLOR_FRAG}
        void main(){
          float ndl = sat(dot(normalize(vNorm), normalize(vec3(-0.35, 0.85, 0.45))) * 0.65 + 0.35);
          vec3 col = mix(uShadow * 0.55, uMid, ndl) + uHigh * (0.15 + 0.35 * vRim);
          gl_FragColor = vec4(col, sat(uEnv));
        }
      `
    })
    tracker.mesh('fracture-debris',geo,mat,4)
    const sample=fieldProbe(ctx,0.8)

    return {
      update(t){
        const st=timeState(t,ctx,params,'once')
        uniforms.uTime.value=st.t;uniforms.uPhase.value=st.p;uniforms.uEnv.value=st.env
        const f=sample()
        uniforms.uGravity.value=f.gravity?.[1]??-9.81
        if(f.vortex){
          const vp=f.vortex.position??[0,1.5,0]
          uniforms.uVortexPos.value.set(vp[0],vp[1],vp[2])
          uniforms.uVortexStrength.value=f.vortex.strength??1
        }else{
          uniforms.uVortexStrength.value=0
        }
      },
      dispose:()=>tracker.dispose()
    }
  }
})
