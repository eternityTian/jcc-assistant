import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as settle} from 'node:timers/promises'
import {Session,phaseText} from '../src/session.ts'
import {speechHint} from '../src/voice.ts'

const current={sessionId:'current',source:'phone'}
const active={...current,state:'recording'}
const complete={...current,state:'completed'}
const finished={...complete,text:'爵士天使装备'}
const capabilities={available:true,streaming:true,sources:['phone'],maxDurationMs:20000}
function setup(override={}) {
  const notices=new Map()
  const starts=[],finishes=[],cancels=[]
  const subscribe=key=>callback=>{
    notices.set(key,callback)
    return ()=>notices.delete(key)
  }
  const asr={
    capabilities:async()=>capabilities,
    start:async options=>{starts.push(options);return active},
    finish:async id=>{finishes.push(id);return finished},
    cancel:async id=>{cancels.push(id)},
    onState:subscribe('state'),onError:subscribe('error'),onResult:subscribe('result'),
    ...override,
  }
  const s=new Session()
  s.load(null,async()=>{},asr)
  return {s,asr,notices,starts,finishes,cancels}
}

const both={...capabilities,sources:['phone','glasses']}
const gap={sessionId:'g1',code:'AUDIO_DISCONTINUITY'}
const glasses={sessionId:'g1',source:'glasses'}
const tick=async(t,ms)=>{t.mock.timers.tick(ms);await settle()}
async function live(t,phrases=[],overrides={},source='glasses') {
  const env=dual({
    finish:async sessionId=>{
      env.finishes.push(sessionId)
      return {sessionId,state:'completed',source,text:phrases.shift()??''}
    },
    ...overrides,
  })
  const events=[]
  env.s.watchLive(value=>events.push(value))
  env.s.startContinuous(source)
  await tick(t,100)
  return {...env,events}
}
async function completeTurn(t,env) {
  env.notices.get('state')({source:env.s.liveSource,sessionId:'g'+env.starts.length,state:'completed'})
  await settle()
  await tick(t,65)
}

test('连续听按完整句切换装备、运营和转阵，切页不中止，语音停止后不再开麦',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1000})
  const env=await live(t,['爵士天使装备','看中期','转阵','停止收音。'])
  const {s,starts,notices,events,finishes}=env
  assert(s.continuous)
  assert(!s.voice)
  assert.deepEqual(events,['','准备中','正在听'])
  assert.equal(events.at(-1),'正在听')
  assert.equal(s.current.id,773)
  await completeTurn(t,env)
  assert.equal(s.current.id,783)
  assert.equal(s.page,'gear')
  assert(s.continuous)
  s.show('board')
  await completeTurn(t,env)
  assert.equal(s.phase,2)
  assert.equal(s.page,'plan')
  assert.equal(s.current.id,783)
  await completeTurn(t,env)
  assert(s.isPivot)
  assert(s.continuous)
  await completeTurn(t,env)
  await tick(t,100000)
  assert.equal(s.continuous,false)
  assert.equal(s.current.id,783)
  assert.deepEqual(starts,Array(4).fill('glasses'))
  assert.deepEqual(finishes,['g1','g2','g3','g4'])
  assert.equal(notices.size,0)
  assert.equal(events.at(-1),'')
})

test('商店示例从永恩和阿狸的候选切到兄弟双C，再追问中期运营',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1000})
  const env=await live(t,['我有永恩和阿狸。','第二个。','看中期。','停止收音。'])
  const {s}=env
  await completeTurn(t,env)
  assert.equal(s.page,'list')
  assert.deepEqual(s.matches.slice(0,2).map(m=>m.guide.name),['天才阿狸','兄弟双C'])
  await completeTurn(t,env)
  assert.equal(s.page,'board')
  assert.equal(s.current.name,'兄弟双C')
  await completeTurn(t,env)
  assert.equal(s.page,'plan')
  assert.equal(s.phase,2)
  assert.match(phaseText(s.current,s.phase),/升7.*解锁亚索/)
  assert(s.continuous)
  await completeTurn(t,env)
  assert(!s.continuous)
})

