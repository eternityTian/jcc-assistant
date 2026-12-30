import { Column, ForEach, Navigation, Row, Scroll, Space, Text, UIScene, navigationController,
  phoneShell, scrollController, state, type NavigationChange, type Size, type Timeout, type UI } from 'rapp'
import { session as s } from './session.ts'
import { match, comparison } from './match.ts'
import { library, voicePanel } from './library.ts'
import { CodeDesk } from './codes.ts'
import { BuildEditor } from './editor.ts'
import { HandPicker } from './picker.ts'
import { startDraft } from './draft.ts'
import { button, card, danger, full, gold, icon, ink, mint, muted, ratio, sea, text, white } from './palette.ts'
import type { Custom, Draft } from './personal.ts'

type Tab='board'|'library'|'codes'
const labels:Record<Tab,string>={board:'对局',library:'阵容库',codes:'导入'}

export class PhoneScene extends UIScene {
  private readonly chrome=state<number>([])
  private readonly frame=state<number>([])
  private readonly heard=state<{raw:string,summary:string,seq:number}>([])
  private clearHeard?:Timeout
  private scroll=scrollController()
  private readonly stack=navigationController({initialRoute:'home'})
  private readonly query=state('')
  private readonly codes=new CodeDesk((g,name,code)=>this.edit(g,name,code),(g,payload,picture)=>this.accept(g,payload,picture),()=>{
    if (this.tab==='codes' && !this.editor && !this.requested) {
      this.refresh()
      this.top()
    }
  })
  private readonly picker=new HandPicker(()=>this.closePicker(),(held,pivot)=>{
    this.picking=false
    s.matchHand(held,pivot)
  })
  private picking=false
  private sharing=0
  private requested?:Custom
  private editor?:BuildEditor
  private tab:Tab='board'
  private rev=0
  private small=false
  private short=false
  private previous=''
  private shell=''
  private displayed=''

