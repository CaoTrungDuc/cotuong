// Đã sửa so với bản gốc của Eteru-ThreeJS-VFX (Apache-2.0, SunneV): bỏ phần đăng ký
// với trình soạn hiệu ứng, chỉ giữ việc khai báo khối và tạo ngữ cảnh để dựng khối.
import * as T from 'three'
import * as glsl from './glsl/index.js'
import {fxMaterial,applyPlayEnvelope} from './material.js'
import {lcg,jumpGenerator} from './rng.js'
import * as geo from './geometry/index.js'

const blocks=new Map()
export function defineBlock(spec){blocks.set(spec.id,spec);return spec}
export const blockOf=id=>blocks.get(id)??null

export function defaultsForBlock(id){
  const out={}
  for(const [k,s] of Object.entries(blocks.get(id)?.params??{}))if(s&&'default' in s)out[k]=s.default
  return out
}

function stillFields(_pos,out={}){
  out.wind??=[0,0]
  out.gravity??=[0,-9.81,0]
  out.vortex=null
  return out
}

export function fieldProbe(ctx,y){
  const position=[0,y,0],sample={}
  return ()=>ctx.fields(position,sample)
}

export function createBlockContext({group,palette,seed=1,lod=1,style='toon',duration=2.5}){
  return {
    T,group,glsl,geo,palette,lod,style,duration,seed,
    material:fxMaterial,
    applyPlayEnvelope,
    rng:lcg(seed),
    jumpRng:n=>jumpGenerator(seed,n),
    lodFactor:[1,0.7,0.42,0.2][lod],
    isFilm:false,
    colors:palette,
    size:1,
    scale:1,
    anchors:{get:()=>null,sample:()=>null,set:()=>{}},
    fields:stillFields,
    emitLight:()=>{},
    emitPost:()=>{},
    debug:()=>{}
  }
}
