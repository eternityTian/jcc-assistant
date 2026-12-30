import { Column, ForEach, Row, Space, clipboard, state, textFieldController, type UI } from 'rapp'
import { session as s } from './session.ts'
import { codes } from './data/codes.ts'
import { search } from './search.ts'
import { decode, exportBuild, maxShareLength, type Custom, type Decoded } from './personal.ts'
import { button, card, danger, full, gold, grid, ink, input, line, mint, muted, panel, ratio, rule, sea, section, soft, text, white } from './palette.ts'

type Edit=(guide?:Custom,title?:string,code?:string)=>void

export class CodeDesk {
  private readonly draft=state('')
  private readonly feedback=state('')
  private readonly preview=state<number>([])
  private readonly copyState=state('')
  private result?:Decoded
  private revision=0
  private busy=false
  private controller=textFieldController()
  private readonly edit:Edit
  private readonly accept:(g:Custom,payload?:string)=>void

  constructor(edit:Edit,accept:(g:Custom,payload?:string)=>void) {
    this.edit=edit
    this.accept=accept
  }
  private reset() {
    this.result=undefined
    this.feedback.set('')
    this.preview.set([])
  }
  reopen() {
    this.copyState.set('')
    if (this.result) {
      this.result=decode(this.draft.get(),s.custom)
      this.preview.set([++this.revision])
    }
  }
  clear() {
    this.reset()
    this.draft.set('')
    this.copyState.set('')
  }
  private read() {
    void this.controller.blur().catch(()=>{})
    this.feedback.set('')
    this.result=decode(this.draft.get(),s.custom)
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

  private view(small:boolean):UI {
    const r=this.result
    if (!r) return Space(0)
    if (r.kind==='invalid') return text(r.message,15,danger)
    if (r.kind==='unknown') {
      const candidates=r.title?search(r.title,s.all).filter((m,_,matches)=>
        !matches[0].named || m.named).slice(0,2):[]
      return Column({},[
        line(r.title || '未知编号',19,gold),Space(8),
        text('本地没有收录这个编号。可以手动填写，或选一套相似阵容再校对。保存后这个码会关联到你的版本。',15,soft),
        Space(12),button('手动补录',()=>this.edit(undefined,r.title,r.gameCode),full,gold,ink),
        ForEach(candidates,m=>Column({},[
          Space(10),
          button('套用「'+m.guide.name+'」',()=>this.edit(m.guide,r.title,r.gameCode)),
        ]).style({width:full}),m=>m.guide.id),
      ]).style({width:full,padding:14,background:card,borderRadius:16})
    }
    const g=r.guide
    const hint=r.kind==='custom'?'助手码含站位、装备与运营，可继续编辑。':r.local?'已匹配本机绑定的自建阵容。':'按编号匹配到本地攻略，同玩法的不同版本共用整理后的站位。'
    return Column({},[
      line(g.name,21,gold),Space(6),text(hint,14,soft),Space(8),
      grid(g,small),Space(10),
      Row({justify:'between'},[
        button(r.kind==='custom'?'先编辑':'复制并编辑',()=>this.edit(g,g.name,''),ratio(.46)),
        button(r.kind==='custom'?'保存并使用':'打开阵容',()=>{
          try { this.accept(g,r.kind==='known'?r.payload:undefined) }
          catch(e) { this.feedback.set(e instanceof Error?e.message:'保存失败') }
        },ratio(.51),gold,ink),
      ]).style({width:full}),
    ]).style({width:full,padding:12,background:card,borderRadius:16})
  }
  render(small:boolean) {
    const g=s.current
    const share=s.share
    this.controller=textFieldController()
    return Column({},[
      section('导入阵容码','已收录 '+codes.length+' 个编号'),
      Space(6),
      text('支持金铲铲 S19 分享文本和本应用的 JCC1 助手码。',14,muted),
      Space(12),
      input(this.draft,'粘贴【阵容码】或 JCC1 助手码',maxShareLength,3,this.controller)
        .onEvent('textChange',()=>{ if (this.result) this.reset() }),
      Space(12),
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
        ]).style({width:full}):text('此阵容没有关联游戏码。',14,muted),
        Space(8),text(this.copyState,14,mint),
      ]).style({width:full,padding:16,background:card,borderRadius:18}),
      Space(22),
    ]).style({width:full})
  }
}