test('连续追问延续阵容和带装英雄，忽略闲谈，站位与装备可回完整页',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1000})
  const env=await live(t,['绝世天使装备','那她带什么','那掘墓呢','那他怎么站','这桌还有人坐吗',
    '鬼书给谁','那后期呢','然后中期怎么过渡','站位','装备','不用听了'])
  const {s}=env
  const turn=async(page,unit)=>{
    await completeTurn(t,env)
    assert.equal(s.current.id,783)
    assert.equal(s.page,page)
    if (unit) assert.equal(s.current.gear[s.slot][0],unit)
  }
  await turn('gear')
  await turn('quick','天使')
  await turn('quick','掘墓')
  await turn('quick','掘墓')
  await turn('quick','掘墓')
  await turn('quick','梅尔')
  await turn('plan')
  assert.equal(s.phase,3)
  await turn('plan')
  assert.equal(s.phase,2)
  await turn('board')
  await turn('gear')
  await turn('gear')
  assert(!s.continuous)
})

test('按来牌追问可追加、卖出、看转阵、预览再选用，新一局清空',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1000})
  const env=await live(t,['爵士天使装备','我有内瑟斯和泰坦','我又来了一张莉莉亚','卖掉泰坦',
    '还有饮血剑','我这几张牌还能转什么','第一套呢','选这套','清空来牌','我这几张牌还能转什么'])
  const {s}=env
  const turn=()=>completeTurn(t,env)
  await turn()
  await turn()
  assert.deepEqual(new Set(s.hand),new Set(['狗头','泰坦']))
  await turn()
  assert(s.hand.includes('莉莉娅'))
  await turn()
  assert.deepEqual(s.hand,['狗头','莉莉娅'])
  await turn()
  assert.deepEqual(s.hand,['狗头','莉莉娅','饮血'])
  await turn()
  assert(s.isPivot)
  assert.equal(s.matches[0].guide.id,773)
  await turn()
  assert.equal(s.page,'compare')
  assert.equal(s.current.id,783)
  await turn()
  assert.equal(s.current.id,773)
  await turn()
  await turn()
  assert.deepEqual(s.hand,[])
  s.stopContinuous()
})

test('手机连听必须明确选择，始终只开手机，隐藏任一端都停止',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1000})
  for(const hidden of ['phone','glasses']) {
    const env=await live(t,['爵士天使装备'],{},'phone')
    const {s,starts,events,notices}=env
    assert.equal(s.liveSource,'phone')
    assert.equal(events.at(-1),'手机听')
    notices.get('error')(gap)
    await tick(t,65)
    await completeTurn(t,env)
    assert.equal(s.current.id,783)
    s.hidden(hidden)
    await tick(t,30000)
    assert.deepEqual(starts,['phone','phone','phone'])
    assert.equal(s.liveSource,undefined)
    assert.equal(notices.size,0)
  }
})

test('本套阵容的主力、搜牌节奏、站位和运营追问使用当前攻略',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1000})
  const env=await live(t,['爵士天使装备','这套主C是谁','几级开始搜牌','这套应该怎么玩',
    '后排怎么站','这套啥时候发力','鬼书给谁','那她怎么站','我刚又拿到一张狗头','我刚又拿到莉莉娅'])
  const {s}=env
  const say=()=>completeTurn(t,env)
  await say()
  await say()
  assert.equal(s.page,'quick')
  assert.equal(s.current.gear[s.slot][0],'天使')
  await say()
  assert.equal(s.page,'plan')
  assert.equal(s.phase,2)
  await say()
  assert.equal(s.phase,0)
  await say()
  assert.equal(s.page,'board')
  await say()
  assert.equal(s.page,'plan')
  assert.equal(s.phase,2)
  await say()
  await say()
  assert.equal(s.page,'quick')
  assert.equal(s.current.gear[s.slot][0],'梅尔')
  assert.equal(s.current.id,783)
  await say()
  await say()
  assert.deepEqual(s.hand,['狗头','莉莉娅'])
  s.stopContinuous()
})

