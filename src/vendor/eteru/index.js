// Cửa vào duy nhất của phần lấy từ Eteru-ThreeJS-VFX. Xem README.md.
import './blocks/combat/impactFlash.js'
import './blocks/combat/ribbonSlash.js'
import './blocks/ground/craterBurst.js'
import './blocks/ground/groundCrack.js'
import './blocks/ground/groundWave.js'
import './blocks/ground/fractureDebris.js'
import './blocks/atmosphere/shockwaveRing.js'
import './blocks/atmosphere/auraHalo.js'
import './blocks/elements/sparkBurst.js'
import './blocks/elements/volumePlume.js'
import './blocks/elements/waterSplash.js'
import {blockOf,createBlockContext,defaultsForBlock} from './core/blocks.js'

export function buildBlock(id,group,palette,params={}){
  const spec=blockOf(id)
  const duration=spec.duration??2.5
  const instance=spec.build(createBlockContext({group,palette,duration,seed:7}),{...defaultsForBlock(id),...params})
  return {duration,update:t=>instance.update(t,{wx:0,wz:0,t,duration,lod:1})}
}
