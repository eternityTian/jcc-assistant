// Explicit opt-in QA: send a few generated words to the emulator's virtual microphone.
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import {openLab} from './scenes.mjs'
import {inject,sample} from './virtual-mic.mjs'

const cases={
  gear:['爵士天使装备。',['爵士天使','核心装备','羊刀','法爆','巨杀']],
  board:['护卫狗头。',['护卫狗头','狗头','莉莉娅','镜像']],
  plan:['看中期。',['中期搜牌']],
  search:['我有狗头和泰坦。',['护卫狗头','匹配 狗头 泰坦']],
}
const key=process.argv[2]||'gear'
assert(Object.hasOwn(cases,key),'只可选择 gear、board、plan 或 search')
const [phrase,expected]=cases[key]
const pcm=sample(phrase)
const app=await openLab()
try {
  console.log('准备以虚拟麦克风输入「'+phrase+'」')
  const existing=await app.read('glasses')
  if (existing.text.includes('语音搜索')) await app.click('返回','glasses')
  await app.click('对局')
  await app.click('手机语音')
  await app.see('glasses','手机正在听')
  const start=Date.now()
  const send=inject(pcm).then(()=>console.log('模拟器已接收合成音频'))
  let last=''
  const observe=(async()=>{
    while(Date.now()-start<22000) {
      const view=await app.read('glasses')
      if (!view.text.includes('语音搜索')) {
        assert(expected.every(t=>view.text.includes(t)),'识别后的页面不符合预期，标题为 '+view.text[0])
        console.log('符合预期，眼镜显示 '+expected.join('、'))
        return
      }
      const state=view.text[2]
      if (state!==last) {
        console.log((Date.now()-start)+' ms',state)
        last=state
      }
      if (view.text.includes('重试')) throw Error('语音未完成')
      await delay(250)
    }
    throw Error('没有得到最终结果')
  })()
  const done=await Promise.allSettled([send,observe])
  for (const result of done) if (result.status==='rejected') throw result.reason
} finally { await app.close() }