test('心钢月男按完整阵容名纠正同音词，保留原始转写供核对，其他语音候选顺序不变',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1000})
  const env=await live(t,['请查新钢越南站位','看中期','心刚月男装备','新港月南站位','头','我有内瑟斯','第2套','帮我找掘墓'])
  const {s}=env
  const notes=[]
  const detach=s.watchHeard((heard,summary)=>notes.push([heard,summary]))
  const turn=()=>completeTurn(t,env)
  await turn()
  assert.equal(s.current.id,780)
  assert.deepEqual(notes.at(-1),['请查新钢越南站位','心钢月男  ·  站位'])
  await turn()
  assert.equal(s.phase,2)
  assert.equal(s.page,'plan')
  await turn()
  assert.equal(s.page,'gear')
  await turn()
  assert.equal(s.page,'board')
  assert.equal(s.current.id,780)
  await turn()
  assert.equal(s.matches[0].guide.id,773)
  await turn()
  assert.equal(s.matches[0].guide.id,773)
  await turn()
  assert.equal(s.current.id,39111)
  await turn()
  assert.equal(s.matches[0].guide.id,783)
  s.stopContinuous()
  assert.deepEqual(notes.at(-1),['',''])
  detach()
  for (const name of ['新钢越南','心刚月男','心之钢月男','星刚月南','新钢月男','心钢越南','心钢月男']) {
    s.command(name+'的装备')
    assert.equal(s.current.id,780)
    assert.equal(s.page,'gear')
  }
  assert.deepEqual(s.results('全部','越南'),[])
  assert.deepEqual(s.results('全部','我在越南旅游'),[])
})

test('转写只在手机可见时短暂显示，不写入阵容记录，隐藏或停听清空',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1000})
  const {s,asr,notices,starts}=dual()
  const saved=[],notes=[]
  let phone=true
  const input=['麻烦查一下爵士天使装备','请帮我看看中期']
  asr.finish=async sessionId=>({sessionId,source:'glasses',state:'completed',text:input.shift()})
  s.load(null,async value=>saved.push(value),asr,target=>target==='glasses'||phone)
  const detach=s.watchHeard((raw,summary)=>notes.push([raw,summary]))
  s.startContinuous()
  await tick(t,100)
  await completeTurn(t,{s,notices,starts})
  assert.deepEqual(notes.at(-1),['麻烦查一下爵士天使装备','爵士天使  ·  装备'])
  await s.flush()
  assert(saved.length>0)
  assert.equal(saved.some(record=>record.includes('麻烦查一下')),false)
  phone=false
  s.hidden('phone')
  assert.deepEqual(notes.at(-1),['',''])
  await completeTurn(t,{s,notices,starts})
  assert.equal(s.phase,2)
  assert.equal(notes.length,2)
  s.stopContinuous()
  detach()
})

test('重试保留原麦克风与单次或连续模式，不会因可见性变化唤起另一个音源',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1000})
  for (const source of ['glasses','phone']) for (const continuous of [true,false]) {
    const {s,starts,notices}=dual()
    if (continuous) s.startContinuous(source)
    else s.speak(source)
    await settle()
    await tick(t,300)
    notices.get('error')({...gap,code:'NETWORK'})
    await tick(t,60000)
    assert.equal(s.continuous,false)
    assert.deepEqual(starts,[source])
    s.retryVoice()
    await settle()
    await tick(t,300)
    assert.deepEqual(starts,[source,source])
    assert.equal(s.continuous,continuous)
    s.cancel()
  }
  const {s,asr,starts}=dual()
  let visible=false
  s.load(null,async()=>{},asr,()=>visible)
  s.startContinuous()
  await tick(t,60000)
  assert.deepEqual(starts,[])
  visible=true
  s.retryVoice()
  await tick(t,100)
  assert.deepEqual(starts,['glasses'])
  s.cancel()
})

