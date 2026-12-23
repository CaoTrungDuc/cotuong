import {defineBlock} from '../../core/blocks.js'
import {
  BILLBOARD_VERT_PREFIX,DEG,PALETTE_COLOR_FRAG,blockMeta,clamp,
  createDynamicRibbon,createRibbonSpace,createTracker,makeBlockMaterial,paletteUniforms,resolvePoint,smoothstep,timeState,writeRibbonPoints
} from '../shared.js'

function fallbackArcPoint(p,radius,width,tiltRad,outA,outB){
  const ang=(p-0.5)*Math.PI*1.35
  const cosT=Math.cos(tiltRad),sinT=Math.sin(tiltRad)
  const rInner=Math.max(0.2,radius-width*1.35),rOuter=radius
  const cx=Math.sin(ang),cz=Math.cos(ang)-0.25
  const cy=Math.sin(ang*0.85)*sinT*0.95
  const yTilt=cz*sinT*0.48
  outA[0]=cx*rInner;outA[1]=1.25+cy-yTilt*0.35;outA[2]=cz*rInner*cosT
  outB[0]=cx*rOuter;outB[1]=1.25+cy+yTilt*0.35;outB[2]=cz*rOuter*cosT
}

defineBlock({
  ...blockMeta('blk-ribbon-slash'),
  build(ctx,params){
    const tracker=createTracker(ctx)
    const steps=Math.max(10,Math.round(48*ctx.lodFactor))
    const ribbon=createDynamicRibbon(ctx,steps)
    const space=createRibbonSpace(ctx)
    const uniforms={
      ...paletteUniforms(ctx),
      uWidth:{value:params.width},
      uArc:{value:params.arcAngle*DEG}
    }
    uniforms.uIntensity.value=params.intensity
    const mat=makeBlockMaterial(ctx,{
      uniforms,
      vertex:`
        attribute float aEdge;
        varying vec2 vUv;
        varying float vEdge;
        void main(){
          vUv = uv;
          vEdge = aEdge;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragment:`
        uniform vec3 uShadow, uMid, uHigh;
        uniform float uTime, uPhase, uEnv, uIntensity, uLook, uSeed;
        varying vec2 vUv;
        varying float vEdge;
        ${PALETTE_COLOR_FRAG}
        void main(){
          float u = vUv.x;
          float v = vEdge;
          float headFade = smoothstep(0.0, 0.72, u);
          float tipFade = 1.0 - smoothstep(0.92, 1.0, u);
          float n = fbm(vec2(u * 6.0 - uTime * 3.2, v * 4.5 + uSeed));
          float bladeCore = smoothstep(0.28, 0.96, v);
          float razor = pow(sat(v), 5.0) * smoothstep(0.35, 0.98, u);
          float wisp = smoothstep(0.18, 0.85, n + v * 0.55 - (1.0 - u) * 0.45);
          float alpha = sat((bladeCore * 0.75 + wisp * 0.65) * headFade * tipFade) * uEnv;
          vec3 col = rampPalette(u * 0.45 + v * 0.55 + n * 0.15, uShadow, uMid, uHigh);
          col = mix(col, uHigh * 1.45 + vec3(0.25), razor * 0.85);
          gl_FragColor = vec4(col * uIntensity, sat(alpha));
        }
      `
    })
    tracker.mesh('ribbon-slash',ribbon.geometry,mat,4)

    const sparkCount=Math.max(0,Math.round(params.sparkCount*ctx.lodFactor))
    let sparkPosAttr=null
    if(sparkCount>0){
      const rng=ctx.jumpRng(11)
      const seeds=ctx.geo.seededArray(sparkCount,4,rng)
      sparkPosAttr=ctx.geo.dynamicAttribute(sparkCount,4)
      const sparkGeo=ctx.geo.instancedPlane({count:sparkCount,attributes:{aSeed:[seeds,4],aPos:sparkPosAttr}})
      const sparkMat=makeBlockMaterial(ctx,{
        uniforms,
        vertex:`
          uniform float uTime, uPhase;
          attribute vec4 aSeed, aPos;
          varying vec2 vUv;
          varying float vHeat;
          ${BILLBOARD_VERT_PREFIX}
          void main(){
            vUv = uv;
            vHeat = aPos.w;
            float sz = (0.04 + 0.08 * aSeed.z) * vHeat;
            vec3 vel = vec3(aSeed.x - 0.5, 0.4 + aSeed.y * 0.6, aSeed.w - 0.5);
            gl_Position = projectionMatrix * streakMV(aPos.xyz, vel, position.xy, sz * 0.6, sz * 3.2);
          }
        `,
        fragment:`
          uniform vec3 uShadow, uMid, uHigh;
          uniform float uEnv, uIntensity, uLook;
          varying vec2 vUv;
          varying float vHeat;
          ${PALETTE_COLOR_FRAG}
          void main(){
            vec2 d = (vUv - 0.5) * 2.0;
            float m = exp(-dot(d, d) * 3.8);
            vec3 col = rampPalette(vHeat, uShadow, uMid, uHigh);
            gl_FragColor = vec4(col * uIntensity * 1.4, sat(m * vHeat * uEnv));
          }
        `
      })
      tracker.mesh('ribbon-sparks',sparkGeo,sparkMat,5)
    }

    const fromPts=Array.from({length:steps+1},()=>[0,0,0])
    const toPts=Array.from({length:steps+1},()=>[0,0,0])
    const tiltRad=params.tilt*DEG
    const rngSp=ctx.jumpRng(23)
    const sparkSeeds=Array.from({length:sparkCount},()=>{
      const distance=rngSp(),mix=rngSp(),side=rngSp()
      const idx=Math.min(steps,Math.floor(distance*steps))
      const drift=(1-idx/steps)*0.45
      return {a:fromPts[idx],b:toPts[idx],mix:0.55+0.45*mix,
        x:(side-0.5)*drift,y:drift*(0.2+mix*0.5),z:(distance-0.5)*drift,
        heat:smoothstep(0.04,0.3,idx/steps)}
    })
    let lastPhase

    return {
      update(t,extra={}){
        const st=timeState(t,ctx,params,'once')
        uniforms.uTime.value=st.t;uniforms.uPhase.value=st.p;uniforms.uEnv.value=st.env
        // The procedural arc depends only on phase. Socket histories can
        // change at fixed time, e.g. while dragging an actor in the editor.
        if(!params.from&&!params.to&&st.p===lastPhase)return
        lastPhase=st.p
        const tRef=extra.tScene??st.t
        const span=Math.max(0.02,params.trailSpan)
        const dur=st.dur
        const arcSpan=params.arcAngle/180
        if(params.from&&params.to)space.refresh()
        for(let i=0;i<=steps;i++){
          const frac=i/steps
          const ts=Math.max(0,tRef-(1-frac)*span)
          const fPt=resolvePoint(ctx,params.from,ts,null)
          const tPt=resolvePoint(ctx,params.to,ts,null)
          if(fPt&&tPt){
            space.write(fromPts[i],fPt)
            space.write(toPts[i],tPt)
          }else{
            const pSample=clamp(st.p-((1-frac)*span)/dur,0,1)
            const sweepU=smoothstep(0.08,0.88,pSample)*arcSpan+(0.5-arcSpan*0.5)
            fallbackArcPoint(sweepU,params.radius,params.width,tiltRad,fromPts[i],toPts[i])
          }
        }
        writeRibbonPoints(ribbon,fromPts,toPts)
        if(sparkPosAttr){
          const arr=sparkPosAttr.array
          const rise=smoothstep(0.05,0.25,st.p),fall=1-smoothstep(0.85,1,st.p)
          for(let i=0;i<sparkCount;i++){
            const s=sparkSeeds[i]
            const {a,b,mix}=s
            arr[i*4]=a[0]+(b[0]-a[0])*mix+s.x
            arr[i*4+1]=a[1]+(b[1]-a[1])*mix+s.y
            arr[i*4+2]=a[2]+(b[2]-a[2])*mix+s.z
            arr[i*4+3]=s.heat*rise*fall
          }
          sparkPosAttr.needsUpdate=true
        }
      },
      dispose:()=>tracker.dispose()
    }
  }
})
