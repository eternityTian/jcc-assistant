import { guides } from './catalog.ts'
import type { Guide } from './model.ts'
import { validate, type Custom } from './personal.ts'
import { shortName } from './search.ts'

const defaultCells=[3,2,4,9,10,21,27,22,26,0,6,24]
function preferred(hero:string) {
  const count=Array.from({length:28},()=>0)
  for (const guide of guides) {
    const item=guide.board.find(x=>x[1]===hero)
    if (item) count[item[0]]++
  }
  return count.map((n,i)=>({n,i})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n).map(x=>x.i)
}
function split(raw:string) { return raw.trim().split(/[\s+，,、；;:：/]+/).filter(Boolean) }

export class DraftBoard {
  board:Guide['board']
  selected=-1

  constructor(build?:Guide) {
    this.board=build?.board.map(([n,h])=>[n,h]) ?? []
  }
  get unit() { return this.board.find(([n])=>n===this.selected)?.[1] ?? '' }
  tap(pos:number) {
    if (pos===this.selected) this.selected=-1
    else if (this.unit) {
      const from=this.selected
      this.board=this.board.map(([n,h])=>[n===from?pos:n===pos?from:n,h])
      this.selected=-1
    } else this.selected=pos
  }
  remove() {
    const unit=this.unit
    this.board=this.board.filter(([n])=>n!==this.selected)
    this.selected=-1
    return unit
  }
  put(raw:string) {
    const added=split(raw).map(shortName)
    if (!added.length) throw Error('先输入英雄名，或点下方英雄')
    const replaced=this.unit
    const next:Guide['board']=this.board.filter(([n])=>n!==this.selected)
    for (let i=0;i<added.length;i++) {
      const hero=added[i]
      const pos=i===0&&this.selected>=0 ? this.selected
        : [...preferred(hero),...defaultCells].find(n=>!next.some(([p])=>n===p))
      if (pos===undefined) throw Error('一套阵容最多放 12 人')
      next.push([pos,hero])
    }
    validate({id:0,name:'预览',board:next,traits:'',gear:[],when:'',tip:'',stages:['','','']})
    this.board=next
    this.selected=-1
    return replaced
  }
}

export function parseGear(raw:string[]):Guide['gear'] {
  return raw.filter(v=>v.trim()).map(value=>{
    const [who,...items]=split(value)
    if (!who || !items.length) throw Error('装备先写棋子名，再空格分隔各装备')
    return [shortName(who),items.join(' ')]
  })
}
export function startDraft(g?:Custom,title?:string,code?:string):Custom {
  // A template opened from a share always makes a new copy.
  const editing=!!g && g.id<0 && code===undefined
  return {
    id:editing?g.id:0,name:title||g?.name||'',
    board:g?.board.map(([n,h])=>[n,h])??[],gear:g?.gear.map(([h,t])=>[h,t])??[],
    traits:g?.traits??'',when:g?.when??'',stages:g?[...g.stages]:['','',''],tip:g?.tip??'',
    gameCode:editing?g.gameCode:code||undefined,
    ...(g?.officialId && code===undefined ? {officialId:g.officialId}:{}),
  }
}
