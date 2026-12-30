import type { Guide } from '../model.ts'
import { cards,compact,items,portraits } from '../data/sight.ts'
import { closest,describe,difference,readPatterns,type Pattern } from './feature.ts'
import { illustrated,center,snapChart,croppedCharts,boardBounds,type Grid } from './grid.ts'
import { markedBoard } from './anchors.ts'
import { posterFrames } from './frame.ts'
import type { Picture } from './png.ts'
import { complete } from './steps.ts'

export type Scan=Pick<Guide,'board'|'gear'> & {
  layout:Grid['layout']
  bounds:ReturnType<typeof boardBounds>
  smallIcons:boolean
  carry?:string
  unsure:number[]
  partial:string[]
}
type Match={name:string,delta:number,gap:number}
type Cell=Match & {pos:number}
type Candidate={grid:Grid,hits:Cell[],unsure:number[]}
type Atlas={cards:Pattern[],portraits:Pattern[],items:Pattern[],compact:Pattern[]}
let trained:Atlas|undefined
function dictionary() {
  if (!trained) {
    const normal=readPatterns(items)
    trained={cards:readPatterns(cards),portraits:readPatterns(portraits),items:normal,compact:[...normal,...readPatterns(compact)]}
  }
  return trained
}
function isChart(grid:Grid) {
  return grid.layout==='攻略图'||grid.layout==='站位图'
}

