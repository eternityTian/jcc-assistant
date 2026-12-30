import type { SpeechRecognition, SpeechResult, SpeechSession, Timeout } from 'rapp'

export type Mic = 'phone' | 'glasses'
export type Recording = { stop: () => void, cancel: () => void }
export type VoiceUpdate = (caption: string, ready: boolean) => void
type Notice=SpeechSession|SpeechResult|{sessionId:string,code:string}
export type VoiceFailure={
  error:string
  reason?:'gap'|'asr'|'silence'
  alternative?:Mic
  partial?:string
}
type Done=(outcome:{text:string}|VoiceFailure)=>void
type Attempt={deadline?:number,second:boolean,visible?:()=>boolean}

// Give the host time to release an interrupted microphone and let the new
// stream settle before asking the player to speak. Both count toward the limit.
const reconnectDelay=800
const readyDelay=720

function errorCode(error: unknown) {
  let code=String(error)
  if (error && typeof error==='object' && 'code' in error) code+=' '+String(error.code)
  if (error && typeof error==='object' && 'message' in error) code+=' '+String(error.message)
  if (error && typeof error==='object' && 'data' in error && error.data && typeof error.data==='object' && 'code' in error.data)
    code+=' '+String(error.data.code)
  if (error && typeof error==='object' && 'data' in error && error.data && typeof error.data==='object' && 'message' in error.data)
    code+=' '+String(error.data.message)
  return code
}

export function speechHint(error: unknown) {
  const code=errorCode(error)
  if (/AUDIO_DISCONTINUITY/i.test(code)) return '音频中断，请重新说一次'
  if (/DENIED|PERMISSION|UNAUTHORIZED/i.test(code)) return '请在手机上允许麦克风权限'
  if (/DISCONNECTED|SOURCE_UNAVAILABLE|NO_DEVICE/i.test(code)) return '麦克风不可用，请检查设备连接'
  if (/ASR_NO_SPEECH|EMPTY_RESULT/i.test(code)) return '没听清，请说阵容名或英雄名'
  if (/ASR_FAILED/i.test(code)) return '语音服务未能完成识别，请重试'
  if (/UNCONFIGURED|UNSUPPORTED|NOT_SUPPORTED/i.test(code)) return '请在雷鸟应用中配置语音服务'
  if (/NETWORK/i.test(code)) return '网络异常，请检查手机网络'
  if (/BUSY/i.test(code)) return '麦克风正忙，请稍后再试'
  if (/CANCEL|BACKGROUND|FOREGROUND/i.test(code)) return '收音中断，请回到应用再试'
  if (/NOT_READY/i.test(code)) return '收音还没就绪，请稍后再试'
  return '语音识别失败，可在手机输入'
}

// A glasses audio gap can terminate a session immediately after it starts.
// Retry once on the same mic, only inside the original recording window.
export function listen(asr:SpeechRecognition,source:Mic,update:VoiceUpdate,done:Done):Recording {
  const attempt:Attempt={second:false}
  let active:Recording|undefined
  let pending:Timeout|undefined
  let ended=false
  const end:Done=outcome=>{
    if (ended) return
    ended=true
    done(outcome)
  }
  const run=()=>{
    if (ended) return
    active=take(asr,source,update,end,attempt,()=>{
      attempt.second=true
      active=undefined
      pending=setTimeout(run,reconnectDelay)
      update('眼镜重连中，请稍候',false)
    })
  }
  run()
  return {
    stop:()=>active?.stop(),
    cancel(){
      ended=true
      if (pending!==undefined) clearTimeout(pending)
      active?.cancel()
    },
  }
}

export type LiveStatus='准备中'|'正在听'|'手机听'|'识别中'|'接续中'|'重连中'
function wantsStop(text:string) {
  const words=text.replace(/[\s。！？，、.?!,「」“”]/g,'')
  return /^(?:请|帮我)?(?:停止|结束|退出|关闭|关掉|暂停)(?:连续听|连听|监听|语音|语音识别|收音|录音|麦克风|听写)?$|^(?:别听了|不用听了|不听了)$/.test(words)
}

