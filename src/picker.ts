import { Column, ForEach, Row, Space, state, type UI } from 'rapp'
import { session as s } from './session.ts'
import { groupsFor, handLimit, handMatches, handTabs, type HandTab } from './hand.ts'
import { button, card, danger, full, gold, headerChip, ink, line, mint, muted, ratio, sea, soft, text, warm, white } from './palette.ts'

// Keep tentative taps on the phone. Only the two explicit search actions change the HUD.
export class HandPicker {
  private active:HandTab='英雄'
  private group=0
  private held:string[]=[]
  private revision=0
  private readonly serial=state([0])
  private small=false
  private hint=''
  private cancel:()=>void
  private apply:(held:string[],pivot:boolean)=>void

  constructor(cancel:()=>void,apply:(held:string[],pivot:boolean)=>void) {
    this.cancel=cancel
    this.apply=apply
  }
  enter() {
    this.hint=''
    this.active='英雄'
    this.group=0
    this.held=s.hand.slice()
  }
  get count() { return this.held.length }
  private update() { this.serial.set([++this.revision]) }
  private toggle(name:string) {
    this.hint=''
    if(this.held.includes(name)) this.held=this.held.filter(v=>v!==name)
    else if(this.count<handLimit) this.held.push(name)
    else this.hint='最多选 6 项，点已选内容可移除'
    this.update()
  }
  private search(pivot:boolean) {
    if(this.held.length) return this.apply(this.held.slice(),pivot)
    this.hint='请先选一名英雄或一件装备'
    this.update()
  }
  private choices(names:string[]) {
    const rows=Math.ceil(names.length/5)
    return Column({},[
      ForEach(Array.from({length:rows},(_,i)=>i),i=>
        Row({align:'center'},[
          ForEach(names.slice(i*5,i*5+5),name=>{
            const on=this.held.includes(name)
            const size=(name.length>3?13:15)-(this.small?1:0)
            return Column({align:'center'},[
              button(name,()=>this.toggle(name),ratio(.94),on?mint:card,on?ink:white,this.small?37:40,size),
            ]).style({width:ratio(.2)})
          },name=>name),
        ]).style({width:full,height:this.small?41:46}),i=>i),
    ]).style({width:full})
  }
  private selection(start:number) {
    return Row({align:'center'},[
      ForEach(this.held.slice(start,start+3),name=>Column({align:'center'},[
        button(name+' ×',()=>this.toggle(name),ratio(.95),warm,gold,this.small?30:37,this.small?12:14),
      ]).style({width:ratio(.333)}),v=>v),
    ]).style({width:full,height:this.small?33:41})
  }
  private content():UI {
    const groups=groupsFor(this.active,s.current)
    const suggestions=this.count?handMatches(this.held,s.all):[]
    const first=suggestions[0]
    const sameScore=suggestions.slice(0,2).filter(m=>m.hits.length===first.hits.length)
    const match=first?'匹配 '+first.hits.length+'/'+this.count+' 项   '+sameScore.map(m=>m.guide.name).join('  ·  '):''
    const tip=match||'按手里的英雄和装备推荐，可跨类别多选'
    const groupWidth=groups.length===2?.49:.19
    const gap=this.small?6:12
    const buttonHeight=this.small?44:48
    return Column({},[
      Row({align:'center',justify:'between'},[
        button('‹  返回',this.cancel,ratio(.23),card,soft,40,14),
        line('选来牌   '+this.count+' / '+handLimit,18,white,ratio(.49),'center'),
        button('清空',()=>{ this.held=[];this.hint='';this.update() },ratio(.23),card,muted,40,14),
      ]).style({width:full}),
      Space(gap),
      Column({justify:'center'},[
        this.count?this.selection(0):line('还没选来牌',16,soft,full,'center'),
        this.count>3?this.selection(3):Space(0),
        Space(this.small?2:6),
        line(this.hint||tip,this.small?12:14,this.hint?danger:first?mint:muted,full,'center'),
      ]).style({width:full,height:this.small?98:136,background:card,padding:this.small?5:10,borderRadius:16}),
      Space(gap),
      Row({justify:'between'},[
        ForEach([...handTabs],kind=>headerChip(kind,kind===this.active,()=>{
          this.active=kind; this.group=0; this.update()
        },ratio(.237)),v=>v),
      ]).style({width:full}),
      groups.length>1?Column({},[
        Space(this.small?4:8),
        Row({justify:'between'},[
          ForEach(groups,(group,i)=>button(group.name,()=>{this.group=i;this.update()},
            ratio(groupWidth),i===this.group?sea:ink,i===this.group?mint:muted,37,14),g=>g.name),
        ]).style({width:full}),
      ]).style({width:full}):Space(0),
      Space(this.small?4:8),this.choices(groups[this.group].values),Space(this.small?6:14),
      Row({justify:'between'},[
        button('找阵容',()=>this.search(false),ratio(.48),gold,ink,buttonHeight,16),
        button('看转阵',()=>this.search(true),ratio(.49),sea,mint,buttonHeight,16),
      ]).style({width:full}),
      Space(10),
      text('从「'+s.current.name+'」转阵，确认后才会切换。',14,muted),
    ]).style({width:full})
  }
  render(small:boolean) {
    this.small=small
    return Column({},[ForEach(this.serial,()=>this.content(),v=>v)]).style({width:full})
  }
}
