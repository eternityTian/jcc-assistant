import { Column, Row, Space, Text, ForEach } from 'rapp'
import { session as s, phaseText, phases } from './session.ts'
import { citation } from './catalog.ts'
import { available, options, loadoutLabels, type Loadout } from './data/options.ts'
import { change } from './search.ts'
import { button, card, full, gold, grid, icon, ink, line, mint, muted, panel, ratio, rule, sea, section, soft, text, warm, white } from './palette.ts'
import type { Guide } from './model.ts'

function equipment(g:Guide,i:number) {
  const [unit,items]=g.gear[i]
  const parts=items.split(/\s+/)
  const chips=parts.length===3 && parts.every(v=>v.length<=4)
  return Row({align:'center',justify:'between'},[
    line(unit,16,i===0?gold:mint,ratio(.20)),
    chips?Row({align:'center',justify:'between'},[
      ForEach(parts,item=>Text({str:item,gravity:'center',maxLines:1}).style({
        width:ratio(.32),height:32,fontSize:15,textColor:white,background:panel,borderRadius:8,
      }),(_,n)=>n),
    ]).style({width:ratio(.79)}):line(items,15,soft,ratio(.79)),
  ]).style({width:full,height:42})
}

function stage(i:number) {
  const active=s.phase===i && s.page==='plan'
  return Column({},[
    Row({justify:'between',align:'center'},[
      line('0'+(i+1)+'    '+phases[i],15,active?mint:gold,ratio(.69)),
      line(active?'正在显示':'看这段  ›',13,active?mint:muted,ratio(.3),'end'),
    ]).style({width:full,height:32}),
    text(phaseText(s.current,i),16,soft),
    Space(14),rule(),
  ]).style({width:full,padding:{top:6}}).onClick(()=>s.show('plan',i))
}

function cast(title:string,on:boolean,click:()=>void) {
  return button(title,click,ratio(.235),on?sea:panel,on?mint:soft,42,15)
}

function items(g:Guide,type:Loadout) {
  const groups=available(g.id)
  return Column({},[
    Row({align:'center',justify:'between'},[
      line(type==='gear'?'核心装备':type==='relic'?'神器备选':'转职备选',18,white,ratio(.34)),
      groups.length>1?Row({align:'center',justify:'end'},[
        ForEach(groups,section=>button(loadoutLabels[section],()=>s.show(section),ratio(.313),
          section===type?warm:ink,section===type?gold:muted,39,14),v=>v),
      ]).style({width:ratio(.66)}):line('按携带者分配',13,muted,ratio(.60),'end'),
    ]).style({width:full,height:39}),
    Space(6),
    type!=='gear'?Column({},[
      ForEach(options[g.id]?.[type]??[],([hero,choices])=>Row({align:'center'},[
        line(hero,15,mint,ratio(.21)),
        text(choices.split(' ').join('  ·  '),15,soft,ratio(.79)),
      ]).style({width:full,padding:{top:8,bottom:8}}),(_,i)=>i),
      Space(4),text(type==='relic'?'有其中一件即可考虑，按来装调整。':'转职可能改变上场名单，按羁绊替换。',13,muted),
    ]).style({width:full}):
      g.gear.length?Column({},[
        ForEach(g.gear,(_,i)=>equipment(g,i),([name])=>name),
      ]).style({width:full}):text('还没有装备，编辑阵容即可添加。',14,muted),
  ]).style({width:full})
}