// Try only complete, upright, enemy-at-top boards. For game screenshots the
// board is scaled by screen height. Wider devices can add side margins.
function grids(im:Picture) {
  const w=im.width,h=im.height,aspect=w/h
  const out:Grid[]=[]
  if (Math.abs(aspect-1.595)<.036 || Math.abs(aspect-2.433)<.05) out.push(illustrated(im))
  if (aspect>=1.52 && aspect<=2.61) {
    const dx=h*.1574
    for (const x of [w/2-h*.277,w*.376,h*.835]) {
      if (x+7*dx>w || x<dx*.5 || out.some(o=>Math.abs(o.x-x)<dx*.035)) continue
      out.push({layout:'游戏截图',x,y:h*.255,dx,dy:h*.13065})
    }
  }
  if (aspect>=1.88 && aspect<2.38) {
    for (const size of [7.3,7.5]) {
      const dx=w/size,dy=h/4.065
      out.push({layout:'棋盘裁图',x:w/2-3.25*dx,y:h/2-1.5*dy,dx,dy})
    }
  }
  return out
}
// On crops or small pictures a pixel can change the leading portrait.
// Try neighbouring samples, accepting only repeated, unambiguous matches
// which agree with the original candidate. Keep ambiguous cells editable.
function confirmCard(im:Picture,grid:Grid,x:number,y:number,models:Pattern[],candidate:Match) {
  let first:Match|undefined
  const offset=grid.dx*.02
  for (const scale of [.70,.74,.76,.78]) {
    for (const dx of [-offset,0,offset]) for (const dy of [-offset,0,offset]) {
      const point=describe(im,x+dx,y+dy,grid.dx*scale)
      if (!point) continue
      const m=closest(point.mask,models)
      if (m.delta>84 || m.gap<12) continue
      if (m.name!==candidate.name) return candidate
      if (first) return first.delta<m.delta?first:m
      first=m
    }
  }
  return candidate
}
function readBoard(im:Picture,grid:Grid,atlas:Atlas):Candidate {
  const chart=isChart(grid)
  const hits:Cell[]=[],unsure:number[]=[]
  const models=chart?atlas.cards:atlas.portraits
  const sizes=chart?[.70]:grid.layout==='阵容图'?[.51,.46,.56]:[.61,.56,.66,.51,.71]
  for (let pos=0;pos<28;pos++) {
    const {x,y}=center(grid,pos)
    let best:Match|undefined
    let variation=0,chroma=0
    for(const scale of sizes) {
      const point=describe(im,x,y,grid.dx*scale)
      if (!point || point.variation<13) continue
      variation=Math.max(variation,point.variation)
      chroma=Math.max(chroma,point.chroma)
      const match=closest(point.mask,models)
      if (!best || match.delta<best.delta) best=match
    }
    if (chart && (grid.dx<72 || grid.layout==='站位图') && best && best.delta<96 && (best.delta>84 || best.gap<12))
      best=confirmCard(im,grid,x,y,models,best)
    if (best && best.delta<=(chart?84:74) && best.gap>=12) {
      const duplicate=hits.findIndex(h=>h.name===best!.name)
      if (duplicate<0) hits.push({...best,pos})
      else if (grid.layout==='阵容图' && best.name.length<=2 && best.delta<=60 &&
          hits[duplicate].delta<=60 && !hits.some(h=>h.name===best!.name+'2')) {
        // The lineup editor can show two copies of a champion. Give the
        // second one a distinct editable label to keep equipment attached.
        hits.push({...best,pos,name:best.name+'2'})
      }
      else if (hits[duplicate].delta>best.delta) {
        unsure.push(hits[duplicate].pos)
        hits[duplicate]={...best,pos}
      } else unsure.push(pos)
    } else if ((variation>=(chart?19:18) && chroma>=24) ||
      x+grid.dx*.35>im.width || y+grid.dx*.35>im.height) unsure.push(pos)
  }
  return {grid,hits,unsure}
}
function readItem(im:Picture,x:number,y:number,width:number,layout:Grid['layout'],models:Pattern[]) {
  let best:Match|undefined
  const offset=layout==='攻略图'||layout==='站位图',marked=layout==='阵容图'
  const normal=[0,-.055,.055]
  const small=offset && width<15
  // Sample a half step as well when the chart has lost its original margins.
  if (layout==='站位图' && !small) normal.push(.028)
  const horizontal=offset?[...normal,.106,-.12,.16]:normal
  const vertical=offset?[...normal,-.088,.11,-.12]:normal
  for (const scale of marked?[.88,.82,.94]:[.87,.94]) {
    for (const dx of horizontal) for(const dy of vertical) {
      const sample=describe(im,x+dx*width,y+dy*width,width*scale,offset)
      if (!sample || sample.variation<12) continue
      const match=closest(sample.mask,models)
      if (match.gap<14) continue
      if (!best || match.delta<best.delta) best=match
      if (match.delta<28 && match.gap>=28) return match
    }
  }
  if (marked) return best && best.delta<=68 && (best.delta<=60 || best.gap>=25)?best:undefined
  return best && (best.delta<=52 || (best.delta<=62 && best.gap>=44) ||
    (small && best.delta<=70 && best.gap>=38)) ? best : undefined
}
// The lower edge of a square item tile is darker than the purple surface
// immediately below it. A V-shaped portrait frame can have a similar pattern
// to an item but does not have this edge.
function hasFrame(im:Picture,x:number,y:number,pitch:number) {
  const light=(row:number)=>{
    let total=0
    for (let k=-8;k<=8;k++) {
      const px=Math.round(x+pitch*k*.008)
      if (px<0 || px>=im.width || row<0 || row>=im.height) return 255
      const offset=row*im.stride+1+px*im.channels
      total+=im.bytes[offset]+im.bytes[offset+1]+im.bytes[offset+2]
    }
    return total/51
  }
  let low=255
  for(let py=Math.floor(y+pitch*.034);py<=y+pitch*.096;py++) low=Math.min(low,light(py))
  return low<46 || low<light(Math.round(y+pitch*.109))*.80
}
function readKit(im:Picture,grid:Grid,pos:number,models:Pattern[]) {
  const {x,y}=center(grid,pos)
  const chart=isChart(grid),marked=grid.layout==='阵容图'
  const step=(marked?.187:chart?.221:.20)*grid.dx
  const dy=(marked?.38-.006*Math.floor(pos/7):chart?.338:.36)*grid.dx
  const width=(marked?.16:chart?.208:.18)*grid.dx
  // Three or one items use the centre line. Two items straddle it.
  const at=(index:number)=>readItem(im,x+step*index+(marked?grid.dx*.011:0),y+dy,width,grid.layout,models)
  const odd=[at(-1),at(0),at(1)]
  // Only accept a less distinct icon if its two neighbours are strong.
  if (!marked && odd.filter(m=>m && m.delta<=52).length<2) {
    for (let i=0;i<3;i++) {
      const m=odd[i]
      if (!m || m.delta<=52) continue
      const distinct=width<15 ? m.delta<=62 && m.gap>=44 : m.delta<=58 && m.gap>=46
      if (!(chart && i===1 && distinct)) odd[i]=undefined
    }
  }
  const even=odd.every(Boolean)?[]:[at(-.5),at(.5)]
  if (!marked) for (let i=0;i<even.length;i++) {
    const m=even[i]
    if (m && m.delta>52 && !(chart && width<15 && m.delta<=56 && m.gap>=40 &&
        (even[1-i]?.delta??100)<=52)) even[i]=undefined
  }
  const score=(slots:(Match|undefined)[])=>slots.reduce((n,m)=>n+(m?100-m.delta:0),0)
  const chosen=score(odd)>=score(even)?odd:even
  const names=chosen.flatMap(m=>m?[m.name]:[])
  // A lone item sits at the centre. Off-centre highlights can be just the
  // outline of the hexagon or the bottom corner of the portrait.
  if (names.length===1 && chosen===odd && !odd[1]) return {names:[],incomplete:false}
  if (marked && names.length===1) {
    if (!hasFrame(im,x+grid.dx*.011,y+dy,grid.dx)) return {names:[],incomplete:false}
    if (chosen.some(m=>m && m.delta>60)) return {names:[],incomplete:true}
  }
  return {names,incomplete:names.length>0 && names.length<chosen.length && !(chosen===odd && names.length===1 && odd[1])}
}

