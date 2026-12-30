import type { Guide } from './model.ts'
import { guides } from './catalog.ts'
import { codes } from './data/codes.ts'
import { diagrams,type Diagram } from './data/diagrams.ts'
import { published, type Publication } from './data/public.ts'
import { shortName } from './search.ts'

export type Custom = Guide & { gameCode?: string, officialId?: string }
export const maxCustom = 40
export const maxCarriers = 12
export const maxShareLength = 1800
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const prefix = 'JCC1:'

// These S19 payloads are base64 of decimal IDs. Keep them as strings: Number
// loses digits and the ID alone is not a serialized board.
export function shareID(code: string) {
  if (!/^[A-Za-z0-9+/]{40}$/.test(code)) return ''
  let bits=0, acc=0, digits=''
  for (const c of code) {
    acc = (acc << 6) | alphabet.indexOf(c)
    bits+=6
    if (bits>=8) {
      bits-=8
      const byte = (acc >> bits) & 255
      if (byte<48 || byte>57) return ''
      digits += String.fromCharCode(byte)
    }
  }
  return digits
}
export function gameShare(guide: Custom, preferred?:string): string {
  const known = codes.find(row=>row[1]===guide.id && row[0]===preferred) ??
    codes.find(row=>row[1]===guide.id)
  return known ? '【阵容码】#'+known[2]+'#'+known[0] : guide.gameCode ?? ''
}
export function exportBuild(g: Guide) {
  return prefix + JSON.stringify([g.name, g.board, g.gear, g.traits, g.when, g.stages, g.tip])
}

function requireField(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}
function validText(value: unknown, max: number) {
  return typeof value==='string' && value.length<=max && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value)
}
export function validate(g: Guide) {
  requireField(validText(g.name,10) && g.name.trim(), '请填写 1 到 10 个字的阵容名')
  requireField(Array.isArray(g.board) && g.board.length>0 && g.board.length<=12,'请放置 1 到 12 名英雄')
  const seen=new Set<number>()
  const heroes=new Set<string>()
  for (const pair of g.board) {
    requireField(Array.isArray(pair) && pair.length===2, '站位信息不完整')
    const [pos,n] = pair
    requireField(Number.isInteger(pos) && pos>=0 && pos<28 && !seen.has(pos),'站位重复或超出棋盘')
    requireField(validText(n,3) && /^[\u3400-\u9fffA-Za-z0-9]{1,3}$/.test(n),'英雄请用 1 到 3 字简称')
    requireField(!heroes.has(shortName(n)), '英雄重复了，请检查 '+n)
    seen.add(pos)
    heroes.add(shortName(n))
  }
  requireField(Array.isArray(g.gear) && g.gear.length<=maxCarriers, '出装英雄超过棋盘人数上限')
  const equipped = new Set<string>()
  for (const pair of g.gear) {
    requireField(Array.isArray(pair) && pair.length===2, '装备信息不完整')
    const [who, items] = pair
    requireField(g.board.some(p=>p[1]===who), '出装英雄不在棋盘上')
    requireField(!equipped.has(who), '请合并同一人的装备')
    requireField(validText(items,15) && items.trim(), '每组装备限 15 个字')
    equipped.add(who)
  }
  requireField(validText(g.traits,16), '羁绊限 16 个字')
  requireField(Array.isArray(g.stages) && g.stages.length===3 && [g.when,...g.stages,g.tip].every(s=>validText(s,38)),
    '开局、前中后期和技巧各限 38 个字')
}
function parseBuild(raw: string): Guide {
  let data: unknown
  try { data = JSON.parse(raw.slice(prefix.length)) } catch { throw Error('助手码不完整，请重新复制') }
  requireField(Array.isArray(data) && data.length===7, '助手码版本或格式不对')
  const [name,board,gear,traits,when,stages,tip] = data
  const g = {id:0,name,board,gear,traits,when,stages,tip}
  validate(g)
  return g
}
export type Decoded =
  | { kind:'known', guide:Guide, title:string, local:boolean, payload:string, diagram?:Diagram }
  | { kind:'published', options:Publication[], short:boolean }
  | { kind:'custom', guide:Guide }
  | { kind:'unknown', title:string, gameCode:string }
  | { kind:'invalid', message:string }