export function match(small:boolean,edit:()=>void,openCodes:()=>void) {
  const g=s.current
  const mode=s.page==='emblem'||s.page==='relic'?s.page:'gear'
  const starred=s.favorites.includes(g.id)
  return Column({},[
    Row({justify:'between',align:'center'},[
      line(g.name,g.name.length>7?22:28,white,ratio(.72)),
      button(starred?'已收藏':'收藏',()=>s.favorite(),ratio(.27),starred?warm:card,starred?gold:soft,40,14,starred?'star_active':'star'),
    ]).style({width:full}),
    Space(5),
    line(citation(g),13,muted),
    Space(16),
    Column({},[
      Row({align:'center',justify:'between'},[
        line(g.board.length+' 人   '+(g.traits || '自建阵容'),small?13:14,soft,ratio(.75)),
        button(s.mirror?'还原':'镜像',()=>s.toggleMirror(),ratio(.245),s.mirror?sea:card,mint,34,14,'mirror'),
      ]).style({width:full}),
      Space(5),grid(g,small,s.mirror),Space(8),
      Row({justify:'between',align:'center'},[
        line('上方为敌方',12,muted,ratio(.28)),
        line(g.gear.length?'主力  '+g.gear[0][0]:'',13,gold,ratio(.32),'end'),
        line(g.gear.length>1?'带装  '+g.gear.slice(1).map(t=>t[0]).join('、'):'',13,mint,ratio(.4),'end'),
      ]).style({width:full}),
    ]).style({width:full,background:card,borderRadius:20,padding:{left:11,right:11,top:8,bottom:13}}),
    Space(16),
    Row({align:'center',justify:'between'},[
      Row({align:'center'},[icon('glasses',21),Space(7),line('眼镜显示',16,white,ratio(.70))]).style({width:ratio(.55)}),
      button('手机语音',()=>s.speak('phone'),ratio(.38),mint,ink,38,15,'mic'),
    ]).style({width:full}),
    Space(10),
    Row({justify:'between'},[
      cast('站位',s.page==='board',()=>s.show('board')),
      cast('装备',s.page===mode,()=>s.show('gear')),
      cast('运营',s.page==='plan',()=>s.show('plan')),
      cast('转阵',false,()=>s.browse('转阵')),
    ]).style({width:full}),
    Space(18),
    items(g,mode),
    Space(18),section('运营思路','点段落投到眼镜'),
    Column({},[
      ForEach(phases,(_,i)=>stage(i),v=>v),
    ]).style({width:full}),
    Space(20),
    Row({justify:'between'},[
      button(g.id<0?'编辑阵容':'复制并编辑',edit,ratio(.485)),
      button('分享阵容码',openCodes,ratio(.485),sea,mint),
    ]).style({width:full}),
    Space(24),
  ]).style({width:full})
}
function diff(label:string,names:string[],color:number,empty:string) {
  return Row({align:'start'},[
    line(label,15,color,ratio(.19)),text(names.join('   ') || empty,16,white,ratio(.81)),
  ]).style({width:full,padding:{top:10,bottom:10}})
}
export function comparison(small:boolean,to:Guide) {
  const g=s.current
  const c=change(g,to)
  return Column({},[
    Row({align:'center',justify:'between'},[
      button('‹  转阵候选',()=>s.show('list'),ratio(.40),card,mint),
      line((s.compareIndex+1)+' / '+s.matches.length,14,muted,ratio(.52),'end'),
    ]).style({width:full}),
    Space(14),
    line('从 '+g.name+' 转入',14,muted),
    Space(4),
    line(to.name,25,white),
    Space(8),line(to.traits,14,gold),
    Space(10),
    Column({},[grid(to,small)]).style({width:full,padding:11,background:card,borderRadius:18}),
    Space(10),
    diff('保留',c.keep,mint,'没有共用的英雄'),
    diff('换下',c.drop,muted,'无人下场'),
    diff('补上',c.add,gold,'调整站位或装备'),
    Space(10),rule(),Space(10),
    text(to.when || '这套自建阵容没有填写开局条件。',15,soft),
    Space(14),
    Row({justify:'between'},[
      button('上一套',()=>s.turn(-1),ratio(.25)),
      button('选用这套',()=>s.pick(to),ratio(.45),gold,ink),
      button('下一套',()=>s.turn(1),ratio(.25)),
    ]).style({width:full}),
    Space(10),button('保留原阵容',()=>s.show('board'),full,card,muted),
  ]).style({width:full})
}
