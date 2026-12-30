import { guides } from '../catalog.ts'
import { codes } from '../data/codes.ts'
import { diagrams } from '../data/diagrams.ts'
import type { Custom, Decoded } from '../personal.ts'
import type { Scan } from './recognize.ts'

// A binding can only come from the explicit button on an unknown game code.
// Never infer an ID from an image, the input box or the currently active guide.
export type Binding=Extract<Decoded,{kind:'unknown'}>
export type PhotoDraft={guide:Custom,scan:Scan,binding?:Binding,autoName:boolean}

function suggestion(scan:Scan) {
  if (scan.unsure.length || scan.partial.length) return
  // An exact match can suggest a title and carry. Always keep the pixels'
  // actual positions and items, even when the strategy text differs.
  const match=codes.find(([key])=>{
    const d=diagrams[key]
    return d && !d.partial && d.board.length===scan.board.length && d.gear.length===scan.gear.length &&
      d.board.every(([p,h])=>scan.board.some(([n,name])=>n===p && name===h)) &&
      d.gear.every(([h,t])=>scan.gear.some(([name,items])=>name===h && items===t))
  })
  if (match) return guides.find(g=>g.id===match[1])
}

function label(g:Pick<Custom,'board'|'gear'>) {
  const hero=g.gear[0]?.[0]??g.board[0][1]
  return hero+'·'+g.board.length+'人阵容'
}

export function photoDraft(scan:Scan,binding?:Binding):PhotoDraft {
  const match=suggestion(scan)
  const board:Custom['board']=scan.board.map(([n,h])=>[n,h])
  const gear:Custom['gear']=scan.gear.map(([h,t])=>[h,t])
  const carry=match?.gear[0]?.[0]??scan.carry
  const i=gear.findIndex(([name])=>name===carry)
  if (i>0) gear.unshift(...gear.splice(i,1))
  const title=binding?.title || (match?match.name+'·图':'')
  const guide:Custom={
    id:0,name:title || label({board,gear}),board,gear,
    traits:'',when:'',stages:['','',''],tip:'',
    ...(binding?{gameCode:binding.gameCode}:{}),
  }
  return {guide,scan,binding,autoName:!title}
}

export function chooseCarry(draft:PhotoDraft,hero:string):PhotoDraft {
  const gear=draft.guide.gear.slice()
  const i=gear.findIndex(([name])=>name===hero)
  if (i<=0) return draft
  gear.unshift(...gear.splice(i,1))
  const guide={...draft.guide,gear}
  if (draft.autoName) guide.name=label(guide)
  return {...draft,guide}
}

export function needsReview(scan:Scan) {
  return !!(scan.unsure.length || scan.partial.length || scan.smallIcons)
}
