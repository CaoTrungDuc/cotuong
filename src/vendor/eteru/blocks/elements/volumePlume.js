import {defineBlock} from '../../core/blocks.js'
import {buildPlume} from '../volumePlume.js'
import {blockMeta} from '../shared.js'

defineBlock({...blockMeta('blk-volume-plume'),build:buildPlume})