// The first recommendation below the board is usually the author's main
// carry. Only use it to suggest a highlight among already equipped heroes.
// It must never put an extra champion or a suggested item on the board.
function posterCarry(im:Picture,grid:Grid,gear:Scan['gear'],portraits:Pattern[]) {
  if (grid.layout!=='攻略图' || gear.length<2) return
  const scale=grid.dx/87.8
  const scores=portraits.filter(p=>gear.some(([hero])=>hero===p.name))
    .map(p=>({name:p.name,mask:p.mask,delta:384}))
  if (scores.length<2) return
  for (const dy of [380,385,390]) for (const dx of [-168,-164,-160,-156]) {
    for (const size of [32,36,40,44]) {
      const point=describe(im,grid.x+dx*scale,grid.y+dy*scale,size*scale)
      if (!point || point.variation<15) continue
      for (const s of scores) s.delta=Math.min(s.delta,difference(point.mask,s.mask))
    }
  }
  scores.sort((a,b)=>a.delta-b.delta)
  const top=scores[0],next=scores.find(s=>s.name!==top.name)
  if (top.delta<=84 && next && next.delta-top.delta>=32) return top.name
}

export function recognize(im:Picture,atlas=dictionary()):Scan {
  return complete(scanSteps(im,atlas))
}
export function* scanSteps(im:Picture,atlas=dictionary()):Generator<void,Scan> {
  const aspect=im.width/im.height
  const minWidth=aspect>=1.8 && aspect<=2.7?460:580
  if (im.width<minWidth || im.height<230) throw Error('图片太小，请选高清一图流原图，或裁出完整棋盘再试')
  let best:Candidate|undefined
  const consider=(grid:Grid)=>{
    const c=readBoard(im,grid,atlas)
    if (c.hits.length<3 || c.hits.length>12 || c.unsure.length>10 ||
        c.hits.filter(h=>h.delta<60).length<2) return
    if (!best || c.hits.length>best.hits.length || (c.hits.length===best.hits.length &&
      c.hits.reduce((a,b)=>a+b.delta,0)<best.hits.reduce((a,b)=>a+b.delta,0))) best=c
    return c
  }
  for (const grid of grids(im)) {
    yield
    const candidate=consider(grid)
    if (candidate && grid.layout==='攻略图') {
      // Some posters have a slightly narrower board. A few pixels at the
      // far corner can move the sample away from the centre of an item.
      consider({...grid,dx:grid.dx*.994,y:grid.y+im.height*.00125,dy:grid.dy*.993})
    }
    if (candidate && isChart(grid) && candidate.hits.length>=5 && !candidate.unsure.length) break
  }
  if (!best || best.hits.length<5 || best.unsure.length) {
    yield
    const fitted=croppedCharts(im)
    for (const grid of fitted) {
      yield
      consider(grid)
    }
    const rough=best?.grid
    const snapped=rough && fitted.includes(rough)?snapChart(im,rough):undefined
    if (snapped) {
      yield
      const centered=consider(snapped)
      if (centered?.unsure.length) for (const d of [-.005,.005,-.01,.01]) {
        yield
        consider({...snapped,x:snapped.x+d*snapped.dx})
      }
    }
  }
  if (!best || best.hits.length<5 || best.unsure.length) {
    yield
    const aligned=markedBoard(im)
    if (aligned) consider(aligned)
  }
  if (!best) {
    const frames=yield* posterFrames(im)
    let first:Grid|undefined
    for (const frame of frames) {
      yield
      const chart=consider(frame)
      if (!chart) continue
      if (first && Math.abs(first.y-frame.y)>frame.dy*3)
        throw Error('图片里有多个棋盘，请裁到一套阵容后重试')
      first=frame
      consider({...frame,dx:frame.dx*.994,y:frame.y+frame.dx*.0114,dy:frame.dy*.993})
    }
  }
  if (!best) throw Error('没认出棋盘，请选 S19 一图流或完整的 4×7 站位图，至少露出 3 名英雄')
  const board:Guide['board']=[],gear:Guide['gear']=[],partial:string[]=[]
  for(const {name,pos} of best.hits.sort((a,b)=>a.pos-b.pos)) {
    yield
    const kit=readKit(im,best.grid,pos,best.grid.layout==='阵容图'?atlas.compact:atlas.items)
    board.push([pos,name])
    if (kit.names.length) gear.push([name,kit.names.join(' ')])
    if (kit.incomplete) partial.push(name)
  }
  // Keep a stable fallback order, including repeated equipment.
  gear.sort((a,b)=>b[1].split(' ').length-a[1].split(' ').length)
  const carry=posterCarry(im,best.grid,gear,atlas.portraits)
  return {layout:best.grid.layout,bounds:boardBounds(im,best.grid),smallIcons:isChart(best.grid)&&best.grid.dx<50,
    board,gear,carry,unsure:best.unsure.sort((a,b)=>a-b),partial}
}
