// Deterministic 32-bit LCG (Numerical Recipes constants) shared across all
// renderers and tools. Every stream derived from the same seed is identical.
export function lcg(seed){
  let s=seed>>>0
  return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)
}
export const generator=lcg

// Keep the generator call order and float32 rounding of the buffer upload.
export function randomFloats(length,next){
  const data=new Float32Array(Math.max(0,length))
  for(let i=0;i<data.length;i++)data[i]=next()
  return data
}

// Hydro layers can rewind to an emission boundary to line up droplets and
// their wakes. The default lcg() deliberately has no public mutable state.
export function rewindableLcg(seed){
  const stream={key:seed>>>0,next:()=>((stream.key=lcgStep(stream.key)>>>0)/4294967296)}
  return stream
}

export function jumpGenerator(seed,squarings){
  let mult=1664525,offset=1013904223
  for(let i=0;i<squarings;i++){
    offset=Math.imul(mult+1,offset)
    mult=Math.imul(mult,mult)
  }
  return lcg((Math.imul(mult,seed>>>0)+offset)>>>0)
}

export function lcgBytes(seed){
  let s=seed>>>0
  return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)>>>24)
}

export function lcgUint32(seed){
  let s=seed>>>0
  return ()=>(s=(Math.imul(s,1664525)+1013904223)>>>0)
}

export function lcgStep(seed){
  return (Math.imul(seed,1664525)+1013904223)|0
}

// Mulberry32. The authored plants keep their original card for card layout
// only with the generator they were drawn with.
export function mulberry32(seed){
  let s=seed|0
  return ()=>{
    s=(s+1831565813)|0
    let t=Math.imul(s^s>>>15,1|s)
    t=t+Math.imul(t^t>>>7,61|t)^t
    return ((t^t>>>14)>>>0)/4294967296
  }
}
