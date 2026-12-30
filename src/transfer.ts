import type { Guide } from './model.ts'

type Slot={hero:string; item:string}
export interface Kit {
  hero:string
  keep:string[]
  move:Slot[]
  need:string[]
}
function slots(guide:Guide):Slot[] {
  return guide.gear.flatMap(([hero,list])=>list.trim().split(/\s+/).map(item=>({hero,item})))
}

// Match physical copies, not just names. Reserve the gear that stays with its owner
// before offering a duplicate on another champion. These are guide-to-guide estimates.
export function transfer(from:Guide,to:Guide) {
  const stock=slots(from)
  const targets=slots(to)
  const kits:Kit[]=to.gear.map(([hero])=>({hero,keep:[],move:[],need:[]}))
  const remaining:Slot[]=[]
  for (const target of targets) {
    const kit=kits.find(k=>k.hero===target.hero)!
    const i=stock.findIndex(old=>old.hero===target.hero && old.item===target.item)
    if(i<0) remaining.push(target)
    else {
      kit.keep.push(target.item)
      stock.splice(i,1)
    }
  }
  let missing=0
  for(const target of remaining) {
    const kit=kits.find(k=>k.hero===target.hero)!
    const i=stock.findIndex(old=>old.item===target.item)
    if (i<0) { kit.need.push(target.item);missing++ }
    else kit.move.push(stock.splice(i,1)[0])
  }
  return {kits,reusable:targets.length-missing,total:targets.length,missing}
}

export function carryChange(from:Guide,to:Guide) {
  const prev=from.gear[0]?.[0]
  const next=to.gear[0]?.[0]
  if (!next) return '未指定主力'
  if (!prev) return '主力 '+next
  return prev===next?'主力仍是'+next:'主力 '+prev+' 换 '+next
}
export function kitHint(kit:Kit) {
  const lines:string[]=[]
  if (kit.keep.length) lines.push('保留 '+kit.keep.join(' '))
  for (const move of kit.move) lines.push(move.item+' 来自'+move.hero)
  if (kit.need.length) lines.push('需补 '+kit.need.join(' '))
  return lines.join('  ·  ')
}
