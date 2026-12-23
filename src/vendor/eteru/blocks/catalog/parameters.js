// Data-only schema helpers. Runtime builders must stay out of the catalog graph.
export const stdBudgets=(draws0=3,verts0=4000,inst0=64)=>Object.freeze({
  lod0:{draws:draws0,verts:verts0,instances:inst0},
  lod1:{draws:draws0,verts:Math.round(verts0*0.65),instances:Math.round(inst0*0.7)},
  lod2:{draws:Math.max(1,draws0-1),verts:Math.round(verts0*0.35),instances:Math.round(inst0*0.4)},
  lod3:{draws:1,verts:Math.round(verts0*0.18),instances:Math.round(inst0*0.2)}
})

export const num=(def,min,max,label,description)=>({type:'number',default:def,minimum:min,maximum:max,label,description})
export const int=(def,min,max,label,description)=>({type:'integer',default:def,minimum:min,maximum:max,label,description})
export const bool=(def,label,description)=>({type:'boolean',default:def,label,description})
export const str=(def,label,description)=>({type:'string',default:def,label,description})
export const en=(def,values,label,description)=>({type:'string',default:def,enum:Object.freeze(values),label,description})
export const medium=(...values)=>en('none',['none',...values],'Volume','Volumetric material for this effect.')

export const contactPlane={
  yaw:num(0,-180,180,'Yaw','Horizontal angle of the shield normal in degrees.'),
  pitch:num(0,-90,90,'Pitch','Elevation of the shield normal in degrees.'),
  count:int(1,1,16,'Hits','Number of contacts in the volley.'),
  spread:num(0.55,0,3,'Spread','Maximum distance from the centre of the target plane in metres.'),
  impactAt:num(0.35,0.01,0.98,'First Contact','First contact on the local 0–1 timeline.'),
  lastImpactAt:num(0.58,0.01,0.99,'Last Contact','Final contact on the local 0–1 timeline.')
}

export function freezeBlock(b){
  const params={}
  for(const [k,v] of Object.entries(b.params))params[k]=Object.freeze({...v})
  return Object.freeze({
    ...b,
    params:Object.freeze(params),
    anchors:Object.freeze({...b.anchors}),
    events:Object.freeze(b.events.map(e=>Object.freeze({...e}))),
    actions:Object.freeze([...b.actions])
  })
}
