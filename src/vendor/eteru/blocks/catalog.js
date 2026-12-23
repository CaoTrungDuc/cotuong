// Đã sửa so với bản gốc: chỉ còn hai danh mục mà game dùng.
import {combatBlocks} from './catalog/combat.js'
import {environmentBlocks} from './catalog/environment.js'
export const BLOCK_BY_ID=Object.freeze(Object.fromEntries([...combatBlocks,...environmentBlocks].map(b=>[b.id,b])))
