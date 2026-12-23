import {defineBlock} from '../../core/blocks.js'
import {
  BILLBOARD_VERT_PREFIX,PALETTE_COLOR_FRAG,blockMeta,createTracker,makeBlockMaterial,
  paletteUniforms,smoothstep,timeState
} from '../shared.js'

defineBlock({
  ...blockMeta('blk-impact-flash'),
  build(ctx,params){
    const tracker=createTracker(ctx)
    const uniforms={
      ...paletteUniforms(ctx),
      uRays:{value:params.rays},
      uFlash:{value:params.flashPower},
      uSize:{value:params.size}
    }
    uniforms.uIntensity.value=params.flashPower

    const flareGeo=new ctx.T.PlaneGeometry(2,2)
    const flareMat=makeBlockMaterial(ctx,{
      uniforms,
      vertex:`
        uniform float uPhase, uSize;
        varying vec2 vUv;
        ${BILLBOARD_VERT_PREFIX}
        void main(){
          vUv = uv;
          float pop = smoothstep(0.0, 0.08, uPhase) * (1.0 - smoothstep(0.18, 0.85, uPhase));
          float s = uSize * (0.65 + 1.45 * pop);
          gl_Position = projectionMatrix * billboardMV(vec3(0.0, 1.2, 0.0), position.xy * s);
        }
      `,
      fragment:`
        uniform vec3 uShadow, uMid, uHigh;
        uniform float uPhase, uRays, uFlash, uLook;
        varying vec2 vUv;
        ${PALETTE_COLOR_FRAG}
        void main(){
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          float a = atan(p.y, p.x);
          float cross = exp(-abs(p.x) * 18.0) * exp(-abs(p.y) * 2.6) + exp(-abs(p.y) * 18.0) * exp(-abs(p.x) * 2.6);
          float star = pow(abs(cos(a * uRays * 0.5)), 12.0) * exp(-r * 3.8);
          float core = exp(-r * r * 14.0);
          float ring = exp(-pow((r - (0.25 + 0.55 * uPhase)) * 10.0, 2.0)) * 0.7;
          float fade = smoothstep(0.0, 0.06, uPhase) * (1.0 - smoothstep(0.22, 0.92, uPhase));
          float val = (core * 1.3 + cross * 0.95 + star * 0.9 + ring) * fade;
          vec3 col = rampPalette(sat(core + star * 0.5), uShadow, uMid, uHigh);
          gl_FragColor = vec4(col * uFlash, sat(val));
        }
      `
    })
    tracker.mesh('impact-flare',flareGeo,flareMat,6)

    const shellSegs=Math.max(10,Math.round(24*ctx.lodFactor))
    const shellGeo=new ctx.T.SphereGeometry(1,shellSegs,Math.max(8,Math.round(shellSegs*0.7)))
    const shellMat=makeBlockMaterial(ctx,{
      uniforms,
      vertex:`
        uniform float uPhase, uSize;
        varying vec3 vNorm, vView;
        void main(){
          vNorm = normalize(normalMatrix * normal);
          float rad = uSize * (0.25 + 1.45 * (1.0 - pow(1.0 - sat(uPhase), 3.0)));
          vec3 wp = position * rad + vec3(0.0, 1.2, 0.0);
          vec4 mv = modelViewMatrix * vec4(wp, 1.0);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragment:`
        uniform vec3 uShadow, uMid, uHigh;
        uniform float uPhase, uFlash, uLook;
        varying vec3 vNorm, vView;
        ${PALETTE_COLOR_FRAG}
        void main(){
          float fres = pow(1.0 - abs(dot(normalize(vNorm), normalize(vView))), 2.6);
          float fade = (1.0 - smoothstep(0.08, 0.7, uPhase)) * smoothstep(0.0, 0.04, uPhase);
          vec3 col = rampPalette(fres, uShadow, uMid, uHigh);
          gl_FragColor = vec4(col * uFlash, sat(fres * fade * 0.85));
        }
      `
    })
    tracker.mesh('impact-shell',shellGeo,shellMat,5)

    const spCount=Math.max(4,Math.round(params.sparkCount*ctx.lodFactor))
    const seeds=ctx.geo.seededArray(spCount,4,ctx.jumpRng(55))
    const spGeo=ctx.geo.instancedPlane({count:spCount,attributes:{aSeed:[seeds,4]}})
    const spMat=makeBlockMaterial(ctx,{
      uniforms,
      vertex:`
        uniform float uPhase, uSize;
        attribute vec4 aSeed;
        varying vec2 vUv;
        varying float vHeat;
        ${BILLBOARD_VERT_PREFIX}
        void main(){
          vUv = uv;
          float theta = aSeed.x * 6.2831853;
          float phi = acos(2.0 * aSeed.y - 1.0);
          vec3 dir = vec3(sin(phi) * cos(theta), cos(phi), sin(phi) * sin(theta));
          float speed = (1.6 + 2.6 * aSeed.z) * uSize;
          float t = sat(uPhase);
          vec3 p = vec3(0.0, 1.2, 0.0) + dir * speed * (1.0 - pow(1.0 - t, 2.2));
          vHeat = (1.0 - smoothstep(0.25, 0.95, t)) * smoothstep(0.0, 0.05, t);
          float sz = (0.04 + 0.05 * aSeed.w) * uSize;
          gl_Position = projectionMatrix * streakMV(p, dir, position.xy, sz * 0.6, sz * 4.5);
        }
      `,
      fragment:`
        uniform vec3 uShadow, uMid, uHigh;
        uniform float uFlash, uLook;
        varying vec2 vUv;
        varying float vHeat;
        ${PALETTE_COLOR_FRAG}
        void main(){
          vec2 d = (vUv - 0.5) * 2.0;
          float m = exp(-dot(d, d) * 3.8);
          vec3 col = rampPalette(vHeat, uShadow, uMid, uHigh);
          gl_FragColor = vec4(col * uFlash, sat(m * vHeat));
        }
      `
    })
    tracker.mesh('impact-sparks',spGeo,spMat,7)

    const lightHex='#'+new ctx.T.Color(ctx.palette[2]).getHexString()

    return {
      update(t){
        const st=timeState(t,ctx,params,'once')
        uniforms.uTime.value=st.t;uniforms.uPhase.value=st.p;uniforms.uEnv.value=st.env
        const pulse=smoothstep(0,0.06,st.p)*(1-smoothstep(0.12,0.75,st.p))
        if(params.lightIntensity>0&&pulse>0.005){
          ctx.emitLight({
            color:lightHex,
            position:[0,1.2,0],
            intensity:params.lightIntensity*pulse,
            distance:8*params.size
          })
        }
      },
      dispose:()=>tracker.dispose()
    }
  }
})
