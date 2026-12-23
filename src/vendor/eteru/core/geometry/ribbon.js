// Ribbon / triangle-strip index builders matching existing pack winding.
export function pushStripQuad(indices,base){
  indices.push(base,base+1,base+2,base+2,base+1,base+3)
}

export function stripIndices(steps,offset=0){
  const indices=[]
  for(let i=0;i<steps;i++)pushStripQuad(indices,offset+i*2)
  return indices
}

export function pushGridQuad(indices,topLeft,bottomLeft,topRight,bottomRight){
  indices.push(topLeft,bottomLeft,topRight,topRight,bottomLeft,bottomRight)
}
