// Exercises previews only. Never reads the clipboard or saves a custom build.
import assert from 'node:assert/strict'
import {openLab} from './scenes.mjs'
import {guides} from '../src/catalog.ts'
import {codes} from '../src/data/codes.ts'
import {published} from '../src/data/public.ts'
import {diagrams} from '../src/data/diagrams.ts'
import {exportBuild} from '../src/personal.ts'
import {checkIdle} from './check-display.mjs'

const app=await openLab()
const {click,input,read,see}=app
let count=0
async function preview(text,g,action,diagram) {
  await input(text)
  if (g.ref && published.filter(p=>p.code===text).length>1) {
    await see('phone','这个掌盟短码有多套攻略')
    await click(g.name+' · '+g.gear[0][0])
  }
  await see('phone',g.name)
  const result=await see('phone',action)
  assert.deepEqual(result.layout.issues,[])
  assert(result.text.includes(g.name),g.name)
  const countAt=result.text.indexOf(g.board.length+(diagram?' 格':' 人')+' · '+g.gear.length+' 人带装')
  assert(countAt>0,'没有找到阵容人数 '+g.name)
  const cells=Array(28).fill('·')
  for (const [pos,hero] of g.board) cells[pos]=hero
  assert.deepEqual(result.text.slice(countAt+2,countAt+30),cells,g.name+' 的站位有误')
  for (const [,kit] of g.gear) assert(result.tree.includes('Text "'+kit+'"'),g.name+' 缺少 '+kit)
  count++
}
try {
  await checkIdle(app)
  await click('对局')
  const original=(await read('glasses')).text
  await click('导入')
  await see('phone','选择一图流或截图')
  const field=(await read()).lines.find(line=>line.includes(' TextField '))
  assert(field && field.includes('[inputText] ""'),'输入框非空，请先处理现有内容')
  for(const [code,id,title] of codes) {
    const build=guides.find(g=>g.id===id)
    await preview('【阵容码】#'+title+'#'+code,{...build,...diagrams[code]},'打开阵容',diagrams[code])
  }
  console.log(count+' 个林小北游戏码预览均匹配')
  for (const row of published) await preview(row.code,row,'保存并使用')
  console.log((count-codes.length)+' 套公开阵容的站位与装备均有预览')
  const unknown=Buffer.from('987654321098765432109876543210').toString('base64')
  await input('【阵容码】#'+guides[0].name+'#'+unknown)
  const u=await see('phone','选棋盘截图识别')
  assert(!u.text.includes('打开阵容') && u.text.includes('手动补录'),'同名不能直接匹配')
  await input('无效码')
  assert(!(await read()).text.includes('选棋盘截图识别'),'替换输入后须清除原预览')
  for(const guide of guides) await preview(exportBuild(guide),guide,'保存并使用')
  console.log((count-codes.length-published.length)+' 个助手码预览均匹配')
  await click('清空')
  assert.deepEqual((await read('glasses')).text,original,'只看预览不应切换眼镜')
  await click('对局')
  console.log('原阵容保持不变')
} finally { await app.close() }
