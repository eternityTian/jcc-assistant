import { Column, ForEach, Row, Scroll, Space, Text, UIScene, phoneShell, scrollController, state, type Size, type UI } from 'rapp'
import { session as s } from './session.ts'
import { match, comparison } from './match.ts'
import { library, voicePanel } from './library.ts'
import { CodeDesk } from './codes.ts'
import { BuildEditor } from './editor.ts'
import { startDraft } from './draft.ts'
import { danger, full, gold, icon, ink, muted, ratio, text } from './palette.ts'
import type { Custom } from './personal.ts'

type Tab='board'|'library'|'codes'
const labels:Record<Tab,string>={board:'对局',library:'阵容库',codes:'阵容码'}

export class PhoneScene extends UIScene {
  private readonly chrome=state<number>([])
  private readonly frame=state<number>([])
  private readonly scroll=scrollController()
  private readonly query=state('')
  private readonly codes=new CodeDesk((g,name,code)=>this.edit(g,name,code),g=>this.accept(g))
  private editor?:BuildEditor
  private tab:Tab='board'
  private rev=0
  private small=false
  private previous=''
  private shell=''
  private displayed=''

  protected override onCreate() {
    super.onCreate()
    this.container.registerSceneCleanup(s.subscribe(()=>this.sync()))
    this.container.registerSceneCleanup(phoneShell.onBack(()=>this.back()))
    this.container.registerSceneCleanup(()=>s.hidden('phone'))
  }
  protected override onResize(size:Size) {
    if (this.small!==(size.width<380)) {
      this.small=size.width<380
      this.refresh()
    }
  }
  private top() {
    try { this.scroll.scrollTo(0) } catch { /* A new scene starts at the top. */ }
  }
  private sync() {
    if (this.editor || this.tab==='codes') return
    let tab:Tab='board'
    if (s.page==='list') {
      tab='library'
      this.query.set(s.query)
    }
    this.tab=tab
    this.refresh()
  }
  private refresh() {
    const shell=this.editor?'edit':this.tab
    const path=[shell,s.page,s.current.id,s.query,s.offset,s.filter,!!s.voice].join('|')
    const heading=(this.editor?'编辑阵容':'金铲铲助手')
    const back=!!this.editor || this.tab!=='board' || s.page==='compare'||!!s.voice
    if (this.shell!==heading+back) {
      this.shell=heading+back
      void phoneShell.setPage(heading,back).catch(()=>{})
    }
    if (this.previous!==shell) {
      this.previous=shell
      this.chrome.set([++this.rev])
    }
    this.frame.set([++this.rev])
    if (path!==this.displayed) {
      this.displayed=path
      this.top()
    }
  }
  private select(tab:Tab) {
    if (tab==='codes') {
      if (s.voice) s.cancel()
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
    else if (s.voice) s.cancel()
    else if (s.page==='compare' && this.tab==='board') s.show('list')
    else this.select('board')
  }
  private accept(g:Custom) {
    if (g.id===0) s.save(g)
    else s.pick(g)
    this.tab='board'
    this.sync()
  }
  private edit(g?:Custom,title?:string,code?:string) {
    this.editor=new BuildEditor(startDraft(g,title,code),()=>{
      this.editor=undefined
      if (this.tab==='codes' && s.page!=='board') this.refresh()
      else {
        this.tab='board'
        this.sync()
      }
    },()=>this.top())
    this.refresh()
  }
  private nav(tab:Tab) {
    const on=this.tab===tab
    return Column({align:'center',justify:'center'},[
      Row({align:'center',justify:'center'},[
        icon(tab+(on?'_active':''),19),Space(7),
        Text({str:labels[tab],maxLines:1}).style({fontSize:16,textColor:on?gold:muted}),
      ]).style({width:full,height:38}),
      Row({}).style({width:32,height:3,borderRadius:2,background:on?gold:ink}),
    ]).style({width:ratio(.33),height:full}).onClick(()=>this.select(tab))
  }
  private tabs() {
    if (this.editor) return Space(0)
    return Row({justify:'between',align:'center'},[
      this.nav('board'),this.nav('library'),this.nav('codes'),
    ]).style({width:full,height:ratio(.073)})
  }
  private view():UI {
    if (this.editor) return this.editor.render(this.small)
    if (this.tab==='codes') return this.codes.render(this.small)
    if (s.voice) return voicePanel()
    if (this.tab==='library') return library(this.query,()=>this.select('codes'),this.small)
    if (s.page==='compare' && s.preview) return comparison(this.small,s.preview)
    return match(this.small,()=>this.edit(s.current),()=>this.select('codes'))
  }
  protected override buildContent():UI {
    return Column({},[
      ForEach(this.chrome,()=>this.tabs(),v=>v),
      Scroll({controller:this.scroll},[
        Column({},[
          ForEach(this.frame,()=>Column({},[
            s.warning?text(s.warning,14,danger):Space(0),
            this.view(),
          ]).style({width:full}),v=>v),
        ]).style({width:full,padding:{top:14,left:18,right:18,bottom:24}}),
      ]).style({width:full,height:ratio(.927)}),
    ]).style({width:full,height:full,background:ink})
  }
}