test('连续听在宿主时限之前收尾，静音取稿卡住时自动恢复，旧终稿不执行',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1000})
  const old=Promise.withResolvers()
  const env=await live(t,[],{finish:()=>old.promise})
  const {s,starts,events,cancels}=env
  await tick(t,19000)
  assert.equal(events.at(-1),'识别中')
  await tick(t,1800)
  assert.deepEqual(cancels,['g1'])
  await tick(t,200)
  assert.equal(events.at(-1),'正在听')
  assert.deepEqual(starts,['glasses','glasses'])
  old.resolve({...finished,...glasses})
  await settle()
  assert.equal(s.current.id,773)
  s.stopContinuous()
})

test('连听中断仅提示短片段，可采用、忽略、等它过期或说下一句，停听指令优先',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1000})
  for(const phase of ['accept','ignore','expire','next','stop','hide','voiceStop']) {
    const env=await live(t,['看中期'])
    const {s,notices,starts}=env
    const value=phase==='voiceStop'?'停止收音':'爵士天使装备'
    notices.get('result')({...glasses,segmentId:'a',revision:1,text:value})
    notices.get('error')(gap)
    assert.equal(s.current.id,773)
    await tick(t,65)
    if(phase==='voiceStop') {
      assert.equal(s.continuous,false)
      assert.deepEqual(starts,['glasses'])
      continue
    }
    assert.equal(s.partial,value)
    assert(!s.voice && s.continuous)
    if(phase==='ignore') s.dismissPartial()
    if(phase==='expire') await tick(t,8000)
    if(phase==='next') await completeTurn(t,env)
    if(phase==='stop') s.stopContinuous()
    if(phase==='hide') s.hidden('glasses')
    s.usePartial()
    assert.equal(s.current.id,phase==='accept'?783:773)
    assert.equal(s.partial,'')
    if(phase==='next') assert.equal(s.phase,2)
    assert.equal(s.continuous,!['stop','hide'].includes(phase))
    s.stopContinuous()
  }
})

test('连续听在静音后续接，断流快速重连，启动连败逐步延时，不切手机，隐藏后不自启',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1000})
  const env=await live(t)
  const {s,events,starts,notices,finishes}=env
  await tick(t,18999)
  assert.deepEqual(finishes,[])
  await tick(t,1)
  assert.deepEqual(finishes,['g1'])
  await tick(t,200)
  for(const [i,ms] of [65,500,900,1600,2500,65].entries()) {
    const old=notices.get('error')
    old({sessionId:'g'+(i+2),code:ms===65?'AUDIO_DISCONTINUITY':'ASR_FAILED'})
    assert.equal(events.at(-1),'重连中')
    await tick(t,ms-1)
    assert.equal(starts.length,i+2)
    await tick(t,1)
    assert.equal(starts.length,i+3)
    old({sessionId:'g'+(i+2),code:'ASR_FAILED'})
    assert(s.continuous)
  }
  s.hidden('glasses')
  await tick(t,100000)
  assert.deepEqual(starts,Array(8).fill('glasses'))
  assert.equal(s.continuous,false)
  assert.equal(notices.size,0)
  assert(!s.voice)
})

test('连续听取消覆盖等待开麦、权限、重连和迟到的终稿，权限拒绝或设备丢失不会重试',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1000})
  for (const stage of ['delay','start','gap','finish','denied','unavailable','background']) {
    const deferred=Promise.withResolvers()
    const env=dual()
    const {s,asr,notices,starts}=env
    let visible=true
    s.load(null,async()=>{},asr,()=>visible)
    if (stage==='start' || stage==='finish') asr[stage]=()=>deferred.promise
    if (stage==='unavailable') asr.capabilities=async()=>capabilities
    s.startContinuous()
    s.startContinuous()
    if (stage==='background') visible=false
    if (stage!=='delay') await tick(t,300)
    if (stage==='finish') notices.get('state')({...glasses,state:'completed'})
    if (stage==='gap') notices.get('error')(gap)
    if (stage==='denied') notices.get('error')({...gap,code:'PERMISSION_DENIED'})
    if (!['denied','unavailable','background'].includes(stage)) s.stopContinuous()
    deferred.resolve({...glasses,text:'爵士天使装备',state:stage==='finish'?'completed':'recording'})
    await settle()
    await tick(t,100000)
    assert.equal(s.continuous,false)
    assert.equal(s.current.id,773)
    assert.equal(notices.size,0)
    assert(starts.length<=1 && !starts.includes('phone'))
    if (stage==='denied') assert.match(s.voice,/权限/)
    if (stage==='unavailable') assert.equal(s.alternative,'phone')
  }
})

