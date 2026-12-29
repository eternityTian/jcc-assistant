import { roster } from './search.ts'

// LVGL and the phone use different font metrics. Budget measured Chinese
// advances conservatively and choose explicit breaks at natural phrases.
export function units(value:string) {
  let width=0
  for (const c of value) {
    width+=c===' '?.34:/[0-9]/.test(c)?.62:/[a-z]/.test(c)?.66:/[.\/,\-]/.test(c)?.48:1
  }
  return width
}
export function fit(str:string,width:number,preferred:number,minimum=14) {
  return Math.max(minimum,Math.min(preferred,Math.floor((width-3)/Math.max(1,units(str)))))
}
export function brief(str:string,budget:number) {
  if (units(str)<=budget) return str
  let line=''
  for (const c of str) {
    if (units(line+c)>budget-1) break
    line+=c
  }
  return line.trim()+'…'
}
const phrases=[...roster,'二星','三星','一费','两费','三费','四费','五费','解锁','连胜','连败','优先','大天使','科技枪','青龙刀','过渡','装备']
export function wrapPlan(str:string):string[] {
  const limit=21
  if (units(str)<=limit) return [str]
  let best=Infinity
  let cut=0
  const chars=Array.from(str)
  for (let i=1;i<chars.length;i++) {
    const a=chars.slice(0,i).join(''),b=chars.slice(i).join('')
    const left=units(a),right=units(b)
    if (left>limit || right>limit) continue
    let cost=Math.abs(left-right)
    if (/^[，、。！？,.)）]/.test(b)) cost+=60
    if (/[0-9a-zA-Z.-]$/.test(a) && /^[0-9a-zA-Z.-]/.test(b)) cost+=20
    if (/[。！？，；]/.test(chars[i-1])) cost-=9
    if (phrases.some(p=>p.length>1 && p.includes(chars[i-1]+chars[i]))) cost+=18
    if (cost<best) { best=cost;cut=i }
  }
  return cut?[chars.slice(0,cut).join(''),chars.slice(cut).join('')]:[str]
}
export function itemRows(items:string[]) {
  const all=items.join(' ')
  if (units(all)<=23) return [all]
  let best=Infinity
  let pair=[all]
  for (let i=1;i<items.length;i++) {
    const a=items.slice(0,i).join(' '),b=items.slice(i).join(' ')
    const skew=Math.abs(units(a)-units(b))
    if (skew<best) { pair=[a,b];best=skew }
  }
  return pair
}
