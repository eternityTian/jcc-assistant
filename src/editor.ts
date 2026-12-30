import { Column, ForEach, Row, Space, state, textFieldController, type UI } from 'rapp'
import { session as s, phases } from './session.ts'
import { roster, shortName } from './search.ts'
import { DraftBoard, parseGear } from './draft.ts'
import { maxCarriers, validate, type Custom, type Draft } from './personal.ts'
import { button, card, danger, full, gold, grid, headerChip, ink, input, line, mint, muted, panel, ratio, sea, soft, text, white } from './palette.ts'

export class BuildEditor {
  private readonly base:Custom
  private readonly layout:DraftBoard
  private readonly title=state('')
  private readonly traits=state('')
  private readonly unit=state('')
  private readonly gear=Array.from({length:maxCarriers},()=>state(''))
  private readonly gearRows=state([3])
  private readonly notes=phases.map(()=>state(''))
  private readonly alert=state('')
  private readonly fieldError=state('')
  private readonly refresh=state([0])
  private readonly chooser=state([0])
  private readonly frame=state([0])
  private readonly completed:(changed:boolean)=>void
  private readonly top:()=>void
  private readonly initial:string
  private entry=textFieldController()
  private serial=0
  private page=0
  private tab=0
  private phase=0
  private small=false
  private guard=''
  private entries:string[]
  private readonly disposers:(()=>void)[]=[]
  private restored=false

