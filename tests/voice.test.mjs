import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as settle} from 'node:timers/promises'
import {Session} from '../src/session.ts'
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