// One explicit opt-in, many finite host sessions. Never open a second
// microphone, overlap turns or resume a hidden scene.
export function continuousSpeech(asr:SpeechRecognition,source:Mic,visible:()=>boolean,
    status:(value:LiveStatus)=>void,command:(text:string)=>void,
    partial:(text:string)=>void,exit:(failure?:VoiceFailure)=>void) {
  let active:Recording|undefined
  let pending:Timeout|undefined
  let closed=false
  let failures=0
  function cancel() {
    closed=true
    if (pending!==undefined) clearTimeout(pending)
    active?.cancel()
    active=undefined
  }
  function end(failure?:VoiceFailure) {
    if (closed) return
    cancel()
    exit(failure)
  }
  function schedule(ms:number) {
    if (!closed) pending=setTimeout(run,ms)
  }
  function run() {
    pending=undefined
    if (closed) return
    if (!visible()) return end()
    active=take(asr,source,(_,ready)=>{
      if (closed) return
      if (!visible()) return end()
      status(ready?(source==='phone'?'手机听':'正在听'):'识别中')
    },outcome=>{
      if (closed) return
      active=undefined
      if (!visible()) return end()
      if ('text' in outcome) {
        if (wantsStop(outcome.text)) return end()
        failures=0
        status('接续中')
        command(outcome.text)
        schedule(65)
      } else if (outcome.reason==='silence') {
        failures=0
        status('接续中')
        schedule(200)
      } else if (outcome.reason==='gap' || outcome.reason==='asr') {
        // After an established stream breaks the host cancels it itself.
        // Back off only when it cannot open a fresh recognition session.
        if (outcome.partial && wantsStop(outcome.partial)) return end()
        status('重连中')
        if (outcome.partial) partial(outcome.partial)
        if (outcome.reason==='gap') { failures=0; schedule(65) }
        else schedule([500,900,1600,2500][Math.min(failures++,3)])
      } else end(outcome)
    },{second:false,visible},()=>{})
  }
  schedule(100)
  return cancel
}

