// Ring and trail coordinate/index helpers.
export function ringPoints(count,radius,y=0,zRadius=radius){
  const pts=[]
  for(let i=0;i<=count;i++){
    const a=2*Math.PI*i/count
    pts.push([Math.cos(a)*radius,y,Math.sin(a)*zRadius])
  }
  return pts
}

export function ringStripIndices(segments,offset=0){
  const indices=[]
  for(let i=0;i<segments;i++){
    const next=(i+1)%segments
    const a=offset+i*2,b=offset+next*2
    indices.push(a,a+1,b,b,a+1,b+1)
  }
  return indices
}

export function trailWeights(steps){
  const out=[]
  for(let i=0;i<=steps;i++)out.push(i/steps)
  return out
}
