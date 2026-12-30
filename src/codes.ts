import { Column, ForEach, Row, Space, clipboard, compress, files, state, textFieldController, type UI } from 'rapp'
import { session as s } from './session.ts'
import { dataVersion, officialDate } from './data/public.ts'
import { search } from './search.ts'
import { pickScreenshot } from './vision/photo.ts'
import { recognize, type Scan } from './vision/recognize.ts'
import { decode, exportBuild, gameCount, maxShareLength, official, palmCount, photoSource, pictured, publicationBuild, type Custom, type Decoded } from './personal.ts'
import { button, card, danger, full, gold, grid, ink, input, line, mint, muted, panel, ratio, rule, sea, section, soft, text, white } from './palette.ts'

type Edit=(guide?:Custom,title?:string,code?:string)=>void
type Preview=Decoded | {kind:'photo',guide:Custom,scan:Scan}

export class CodeDesk {
  private readonly draft=state('')
  private readonly feedback=state('')
  private readonly preview=state<number>([])
  private readonly copyState=state('')
  private result?:Preview
  private revision=0
  private choice=0
  private busy=false
  private controller=textFieldController()
  private readonly edit:Edit
  private readonly accept:(g:Custom,payload?:string,withDiagram?:boolean)=>void
  private readonly reveal:()=>void

  constructor(edit:Edit,accept:(g:Custom,payload?:string,withDiagram?:boolean)=>void,reveal:()=>void) {
    this.edit=edit
    this.accept=accept
    this.reveal=reveal
  }
  private reset() {
    this.result=undefined
    this.choice=0
    this.feedback.set('')
    this.preview.set([])
  }
  reopen() {
    this.copyState.set('')
    if (this.result) {
      if (this.result.kind!=='photo') this.result=decode(this.draft.get(),s.custom)
      this.preview.set([++this.revision])
    }
  }
  clear() {
    this.reset()
    this.draft.set('')
    this.copyState.set('')
  }
  private read(automatic=false) {
    if (this.result?.kind==='photo' && !automatic) {
      void this.controller.blur().catch(()=>{})
      return
    }
    const result=decode(this.draft.get(),s.custom)
    if (automatic && result.kind==='invalid') return this.reset()
    void this.controller.blur().catch(()=>{})
    this.feedback.set('')
    this.result=result
    this.choice=0
    this.preview.set([++this.revision])
  }
  private async paste() {
    if (this.busy) return
    this.busy=true
    const before=this.draft.get()
    try {
      const value=await clipboard.read()
      if (before!==this.draft.get()) return
      this.reset()
      if (!value?.trim()) this.feedback.set('剪贴板里没有文字')
      else if (value.length>maxShareLength) this.feedback.set('内容过长，请只粘贴一条阵容码')
      else {
        this.draft.set(value)
        this.read()
      }
    } catch { this.feedback.set('无法读取剪贴板，请长按输入框手动粘贴') }
    finally { this.busy=false }
  }
  private async copy(value:string,what:string) {
    if (this.busy) return
    this.busy=true
    try {
      await clipboard.write(value)
      this.copyState.set('已复制'+what)
    } catch { this.copyState.set('复制失败，请检查手机剪贴板权限') }
    finally { this.busy=false }
  }
  private async photo(title:string,code:string) {
    if (this.busy) return
    this.busy=true
    const before=this.result
    this.feedback.set('正在读取所选图片…')
    try {
      await this.controller.blur().catch(()=>{})
      const im=await pickScreenshot(files,compress)
      if (before!==this.result) return
      this.feedback.set('')
      if (!im) return
      const scan=recognize(im)
      const guide:Custom={id:0,name:title||'截图阵容',board:scan.board,gear:scan.gear,
        traits:'',when:'',stages:['','',''],tip:'',gameCode:code}
      this.result={kind:'photo',guide,scan}
      this.preview.set([++this.revision])
      this.reveal()
    } catch(e) {
      if (before!==this.result) return
      const error=e instanceof Error?e.message:''
      const detail=String(e)+' '+(typeof e==='object' && e && 'code' in e ? e.code : '')
      this.feedback.set(/CANCEL/i.test(detail)?'':
        /UNSUPPORTED|not a function/i.test(detail)?'当前雷鸟版本暂不能选图，请手动补录':
        /^(没认出|无法读取|图片太小|图片过大)/.test(error)?error:'没有读到图片，请换一张 PNG 或 JPG 截图')
    } finally {this.busy=false}
  }

