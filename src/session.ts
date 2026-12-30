import type { SpeechRecognition, Timeout } from 'rapp'
import type { Guide } from './model.ts'
import { guides, featured } from './catalog.ts'
import { explicitBuild, search, pivots, tokens, suggestedMode, type Match } from './search.ts'
import { readProfile, validate, maxCustom, decode, gameShare, official, pictured, type Custom, type Draft } from './personal.ts'
import { diagrams } from './data/diagrams.ts'
import { continuousSpeech, listen, type LiveStatus, type Mic, type Recording, type VoiceFailure } from './voice.ts'
import { available, type Loadout } from './data/options.ts'
import { cleanHand, handMatches, handMode } from './hand.ts'
import { Dialogue } from './dialogue.ts'
import { restoreGameName } from './speech-names.ts'

export const phases=['开局条件','前期过渡','中期搜牌','后期成型','实战技巧']
export type Page='board'|'quick'|'strip'|Loadout|'plan'|'list'|'compare'
export type Filter='推荐'|'全部'|'收藏'|'自建'|'最近'|'转阵'
type Write = (snapshot:string)=>Promise<void>
export function phaseText(g:Guide, i:number) { return [g.when,...g.stages,g.tip][i] || '可在手机编辑这套阵容，补充本阶段思路' }
export function boardCell(g:Pick<Guide,'board'>,pos:number,mirror=false) {
  const cell = mirror ? pos+6-(pos%7)*2 : pos
  return g.board.find(([p])=>p===cell)?.[1] ?? ''
}
function resolvePage(page:Page,id:number):Page {
  if ((page==='emblem'||page==='relic') && !available(id).includes(page)) return 'gear'
  return page
}
export class Session {
  private readonly listeners=new Set<()=>void>()
  private data=readProfile(null)
  private write?:Write
  private saving=Promise.resolve()
  private asr?:SpeechRecognition
  private recording?: Recording
  private sceneVisible=(_target:Mic)=>true
  private endLive?:()=>void
  liveSource?:Mic
  private readonly liveListeners=new Set<(value:string)=>void>()
  private readonly heardListeners=new Set<(heard:string,summary:string)=>void>()
  private revision=0
  private liveLabel=''
  private dialogue?:Dialogue
  get continuous() { return !!this.endLive }
  source?:Mic
  alternative?:Mic
  private retry?:{source:Mic,continuous:boolean}
  interrupted=false
  partial=''
  private offerTimeout?:Timeout
  voice=''
  ready=false
  warning=''
  page:Page='board'
  slot=0
  mirror=false
  phase=0
  gearPage=0
  get gearPages() { return Math.max(1,Math.ceil(this.current.gear.length/3)) }
  filter:Filter='推荐'
  query=''
  hand:string[]=[]
  offset=0
  compareIndex=0
  private list:Match[]=[]
  private resultPage:Page='board'
  private resultPhase=0
  get diagram() { return diagrams[this.data.variants?.[this.data.active]??''] }
  get showingDiagram() { return !!this.data.showDiagram && !!this.diagram }
  get current(): Custom {
    const base=this.all.find(g=>g.id===this.data.active) ?? guides[0]
    return this.showingDiagram?pictured(base,this.diagram):base
  }
  get all(): Custom[] { return [...this.data.custom,...guides] }
  get custom() { return this.data.custom }
  get share() { return gameShare(this.current,this.data.variants?.[this.current.id]) }
  get draft() { return this.data.draft }
  get favorites() { return this.data.favorites }
  get matches() { return this.list }
  get preview() { return this.list[this.compareIndex]?.guide }
  get recordingNow() { return this.recording!==undefined }
  get isPivot() { return this.filter==='转阵' }
  get glancing() { return this.page==='quick'||this.page==='strip' }
  get total() { return Math.max(1,Math.ceil(this.list.length/3)) }
  get visible() { return this.list.slice(this.offset,this.offset+3) }
  get currentPage() { return 1 + this.offset/3 }

