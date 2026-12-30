import { Column, Row, Space, Text, UIScene, ForEach, state, type State, type UI } from 'rapp'
import { boardCell, phases, phaseText, session as s } from './session.ts'
import { change } from './search.ts'
import { carryChange, transfer } from './transfer.ts'
import { brief, fit, itemRows, wrapPlan } from './fit.ts'
import { available, options, loadoutLabels, type Loadout } from './data/options.ts'
import type { Guide } from './model.ts'

// The iO canvas is 540 x 220. Contrast and inverted cells distinguish the carry
// even when all content is seen through a monochrome display.
const black = 0x000000
const bright = 0xcaffd9
const green = 0x61ff96
const dim = 0x78d69c
const focus = 0x166336
const low = 0x0c3120
const W = 510
const col = 68

function label(str:string,w:number,h:number,size:number,color=bright,right=false):UI {
  return Text({str,gravity:right?'centerEnd':'centerStart',maxLines:1})
    .style({width:w,height:h,fontSize:size,textColor:color})
}
function heading(title:string,detail:string) {
  return Row({align:'center',justify:'between'},[
    label(title,210,34,fit(title,210,25),green),
    label(detail,300,34,fit(detail,300,20),dim,true),
  ]).style({width:W,height:34})
}

function square(g:Guide, pos:number, mirror:boolean):UI {
  const hero=boardCell(g,pos,mirror)
  const first=hero && g.gear[s.page==='quick'?s.slot:0]?.[0]===hero
  return Row({align:'center',justify:'center'},[
    hero ? Text({str:hero,gravity:'center',maxLines:1}).style({
      width:65,height:29,fontSize:hero.length>2?20:22,
      background:first?green:low,borderRadius:6,textColor:first?black:bright,
    }) : Row({}).style({width:7,height:4,borderRadius:2,background:0x357852}),
  ]).style({width:col,height:32})
}
function rank(g:Guide,row:number,mirror:boolean) {
  const a=row*7
  return Row({align:'center'},[
    Space((row%2)*34),
    square(g,a,mirror),square(g,a+1,mirror),square(g,a+2,mirror),square(g,a+3,mirror),
    square(g,a+4,mirror),square(g,a+5,mirror),square(g,a+6,mirror),
  ]).style({width:W,height:32})
}
function board(g:Guide) {
  const tag=(s.mirror?'镜像  ':'')+g.board.length+(s.showingDiagram?'格  原文配图':'人  '+g.traits)
  return Column({},[
    heading(g.name,brief(tag,19)),
    Space(2),
    rank(g,0,s.mirror),rank(g,1,s.mirror),rank(g,2,s.mirror),rank(g,3,s.mirror),
  ]).style({width:W,height:164})
}
function loadout(g:Guide,i:number,type:Loadout) {
  const pair=type==='gear'?g.gear[i]:options[g.id]?.[type][i]
  const items=(pair?.[1]??'').split(/\s+/)
  const columns=type==='gear' && items.length<=3 && items.every(v=>v.length<=5)
  return Row({align:'center'},[
    Text({str:pair?.[0]??'',gravity:'center',maxLines:1})
      .style({width:92,height:33,fontSize:23,textColor:i===0?black:green,background:pair?(i===0?green:low):black,borderRadius:6}),
    Space(28),
    columns?Row({align:'center'},[
      ForEach(items,item=>label(item,130,41,24),(_,n)=>n),
    ]).style({width:390,height:41}):label(items.join(' '),390,41,fit(items.join(' '),390,22)),
  ]).style({width:W,height:42})
}
function equip(g:Guide,type:Loadout) {
  const paged=type==='gear' && s.gearPages>1
  const start=paged ? s.gearPage*3 : 0
  const title=paged ? '装备  '+(s.gearPage+1)+' / '+s.gearPages : '核心装备'
  return Column({},[
    heading(g.name,type==='gear'?title:type==='relic'?'神器备选':'转职备选'),
    (type!=='gear'||g.gear.length>0) ? Column({},[loadout(g,start,type),loadout(g,start+1,type),loadout(g,start+2,type)]) :
      label('未记录装备，可在手机上补充',W,100,23),
  ]).style({width:W,height:164})
}
function plan(g:Guide) {
  const lines=wrapPlan(phaseText(g,s.phase))
  return Column({},[
    heading(g.name,(s.showingDiagram?'整理版运营  ':'运营  ')+(s.phase+1)+' / 5'),
    Space(4),
    label(phases[s.phase],W,34,23,green),
    Space(6),
    Column({justify:'center'},[
      ForEach(lines,t=>label(t,W,38,fit(t,W,24)),(_,n)=>n),
    ]).style({width:W,height:80}),
  ]).style({width:W,height:164})
}
function option(i:number) {
  const m=s.visible[i]
  const absolute=s.offset+i
  const name=m?.guide.name??''
  const match=m&&s.hand.length && s.isPivot?m.hits.length+'/'+s.hand.length+'  ':''
  const detail=m?(s.isPivot || s.query ? match+m.reason : m.guide.traits):''
  const width=name.length>7?185:156
  const other=488-26-width
  const summary=brief(detail,other/16)
  return Row({align:'center'},[
    label(String(i+1),26,38,20,dim),
    label(name,width,38,fit(name,width,22)),
    label(summary,other,38,fit(summary,other,18),green,true),
  ]).style({width:W,height:40,focusable:!!m,disabled:!m,borderRadius:7,padding:{left:10,right:10},
    background:{normal:black,focused:focus,disabled:black}}).onClick(()=>s.choose(absolute))
}
function list() {
  const title=s.isPivot?'转阵 · '+brief(s.current.name,7):
    s.hand.length && s.query.length>10?'来牌  ·  '+s.hand.length+' 项':s.query?brief(s.query,10):s.filter+'阵容'
  return Column({},[
    heading(title, s.matches.length+' 套    '+s.currentPage+' / '+s.total),
    Space(4),
    s.matches.length>0 ? Column({},[ option(0),option(1),option(2) ]) :
      Column({},[
        label(s.query?'没有匹配的阵容':'这里暂时没有阵容',W,55,25),
        label(s.query?'试试说「狗头和泰坦」或「兄弟双C」':'可在手机收藏或导入，也可以先看全部',W,46,21,dim),
      ]),
  ]).style({width:W,height:164})
}
function compare(g:Guide,to:Guide) {
  const {keep,add,drop}=change(g,to)
  const {kits,total,missing}=transfer(g,to)
  const carry=to.gear[0]
  const pos=carry?to.board.find(row=>row[1]===carry[0])?.[0]:undefined
  const place=pos===undefined?'':(Math.floor(pos/7)+1)+' 排 '+(pos%7+1)+' 列'
  const need=kits[0]?.need??[]
  const extra=missing-need.length
  const reuse=need.length?'主力缺 '+need.join(' ')+(extra?'   另缺 '+extra+' 件':''):
    extra?'其他英雄需补 '+extra+' 件':total+' 件均可沿用'
  const same=!add.length && !drop.length
  const content=same&&carry?[
    {label:'阵容',rows:[keep.length+' 人不变    '+carryChange(g,to)]},
    {label:'站位',rows:[carry[0]+'  '+place+(need.length?'':'    '+carry[1])]},
    {label:'装备',rows:[reuse]},
  ]:[
    {label:'保留',rows:itemRows(keep.length?keep:['无共用棋子'])},
    {label:'换下',rows:itemRows(drop.length?drop:['无需下场'])},
    {label:'补上',rows:itemRows(add.length?add:['原班棋子，调整站位和出装'])},
  ]
  const count=content.reduce((n,c)=>n+c.rows.length,0)
  const height=Math.floor(126/count)
  const size=count===5?18:21
  return Column({},[
    heading(to.name,'从 '+brief(g.name,10)+' 转入'),
    Space(2),
    ForEach(content,(row,i)=>Row({align:'start'},[
      label(row.label,65,height,size,i===2?green:dim),
      Column({},[
        ForEach(row.rows,t=>label(t,W-65,height,fit(t,W-65,size),i===2?bright:0xb4efd0),(_,n)=>n),
      ]).style({width:W-65}),
    ]).style({width:W,height:height*row.rows.length}),r=>r.label),
  ]).style({width:W,height:164})
}
function speech(caption:State<string>) {
  const gap=s.interrupted
  return Column({},[
    heading('语音搜索',s.recordingNow?'说完后等待识别':'也可在手机输入'),
    Text({str:caption,gravity:'centerStart',maxLines:1}).style({width:W,height:55,fontSize:23,textColor:bright}),
    label(s.partial||(gap?'点「重试」再用眼镜收音':'试试说   “来了狗头和莉莉娅”'),W,35,22,green),
    label(s.partial?'内容正确就点「采用」，否则重试':gap && s.alternative==='phone'?'选「手机说」可用手机麦克风':'“爵士天使装备”    “看中期”    “转阵”',W,35,21,dim),
  ]).style({width:W,height:164})
}