  private view(small:boolean):UI {
    const r=this.result
    if (!r) return Space(0)
    if (r.kind==='invalid') return text(r.message,15,danger)
    if (r.kind==='unknown') {
      const candidates=r.title?search(r.title,s.all).filter((m,_,matches)=>
        !matches[0].named || m.named).slice(0,2):[]
      return Column({},[
        line(r.title || '未收录的阵容码',19,gold),Space(8),
        text('只识别到编号，未查到棋盘。可在游戏内导入后，选一张完整的 4×7 横屏站位截图。核对保存后，再贴这个码就能打开。',15,soft),
        Space(12),button('选棋盘截图识别',()=>void this.photo(r.title,r.gameCode),full,gold,ink),
        Space(6),text('试用功能 · 仅在本机识别所选图片，需核对结果',13,muted),
        Space(12),button('手动补录',()=>this.edit(undefined,r.title,r.gameCode),full,sea,mint),
        Space(10),candidates.length ? text('也可从相似阵容开始编辑，站位和装备需核对。',14,muted) : Space(0),
        ForEach(candidates,m=>Column({},[
          Space(10),
          button('套用「'+m.guide.name+'」',()=>this.edit(m.guide,r.title,r.gameCode)),
        ]).style({width:full}),m=>m.guide.id),
      ]).style({width:full,padding:14,background:card,borderRadius:16})
    }
    if (r.kind==='published' && r.options.length>1 && !this.choice) {
      return Column({},[
        line('这个掌盟短码有多套攻略',18,gold),Space(6),
        text('每套站位和装备不同，请选一套预览。',14,soft),
        ForEach(r.options,(option,i)=>Column({},[
          Space(10),button(option.name+'  ·  '+option.gear[0][0],()=>{
            this.choice=i+1
            this.preview.set([++this.revision])
          },full,sea,mint),
        ]).style({width:full}),p=>p.ref),
      ]).style({width:full,padding:14,background:card,borderRadius:16})
    }
    const p=r.kind==='published' ? r.options[this.choice-1]??r.options[0] : undefined
    const saved=p?.ref[0]==='q'?s.custom.find(g=>g.officialId===p.ref):undefined
    const diagram=r.kind==='known'?r.diagram:undefined
    const base=r.kind==='published'?saved??publicationBuild(p!):r.guide
    const g:Custom=diagram && !this.choice?pictured(base,diagram):base
    const open=r.kind==='known'||!!saved
    const hint=r.kind==='photo'?'图片识别草稿 · 保存前请逐格核对英雄和装备':
      r.kind==='custom'?'助手码  ·  可编辑后保存':
      r.kind==='published'?r.short?'掌盟攻略  ·  腾讯官网 '+officialDate+(saved?'  ·  已保存':''):
        '金铲铲大数据  ·  '+dataVersion+'  ·  按完整编号匹配':
      r.local?'本机已绑定的自建阵容':diagram?
        this.choice?'林小北 S19 · 整理版站位和推荐装备':photoSource(diagram):
        '林小北 #762 · 按原文的手游建议，采用永恩主力版'
    return Column({},[
      Row({justify:'between',align:'center'},[
        line(g.name,g.name.length>8?(small?13:15):g.name.length>7?17:20,gold,ratio(.60)),
        line(g.board.length+(diagram && !this.choice?' 格':' 人')+' · '+g.gear.length+' 人带装',13,muted,ratio(.40),'end'),
      ]).style({width:full}),Space(5),text(hint,14,soft),Space(6),
      grid(r.kind==='photo' && r.scan.unsure.length?{
        ...g,board:[...g.board,...r.scan.unsure.map((n):[number,string]=>[n,'?'])],
      }:g,small),Space(10),
      r.kind==='photo'?Column({},[
        Row({justify:'between'},[
          button('重新选图',()=>void this.photo(g.name,g.gameCode!),ratio(.40)),
          button('核对并编辑',()=>this.edit(g,g.name,g.gameCode),ratio(.57),gold,ink),
        ]).style({width:full}),
        Space(8),
        text((g.gear.length>1?'点「设主力」切换金色高亮。':'')+
          (r.scan.partial.length?'请补查'+r.scan.partial.join('、')+'的装备。':'')+
          (r.scan.unsure.length?'「?」是看不清的格子，编辑时请补全。':''),14,soft),
      ]).style({width:full}):Row({justify:'between'},[
        button(open?'复制并编辑':'先编辑',()=>this.edit(g,g.name,open?'':g.gameCode),ratio(.46)),
        button(open?'打开阵容':'保存并使用',()=>{
          try { this.accept(g,r.kind==='known'?r.payload:undefined,!!diagram && !this.choice) }
          catch(e) { this.feedback.set(e instanceof Error?e.message:'保存失败') }
        },ratio(.51),gold,ink),
      ]).style({width:full}),
      diagram?button(this.choice?'切回原文配图':'对照整理版攻略',()=>{
        this.choice=this.choice?0:1
        this.preview.set([++this.revision])
      },full,card,mint,40,14):Space(0),
      r.kind==='published' && r.options.length>1?button('查看同码的其他攻略',()=>{
        this.choice=0
        this.preview.set([++this.revision])
      },full,card,mint,40,14):Space(0),
      Space(10),rule(),Space(6),
      g.gear.length?Column({},[
        ForEach(g.gear,([hero,items],i)=>Row({align:'center'},[
          line(hero,15,i===0?gold:mint,ratio(.22)),text(items,15,white,ratio(r.kind==='photo'?.56:.78)),
          r.kind!=='photo'?Space(0):i===0?line('主力',14,gold,ratio(.22),'center'):
            button('设主力',()=>{
              if (r!==this.result || this.busy) return
              this.result={...r,guide:{...g,gear:[g.gear[i],...g.gear.filter((_,n)=>n!==i)]}}
              this.preview.set([++this.revision])
            },ratio(.22),sea,mint,34,13),
        ]).style({width:full,padding:{top:4,bottom:4}}),([hero])=>hero),
      ]).style({width:full}):text('这套阵容没有记录装备',14,muted),
    ]).style({width:full,padding:12,background:card,borderRadius:16})
  }
  render(small:boolean) {
    const g=s.current
    const share=s.share
    const palm=official(g.officialId)
    this.controller=textFieldController()
    return Column({},[
      section('导入阵容码','游戏码 '+gameCount+' · 掌盟 '+palmCount),
      Space(3),
      text('仅已收录的 S19 码可自动显示站位和装备。',14,muted),
      Space(9),
      input(this.draft,'粘贴游戏码、掌盟短码或 JCC1 助手码',maxShareLength,2,this.controller)
        .onEvent('textChange',()=>this.read(true)),
      Space(10),
      Row({justify:'between'},[
        button('清空',()=>this.clear(),ratio(.20),card,muted),
        button('从剪贴板导入',()=>void this.paste(),ratio(.46),sea,mint),
        button('解析',()=>this.read(),ratio(.30),gold,ink),
      ]).style({width:full}),
      Space(8),text(this.feedback,14,danger),
      ForEach(this.preview,()=>this.view(small),v=>v),
      Space(14),rule(),Space(16),
      section('自建阵容','本机已有 '+s.custom.length+' 套'),Space(10),
      Row({justify:'between'},[
        button('新建空白阵容',()=>this.edit(),ratio(.48)),
        button(g.id<0?'编辑当前':'从当前复制',()=>this.edit(g),ratio(.49),sea,mint),
      ]).style({width:full}),
      Space(22),
      Column({},[
        line('分享  ·  '+g.name,17,white),Space(9),
        text('助手码保留每格站位和文字攻略，供其他金铲铲助手导入。',14,muted),
        Space(10),button('复制助手码',()=>void this.copy(exportBuild(g),'助手码'),full,panel,white),
        Space(12),
        share?Column({},[
          text(g.id<0?'绑定的原始游戏码不会随本机编辑更新。':'原始游戏码可粘贴回游戏，内容以游戏内展示为准。',14,muted),
          Space(10),button('复制原始游戏码',()=>void this.copy(share,'游戏码'),full,panel,white),
        ]).style({width:full}):palm?Column({},[
          text('原始短码用于掌上英雄联盟，不含本机编辑。',14,muted),Space(8),
          button('复制掌盟短码',()=>void this.copy(palm.code,'掌盟短码'),full,panel,white),
        ]).style({width:full}):text('此阵容没有关联游戏码。',14,muted),
        Space(8),text(this.copyState,14,mint),
      ]).style({width:full,padding:16,background:card,borderRadius:18}),
      Space(22),
    ]).style({width:full})
  }
}