  protected override onCreate() {
    super.onCreate()
    this.container.registerSceneCleanup(s.watchHeard((raw,summary)=>{
      this.clearTranscript()
      if (!raw || this.editor || this.requested || this.tab==='codes') return
      this.heard.set([{raw:raw.replace(/\s+/g,' ').slice(0,80),summary,seq:++this.rev}])
      this.clearHeard=setTimeout(()=>this.clearTranscript(),10000)
    }))
    this.container.registerSceneCleanup(()=>this.clearTranscript())
    this.container.registerSceneCleanup(s.subscribe(()=>this.sync()))
    this.container.registerSceneCleanup(phoneShell.onBack(()=>this.back()))
    this.container.registerSceneCleanup(()=>s.hidden('phone'))
    this.container.registerSceneCleanup(()=>this.editor?.dispose())
    this.container.registerSceneCleanup(()=>this.codes.dispose())
  }
  protected override onResize(size:Size) {
    const short=size.height<735
    const refit=this.picking && this.short!==short
    this.short=short
    if (this.small!==(size.width<380) || refit) {
      this.small=size.width<380
      this.refresh()
    }
  }
  private scrollTo(y:number) {
    try { this.scroll.scrollTo(y) } catch { /* A new scene starts at the top. */ }
  }
  private top() { this.scrollTo(0) }
  private clearTranscript() {
    if (this.clearHeard!==undefined) clearTimeout(this.clearHeard)
    this.clearHeard=undefined
    if (this.heard.get().length) this.heard.set([])
  }
  private sync() {
    if (this.editor || this.requested) return
    if (this.tab==='codes') {
      if (s.current.id!==this.sharing) this.refresh()
      return
    }
    if (this.picking && !s.voice) return
    this.picking=false
    let tab:Tab='board'
    if (s.page==='list') {
      tab='library'
      this.query.set(s.query)
    }
    this.tab=tab
    this.refresh()
  }
  private refresh() {
    const shell=this.editor?'edit':this.picking?'hand':this.requested?'confirm':this.tab
    const path=[shell,s.page,s.current.id,s.query,s.offset,s.filter,!!s.voice].join('|')
    const heading=(this.editor?'编辑阵容':'金铲铲助手')
    const back=!!this.editor || !!this.requested || this.picking || this.tab!=='board' || s.page==='compare'||!!s.voice
    const target=this.editor?'draft':back?'secondary':'home'
    if (this.stack.current().name!==target) {
      if (target==='home') this.stack.reset('home')
      else if (this.stack.stack().at(-2)?.name===target) this.stack.pop()
      else this.stack.push(target)
    }
    if (this.shell!==heading+back) {
      this.shell=heading+back
      void phoneShell.setPage(heading,back).catch(()=>{})
    }
    const tabs=shell+(s.liveSource??'')
    if (this.previous!==tabs) {
      this.previous=tabs
      this.chrome.set([++this.rev])
    }
    this.frame.set([++this.rev])
    if (path!==this.displayed) {
      this.displayed=path
      this.top()
    }
  }
  private select(tab:Tab) {
    this.clearTranscript()
    if (this.tab==='codes' && tab!=='codes') this.codes.dispose()
    this.picking=false
    this.requested=undefined
    if (tab==='codes') {
      if (s.voice) s.cancel()
      this.codes.reopen()
      this.tab=tab
      this.refresh()
    } else {
      this.tab=tab
      if (tab==='board') s.show('board')
      else s.browse('推荐')
    }
  }
  private back() {
    if (this.editor) this.editor.back()
    else if (this.requested) { this.requested=undefined; this.refresh() }
    else if (this.picking) this.closePicker()
    else if (this.tab==='codes' && this.codes.back()) return
    else if (s.voice) s.cancel()
    else if (s.page==='compare' && this.tab==='board') s.show('list')
    else this.select('board')
  }
  private accept(g:Custom,payload?:string,picture?:boolean) {
    if (payload) s.openCode(payload,picture)
    else if (g.id<0) s.pick(g)
    else s.save(g)
    this.codes.clear()
    this.tab='board'
    this.sync()
  }
  private openPicker() {
    this.picker.enter()
    this.picking=true
    this.refresh()
  }
  private closePicker() {
    this.picking=false
    this.sync()
  }
  private resume() {
    const pending=s.draft
    if (!pending) return
    const base=startDraft(s.custom.find(item=>item.id===pending.id))
    base.gameCode=pending.gameCode
    base.officialId=pending.officialId
    this.launchEditor(base,pending)
  }
  private edit(g?:Custom,title?:string,code?:string) {
    const base=startDraft(g,title,code)
    if (s.draft) {
      if (base.id<0 && base.id===s.draft.id) return this.resume()
      this.requested=base
      this.refresh()
    } else this.launchEditor(base)
  }
  private confirmDraft(next:Custom) {
    return Column({},[
      text('有未完成的草稿',22),Space(12),
      text('继续编辑「'+(s.draft?.title||'未命名阵容')+'」，或放弃这份草稿再编辑「'+(next.name||'新阵容')+'」。',16,muted),
      Space(18),button('继续旧草稿',()=>this.resume(),full,mint,ink),
      Space(12),button('放弃旧草稿并继续',()=>{ s.stash(); this.launchEditor(next) },full,card,danger),
      Space(12),button('返回',()=>this.back(),full,card,muted),
    ]).style({width:full})
  }
  private launchEditor(base:Custom,pending?:Draft) {
    this.requested=undefined
    this.editor=new BuildEditor(base,changed=>{
      this.editor?.dispose()
      this.editor=undefined
      if (!changed && this.tab==='codes') {
        this.codes.reopen()
        this.refresh()
      } else {
        if (changed) this.codes.clear()
        this.tab='board'
        this.sync()
      }
    },()=>this.top(),pending)
    this.refresh()
  }
  private nav(tab:Tab) {
    const on=this.tab===tab
    return Column({align:'center',justify:'center'},[
      Row({align:'center',justify:'center'},[
        s.continuous?Space(0):icon(tab+(on?'_active':''),19),Space(s.continuous?0:7),
        Text({str:labels[tab],maxLines:1}).style({fontSize:16,textColor:on?gold:muted}),
      ]).style({width:full,height:38}),
      Row({}).style({width:32,height:3,borderRadius:2,background:on?gold:ink}),
    ]).style({width:ratio(s.continuous?.22:.33),height:full}).onClick(()=>this.select(tab))
  }
  private tabs() {
    if (this.editor) return Space(0)
    return Row({justify:'between',align:'center'},[
      this.nav('board'),this.nav('library'),this.nav('codes'),
      s.continuous?button(s.liveSource==='phone'?'手机 · 停止':'眼镜 · 停止',()=>s.stopContinuous(),ratio(.32),sea,mint,34,14):Space(0),
    ]).style({width:full,height:ratio(.073)})
  }
  private view():UI {
    if (this.editor) return this.editor.render(this.small)
    if (this.requested) return this.confirmDraft(this.requested)
    if (this.picking) return this.picker.render(this.small||this.short)
    if (this.tab==='codes') {
      this.sharing=s.current.id
      return this.codes.render(this.small)
    }
    if (s.voice) return voicePanel()
    if (this.tab==='library') return library(this.query,()=>this.select('codes'),()=>this.openPicker(),this.small)
    if (s.page==='compare' && s.preview) return comparison(this.small,s.preview)
    return match(this.small,()=>this.edit(s.current),()=>this.select('codes'),()=>this.openPicker())
  }
  private scene():UI {
    this.scroll=scrollController()
    return Column({},[
      ForEach(this.chrome,()=>this.tabs(),v=>v),
      Scroll({controller:this.scroll},[
        Column({},[
          ForEach(this.heard,note=>Column({},[
            Column({},[
              text('听到「'+note.raw+'」',15,white),Space(4),
              text(note.summary,14,mint),
            ]).style({width:full,padding:12,background:sea,borderRadius:12}).onClick(()=>this.clearTranscript()),
            Space(10),
          ]).style({width:full}),note=>note.seq),
          ForEach(this.frame,()=>Column({},[
            s.warning?text(s.warning,14,danger):Space(0),
            !this.editor && !this.requested && !this.picking && s.draft && !s.voice?Column({},[
              button('继续编辑草稿  ·  '+(s.draft.title||'未命名阵容'),()=>this.resume(),full,sea,mint),
              Space(12),
            ]).style({width:full}):Space(0),
            this.view(),
          ]).style({width:full}),v=>v),
        ]).style({width:full,padding:{top:14,left:18,right:18,bottom:20}}),
      ]).style({width:full,height:ratio(.927)}),
    ]).style({width:full,height:full,background:ink,padding:{bottom:48}})
  }
  protected override buildContent():UI {
    return Navigation({controller:this.stack,keepAliveDepth:0},{
      home:()=>this.scene(),
      secondary:()=>this.scene(),
      draft:()=>this.scene(),
    }).onEvent('change',e=>{
      if ((e.data as NavigationChange).reason!=='back') return
      this.back()
      // If there are unsaved edits, remain in the editor's confirmation view.
      if (this.editor) this.refresh()
    }).style({width:full,height:full})
  }
}