  constructor(g:Custom,completed:(changed:boolean)=>void,top:()=>void,draft?:Draft) {
    this.base=g
    this.layout=new DraftBoard(g)
    this.title.set(g.name)
    this.traits.set(g.traits)
    const rows=draft?.gear ?? g.gear.map(([hero,items])=>hero+' '+items)
    rows.forEach((value,i)=>this.gear[i].set(value))
    this.gearRows.set([Math.max(3,rows.length)])
    const sections=[g.when,...g.stages,g.tip]
    sections.forEach((v,i)=>this.notes[i].set(v))
    this.completed=completed
    this.top=top
    this.entries=[...new Set([...s.all.slice(0,12).flatMap(x=>x.gear.map(p=>p[0])),...roster])]
    this.initial=this.signature()
    if (draft) {
      this.restored=true
      this.title.set(draft.title)
      this.traits.set(draft.traits)
      this.unit.set(draft.unit)
      this.layout.board=draft.board.map(([n,h])=>[n,h])
      draft.notes.forEach((v,i)=>this.notes[i].set(v))
      this.tab=draft.tab
      this.phase=draft.phase
    }
    for (const field of [this.title,this.traits,this.unit,...this.gear,...this.notes]) {
      this.disposers.push(field.subscribe(()=>this.stash()))
    }
  }
  dispose() {
    for (const off of this.disposers.splice(0)) off()
  }
  private stash() {
    if (this.initial===this.signature() && !this.restored) return s.stash()
    s.stash({
      id:this.base.id,gameCode:this.base.gameCode,officialId:this.base.officialId,title:this.title.get(),traits:this.traits.get(),
      board:this.layout.board,gear:this.gear.slice(0,this.gearRows.get()[0]).map(v=>v.get()),notes:this.notes.map(v=>v.get()),
      unit:this.unit.get(),tab:this.tab,phase:this.phase,
    })
  }
  private signature() {
    return JSON.stringify([this.title.get(),this.layout.board,this.gear.map(v=>v.get()),this.traits.get(),this.notes.map(v=>v.get()),this.unit.get()])
  }
  private update() {
    this.frame.set([++this.serial])
    this.top()
  }
  back() {
    if (this.guard) { this.guard=''; this.update() }
    else if (this.restored || this.initial!==this.signature()) { this.guard='cancel'; this.update() }
    else this.completed(false)
  }
  private go(i:number) { this.tab=i; this.alert.set(''); this.stash(); this.update() }
  private jump(phase:number) { this.phase=phase; this.stash(); this.update() }
  private save() {
    const clean=(v:string)=>v.trim().replace(/[\r\n\t]+/g,' ')
    const notes=this.notes.map(v=>clean(v.get()))
    try {
      if (this.unit.get().trim()) {
        if (this.tab!==0) this.go(0)
        throw Error('还有英雄名没放入棋盘，请点放置或清空输入')
      }
      const g:Custom={
        id:this.base.id,
        name:clean(this.title.get()),
        traits:clean(this.traits.get()),
        gameCode:this.base.gameCode,
        officialId:this.base.officialId,
        board:this.layout.board.slice().sort((a,b)=>a[0]-b[0]),
        gear:parseGear(this.gear.map(v=>v.get())),
        when:notes[0],stages:[notes[1],notes[2],notes[3]],tip:notes[4],
      }
      validate(g)
      s.save(g,true)
      this.completed(true)
    } catch(e) {
      this.alert.set(e instanceof Error?e.message:'保存失败，请检查输入')
      this.top()
    }
  }
  private gridChange() {
    this.fieldError.set('')
    this.refresh.set([++this.serial])
    this.chooser.set([++this.serial])
    this.stash()
  }
  private clearGear(unit:string) {
    if (!unit || this.layout.board.some(x=>x[1]===unit)) return
    for (const field of this.gear) {
      const name=field.get().trim().split(/[\s+，,、；;:：/]+/)[0]
      if (shortName(name)===unit) field.set('')
    }
  }
  private put(value:string) {
    try {
      this.clearGear(this.layout.put(value))
      this.unit.set('')
      void this.entry.blur().catch(()=>{})
      this.gridChange()
    } catch (e) {
      this.fieldError.set(e instanceof Error?e.message:'请检查英雄名')
    }
  }
  private board() {
    const b=this.layout
    const hero=b.unit
    const pos=b.selected
    const hint=pos<0?b.board.length+' / 12 人   ·   点棋子再点另一格可调位':
      (Math.floor(pos/7)+1)+' 排 '+(pos%7+1)+' 列   ·   '+(hero||'空位')
    return Column({},[
      grid({board:b.board,gear:[]},this.small,false,pos,i=>{b.tap(i);this.gridChange()}),Space(4),
      Row({align:'center',justify:'between'},[
        line(hint,13,muted,ratio(hero ? .66 : 1)),
        hero?button('移除',()=>{ this.clearGear(b.remove());this.gridChange() },ratio(.3),panel,danger,36,14):Space(0),
      ]).style({width:full,height:38}),
    ]).style({width:full,background:card,padding:9,borderRadius:16})
  }
  private rosterRow(from:number) {
    return Row({justify:'between'},[
      ForEach(this.entries.slice(from,from+5),name=>{
        const placed=this.layout.board.some(x=>x[1]===name)
        return button(name,()=>this.put(name),ratio(.187),placed?sea:card,placed?mint:soft,39,this.small?12:14)
      },v=>v),
    ]).style({width:full,height:45})
  }
  private rosterPicker() {
    const pages=Math.ceil(this.entries.length/15)
    const turn=(by:number)=>{
      this.page=(this.page+pages+by)%pages
      this.chooser.set([++this.serial])
    }
    const i=this.page*15
    return Column({},[
      Row({align:'center',justify:'between'},[
        line('选英雄    '+(this.page+1)+' / '+pages,15,white,ratio(.46)),
        button('上页',()=>turn(-1),ratio(.24),panel,muted,37,14),
        button('下页',()=>turn(1),ratio(.24),panel,soft,37,14),
      ]).style({width:full}),Space(10),
      this.rosterRow(i),this.rosterRow(i+5),this.rosterRow(i+10),
      Space(8),text('不选格会参考预装站位自动放置。选中有人的格子再添加会替换英雄，同时清除原英雄的装备。',13,muted),
    ]).style({width:full})
  }
  private placement() {
    this.entry=textFieldController()
    const add=()=>this.put(this.unit.get())
    return Column({},[
      input(this.title,'阵容名，最多 10 字',10),Space(12),
      Row({justify:'between',align:'center'},[
        input(this.unit,'输入英雄名，多个用空格分开',80,1,this.entry,add,ratio(.76)),
        button('放置',add,ratio(.22),sea,mint,48),
      ]).style({width:full}),
      Space(6),text(this.fieldError,14,danger),
      ForEach(this.refresh,()=>this.board(),v=>v),
      Space(12),
      ForEach(this.chooser,()=>this.rosterPicker(),v=>v),
    ]).style({width:full})
  }
  private equipment() {
    return Column({},[
      input(this.traits,'核心羁绊   如 6护卫 2古典乐',16),Space(16),
      text('英雄名和装备以空格分隔，首行为主力。',14,muted),Space(8),
      ForEach(this.gearRows,count=>Column({},[
        ForEach(this.gear.slice(0,count),(field,i)=>Column({},[
          Row({justify:'between',align:'center'},[
            input(field,i?'第 '+(i+1)+' 名英雄与装备':'狗头 泰坦 饮血 泰坦',24,1,undefined,undefined,ratio(.76)),
            i===0?line('主力',14,gold,ratio(.22),'center'):
              button('设主力',()=>{
                const value=field.get()
                if (!value.trim()) return this.alert.set('请先填入主力的英雄名和装备')
                this.alert.set('')
                field.set(this.gear[0].get())
                this.gear[0].set(value)
              },ratio(.22),sea,mint,42,14),
          ]).style({width:full}),Space(10),
        ]).style({width:full}),(_,i)=>i),
        count<maxCarriers ? button('添加出装英雄',()=>this.gearRows.set([count+1]),full,sea,mint,40) : Space(0),
        Space(12),
      ]).style({width:full}),n=>n),
      text('已上场   '+(this.layout.board.map(t=>t[1]).join('  ')||'暂无英雄'),14,mint),Space(12),
      text('装备可留空，每名上场英雄限填一行，装备限 15 字。',14,muted),
    ]).style({width:full})
  }
  private strategy() {
    const i=this.phase
    const hint=['什么情况下玩','开局留牌与升级','何时搜牌和追星','高费替换与变阵','对位和其他提醒'][i]
    return Column({},[
      Row({justify:'between'},[
        ForEach(['开局','前期','中期','后期','技巧'],(name,n)=>
          button(name,()=>this.jump(n),ratio(.19),i===n?sea:card,i===n?mint:soft,40,14),v=>v),
      ]).style({width:full}),
      Space(14),
      Row({justify:'between',align:'center'},[
        line(phases[i],17,white,ratio(.45)),line('选填  ·  每段最多 38 字',13,muted,ratio(.55),'end'),
      ]).style({width:full}),
      Space(8),input(this.notes[i],hint,38,3),Space(12),
      button(i===4?'回到开局':'下一段  ·  '+phases[i+1],
        ()=>this.jump((i+1)%phases.length),full,card,mint),
    ]).style({width:full})
  }
  private confirm() {
    const del=this.guard==='delete'
    return Column({},[
      text(del?'删除「'+this.base.name+'」？':'放弃这次编辑？',22),Space(12),
      text(del?'将移除本机上的这套自建阵容、收藏和关联编号。':'本次未保存的调整将丢失。',15,muted),Space(20),
      button('继续编辑',()=>this.back()),Space(12),
      button(del?'确认删除':'放弃修改',()=>{
        if (del) s.remove(this.base.id)
        else s.stash()
        this.completed(del)
      },full,card,danger),
    ]).style({width:full})
  }
  private content():UI {
    if (this.guard) return this.confirm()
    const editing=this.base.id<0
    return Column({},[
      Row({align:'center',justify:'between'},[
        button('取消',()=>this.back(),ratio(.21),card,soft),
        line(editing?'编辑阵容':'新建阵容',18,white,ratio(.40),'center'),
        button('保存选用',()=>this.save(),ratio(.34),gold,ink),
      ]).style({width:full}),
      Space(12),
      Row({justify:'between'},[
        headerChip('站位',this.tab===0,()=>this.go(0),ratio(.32)),
        headerChip('装备',this.tab===1,()=>this.go(1),ratio(.32)),
        headerChip('运营',this.tab===2,()=>this.go(2),ratio(.32)),
      ]).style({width:full}),
      Space(6),text(this.alert,14,danger),Space(6),
      this.restored?text('已恢复本机草稿，保存后更新眼镜。',14,mint):Space(0),
      this.tab===0?this.placement():this.tab===1?this.equipment():this.strategy(),
      Space(16),
      this.tab<2?button(this.tab===0?'继续填装备':'继续填运营',()=>this.go(this.tab+1),full,sea,mint):
        button('保存并选用',()=>this.save(),full,gold,ink),
      Space(12),
      editing?button('删除自建阵容',()=>{this.guard='delete';this.update()},full,card,danger):Space(0),
      Space(90),
    ]).style({width:full})
  }
  render(small:boolean):UI {
    this.small=small
    return Column({},[ForEach(this.frame,()=>this.content(),v=>v)]).style({width:full})
  }
}