// Each attempt owns its subscriptions, pending events and text. Late
// callbacks from the failed stream must never reach the replacement.
function take(asr:SpeechRecognition,source:Mic,update:VoiceUpdate,done:Done,
    attempt:Attempt,reconnect:()=>void):Recording {
  let id = ''
  let closed = false
  let listening = false
  let finishing = false
  let recognizing = false
  let startedAt:number|undefined
  let phoneAvailable=false
  let timer: Timeout | undefined
  let settling: Timeout | undefined
  let limit = attempt.visible ? 20000 : 6500
  const off: (()=>void)[] = []
  const queue:Notice[]=[]
  const partials=new Map<string,SpeechResult>()
  async function discard(key:string) {
    try { await asr.cancel(key) } catch { /* Host already disposed the session. */ }
  }
  function cleanup(cancel: boolean) {
    closed=true
    if (timer!==undefined) clearTimeout(timer)
    if (settling!==undefined) clearTimeout(settling)
    for (const fn of off.splice(0)) {
      try { fn() } catch { /* Continue detaching the remaining subscriptions. */ }
    }
    partials.clear()
    queue.length=0
    if (id && cancel) void discard(id)
  }
  function fail(error:string,alternative?:Mic,reason?:VoiceFailure['reason']) {
    if (closed) return
    // An interrupted hypothesis needs a separate, explicit confirmation.
    // Keep it only when the exact command fits on the glasses.
    const heard=(reason==='gap'||reason==='asr')?transcript().replace(/\s+/g,' '):''
    const partial=heard.length<=20 && /[\u3400-\u9fffA-Za-z0-9]/.test(heard) &&
      !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(heard)?heard:undefined
    cleanup(true)
    done({error,alternative,reason,partial})
  }
  function transcript() {return [...partials.values()].map(item=>item.text).join('').trim()}
  function problem(error:unknown) {
    if (closed) return
    const code=errorCode(error)
    if (/ASR_NO_SPEECH|EMPTY_RESULT/i.test(code)) return fail(speechHint(error),undefined,'silence')
    if (source!=='glasses') {
      if (attempt.visible && /\bAUDIO_DISCONTINUITY\b/i.test(code)) return fail(speechHint(error),undefined,'gap')
      if (attempt.visible && /\bASR_FAILED\b/i.test(code)) return fail(speechHint(error),undefined,'asr')
      return fail(speechHint(error))
    }
    if (/\bASR_FAILED\b/i.test(code)) {
      const message=startedAt!==undefined?'眼镜识别失败，请重试':attempt.second?'眼镜重连失败，请稍后重试':'眼镜收音启动失败，请重试'
      return fail(message,phoneAvailable?'phone':undefined,'asr')
    }
    if (!/\bAUDIO_DISCONTINUITY\b/i.test(code)) return fail(speechHint(error))
    const now=Date.now()
    const early=startedAt!==undefined && now>=startedAt && now-startedAt<=1600
    const canRetry=early && !attempt.visible && !attempt.second && !finishing && !recognizing && !partials.size && (attempt.deadline??0)-now>=3000
    if (!canRetry) return fail('眼镜音频中断，请重新说一次',phoneAvailable?'phone':undefined,'gap')
    cleanup(true)
    reconnect()
  }
  function arm(ms:number, fn:()=>void) {
    if (timer!==undefined) clearTimeout(timer)
    timer=setTimeout(()=>{ if (!closed) fn() },ms)
  }
  async function finish(expiring=false) {
    if (closed || !id || finishing || !listening) return
    finishing=true
    update('正在识别',false)
    // The host can leave a silent turn pending at its own duration limit.
    // Bound the idle wait and keep the next turn available after cancellation.
    const idle=!!attempt.visible && expiring && !partials.size && !recognizing
    arm(idle?1800:10000,()=>fail('识别超时，请重试',undefined,
      idle?'silence':attempt.visible?'asr':undefined))
    try {
      const final=await asr.finish(id)
      if (closed) return
      if (final.sessionId!==id || final.source!==source || final.state!=='completed') return fail('会话已变化，请重试')
      const text=final.text?.trim().slice(0,80)
      if (!text) return problem('ASR_NO_SPEECH')
      cleanup(false)
      done({text})
    } catch (e) { problem(e) }
  }
  function notice(event:Notice) {
    if (closed) return
    if (!id) {
      if (queue.length>=30) queue.shift()
      queue.push(event)
      return
    }
    if (id!==event.sessionId) return
    if ('code' in event) return problem(event.code)
    if (event.source!==source) return fail('收音设备不符，请重试')
    if ('segmentId' in event) {
      // Show interim results, but never run a command until finish() succeeds.
      if (finishing || (partials.get(event.segmentId)?.revision??-1)>=event.revision) return
      partials.set(event.segmentId,event)
      if (source==='phone' && !attempt.visible && listening && !recognizing) {
        const heard=transcript().slice(-16)
        if (heard) update('听到  '+heard,true)
      }
      return
    }
    if (event.state==='cancelled' || event.state==='idle') return fail('收音中断，请重试')
    if (event.state==='recording' && !listening) {
      listening=true
      startedAt=Date.now()
      attempt.deadline=Math.min(attempt.deadline??Infinity,startedAt+limit)
      const left=attempt.deadline-startedAt
      if (left<1) return fail('收音已超时，请重试')
      const headroom=attempt.visible?Math.min(1000,Math.floor(left/20)):0
      arm(left-headroom,()=>void finish(true))
      const ready=()=>{
        if (closed || finishing || recognizing) return
        update(source==='glasses'?attempt.second?'眼镜已重连，请再说一次':'眼镜正在听':'手机正在听',true)
      }
      if (source==='glasses' && !attempt.visible && left>=2500) settling=setTimeout(ready,readyDelay)
      else ready()
    } else if (event.state==='recognizing' && !recognizing && !finishing) {
      recognizing=true
      update('正在识别',false)
    } else if (event.state==='completed') {
      listening=true
      void finish()
    }
  }
  async function start(streaming:boolean) {
    if (closed) return
    try {
      const left=attempt.deadline===undefined?45000:attempt.deadline-Date.now()
      if (left<1) return fail('收音已超时，请重试')
      arm(left,()=>fail(attempt.second?'重连超时，请重试':'启动超时，请检查手机授权'))
      off.push(asr.onState(notice))
      off.push(asr.onError(notice))
      if (streaming) off.push(asr.onResult(notice))
      if (closed) return
      if (attempt.visible && !attempt.visible()) return fail('眼镜页面已关闭')
      const first=await asr.start({source,language:'zh-CN'})
      if (closed) return void discard(first.sessionId)
      id=first.sessionId
      if (!id || first.source!==source) return fail('无法使用指定麦克风')
      for (const e of queue.splice(0)) notice(e)
      notice(first)
    } catch (e) { problem(e) }
  }
  async function begin() {
    if (closed) return
    const remaining=attempt.deadline===undefined?5000:attempt.deadline-Date.now()
    if (remaining<1) return fail('收音已超时，请重试')
    arm(Math.min(5000,remaining),()=>fail(attempt.second?'重连超时，请重试':'语音服务没有响应'))
    try {
      const caps=await asr.capabilities()
      if (closed) return
      if (!caps.available) return fail(speechHint('ASR_UNCONFIGURED'))
      phoneAvailable=caps.sources.includes('phone')
      if (!caps.sources.includes(source)) {
        if (phoneAvailable) return fail('眼镜收音暂不可用，可用手机','phone')
        if (caps.sources.includes('glasses')) return fail('当前手机收音不可用，可用眼镜','glasses')
        return fail(speechHint('SOURCE_UNAVAILABLE'))
      }
      if (caps.maxDurationMs>0) limit=Math.min(limit,caps.maxDurationMs)
      // Let the first glasses frame settle before opening its audio stream.
      if (source==='glasses' && !attempt.second && !attempt.visible) arm(300,()=>void start(caps.streaming))
      else void start(caps.streaming)
    } catch (e) { problem(e) }
  }
  void Promise.resolve().then(begin)
  return {stop:()=>void finish(),cancel:()=>{ if (!closed) cleanup(true) }}
}
