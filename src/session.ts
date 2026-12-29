import type { SpeechRecognition } from 'rapp'
import type { Guide } from './model.ts'
import { guides, featured } from './catalog.ts'
import { search, pivots, tokens, type Match } from './search.ts'
import { readProfile, validate, maxCustom, type Custom } from './personal.ts'
import { listen, type Mic, type Recording } from './voice.ts'

export const phases=['开局条件','前期过渡','中期搜牌','后期成型','实战技巧']
export type Page='board'|'gear'|'plan'|'list'|'compare'
export type Filter='推荐'|'全部'|'收藏'|'自建'|'最近'|'转阵'
type Write = (snapshot:string)=>Promise<void>
export function phaseText(g:Guide, i:number) { return [g.when,...g.stages,g.tip][i] || '可在手机编辑这套阵容，补充本阶段思路' }
export function boardCell(g:Pick<Guide,'board'>,pos:number,mirror=false) {
  const cell = mirror ? pos+6-(pos%7)*2 : pos
  return g.board.find(([p])=>p===cell)?.[1] ?? ''
}
export function pageTitle(page:Page) {
  return {board:'站位',gear:'装备',plan:'运营',list:'选阵',compare:'转阵'}[page]
}
export class Session {
  private readonly listeners=new Set<()=>void>()
  private data=readProfile(null)
  private write?:Write
  private saving=Promise.resolve()
  private asr?:SpeechRecognition
  private recording?: Recording
  source?:Mic
  alternative?:Mic
  voice=''
  ready=false
  warning=''
  page:Page='board'
  mirror=false
  phase=0
  filter:Filter='推荐'
  query=''
  offset=0
  compareIndex=0
  private list:Match[]=[]
  private resultPage:Page='board'
  get current(): Custom { return this.all.find(g=>g.id===this.data.active) ?? guides[0] }
  get all(): Custom[] { return [...this.data.custom,...guides] }
  get custom() { return this.data.custom }
  get favorites() { return this.data.favorites }
  get matches() { return this.list }
  get preview() { return this.list[this.compareIndex]?.guide }
  get recordingNow() { return this.recording!==undefined }
  get isPivot() { return this.filter==='转阵' }
  get total() { return Math.max(1,Math.ceil(this.list.length/3)) }
  get visible() { return this.list.slice(this.offset,this.offset+3) }
  get currentPage() { return 1 + this.offset/3 }

  load(raw:string|null,write:Write,asr?:SpeechRecognition) {
    this.asr=asr
    try { this.data=readProfile(raw); this.write=write }
    catch { this.warning='本机记录读取失败，本次修改仅在当前会话有效' }
    this.list=this.results('推荐')
  }
  subscribe(fn:()=>void) {
    this.listeners.add(fn)
    fn()
    return ()=>{ this.listeners.delete(fn) }
  }
  private emit() { for (const fn of this.listeners) fn() }
  private persist() {
    const write=this.write
    if (!write) return
    const snapshot=JSON.stringify(this.data)
    this.saving=this.saving.then(()=>write(snapshot)).then(()=>{
      if (this.warning) { this.warning=''; this.emit() }
    }).catch(()=>{ this.warning='保存失败，本次修改可能丢失'; this.emit() })
  }
  flush() { return this.saving }
  private resetVoice() {
    this.recording?.cancel()
    this.recording=undefined
    this.source=undefined
    this.alternative=undefined
    this.voice=''
    this.ready=false
  }
  cancel() { this.resetVoice(); this.emit() }
  hidden(target:string) { if (this.source===target && this.recording) this.cancel() }
  speak(source: Mic) {
    if (this.recording) {
      if (this.ready) this.recording.stop()
      return
    }
    this.resetVoice()
    if (!this.asr) {
      this.voice='语音暂时不可用，可在手机输入'
      this.emit()
      return
    }
    this.source=source
    this.recording=listen(this.asr,source,(caption,ready)=>{
      this.voice=caption; this.ready=ready; this.emit()
    },(text,error,alternative)=>{
      this.resetVoice()
      this.alternative=alternative
      if (error) { this.voice=error; this.emit() }
      else this.command(text)
    })
    this.voice='准备收音'
    this.emit()
  }
  results(filter:Filter, q=''): Match[] {
    if (filter==='转阵') return pivots(this.current,this.all,q)
    const ids=filter==='收藏'?this.favorites:filter==='最近'?this.data.history:filter==='推荐'?featured:null
    const pool=filter==='自建'?this.custom:ids?ids.flatMap(id=>this.all.filter(g=>g.id===id)):this.all
    return q.trim() ? search(q,pool) : pool.map(guide=>({guide,score:0,hits:[],reason:guide.traits}))
  }
  pick(g:Guide,page:Page='board',phase=0) {
    this.resetVoice()
    if (this.data.active!==g.id) this.mirror=false
    this.data.active=g.id
    this.data.history=[g.id,...this.data.history.filter(id=>id!==g.id)].slice(0,10)
    this.phase=phase
    this.page=page
    this.persist()
    this.emit()
  }
  show(page:Page,phase=this.phase) {
    this.resetVoice(); this.page=page; this.phase=phase; this.emit()
  }
  toggleMirror() { this.mirror=!this.mirror; this.show('board') }
  favorite(id=this.data.active) {
    this.data.favorites=this.favorites.includes(id)?this.favorites.filter(n=>n!==id):[id,...this.favorites]
    if (this.filter==='收藏') {
      this.list=this.results('收藏',this.query)
      this.offset=Math.min(this.offset,(this.total-1)*3)
    }
    this.persist()
    this.emit()
  }
  save(build:Custom) {
    validate(build)
    if (build.id<0 && !this.custom.some(item=>item.id===build.id)) throw Error('这套阵容已删除，请重新创建')
    if (build.gameCode && this.custom.some(item=>item.id!==build.id && item.gameCode===build.gameCode))
      throw Error('该编号已绑定到另一套自建阵容')
    if (build.id>=0 && this.custom.length>=maxCustom) throw Error('已达自建上限，请先清理旧阵容')
    const id=build.id<0 ? build.id : Math.min(0,...this.custom.map(g=>g.id))-1
    const item={...build,id}
    this.data.custom=[item,...this.custom.filter(g=>g.id!==id)]
    this.mirror=false
    this.pick(item)
  }
  remove(id:number) {
    if (!this.custom.some(g=>g.id===id)) return
    this.data.custom=this.custom.filter(g=>g.id!==id)
    this.data.favorites=this.favorites.filter(n=>n!==id)
    this.data.history=this.data.history.filter(n=>n!==id)
    this.list=this.list.filter(m=>m.guide.id!==id)
    this.offset=Math.min(this.offset,(this.total-1)*3)
    if (this.data.active===id) this.pick(guides[0])
    else { this.persist(); this.show('board') }
  }
  browse(filter: Filter, query='', resultPage:Page='board',phase=0) {
    this.resetVoice()
    this.page='list'
    this.filter=filter
    this.query=query.trim().slice(0,80)
    this.offset=0; this.compareIndex=0
    this.resultPage=resultPage
    this.phase=phase
    this.list=this.results(filter,this.query)
    this.emit()
  }
  turn(by:number) {
    if (this.page==='plan') this.phase=(this.phase+by+phases.length)%phases.length
    else if (this.page==='compare' && this.list.length) {
      this.compareIndex=(this.compareIndex+by+this.list.length)%this.list.length
      this.offset=Math.floor(this.compareIndex/3)*3
    } else if (this.page==='list') this.offset=(this.offset+by*3+this.total*3)%(this.total*3)
    this.emit()
  }
  go(i:number) {
    this.offset=Math.max(0,Math.min(this.total-1,Math.floor(i/3)))*3
    this.emit()
  }
  choose(i:number) {
    if (!this.list[i]) return
    if (this.isPivot) { this.compareIndex=i; this.show('compare') }
    else this.pick(this.list[i].guide,this.resultPage,this.phase)
  }
  compare(g:Guide) {
    this.filter='转阵'; this.query=''
    this.list=this.results('转阵')
    const i=this.list.findIndex(m=>m.guide.id===g.id)
    if (i<0) return this.show('board')
    this.offset=Math.floor(i/3)*3
    this.choose(i)
  }