export const gameCount=codes.length+published.filter(p=>p.ref[0]==='d').length
export const palmCount=new Set(published.filter(p=>p.ref[0]==='q').map(p=>p.code)).size

export function pictured(g:Guide,diagram:Diagram):Guide {
  const matches=g.board.every(([,hero])=>diagram.board.some(([,name])=>name===hero))
  return {...g,board:diagram.board,gear:diagram.gear,traits:matches?g.traits:'原文配图'}
}
export function photoSource(diagram:Diagram) {
  const no=diagram.source>=10000?Math.floor(diagram.source/100):diagram.source
  return '林小北 S19 · #'+no+' 原文配图'+(diagram.partial?' · '+diagram.partial+'出装待核':'')
}

export function publicationBuild(p:Publication):Custom {
  return {
    id:0,name:p.name,traits:p.traits,
    board:p.board.map(([pos,name])=>[pos,name]),
    gear:p.gear.map(([hero,items])=>[hero,items]),
    when:'',stages:['','',''],tip:'',
    ...(p.ref[0]==='d'?{gameCode:p.code}:{officialId:p.ref}),
  }
}
export function official(id:unknown) {
  return typeof id==='string' && id[0]==='q'?published.find(p=>p.ref===id):undefined
}
function cleanText(raw:string) {
  return raw.replace(/[\u200B-\u200D\uFEFF]/g,'').replace(/＃/g,'#')
}
function extract(raw: string) {
  const text=cleanText(raw)
  // A post can contain unrelated hashtags. Take the title immediately
  // before the payload, including when the clipboard wrapped the line.
  const m=text.match(/#([^#]{0,60})#((?:\s*[A-Za-z0-9+/]){40})(?![A-Za-z0-9+/=])/)
  const code=(m?m[2]:text.replace(/^\s*[【〖]阵容码[】〗]/,'')).replace(/\s/g,'')
  const title=m?m[1].trim().replace(/\s+/g,' '):''
  return {code,title,id:shareID(code),wrapped:!!m}
}

export function decode(input: string, custom: Custom[]=[]): Decoded {
  const raw = input.trim()
  if (!raw || raw.length>maxShareLength) return {kind:'invalid',message:'请粘贴一条完整的阵容码'}
  if (raw.startsWith(prefix)) {
    try { return {kind:'custom', guide:parseBuild(raw)} }
    catch (e) { return {kind:'invalid',message:e instanceof Error ? e.message : '助手码格式不对'} }
  }
  const clean=cleanText(raw).replace(/\s/g,'')
  const palm=clean.match(/^(?:[【〖]金铲铲[】〗])?([A-Za-z0-9]{6})$/)
  if (palm) {
    const options=published.filter(p=>p.code==='【金铲铲】'+palm[1])
    if (options.length) return {kind:'published',options,short:true}
    if (clean.length>6) return {kind:'invalid',message:'未收录这个掌盟短码，请到掌上英雄联盟查看'}
  }
  if (/TFTSet/i.test(raw)) return {kind:'invalid',message:'这是云顶码，请复制金铲铲的阵容码'}
  if (raw.includes('H4sI')) return {kind:'invalid',message:'暂不支持旧版压缩码，可手动建阵'}
  if ((clean.match(/[【〖](?:阵容码|金铲铲)[】〗]/g) ?? []).length>1 ||
      (clean.match(/[A-Za-z0-9+/]{40}/g) ?? []).length>1)
    return {kind:'invalid',message:'一次只能导入一条阵容码'}
  const {code,title,id,wrapped} = extract(raw)
  if (!id || !validText(title,60)) return {kind:'invalid',message:'没认出这条码，请检查是否完整复制了 S19 阵容码'}
  const row=codes.find(x=>x[0]===code)
  const guide=row && guides.find(g=>g.id===row[1])
  if (row && guide) return {kind:'known',guide,title:row[2],local:false,payload:code,diagram:diagrams[code]}
  const saved=custom.find(g=>g.gameCode && extract(g.gameCode).code===code)
  if (saved) return {kind:'known',guide:saved,title:saved.name,local:true,payload:code}
  const options=published.filter(p=>p.ref[0]==='d' && p.code.endsWith('#'+code))
  if (options.length) return {kind:'published',options,short:false}
  return {kind:'unknown', title:title.split(/[-·]/).pop()?.slice(0,10) || '', gameCode:wrapped ? '【阵容码】#'+title+'#'+code : code}
}

// This holds incomplete text, separate from a playable build. In particular
// restoring an interrupted edit must never change the glasses' selected board.
export interface Draft {
  id:number
  title:string
  board:Guide['board']
  gear:string[]
  traits:string
  unit:string
  notes:string[]
  gameCode?:string
  officialId?:string
  tab:number
  phase:number
}
function recovered(d:Draft):Draft|undefined {
  if (!d || !Number.isSafeInteger(d.id) || d.id>0 ||
    !validText(d.title,10) || !validText(d.traits,16) || !validText(d.unit,80) ||
    !Array.isArray(d.gear) || d.gear.length<3 || d.gear.length>maxCarriers || d.gear.some(v=>!validText(v,24)) ||
    !Array.isArray(d.notes) || d.notes.length!==5 ||
      d.notes.some(v=>typeof v!=='string'||!validText(v.replace(/[\r\n]/g,' '),38)) ||
    ![0,1,2].includes(d.tab) || ![0,1,2,3,4].includes(d.phase) || !Array.isArray(d.board)) return
  if (d.gameCode && (!validText(d.gameCode,140)||!extract(d.gameCode).id)) return
  if (!official(d.officialId) || d.gameCode) delete d.officialId
  try {
    if (d.board.length) validate({...guides[0],board:d.board,gear:[]})
    return d
  } catch { return }
}
export interface Profile {
  active: number
  favorites: number[]
  history: number[]
  custom: Custom[]
  draft?: Draft
  // Only a verified, preinstalled ID can be a preferred variant.
  variants?: Record<number,string>
  showDiagram?: boolean
}
export function readProfile(raw: string | null): Profile {
  const clean: Profile = {active:guides[0].id, favorites:[], history:[], custom:[]}
  if (!raw) return clean
  const obj = JSON.parse(raw)
  requireField(obj && Array.isArray(obj.custom), '本机记录格式不兼容')
  const ids=new Set(guides.map(g=>g.id))
  for (const item of obj.custom.slice(0,maxCustom)) {
    if (!item || !Number.isSafeInteger(item.id) || item.id>=0 || ids.has(item.id)) continue
    try {
      validate(item)
      const data=typeof item.gameCode==='string'?decode(item.gameCode,clean.custom):undefined
      if (data?.kind==='unknown') item.gameCode=data.gameCode
      else if (data?.kind==='published' && !data.short) item.gameCode=data.options[0].code
      else delete item.gameCode
      if (item.gameCode || !official(item.officialId) || clean.custom.some(g=>g.officialId===item.officialId)) delete item.officialId
      clean.custom.push(item)
      ids.add(item.id)
    } catch { /* An incompatible entry must not hide unrelated valid builds. */ }
  }
  if (ids.has(obj.active)) clean.active=obj.active
  if (obj.variants && typeof obj.variants==='object') {
    for (const [payload,id] of codes) {
      if (obj.variants[id]===payload) (clean.variants??={})[id]=payload
    }
  }
  if (obj.showDiagram===true && diagrams[clean.variants?.[clean.active]??'']) clean.showDiagram=true
  const draft=recovered(obj.draft)
  if (draft && (!draft.id || ids.has(draft.id))) clean.draft=draft
  for (const key of ['favorites','history'] as const) {
    if (Array.isArray(obj[key])) clean[key]=[...new Set<number>(obj[key])].filter(id=>ids.has(id)).slice(0,key==='history'?10:ids.size)
  }
  return clean
}
