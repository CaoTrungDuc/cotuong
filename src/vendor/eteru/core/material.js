import * as T from 'three'
import {resolveChunks} from './glsl/index.js'
import {wrapPlayEnvelope} from './glsl/envelope.js'
import {lookIndex} from './glsl/style.js'

// One catalog sweep produces about 1,160 distinct programs. Leave room for
// user variations without retaining every shader ever previewed.
export const shaderCacheLimit=1536
const shaderCache=new Map()
let cacheHits=0,cacheMisses=0,nextShaderKey=1

function injectBeforeMainEnd(fragment){
  if(fragment.includes('#include <colorspace_fragment>'))return fragment
  const idx=fragment.lastIndexOf('}')
  if(idx<0)return fragment+'\n#include <colorspace_fragment>\n'
  return fragment.slice(0,idx)+'\n#include <colorspace_fragment>\n'+fragment.slice(idx)
}

function prependChunks(source,chunks){
  const code=resolveChunks(chunks)
  return code?code+'\n'+source:source
}

export function compileShaderPair({vertex,fragment,vertexChunks,fragmentChunks,chunks,colorspace=true,envelope=false}){
  const vAll=[...(chunks||[]),...(vertexChunks||[])]
  const fAll=[...(chunks||[]),...(fragmentChunks||[])]
  // Lengths delimit arbitrary GLSL sources without escaping both strings.
  const cacheKey=JSON.stringify([vertex?.length,fragment?.length,vAll,fAll,colorspace!==false,!!envelope])+vertex+fragment
  const cached=shaderCache.get(cacheKey)
  if(cached){
    cacheHits++
    shaderCache.delete(cacheKey)
    shaderCache.set(cacheKey,cached)
    return cached
  }
  cacheMisses++
  let vs=prependChunks(vertex,vAll)
  let fs=prependChunks(fragment,fAll)
  if(colorspace!==false)fs=injectBeforeMainEnd(fs)
  if(envelope)fs=wrapPlayEnvelope(fs)
  const entry={vertexShader:vs,fragmentShader:fs,key:nextShaderKey++}
  if(shaderCache.size===shaderCacheLimit)shaderCache.delete(shaderCache.keys().next().value)
  shaderCache.set(cacheKey,entry)
  return entry
}

export function applyPlayEnvelope(material,powerUniform){
  if(!material?.isShaderMaterial||material.uniforms.uPlayEnvelope)return material
  material.uniforms={...material.uniforms,uPlayEnvelope:powerUniform}
  material.fragmentShader=wrapPlayEnvelope(material.fragmentShader)
  material.needsUpdate=true
  return material
}

// Per-draw dimensions belong to the shader program, separate from the
// public set of animated controls. Declare their names in the GLSL source.
// Install before the first compile. A fresh dictionary keeps later hooks
// from adding entries to the material or another pass using the same cells.
export function bindDrawUniforms(material,uniforms){
  const compile=material.onBeforeCompile
  const key=material.customProgramCacheKey()
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    shader.uniforms={...shader.uniforms,...uniforms}
  }
  material.customProgramCacheKey=()=>key
  return material
}

export function fxMaterial(opts={}){
  const {
    vertex=opts.vertexShader,
    fragment=opts.fragmentShader,
    uniforms={},
    chunks,
    vertexChunks,
    fragmentChunks,
    look,
    envelope=false,
    colorspace=true,
    blend,
    depth,
    vertexShader: _vs,
    fragmentShader: _fs,
    ...rest
  }=opts
  const compiled=compileShaderPair({vertex,fragment,vertexChunks,fragmentChunks,chunks,colorspace,envelope:Boolean(envelope)})
  // Isolate names; renderers intentionally animate the shared value cells.
  const finalUniforms=uniforms===null?undefined:{...uniforms}
  if(finalUniforms){
    if(look!==undefined&&!('uLook' in finalUniforms)){
      finalUniforms.uLook=typeof look==='object'&&look!==null&&'value' in look?look:{value:lookIndex(look)}
    }
    if(envelope&&!('uPlayEnvelope' in finalUniforms)){
      finalUniforms.uPlayEnvelope=typeof envelope==='object'&&'value' in envelope?envelope:{value:1}
    }
  }
  const params={
    ...rest,
    vertexShader:compiled.vertexShader,
    fragmentShader:compiled.fragmentShader
  }
  if(finalUniforms!==undefined)params.uniforms=finalUniforms
  if(blend!==undefined&&params.blending===undefined)params.blending=blend
  if(depth!==undefined&&params.depthWrite===undefined)params.depthWrite=depth
  const mat=new T.ShaderMaterial(params)
  mat.userData.fxShaderKey=compiled.key
  return mat
}

export function shaderCacheStats(){
  return {entries:shaderCache.size,hits:cacheHits,misses:cacheMisses}
}

export function clearShaderCache(){
  shaderCache.clear()
  cacheHits=0
  cacheMisses=0
}