  // Both real transcripts and the phone's text-command field use this path.
  command(input:string) {
    this.resetVoice()
    const s=input.trim().replace(/[。！？，、.?!,\s]/g,'').slice(0,80)
    if (!s) return this.browse('全部')
    if (/^(返回|回到站位|收起|返回站位|退出搜索)$/.test(s)) return this.show('board')
    if (/^(翻转|左右翻转|换边|镜像|切换镜像|镜像站位)$/.test(s)) return this.toggleMirror()
    if (/^(我的收藏|看收藏|收藏夹)$/.test(s)) return this.browse('收藏')
    if (/^(我的阵容|自建阵容)$/.test(s)) return this.browse('自建')
    if (/^(最近|最近使用)$/.test(s)) return this.browse('最近')
    if (/^(推荐|推荐阵容|热门阵容)$/.test(s)) return this.browse('推荐')
    if (/^(阵容|全部|全部阵容|阵容库|换阵容)$/.test(s)) return this.browse('全部')
    if (/^(收藏|加入收藏|取消收藏)$/.test(s)) {
      if (this.favorites.includes(this.data.active)!==s.startsWith('取消')) return this.emit()
      return this.favorite()
    }
    if (/^(上一|下一)(页|段|步|套|个)$/.test(s)) return this.turn(s[0]==='上'?-1:1)
    if (this.page==='list') {
      const match=s.match(/^(?:选择?|看|打开)?第?([一二三123])(?:个|套)?$/)
      if (match) return this.choose(this.offset+('一二三123'.indexOf(match[1])%3))
    }
    if (this.page==='compare' && /^(换成这套|选用|使用|切换)$/.test(s) && this.preview) return this.pick(this.preview)
    const phase = [/开局|起手|条件/,/前期|过渡|[二2]阶段/,/中期|搜牌|[三3]阶段/,/后期|成型|[四五45]阶段/,/细节|技巧|对位/].findIndex(re=>re.test(s))
    const target: Page=/装备|出装|怎么出|怎么给/.test(s)?'gear':phase>=0 || /运营|怎么[玩打]|思路/.test(s)?'plan':'board'
    const q=s.replace(/怎么转阵容|可以转什么|转阵容|转阵|换阵|转什么|帮我|给我|查一下|搜索|推荐|打开|看看|看一下|当前|这套|这个|站位|位置|出装|怎么出|怎么给|运营|怎么[玩打]|思路|开局|起手|条件|前期|过渡|中期|搜牌|后期|成型|[二三四五2345]阶段|细节|技巧|对位|阵容/g,'')
      .replace(/装备(?!多)/g,'').replace(/^(请|看|查|找|搜|我要|我想|的)+|的$/g,'')
    if (/转阵|换阵|转什么/.test(s)) return this.browse('转阵',tokens(q).length?q:'')
    if (!q && (target!=='board' || /站位|位置/.test(s))) return this.show(target,Math.max(phase,0))
    const matches=search(q||s,this.all)
    const best=matches[0]
    if (best && (best.score>=150 || matches.length===1 || target!=='board' || /站位|位置/.test(s)))
      return this.pick(best.guide,target,Math.max(phase,0))
    this.browse('全部',q||s,target,Math.max(phase,0))
  }
}

export const session = new Session()