test('中断后的短片段只在用户采用时执行，丢弃、隐藏、过长和迟到结果均不执行',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1000})
  for(const mode of ['accept','discard','hide','long','empty']) {
    const {s,notices}=await openGlasses(t)
    const result=notices.get('result')
    const segment={...glasses,segmentId:'one',revision:2,text:mode==='long'?'字'.repeat(21):mode==='empty'?'。':'爵士天使'}
    result(segment)
    result({...segment,revision:1,text:'狗头'})
    if (mode!=='empty') result({...segment,segmentId:'two',text:'装备'})
    notices.get('error')(gap)
    result({...segment,revision:3,text:'收藏'})
    assert.equal(s.current.id,773)
    assert.equal(s.partial,mode==='long'||mode==='empty'?'':'爵士天使装备')
    if (mode==='discard') s.cancel()
    if (mode==='hide') s.hidden('glasses')
    s.usePartial()
    assert.equal(s.partial,'')
    assert.equal(s.current.id,mode==='accept'?783:773)
    assert.equal(s.page,mode==='accept'?'gear':'board')
  }
})
function dual(override={}) {
  const env=setup({
    capabilities:async()=>both,
    start:async opts=>{
      env.starts.push(opts.source)
      return {source:opts.source,state:'recording',sessionId:'g'+env.starts.length}
    },
    finish:async id=>{
      env.finishes.push(id)
      return {...finished,source:env.starts.at(-1),sessionId:id}
    },
    ...override,
  })
  return env
}
async function openGlasses(t,override={}) {
  const env=dual(override)
  env.s.speak('glasses')
  await settle()
  await tick(t,299)
  assert.deepEqual(env.starts,[])
  await tick(t,1)
  assert.deepEqual(env.starts,['glasses'])
  assert(env.s.recordingNow)
  return env
}

test('真机早期音频中断后只重连眼镜，旧会话的取消、迟到文字和终稿均无效',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1000})
  const {s,notices,starts,finishes,cancels}=await openGlasses(t)
  const stale=new Map(notices)
  await tick(t,112)
  stale.get('error')(gap)
  stale.get('state')({...glasses,state:'cancelled'})
  assert.match(s.voice,/重连中/)
  assert.equal(s.ready,false)
  assert.equal(notices.size,0)
  assert.deepEqual(cancels,['g1'])
  await tick(t,799)
  assert.deepEqual(starts,['glasses'])
  await tick(t,1)
  assert.deepEqual(starts,['glasses','glasses'])
  assert.equal(s.ready,false)
  await tick(t,720)
  assert.match(s.voice,/已重连/)
  stale.get('error')(gap)
  stale.get('state')({...glasses,state:'completed'})
  notices.get('result')({...glasses,segmentId:'old',revision:1,text:'转阵'})
  notices.get('state')({...glasses,state:'cancelled'})
  notices.get('error')(gap)
  assert(s.ready)
  assert.equal(s.current.id,773)
  assert.deepEqual(finishes,[])
  notices.get('state')({...glasses,sessionId:'g2',state:'completed'})
  await settle()
  await tick(t,20000)
  assert.equal(s.current.id,783)
  assert.equal(s.page,'gear')
  assert.deepEqual(finishes,['g2'])
  assert.deepEqual(cancels,['g1'])
  assert.equal(notices.size,0)
  assert.equal(s.voice,'')
})

