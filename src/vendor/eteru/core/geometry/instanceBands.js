import {InstancedBufferAttribute} from 'three'

// Partition the original instance rows. Keep all attributes in lockstep,
// including the original serial, so both bands follow the authored motion.
export function instanceBands(mesh,attribute,low,high){
  const source=mesh.geometry,n=source.instanceCount
  if(n<2)return
  if(!mesh.parent)throw Error('Attach the mesh before splitting its instance bands')
  const rank=source.getAttribute(attribute)
  const indices=Array.from({length:n},(_,i)=>i)
  indices.sort((a,b)=>rank.getX(a)-rank.getX(b))
  const split=Math.floor(n/2),lower=new Uint8Array(n)
  for(let i=0;i<split;i++)lower[indices[i]]=1
  // Restore draw order once for all attributes, with ties in source order.
  let lo=0,hi=split
  for(let i=0;i<n;i++)indices[lower[i]?lo++:hi++]=i
  const upper=mesh.clone(false)
  upper.geometry=source.clone()
  upper.material=mesh.material.clone()
  upper.material.uniforms={...mesh.material.uniforms}
  mesh.name=low
  upper.name=high
  const attributes=Object.entries(source.attributes)
  function copyBand(geometry,start,end){
    geometry.instanceCount=end-start
    for(const [name,attr] of attributes){
      if(!attr.isInstancedBufferAttribute)continue
      const stride=attr.itemSize
      const data=new attr.array.constructor((end-start)*stride)
      let offset=0
      for(let j=start;j<end;j++){
        const from=indices[j]*stride
        for(let k=0;k<stride;k++)data[offset++]=attr.array[from+k]
      }
      geometry.setAttribute(name,new InstancedBufferAttribute(data,stride,attr.normalized))
    }
  }
  copyBand(source,0,split)
  copyBand(upper.geometry,split,n)
  mesh.parent.add(upper)
}
