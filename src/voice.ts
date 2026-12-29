import type { SpeechRecognition, SpeechResult, SpeechSession, Timeout } from 'rapp'

export type Mic = 'phone' | 'glasses'
export type Recording = { stop: () => void, cancel: () => void }
export type VoiceUpdate = (caption: string, ready: boolean) => void
type Notice=SpeechSession|SpeechResult|{sessionId:string,code:string}

export function speechHint(error: unknown) {
  let code=String(error)
  if (error && typeof error==='object' && 'code' in error) code+=' '+String(error.code)
  if (error && typeof error==='object' && 'data' in error && error.data && typeof error.data==='object' && 'code' in error.data)
    code+=' '+String(error.data.code)
  if (/DENIED|PERMISSION|UNAUTHORIZED/i.test(code)) return '请在手机上允许麦克风权限'
  if (/DISCONNECTED|SOURCE_UNAVAILABLE|NO_DEVICE/i.test(code)) return '麦克风不可用，请检查设备连接'
  if (/ASR_NO_SPEECH|EMPTY_RESULT/i.test(code)) return '没听清，请说阵容名或英雄名'
  if (/UNCONFIGURED|UNSUPPORTED|NOT_SUPPORTED/i.test(code)) return '请在雷鸟应用中配置语音服务'
  if (/NETWORK/i.test(code)) return '网络异常，请检查手机网络'
  if (/BUSY/i.test(code)) return '麦克风正忙，请稍后再试'
  if (/CANCEL|BACKGROUND/i.test(code)) return '收音中断，请回到应用再试'
  return '语音识别失败，可在手机输入'
}

// One explicitly requested source. Never listen in the background or fall back to another mic.
export function listen(asr: SpeechRecognition, source: Mic, update: VoiceUpdate,
  done: (text: string, error: string, alternative?: Mic) => void): Recording {
  let id = ''
  let closed = false
  let listening = false
  let finishing = false
  let timer: Timeout | undefined
  let limit = 6500
  const off: (()=>void)[] = []
  const queue:Notice[]=[]
  const partials=new Map<string,SpeechResult>()
  async function discard(key:string) {
    try { await asr.cancel(key) } catch { /* Host already disposed the session. */ }
  }
  function cleanup(cancel: boolean) {
    closed=true
    if (timer!==undefined) clearTimeout(timer)
    for (const fn of off.splice(0)) {
      try { fn() } catch { /* Continue detaching the remaining subscriptions. */ }
    }
    partials.clear()
    queue.length=0
    if (id && cancel) void discard(id)
  }
  function fail(message:string,alternative?:Mic) {
    if (closed) return
    cleanup(true)
    done('',message,alternative)
  }
  function arm(ms:number, fn:()=>void) {
    if (timer!==undefined) clearTimeout(timer)
    timer=setTimeout(()=>{ if (!closed) fn() },ms)
  }
  async function finish() {
    if (closed || !id || finishing || !listening) return
    finishing=true
    update('正在识别',false)
    arm(10000,()=>fail('识别超时，请重试'))
    try {
      const final=await asr.finish(id)
      if (closed) return
      if (final.sessionId!==id || final.source!==source || final.state!=='completed') return fail('会话已变化，请重试')
      const text=final.text?.trim().slice(0,80)
      if (!text) return fail(speechHint('ASR_NO_SPEECH'))
      cleanup(false)
      done(text,'')
    } catch (e) { fail(speechHint(e)) }
  }
  function notice(event:Notice) {
    if (closed) return
    if (!id) {
      if (queue.length>=30) queue.shift()
      queue.push(event)
      return
    }
    if (id!==event.sessionId) return
    if ('code' in event) return fail(speechHint(event.code))
    if (event.source!==source) return fail('收音设备不符，请重试')
    if ('segmentId' in event) {
      // Show interim results, but never run a command until finish() succeeds.
      if (finishing || (partials.get(event.segmentId)?.revision??-1)>=event.revision) return
      partials.set(event.segmentId,event)
      const heard=[...partials.values()].map(item=>item.text).join('').trim().slice(-16)
      if (listening && heard) update('听到  '+heard,true)
      return
    }
    if (event.state==='cancelled' || event.state==='idle') return fail('收音中断，请重试')
    if (event.state==='recording' && !listening) {
      listening=true
      update(source==='glasses'?'眼镜正在听':'手机正在听',true)
      arm(limit,()=>void finish())
    } else if (event.state==='completed') {
      listening=true
      void finish()
    }
  }
  async function begin() {
    if (closed) return
    update('正在检查语音服务',false)
    arm(5000,()=>fail('语音服务没有响应'))
    try {
      const caps=await asr.capabilities()
      if (closed) return
      if (!caps.available) return fail(speechHint('ASR_UNCONFIGURED'))
      if (!caps.sources.includes(source)) {
        if (caps.sources.includes('phone')) return fail('眼镜暂不支持收音，可用手机','phone')
        if (caps.sources.includes('glasses')) return fail('手机暂不支持收音，可用眼镜','glasses')
        return fail(speechHint('SOURCE_UNAVAILABLE'))
      }
      if (caps.maxDurationMs>0) limit=Math.min(limit,caps.maxDurationMs)
      update('首次使用请在手机授权',false)
      arm(45000,()=>fail('启动超时，请检查手机授权'))
      off.push(asr.onState(notice))
      off.push(asr.onError(notice))
      if (caps.streaming) off.push(asr.onResult(notice))
      if (closed) return
      const first=await asr.start({source,language:'zh-CN'})
      if (closed) return void discard(first.sessionId)
      id=first.sessionId
      if (!id || first.source!==source) return fail('无法使用指定麦克风')
      for (const e of queue.splice(0)) notice(e)
      notice(first)
    } catch (e) { fail(speechHint(e)) }
  }
  void Promise.resolve().then(begin)
  return {stop:()=>void finish(),cancel:()=>{ if (!closed) cleanup(true) }}
}
