import {defineBlock} from '../../core/blocks.js'
import {
  BILLBOARD_VERT_PREFIX,PALETTE_COLOR_FRAG,blockMeta,createTracker,makeBlockMaterial,
  paletteUniforms,timeState
} from '../shared.js'

defineBlock({
  ...blockMeta('blk-water-splash'),
  build(ctx,params){
    const tracker=createTracker(ctx)
    const T=ctx.T
    const segX=Math.max(16,Math.round(44*ctx.lodFactor))
    const segY=Math.max(4,Math.round(10*ctx.lodFactor))
    const crownGeo=new T.CylinderGeometry(1,0.55,1,segX,segY,true).translate(0,0.5,0)
    const uniforms={
      ...paletteUniforms(ctx),
      uRadius:{value:params.radius},
      uHeight:{value:params.height},
      uLobes:{value:params.crownLobes}
    }
    uniforms.uIntensity.value=params.intensity

    const crownMat=makeBlockMaterial(ctx,{
      uniforms,
      vertex:`
        uniform float uPhase, uRadius, uHeight, uLobes;
        varying vec2 vUv;
        varying vec3 vNorm, vView;
        void main(){
          vUv = uv;
          float a = uv.x * 6.2831853;
          float rise = sin(sat(uPhase) * 3.14159265);
          float lobe = 0.72 + 0.38 * pow(abs(cos(a * uLobes * 0.5)), 2.0);
          float rad = uRadius * (0.35 + 0.75 * smoothstep(0.0, 0.75, uPhase)) * mix(0.6, 1.15, uv.y);
          vec3 p = vec3(position.x * rad, position.y * uHeight * rise * lobe, position.z * rad);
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
          float fres = 1.0 - abs(dot(normalize(vNorm), normalize(vView)));
          float n = fbm(vec2(vUv.x * 8.0, vUv.y * 4.0 - uTime * 3.0) + uSeed);
          float foam = smoothstep(0.45, 0.92, vUv.y * 0.7 + n * 0.5);
          vec3 col = rampPalette(sat(fres * 0.5 + foam * 0.6), uShadow, uMid, uHigh);
          float alpha = sat((0.3 + 0.55 * fres + 0.5 * foam) * (1.0 - smoothstep(0.75, 1.0, uPhase)) * uEnv);
          gl_FragColor = vec4(col * uIntensity, alpha);
        }
      `
    })
    tracker.mesh('splash-crown',crownGeo,crownMat,4)

    // Surface ripple foam
    const foamGeo=new T.PlaneGeometry(2,2).rotateX(-Math.PI*0.5)
    const foamMat=makeBlockMaterial(ctx,{
      uniforms,
      vertex:`
        uniform float uPhase, uRadius;
        varying vec2 vUv;
        void main(){
          vUv = uv;
          float r = uRadius * (0.5 + 1.1 * smoothstep(0.0, 0.85, uPhase));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x * r, 0.04, position.z * r, 1.0);
        }
      `,
      fragment:`
        uniform vec3 uShadow, uMid, uHigh;
        uniform float uTime, uPhase, uEnv, uIntensity, uLook, uSeed;
        varying vec2 vUv;
        ${PALETTE_COLOR_FRAG}
        void main(){
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if(r > 1.0) discard;
          float ring = exp(-pow((r - 0.72) * 8.0, 2.0)) + exp(-pow((r - 0.44) * 10.0, 2.0)) * 0.6;
          float n = fbm(p * 4.5 - uTime * 2.0 + uSeed);
          vec3 col = rampPalette(sat(ring + n * 0.3), uShadow, uMid, uHigh);
          gl_FragColor = vec4(col * uIntensity, sat((ring + n * 0.25 * (1.0 - r)) * uEnv));
        }
      `
    })
    tracker.mesh('splash-foam',foamGeo,foamMat,3)

    // Ballistic spray droplets
    const dropCount=Math.max(8,Math.round(params.dropletCount*ctx.lodFactor))
    const seeds=ctx.geo.seededArray(dropCount,4,ctx.jumpRng(181))
    const dropGeo=ctx.geo.instancedPlane({count:dropCount,attributes:{aSeed:[seeds,4]}})
    const dropMat=makeBlockMaterial(ctx,{
      uniforms,
      vertex:`
        uniform float uPhase, uRadius, uHeight;
        attribute vec4 aSeed;
        varying vec2 vUv;
        varying float vFade;
        ${BILLBOARD_VERT_PREFIX}
        void main(){
          vUv = uv;
          float a = aSeed.x * 6.2831853;
          float t = sat(uPhase * (0.9 + 0.4 * aSeed.y));
          float vRad = uRadius * (0.6 + 0.9 * aSeed.z);
          float vUp = uHeight * (1.4 + 0.9 * aSeed.w);
          vec3 p = vec3(cos(a) * vRad * t, max(0.03, vUp * t - 4.9 * t * t * 0.65), sin(a) * vRad * t);
          vec3 vel = vec3(cos(a) * vRad, vUp - 9.8 * t * 0.65, sin(a) * vRad);
          vFade = (1.0 - smoothstep(0.65, 1.0, t)) * smoothstep(0.0, 0.06, t);
          float sz = 0.05 + 0.06 * aSeed.z;
          gl_Position = projectionMatrix * streakMV(p, vel, position.xy, sz * 0.65, sz * 1.9);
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
          vec3 col = rampPalette(0.45 + 0.55 * vFade, uShadow, uMid, uHigh);
          gl_FragColor = vec4(col * uIntensity, sat(m * vFade * uEnv));
        }
      `
    })
    tracker.mesh('splash-spray',dropGeo,dropMat,6)

    return {
      update(t){
        const st=timeState(t,ctx,params,'once')
        uniforms.uTime.value=st.t;uniforms.uPhase.value=st.p;uniforms.uEnv.value=st.env
      },
      dispose:()=>tracker.dispose()
    }
  }
})