test('重连再次中断提供明确的手动选项，只有用户选用手机才换麦克风',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1000})
  const {s,notices,starts,cancels}=await openGlasses(t)
  notices.get('error')(gap)
  await tick(t,800)
  notices.get('error')({...gap,sessionId:'g2'})
  await tick(t,20000)
  assert.deepEqual(starts,['glasses','glasses'])
  assert.deepEqual(cancels,['g1','g2'])
  assert.equal(s.recordingNow,false)
  assert.equal(s.interrupted,true)
  assert.equal(s.alternative,'phone')
  assert.match(s.voice,/眼镜音频中断/)
  assert.equal(s.current.id,773)
  assert.equal(notices.size,0)
  s.speak('phone')
  await settle()
  assert.equal(s.interrupted,false)
  assert.deepEqual(starts,['glasses','glasses','phone'])
  assert.equal(s.voice,'手机正在听')
  s.speak('phone')
  await settle()
  assert.equal(s.current.id,783)
})

test('收音开始后缓冲期间不提示开口，取消、结束和识别中不会被延迟提示覆盖',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1000})
  for (const phase of ['ready','cancel','recognizing','completed','error']) {
    const {s,notices}=await openGlasses(t)
    await tick(t,719)
    assert.equal(s.ready,false)
    assert.match(s.voice,/正在连接/)
    if (phase==='cancel') s.cancel()
    if (phase==='recognizing'||phase==='completed') notices.get('state')({...glasses,state:phase})
    if (phase==='error') notices.get('error')({...gap,code:'ASR_FAILED'})
    await tick(t,1)
    assert.equal(s.ready,phase==='ready')
    if (phase==='cancel'||phase==='completed') assert.equal(s.voice,'')
    if (phase==='recognizing') assert.equal(s.voice,'正在识别')
    if (phase==='error') assert.match(s.voice,/眼镜识别失败/)
    if (phase==='ready') assert.equal(s.voice,'眼镜正在听')
    s.cancel()
    assert.equal(notices.size,0)
  }
})

test('重连启动被宿主拒绝时给出重试入口，不再自动重连，也不覆盖错误',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1000})
  const {s,asr,notices,starts}=await openGlasses(t)
  asr.start=async opts=>{
    starts.push(opts.source)
    notices.get('error')({sessionId:'g2',code:'ASR_FAILED'})
    notices.get('state')({...glasses,sessionId:'g2',state:'cancelled'})
    throw {code:-1,data:{code:'ASR_FAILED'}}
  }
  await tick(t,1485)
  notices.get('error')(gap)
  await tick(t,800)
  await tick(t,30000)
  assert.equal(s.recordingNow,false)
  assert.equal(s.interrupted,true)
  assert.match(s.voice,/眼镜重连失败/)
  assert.equal(s.alternative,'phone')
  assert.deepEqual(starts,['glasses','glasses'])
  assert.equal(notices.size,0)
})

test('开始前、重连等待中或重连探测时退出，不能在退出后开麦',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1000})
  for (const phase of ['preflight','retry','caps']) {
    const env=phase==='preflight'?dual():await openGlasses(t)
    const {s,notices,asr,starts}=env
    const deferred=Promise.withResolvers()
    if (phase==='preflight') {
      s.speak('glasses')
      await settle()
      s.cancel()
    } else {
      notices.get('error')(gap)
      if (phase==='retry') s.hidden('glasses')
      else {
        asr.capabilities=()=>deferred.promise
        await tick(t,800)
        s.show('plan',2)
        deferred.resolve(both)
      }
    }
    await tick(t,60000)
    assert.deepEqual(starts,phase==='preflight'?[]:['glasses'])
    assert.equal(s.recordingNow,false)
    assert.equal(notices.size,0)
    assert.equal(s.voice,'')
  }
})