type Action=[string,()=>void]
const home:Action=['站位',()=>s.show('board')]
const choose:Action=['阵容',()=>s.browse('推荐')]
const gear:Action=['装备',()=>s.show('gear')]
const guide:Action=['运营',()=>s.show('plan')]
const pivot:Action=['转阵',()=>s.browse('转阵')]
const mic:Action=['语音',()=>s.continuous?s.stopContinuous():s.startContinuous()]
const back:Action=['上页',()=>s.turn(-1)]
const next:Action=['下页',()=>s.turn(1)]
function actions():Action[] {
  const fav:Action=[s.favorites.includes(s.current.id)?'已收藏':'收藏',()=>s.favorite()]
  if (s.interrupted) return [
    ['返回',()=>s.cancel()],s.partial?['采用',()=>s.usePartial()]:choose,gear,guide,
    s.alternative==='phone'?['手机说',()=>s.speak('phone')]:home,
    ['重试',()=>s.startContinuous()],
  ]
  const speak=s.alternative==='phone'?'手机说':s.alternative==='glasses'?'眼镜说':'重试'
  if (s.voice) return [
    ['返回',()=>s.cancel()],choose,gear,guide,home,
    [!s.recordingNow?speak:s.ready?'说完了':'取消',()=>{
      if (s.recordingNow) return s.ready?s.speak(s.source??'phone'):s.cancel()
      s.retryVoice()
    }],
  ]
  if (s.page==='list') {
    const filter=s.filter==='收藏'?'自建':s.filter==='自建'?'最近':s.filter==='最近'?'推荐':'收藏'
    return [home,back,next,[filter,()=>s.browse(filter)],['全部',()=>s.browse('全部')],mic]
  }
  if (s.page==='compare') return [home,['候选',()=>s.show('list')],['上一套',()=>s.turn(-1)],
    ['下一套',()=>s.turn(1)],['选用',()=>{if (s.preview) s.pick(s.preview)}],mic]
  if (s.page==='plan') return [home,['上段',()=>s.turn(-1)],['下段',()=>s.turn(1)],gear,pivot,mic]
  if (s.page==='gear' && s.gearPages>1) return [home,back,next,['速览',()=>s.glance(s.gearPage*3)],guide,mic]
  if (s.page==='gear'||s.page==='relic'||s.page==='emblem') {
    const modes=available(s.current.id)
    const next=modes[(modes.indexOf(s.page)+1)%modes.length]
    const cycle:Action=[loadoutLabels[next],()=>s.show(next)]
    return [modes.length>1?cycle:choose,home,guide,['速览',()=>s.glance(0)],fav,mic]
  }
  return [choose,gear,guide,pivot,[s.mirror?'还原':'镜像',()=>s.toggleMirror()],mic]
}
type Bar='default'|'voice'|'quick'|'offer'
export class GlassesScene extends UIScene {
  private readonly frame=state<number>([])
  private readonly footer=state<{bar:Bar,offer:string,key:number}>([])
  private readonly foldLabel=state('单行')
  private readonly caption=state('')
  private readonly live=state(mic[0])
  private readonly onAir=state<number>([])
  private hearing=false
  private bar?:Bar
  private serial=0
  private readonly labels=Array.from({length:6},()=>state(''))
  protected override onCreate() {
    super.onCreate()
    this.container.registerSceneCleanup(s.watchLive(label=>{
      this.live.set(label||mic[0])
      if (!!label!==!!this.onAir.get().length) this.onAir.set(label?[1]:[])
    }))
    this.container.registerSceneCleanup(s.subscribe(()=>{
      const bar:Bar=s.voice?'voice':s.partial?'offer':s.glancing?'quick':'default'
      this.foldLabel.set(s.page==='strip'?'展开':'单行')
      actions().forEach(([label],i)=>this.labels[i].set(label))
      // Leave the voice view in place while the glasses stream audio.
      this.caption.set(s.voice)
      const wasHearing=this.hearing
      this.hearing=s.recordingNow
      if (this.hearing && wasHearing) return
      this.frame.set([++this.serial])
      if(this.bar!==bar || bar==='offer' && this.footer.get()[0]?.offer!==s.partial) {
        this.bar=bar
        this.footer.set([{bar,offer:s.partial,key:this.serial}])
      }
    }))
    this.container.registerSceneCleanup(()=>s.hidden('glasses'))
  }
  private content():UI {
    if (s.voice) return speech(this.caption)
    if (s.page==='strip') return Space(164)
    if (s.page==='gear'||s.page==='relic'||s.page==='emblem') return equip(s.current,s.page)
    if (s.page==='plan') return plan(s.current)
    if (s.page==='list') return list()
    if (s.page==='compare' && s.preview) return compare(s.current,s.preview)
    return board(s.current)
  }
  private action(index:number,width:number) {
    return Row({align:'center',justify:'center'},[
      Text({str:this.labels[index],gravity:'center',maxLines:1})
        .style({width,height:34,fontSize:20,textColor:bright}),
    ]).style({width,height:36,borderRadius:8,focusable:true,background:{normal:0x071b11,focused:focus}})
      .onClick(()=>actions()[index][1]())
  }
  private liveControl() {
    return Row({align:'center',justify:'center'},[
      Text({str:this.live,gravity:'center',maxLines:1}).style({width:64,height:34,fontSize:19,textColor:green}),
      ForEach(this.onAir,()=>Text({str:'停止',gravity:'center',maxLines:1})
        .style({width:46,height:32,fontSize:19,textColor:black,background:green,borderRadius:6}),v=>v),
    ]).style({width:112,height:36,borderRadius:8,focusable:true,background:{normal:low,focused:focus}})
      .onClick(()=>mic[1]())
  }
  private quickBar() {
    const back=()=>s.show('board')
    const space=282
    const small=(name:string|State<string>,run:()=>void)=>Row({align:'center',justify:'center'},[
      Text({str:name,gravity:'center',maxLines:1}).style({width:52,height:34,fontSize:20,textColor:bright}),
    ]).style({width:54,height:36,borderRadius:8,focusable:true,background:{normal:0x071b11,focused:focus}}).onClick(run)
    return Row({justify:'between',align:'center'},[
      Row({align:'center',justify:'center'},[
        ForEach(this.frame,()=>{
          const kit=s.current.gear[s.slot]
          if (!kit) return label(s.current.name+'  ·  '+s.current.board.length+(s.showingDiagram?'格':'人'),space-4,34,20,dim)
          const items=kit[0]+'   '+kit[1].trim().split(/\s+/).join('  ')
          return Row({align:'center'},[
            label((s.slot+1)+'/'+s.current.gear.length,50,34,s.current.gear.length>9?16:18,green),
            label(items,space-54,34,fit(items,space-54,21,12)),
          ]).style({width:space-4,height:34})
        },n=>n),
      ]).style({width:space,height:36,borderRadius:8,focusable:true,background:{normal:low,focused:focus}})
        .onClick(()=>s.current.gear.length>1?s.glance(s.slot+1):s.foldBoard()),
      small(this.foldLabel,()=>s.foldBoard()),small('菜单',back),this.liveControl(),
    ]).style({width:W,height:36})
  }
  private controls(bar:Bar,offer:string) {
    if (bar==='quick') return this.quickBar()
    if (bar==='offer') return Row({justify:'between',align:'center'},[
      Row({align:'center',justify:'center'},[
        label('采用',48,34,19,green),
        label(offer,264,34,fit(offer,264,20,12)),
      ]).style({width:322,height:36,borderRadius:8,focusable:true,background:{normal:low,focused:focus}})
        .onClick(()=>{if (s.partial===offer) s.usePartial()}),
      Row({align:'center',justify:'center'},[
        Text({str:'忽略',gravity:'center'}).style({width:60,height:34,fontSize:19,textColor:bright}),
      ]).style({width:62,height:36,borderRadius:8,focusable:true,background:{normal:low,focused:focus}})
        .onClick(()=>{if (s.partial===offer) s.dismissPartial()}),
      this.liveControl(),
    ]).style({width:W,height:36})
    const width=bar==='voice'?80:74
    return Row({justify:'between',align:'center'},[
      this.action(0,width),this.action(1,width),this.action(2,width),this.action(3,width),this.action(4,width),
      bar==='voice'?this.action(5,width):this.liveControl(),
    ]).style({width:W,height:36})
  }
  protected override buildContent():UI {
    this.setFocusWrapEnabled(true)
    return Column({align:'center'},[
      Space(5),
      Column({},[
        ForEach(this.frame,()=>this.content(),n=>n),
      ]).style({width:W,height:164}),
      Space(7),
      ForEach(this.footer,v=>this.controls(v.bar,v.offer),v=>v.key),
    ]).style({width:540,height:220,background:black})
  }
}
