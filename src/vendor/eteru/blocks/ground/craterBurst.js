import {defineBlock} from '../../core/blocks.js'
import {
  PALETTE_COLOR_FRAG,blockMeta,createShardBase,createTracker,makeBlockMaterial,
  paletteUniforms,smoothstep,timeState
} from '../shared.js'

defineBlock({
  ...blockMeta('blk-crater-burst'),
  build(ctx,params){
    const tracker=createTracker(ctx)
    const T=ctx.T
    const uniforms={
      ...paletteUniforms(ctx),
      uRadius:{value:params.radius},
      uBlastH:{value:params.blastHeight}
    }
    uniforms.uIntensity.value=params.intensity

    // Floor crater rim decal
    const rimGeo=new T.PlaneGeometry(2,2).rotateX(-Math.PI*0.5)
    const rimMat=makeBlockMaterial(ctx,{
      uniforms,
      vertex:`
        uniform float uPhase, uRadius;
        varying vec2 vUv;
        void main(){
          vUv = uv;
          float r = uRadius * (0.45 + 0.65 * smoothstep(0.0, 0.22, uPhase));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x * r, 0.04, position.z * r, 1.0);
        }
      `,
      fragment:`
        uniform vec3 uShadow, uMid, uHigh;
        uniform float uPhase, uEnv, uIntensity, uLook, uSeed;
        varying vec2 vUv;
        ${PALETTE_COLOR_FRAG}
        void main(){
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if(r > 1.0) discard;
          float n = fbm(p * 5.0 + uSeed);
          float rim = exp(-pow((r - 0.72) * 8.0, 2.0));
          float core = exp(-r * r * 5.0) * (1.0 - smoothstep(0.25, 0.85, uPhase));
          vec3 col = rampPalette(sat(core + rim * 0.65 + n * 0.15), uShadow, uMid, uHigh);
          gl_FragColor = vec4(col * uIntensity, sat((rim * 0.8 + core) * uEnv));
        }
      `
    })
    tracker.mesh('crater-rim',rimGeo,rimMat,3)

    // Erupting plasma column
    const segs=Math.max(12,Math.round(28*ctx.lodFactor))
    const colGeo=new T.CylinderGeometry(0.95,0.42,1,segs,8,true).translate(0,0.5,0)
    const colMat=makeBlockMaterial(ctx,{
      uniforms,
      vertex:`
        uniform float uPhase, uRadius, uBlastH;
        varying vec2 vUv;
        varying vec3 vNorm, vView;
        void main(){
          vUv = uv;
          float pop = smoothstep(0.0, 0.18, uPhase) * (1.0 - smoothstep(0.55, 0.96, uPhase));
          float rad = uRadius * 0.58 * (0.65 + 0.55 * pop);
          float h = uBlastH * smoothstep(0.0, 0.25, uPhase) * (1.0 - 0.35 * smoothstep(0.6, 1.0, uPhase));
          vec3 p = vec3(position.x * rad, position.y * h, position.z * rad);
          vNorm = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragment:`
        uniform vec3 uShadow, uMid, uHigh;
        uniform float uTime, uPhase, uEnv, uIntensity, uLook, uSeed;
        varying vec2 vUv;
        varying vec3 vNorm, vView;
        ${PALETTE_COLOR_FRAG}
        void main(){
          float n = fbm(vec2(vUv.x * 6.0, vUv.y * 5.0 - uTime * 5.0) + uSeed);
          float vFade = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.6, 1.0, vUv.y));
          float heat = sat((1.0 - vUv.y * 0.65) + n * 0.25);
          vec3 col = rampPalette(heat, uShadow, uMid, uHigh);
          float alpha = vFade * smoothstep(0.2, 0.85, n + 0.3) * (1.0 - smoothstep(0.5, 0.95, uPhase)) * uEnv;
          gl_FragColor = vec4(col * uIntensity, sat(alpha));
        }
      `
    })
    tracker.mesh('crater-blast-column',colGeo,colMat,5)

    // Ejected crater rock slabs
    const rockCount=Math.max(4,Math.round(params.rockCount*ctx.lodFactor))
    const baseRock=createShardBase(ctx,1.2,211)
    const seeds=ctx.geo.seededArray(rockCount,4,ctx.jumpRng(213))
    const rockGeo=ctx.geo.instancedFromOwned(baseRock,rockCount,{aSeed:[seeds,4]})
    const rockMat=makeBlockMaterial(ctx,{
      uniforms,
      blending:T.NormalBlending,
      depthWrite:true,
      vertex:`
        uniform float uTime, uPhase, uRadius, uBlastH;
        attribute vec4 aSeed;
        varying vec3 vNorm;
        varying float vHeat;
        void main(){
          float a = aSeed.x * 6.2831853;
          float t = uTime;
          float vRad = uRadius * (0.7 + 1.2 * aSeed.y);
          float vUp = uBlastH * (1.2 + 1.1 * aSeed.z);
          float spin = t * (3.0 + 5.0 * aSeed.w);
          float c = cos(spin), s = sin(spin);
          float sz = (0.12 + 0.16 * aSeed.w) * (1.0 - smoothstep(0.75, 1.0, uPhase));
          vec3 lp = position * sz;
          lp = vec3(lp.x * c - lp.y * s, lp.x * s + lp.y * c, lp.z);
          vec3 center = vec3(cos(a) * vRad * t, max(0.08, vUp * t - 4.9 * t * t), sin(a) * vRad * t);
          vNorm = normalize(normalMatrix * normal);
          vHeat = 1.0 - smoothstep(0.15, 0.75, uPhase);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(center + lp, 1.0);
        }
      `,
      fragment:`
        uniform vec3 uShadow, uMid, uHigh;
        uniform float uEnv, uLook;
        varying vec3 vNorm;
        varying float vHeat;
        ${PALETTE_COLOR_FRAG}
        void main(){
          float ndl = sat(dot(normalize(vNorm), normalize(vec3(-0.4, 0.85, 0.4))) * 0.6 + 0.4);
          vec3 rock = mix(uShadow * 0.45, uMid * 0.65, ndl) + uHigh * vHeat * 0.45;
          gl_FragColor = vec4(rock, sat(uEnv));
        }
      `
    })
    tracker.mesh('crater-rocks',rockGeo,rockMat,4)

    const lightHex='#'+new T.Color(ctx.palette[2]).getHexString()

    return {
      update(t){
        const st=timeState(t,ctx,params,'once')
        uniforms.uTime.value=st.t;uniforms.uPhase.value=st.p;uniforms.uEnv.value=st.env
        const flash=smoothstep(0.02,0.12,st.p)*(1-smoothstep(0.2,0.8,st.p))
        if(flash>0.01){
          ctx.emitLight({color:lightHex,position:[0,1.1,0],intensity:6.5*flash,distance:10})
        }
      },
      dispose:()=>tracker.dispose()
    }
  }
})