test('已收到片段、说完、晚中断、权限异常或宿主主动取消时不自动再开麦',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1000})
  for(const phase of ['partial','stopping','recognizing','late','denied','cancelled']) {
    const {s,notices,starts,cancels}=await openGlasses(t)
    if(phase==='partial') notices.get('result')({...glasses,segmentId:'s',text:'转阵',revision:1})
    if(phase==='stopping') { await tick(t,720); s.speak('glasses') }
    if(phase==='recognizing') notices.get('state')({...glasses,state:'recognizing'})
    if(phase==='late') await tick(t,1601)
    if(phase==='denied') notices.get('error')({...gap,code:'PERMISSION_DENIED'})
    else if (phase==='cancelled') notices.get('state')({...glasses,state:'cancelled'})
    else notices.get('error')(gap)
    await tick(t,30000)
    assert.equal(s.recordingNow,false)
    assert.equal(s.current.id,773)
    assert.equal(notices.size,0)
    assert.deepEqual(starts,['glasses'])
    assert.deepEqual(cancels,['g1'])
  }
  const {s,notices,starts}=dual()
  s.speak('phone')
  await settle()
  notices.get('error')(gap)
  await tick(t,30000)
  assert.deepEqual(starts,['phone'])
  assert.match(s.voice,/音频中断/)
  assert.equal(s.interrupted,false)
})

test('重连使用第一轮剩余时长，也遵守更短的宿主上限、能力变化和超时',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1000})
  for (const phase of ['normal','short','gone','hung','shorter']) {
    const maxDurationMs=phase==='short'?1500:phase==='hung'?3500:6500
    const {asr,notices,starts,finishes,s}=await openGlasses(t,{capabilities:async()=>({...both,maxDurationMs})})
    if (phase==='gone') asr.capabilities=async()=>capabilities
    if (phase==='hung') asr.capabilities=()=>new Promise(()=>{})
    if (phase==='shorter') asr.capabilities=async()=>({...both,maxDurationMs:1300})
    await tick(t,110)
    notices.get('error')(gap)
    await tick(t,800)
    if (phase==='short'||phase==='gone') {
      assert.deepEqual(starts,['glasses'])
      assert.equal(s.recordingNow,false)
      assert.equal(s.alternative,'phone')
    } else {
      await tick(t,(phase==='shorter'?1300:maxDurationMs-910)-1)
      assert(s.recordingNow)
      assert.deepEqual(finishes,[])
      await tick(t,1)
      if (phase==='hung') {
        assert.match(s.voice,/超时/)
        assert.deepEqual(starts,['glasses'])
      } else assert.deepEqual(finishes,['g2'])
    }
    assert.equal(notices.size,0)
  }
})

test('眼镜麦克风不可用要先提示，只有用户改选手机才开始',async()=>{
  const {s,starts,notices,cancels}=setup()
  s.speak('glasses')
  await settle()
  assert.match(s.voice,/可用手机/)
  assert.equal(s.alternative,'phone')
  assert.equal(s.recordingNow,false)
  assert.equal(notices.size,0)
  assert.deepEqual(starts,[])
  s.speak('phone')
  await settle()
  assert.equal(s.ready,true)
  assert.deepEqual(starts,[{source:'phone',language:'zh-CN'}])
  s.hidden('glasses')
  assert.equal(s.recordingNow,true)
  s.hidden('phone')
  assert.deepEqual(cancels,['current'])
  assert.equal(notices.size,0)
  assert.equal(s.voice,'')
})