  load(raw:string|null,write:Write,asr?:SpeechRecognition,visible?:(target:Mic)=>boolean) {
    this.asr=asr
    if (visible) this.sceneVisible=visible
    try { this.data=readProfile(raw); this.write=write }
    catch { this.warning='本机记录读取失败，本次修改仅在当前会话有效' }
    this.list=this.results('推荐')
  }
  subscribe(fn:()=>void) {
    this.listeners.add(fn)
    fn()
    return ()=>{ this.listeners.delete(fn) }
  }
  private emit() { this.revision++; for (const fn of this.listeners) fn() }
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
    this.retry=undefined
    this.interrupted=false
    this.clearOffer()
    this.voice=''
    this.ready=false
  }
  watchLive(fn:(value:string)=>void) {
    this.liveListeners.add(fn)
    fn(this.liveLabel)
    return ()=>{this.liveListeners.delete(fn)}
  }
  watchHeard(fn:(heard:string,summary:string)=>void) {
    this.heardListeners.add(fn)
    return ()=>{this.heardListeners.delete(fn)}
  }
  private report(heard='',summary='') {
    if (heard && !this.sceneVisible('phone')) return
    for (const fn of this.heardListeners) fn(heard,summary)
  }
  private spoken(text:string,live=false) {
    if (this.partial && live) this.dismissPartial()
    const before=this.revision
    this.command(restoreGameName(text,this.custom),live)
    let result=''
    if (before===this.revision) result='没听出游戏指令，已保留当前画面'
    else if (this.page==='list') result=(this.isPivot?'转阵':'匹配')+'候选  '+this.matches.length+' 套'
    else if (this.page==='compare') result='转阵预览  '+(this.preview?.name??'')
    else {
      const pages:Partial<Record<Page,string>>={board:'站位',gear:'装备',relic:'神器',emblem:'转职',plan:phases[this.phase]}
      result=this.current.name+'  ·  '+(pages[this.page]??this.current.gear[this.slot]?.[0]??'速览')
    }
    this.report(text,result)
  }
  private setLiveLabel(label:LiveStatus|'') {
    if (this.liveLabel===label) return
    this.liveLabel=label
    for (const fn of this.liveListeners) fn(label)
  }
  private failure(outcome:VoiceFailure,source:Mic,continuous:boolean) {
    this.retry={source,continuous}
    this.alternative=outcome.alternative
    this.interrupted=outcome.reason==='gap'||outcome.reason==='asr'
    this.partial=outcome.partial??''
    this.voice=this.partial?'收音中断，只听到以下内容':outcome.error
  }
  startContinuous(source:Mic='glasses') {
    if (this.continuous || this.recording) return
    this.resetVoice()
    const visible=()=>this.sceneVisible('glasses') && (source==='glasses'||this.sceneVisible('phone'))
    if (!this.asr || !visible()) {
      this.failure({error:!this.asr?'语音暂时不可用，可在手机输入':'请在眼镜打开助手后再试'},source,true)
      return this.emit()
    }
    this.dialogue=new Dialogue()
    if (this.page==='list') this.dialogue.hand=[...this.hand]
    this.dialogue.focus(this.current,this.glancing?this.slot:0)
    this.liveSource=source
    this.endLive=continuousSpeech(this.asr,source,visible,label=>this.setLiveLabel(label),
      text=>this.spoken(text,true),text=>this.offer(text),error=>this.stopContinuous(error))
    this.setLiveLabel('准备中')
    this.emit()
  }
  stopContinuous(error?:VoiceFailure) {
    if (!this.endLive) return
    const end=this.endLive
    const source=this.liveSource
    this.endLive=undefined
    this.liveSource=undefined
    end()
    this.setLiveLabel('')
    this.report()
    this.dialogue=undefined
    this.clearOffer()
    if (error && source) this.failure(error,source,true)
    this.emit()
  }
  cancel() {
    if (this.continuous) return this.stopContinuous()
    this.resetVoice()
    this.emit()
  }
  hidden(target:string) {
    if (target==='phone') this.report()
    if (target===this.liveSource || target==='glasses' && (this.continuous || this.partial)) this.cancel()
    else if (this.source===target && this.recording) this.cancel()
  }
  private clearOffer() {
    if (this.offerTimeout!==undefined) clearTimeout(this.offerTimeout)
    this.offerTimeout=undefined
    this.partial=''
  }
  private offer(text:string) {
    this.clearOffer()
    this.partial=text
    this.offerTimeout=setTimeout(()=>this.dismissPartial(),8000)
    this.report(text,'只收到片段，可在眼镜上点「采用」')
    this.emit()
  }
  dismissPartial() {
    if (!this.partial) return
    this.clearOffer()
    this.report()
    this.emit()
  }
  usePartial() {
    if (!this.partial || !(this.interrupted || this.continuous)) return
    this.spoken(this.partial,this.continuous)
  }
  retryVoice() {
    if (this.alternative) return this.speak(this.alternative)
    const retry=this.retry
    if (retry?.continuous) this.startContinuous(retry.source)
    else this.speak(retry?.source??'phone')
  }
  speak(source: Mic) {
    if (this.continuous) return this.stopContinuous()
    if (this.recording) {
      if (this.ready) this.recording.stop()
      return
    }
    this.resetVoice()
    if (!this.asr) {
      this.failure({error:'语音暂时不可用，可在手机输入'},source,false)
      this.emit()
      return
    }
    this.source=source
    this.recording=listen(this.asr,source,(caption,ready)=>{
      this.voice=caption; this.ready=ready; this.emit()
    },outcome=>{
      this.resetVoice()
      if ('text' in outcome) return this.spoken(outcome.text)
      this.failure(outcome,source,false)
      this.emit()
    })
    this.voice=source==='glasses'?'正在连接眼镜麦克风':'正在准备手机收音'
    this.emit()
  }
  results(filter:Filter, q=''): Match[] {
    if (filter==='转阵') return pivots(this.current,this.all,q)
    const ids=filter==='收藏'?this.favorites:filter==='最近'?this.data.history:filter==='推荐'?featured:null
    const pool=filter==='自建'?this.custom:ids?ids.flatMap(id=>this.all.filter(g=>g.id===id)):this.all
    return q.trim() ? search(q,pool) : pool.map(guide=>({guide,score:0,hits:[],reason:guide.traits}))
  }
  pick(g:Guide,page:Page='board',phase=0,withDiagram=false) {
    this.resetVoice()
    this.dialogue?.focus(g,0)
    if (this.data.active!==g.id) this.mirror=false
    this.data.active=g.id
    if (withDiagram && this.diagram) this.data.showDiagram=true
    else delete this.data.showDiagram
    this.data.history=[g.id,...this.data.history.filter(id=>id!==g.id)].slice(0,10)
    this.phase=phase
    this.slot=0
    this.gearPage=0
    this.page=resolvePage(page,g.id)
    this.persist()
    this.emit()
  }
  openCode(payload:string,withDiagram=true) {
    const decoded=decode(payload,this.custom)
    if (decoded.kind!=='known') throw Error('原阵容已变化，请重新解析')
    if (!decoded.local) (this.data.variants??={})[decoded.guide.id]=decoded.payload
    this.mirror=false
    this.pick(decoded.guide,'board',0,withDiagram && !!decoded.diagram)
  }
  toggleDiagram() {
    const token=this.data.variants?.[this.data.active]
    if (token && this.diagram) this.openCode(token,!this.showingDiagram)
  }
  show(page:Page,phase=this.phase) {
    this.resetVoice()
    if (page==='gear' && this.page!=='gear') this.gearPage=this.glancing ? Math.floor(this.slot/3) : 0
    if(page==='quick'||page==='strip') this.slot=0
    this.page=resolvePage(page,this.current.id)
    this.phase=phase
    this.emit()
  }
  glance(slot:number,collapsed=this.page==='strip') {
    const count=this.current.gear.length
    this.resetVoice()
    this.slot=count?(slot%count+count)%count:0
    this.dialogue?.focus(this.current,this.slot)
    this.page=collapsed?'strip':'quick'
    this.emit()
  }
  foldBoard() { this.glance(this.slot,this.page!=='strip') }
  toggleMirror() {
    this.mirror=!this.mirror
    if(this.glancing) this.glance(this.slot)
    else this.show('board')
  }
  favorite(id=this.data.active) {
    this.data.favorites=this.favorites.includes(id)?this.favorites.filter(n=>n!==id):[id,...this.favorites]
    if (this.filter==='收藏') {
      this.list=this.results('收藏',this.query)
      this.offset=Math.min(this.offset,(this.total-1)*3)
    }
    this.persist()
    this.emit()
  }
  stash(draft?:Draft) {
    if (!draft && !this.data.draft) return
    this.data.draft=draft
    this.persist()
  }
  save(build:Custom,fromEditor=false) {
    validate(build)
    if (build.id<0 && !this.custom.some(item=>item.id===build.id)) throw Error('这套阵容已删除，请重新创建')
    if (build.gameCode) {
      const code=decode(build.gameCode,this.custom)
      if(code.kind==='known' && code.guide.id!==build.id) throw Error('该编号已绑定到另一套阵容')
      if(code.kind!=='unknown' && code.kind!=='known' && !(code.kind==='published' && !code.short))
        throw Error('游戏编号无效，请重新导入')
    }
    if (build.officialId) {
      if (build.gameCode || !official(build.officialId)) throw Error('掌盟出处无效，请重新导入')
      if (this.custom.some(item=>item.officialId===build.officialId && item.id!==build.id))
        throw Error('已保存这份掌盟攻略，请重新解析')
    }
    if (build.id>=0 && this.custom.length>=maxCustom) throw Error('已达自建上限，请先清理旧阵容')
    const id=build.id<0 ? build.id : Math.min(0,...this.custom.map(g=>g.id))-1
    const item={...build,id}
    if (fromEditor) delete this.data.draft
    this.data.custom=[item,...this.custom.filter(g=>g.id!==id)]
    this.mirror=false
    this.pick(item)
  }
  remove(id:number) {
    if (!this.custom.some(g=>g.id===id)) return
    if (this.data.draft?.id===id) delete this.data.draft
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
    this.hand=[]
    this.query=query.trim().slice(0,80)
    this.offset=0; this.compareIndex=0
    this.resultPage=resultPage==='board' ? suggestedMode(this.query)??resultPage : resultPage
    this.resultPhase=phase
    this.list=this.results(filter,this.query)
    this.emit()
  }
  matchHand(items:string[],pivot=false) {
    const held=cleanHand(items)
    if (this.dialogue) this.dialogue.hand=[...held]
    if (!held.length) return this.browse(pivot?'转阵':'推荐')
    this.resetVoice()
    this.page='list'
    this.filter=pivot?'转阵':'全部'
    this.hand=held
    this.query=held.join('、')
    this.offset=0
    this.compareIndex=0
    this.resultPhase=0
    this.resultPage=handMode(held)
    this.list=handMatches(held,this.all,pivot?this.current:undefined)
    this.emit()
  }
  turn(by:number) {
    if (this.page==='plan') this.phase=(this.phase+by+phases.length)%phases.length
    else if (this.page==='gear') this.gearPage=(this.gearPage+by+this.gearPages)%this.gearPages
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
    const match=this.list[i]
    if (!match) return this.emit()
    if (this.isPivot) { this.compareIndex=i; this.show('compare') }
    else this.pick(match.guide,this.hand.length?handMode(match.hits):this.resultPage,this.resultPhase)
  }
  compare(g:Guide) {
    this.filter='转阵'; this.query='';this.hand=[]
    this.list=this.results('转阵')
    const i=this.list.findIndex(m=>m.guide.id===g.id)
    if (i<0) return this.show('board')
    this.offset=Math.floor(i/3)*3
    this.choose(i)
  }

  // Both real transcripts and the phone's text-command field use this path.
  command(input:string,live=false) {
    this.resetVoice()
    let s=input.trim().replace(/[。！？，、.?!,\s“”「」]/g,'').slice(0,80)
      .replace(/^(?:小雷|雷鸟|金铲铲助手|麻烦|请帮我|帮我|请|我想要|我要|我想)+/,'')
      .replace(/(前|中|后)(七|7|其|棋)(?=的|运营|思路|怎么|$)/,'$1期')
      .replace(/狗[投头]诉了$/,'狗头速览')
      .replace(/站位和装备|装备和站位|[速诉素塑苏][览揽兰蓝懒]|实战模式/g,'速览')
      .replace(/单行(?:模式|出装|显示|装备)?|只看一行|收起棋盘|精简模式|缩成一行/g,'单行')
      .replace(/站为|战位|站味|占位/g,'站位').replace(/装被|装背|装配$/g,'装备')
      .replace(/转正$|转站$/g,'转阵')
    if (live && this.dialogue && !explicitBuild(s,this.all)) {
      const step=this.dialogue.parse(s,this.current,this.isPivot && (this.page==='list'||this.page==='compare'))
      if (step.kind==='kit') return this.glance(step.slot,false)
      if (step.kind==='hand') return this.matchHand(step.items,step.pivot)
      s=step.value
    }
    if (!s) return live?undefined:this.browse('全部')
    if (this.glancing && /^(?:打开|切换到|切换|进入|看)?(?:单行|收起)$/.test(s)) return this.glance(this.slot,true)
    if (this.glancing && /^(?:展开|展开棋盘|展开站位|恢复棋盘|速览)$/.test(s)) return this.glance(this.slot,false)
    if (/^(返回|回到站位|收起|返回站位|退出搜索|原阵容|返回原阵容|菜单|展开菜单|退出速览)$/.test(s)) return this.show('board')
    if (this.glancing && /^(上一|下一|上|下)(位|个|英雄|个英雄)$/.test(s))
      return this.glance(this.slot+(s[0]==='上'?-1:1))
    if (/^(还原|还原站位|取消镜像)$/.test(s)) {
      this.mirror=false
      return this.glancing?this.glance(this.slot):this.show('board')
    }
    if (/^(翻转|左右翻转|换边|左右换边|镜像|切换镜像|镜像站位|站位镜像)$/.test(s)) return this.toggleMirror()
    if (/^(我的收藏|看收藏|收藏夹)$/.test(s)) return this.browse('收藏')
    if (/^(我的阵容|自建阵容)$/.test(s)) return this.browse('自建')
    if (/^(最近|最近使用)$/.test(s)) return this.browse('最近')
    if (/^(推荐|推荐阵容|阵容推荐|热门阵容|有什么阵容|玩什么|推荐一下阵容)$/.test(s)) return this.browse('推荐')
    if (/^(?:看|看看|查看|打开|搜)?(阵容|全部|全部阵容|阵容库|换阵容|搜索)$/.test(s)) return this.browse('全部')
    if (/^(收藏|加入收藏|取消收藏)$/.test(s)) {
      if (this.favorites.includes(this.data.active)!==s.startsWith('取消')) return this.emit()
      return this.favorite()
    }
    if (/^(上一|下一|上|下)(页|段|步|套|个)$/.test(s)) {
      const by=s[0]==='上'?-1:1
      if (/套$/.test(s) && this.page!=='compare' && this.page!=='list') {
        const index=this.list.findIndex(m=>m.guide.id===this.current.id)
        const pool=index<0?this.all:this.list.map(m=>m.guide)
        const i=pool.findIndex(g=>g.id===this.current.id)
        return this.pick(pool[(i+by+pool.length)%pool.length])
      }
      return this.turn(by)
    }
    if (this.page==='list') {
      const match=s.match(/^(?:选择?|看|打开)?第?([一二三123])(?:个|套)?$/)
      if (match) return this.choose(this.offset+('一二三123'.indexOf(match[1])%3))
    }
    if (this.page==='compare' && /^(换成这套|选用|使用|切换|选这套|用这套|就这套|确认换阵)$/.test(s) && this.preview) return this.pick(this.preview)
    const phase = [/开局|起手|条件/,/前期|过渡|[二2]阶段/,/中期|搜牌|[三3]阶段/,/后期|成型|[四五45]阶段/,/细节|技巧|对位/].findIndex(re=>re.test(s))
    const target:Page=/单行/.test(s)?'strip':/速览/.test(s)?'quick':/神器/.test(s)?'relic':/转职|纹章/.test(s)?'emblem':
      /装备|出装|怎么出|怎么给|怎么穿/.test(s)?'gear':phase>=0 || /运营|怎么[玩打]|思路/.test(s)?'plan':'board'
    const q=s.replace(/怎么转阵容?|可以转什么|转阵容|转阵|换阵|转什么|怎么转(?!职)|能转|想转|转哪套|帮我|给我|查一下|搜索|推荐|打开|看看|看一下|当前|这套|这个|站位|位置|出装|怎么出|怎么给|怎么穿|怎么[玩打]|运营|思路|开局|起手|条件|前期|过渡|中期|搜牌|后期|成型|[二三四五2345]阶段|细节|技巧|对位|阵容|可选|备选|神器|看什么|怎么办|怎么|给谁/g,'')
      .replace(/进入|单行|速览|装备(?!多)/g,'').replace(/^(?:请|看下|查看|看|查|找|搜|我要|我想|讲讲|说说|的)+|(?:的|一下|呢|吧|吗)+$/g,'')
    const topic=q.replace(/(?:转职|纹章)$/,'').replace(/的$/,'')
    const isPivot=/转阵|换阵|转什么|怎么转(?!职)|能转|想转|转哪套/.test(s)
    if (isPivot) return this.browse('转阵',tokens(q).length||this.custom.some(g=>q.includes(g.name))?q:'')
    if (!topic && (target!=='board' || /站位|位置/.test(s))) return this.show(target,Math.max(phase,0))
    if ((this.page==='list'||this.page==='compare') && this.isPivot && /我有|来[了牌]|抽到|手上|拿到/.test(s))
      return this.browse('转阵',q)
    const query=(suggestedMode(q)==='emblem'?q:topic)||s
    const matches=search(query,this.all)
    const best=matches[0]
    if (live && !best) return
    const intent=suggestedMode(query)??target
    const direct=/站位|位置/.test(s) || target!=='board' && !suggestedMode(query)
    if (best && (best.named || matches.length===1 || direct && !live))
      return this.pick(best.guide,intent,Math.max(phase,0))
    this.browse('全部',query,intent,Math.max(phase,0))
  }
}

export const session = new Session()
