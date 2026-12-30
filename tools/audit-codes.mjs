// Exercises previews only. Never reads the clipboard or saves a custom build.
import assert from 'node:assert/strict'
import {openLab} from './scenes.mjs'
import {guides} from '../src/catalog.ts'
import {codes} from '../src/data/codes.ts'
import {exportBuild} from '../src/personal.ts'
import {checkIdle} from './check-display.mjs'

const app=await openLab()
const {click,input,read,see}=app
let count=0
async function preview(text,g,action) {
  await input(text)
  const changed=await read()
  assert(!changed.text.includes('打开阵容') && !changed.text.includes('保存并使用'))
  await click('解析')
  const result=await see('phone',action)
  assert.deepEqual(result.layout.issues,[])
  assert(result.text.includes(g.name),g.name)
  for (const [,hero] of g.board) assert(result.text.includes(hero),g.name+' 缺少 '+hero)
  count++
}
try {
  await checkIdle(app)
  await click('对局')
  const original=(await read('glasses')).text
  await click('阵容码')
  const field=(await read()).lines.find(line=>line.includes(' TextField '))
  assert(field && field.includes('[inputText] ""'),'输入框非空，请先处理现有内容')
  for(const [code,id,title] of codes) {
    const build=guides.find(g=>g.id===id)
    await preview('【阵容码】#'+title+'#'+code,build,'打开阵容')
  }
  console.log(count+' 个游戏码预览均匹配')
  for(const guide of guides) await preview(exportBuild(guide),guide,'保存并使用')
  console.log((count-codes.length)+' 个助手码预览均匹配')
  await click('清空')
  assert.deepEqual((await read('glasses')).text,original,'只看预览不应切换眼镜')
  await click('对局')
  console.log('原阵容保持不变')
} finally { await app.close() }