test('开始时乱序事件、增量修订和分段结束都不会提前执行口令',async()=>{
  const {s,notices,finishes,cancels}=setup({
    start:async()=>{
      notices.get('state')(active)
      return {...current,state:'starting'}
    },
  })
  s.speak('phone')
  await settle()
  assert(s.ready)
  const result=notices.get('result')
  const segment={...current,segmentId:'first',revision:2,text:'爵士天使',isFinal:true}
  result(segment)
  result({...segment,revision:1,text:'爵士天时'})
  result({...segment,segmentId:'second',text:'运营'})
  assert.match(s.voice,/爵士天使运营/)
  assert.equal(s.current.id,773)
  notices.get('error')({sessionId:'old',code:'DENIED'})
  assert(s.ready)
  const state=notices.get('state')
  state(complete)
  state(complete)
  await settle()
  assert.deepEqual(finishes,['current'])
  assert.deepEqual(cancels,[])
  assert.equal(notices.size,0)
  assert.equal(s.voice,'')
  assert.equal(s.current.id,783)
  assert.equal(s.page,'gear')
  state(complete)
  result(segment)
  assert.equal(s.voice,'')
  assert.equal(finishes.length,1)
})

test('手机切到别的页面、启动中断和迟到的识别结果不改变阵容',async()=>{
  for (const phase of ['start','finish']) {
    const deferred=Promise.withResolvers()
    const {s,notices,cancels}=setup({[phase]:()=>deferred.promise})
    s.speak('phone')
    await settle()
    if (phase==='finish') s.speak('phone')
    assert(s.recordingNow)
    s.show('plan',3)
    deferred.resolve(phase==='start'?active:finished)
    await settle()
    assert.deepEqual(cancels,['current'])
    assert.equal(notices.size,0)
    assert.equal(s.voice,'')
    assert.equal(s.current.id,773)
    assert.equal(s.phase,3)
    assert.equal(s.page,'plan')
  }
})

test('权限拒绝、无语音、网络异常、设备占用和会话错配都有提示',async()=>{
  for(const [override,hint] of [
    [{start:async()=>{ throw {data:{code:'PERMISSION_DENIED'}} }},/授权|权限/],
    [{start:async()=>{ throw {code:'BUSY'} }},/正忙/],
    [{capabilities:async()=>({...capabilities,available:false})},/配置语音/],
    [{start:async()=>({...active,source:'glasses'})},/指定麦克风/],
    [{finish:async()=>({...finished,text:''})},/没听清/],
    [{finish:async()=>({...finished,sessionId:'old'})},/会话/],
    [{finish:async()=>{ throw Error('NETWORK') }},/网络/],
  ]) {
    const {s,notices}=setup(override)
    s.speak('phone')
    await settle()
    if (s.ready) s.speak('phone')
    await settle()
    assert.match(s.voice,hint)
    assert.equal(s.recordingNow,false)
    assert.equal(s.current.id,773)
    assert.equal(notices.size,0)
  }
  assert.match(speechHint('NO_DEVICE'),/设备/)
  assert.match(speechHint('BACKGROUND'),/中断/)
  assert.match(speechHint('unknown'),/手机输入/)
})

test('按更短的宿主时限自动停止，无增量能力时仍可取回终稿',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const {s,notices,finishes}=setup({capabilities:async()=>({...capabilities,streaming:false,maxDurationMs:1500})})
  s.speak('phone')
  await settle()
  assert(!notices.has('result'))
  t.mock.timers.tick(1499)
  assert.equal(finishes.length,0)
  t.mock.timers.tick(1)
  await settle()
  assert.equal(s.page,'gear')
  assert.deepEqual(finishes,['current'])
  assert.equal(notices.size,0)
})

test('能力探测、麦克风启动或取终稿无响应均能超时，重试正常',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  for(const [phase,ms] of [['capabilities',5000],['start',45000],['finish',10000]]) {
    const {s,notices,asr}=setup()
    const orig=asr[phase]
    asr[phase]=()=>new Promise(()=>{})
    s.speak('phone')
    await settle()
    if (phase==='finish') t.mock.timers.tick(6500)
    t.mock.timers.tick(ms)
    await settle()
    assert.match(s.voice,/没有响应|超时/)
    assert.equal(s.recordingNow,false)
    assert.equal(notices.size,0)
    asr[phase]=orig
    s.speak('phone')
    await settle()
    s.speak('phone')
    await settle()
    assert.equal(s.current.id,783)
  }
})
