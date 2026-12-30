// Safe for repeated runs in the dedicated lab. No microphone, clipboard or custom data edits.
import assert from 'node:assert/strict'
import {openLab} from './scenes.mjs'
import {guides} from '../src/catalog.ts'
import {gameShare} from '../src/personal.ts'
import {checkBoard,checkDisplay,checkIdle,selectGuide} from './check-display.mjs'

const app=await openLab()
const g=label=>app.click(label,'glasses')
const glasses=async label=>checkDisplay(await app.see('glasses',label))
const phone=label=>app.see('phone',label)
const original=guides[0]
const kayle=guides[1]

try {
  await checkIdle(app)
  await selectGuide(app,original)
  await g('镜像')
  checkBoard(await glasses('还原'),original,true)
  await phone('还原')
  await app.click('还原')
  checkBoard(await glasses('镜像'),original)
  console.log('手机查找、眼镜镜像、手机还原通过')

  for (const [button,title] of [['装备','核心装备'],['神器','神器备选'],['转职','转职备选']]) {
    await g(button)
    await glasses(title)
    await phone(title)
  }
  await app.click('运营')
  await glasses('开局条件')
  await g('下段')
  await g('下段')
  await glasses('中期搜牌')
  await app.scroll('end')
  await phone('正在显示')
  await app.click('04 后期成型')
  await glasses('后期成型')
  console.log('装备、备选与运营双向切换通过')

  await g('转阵')
  await glasses('转阵 · 护卫狗头')
  await g('护卫芸阿娜')
  const compare=await glasses('保留')
  for (const label of ['从 护卫狗头 转入','换下','补上','烈娜塔','泽丽 芸阿娜']) assert(compare.text.includes(label))
  await phone('选用这套')
  await g('下一套')
  await phone('护卫烈娜塔')
  await app.click('保留原阵容')
  checkBoard(await glasses('镜像'),original)
  console.log('转阵预览、翻页、保留原站位通过')

  await app.click('阵容库')
  await app.input('我有狗头和泰坦')
  await app.click('查找')
  const results=await glasses('护卫狗头')
  assert.equal(results.text[3],original.name)
  await g('护卫狗头')
  checkBoard(await glasses('镜像'),original)
  await app.click('阵容码')
  await app.input('JCC1:[]')
  await app.click('解析')
  await phone('助手码版本或格式不对')
  const unknown=Buffer.from('987654321098765432109876543210').toString('base64')
  await app.input('【阵容码】#测试-护卫狗头#'+unknown)
  await app.click('解析')
  await phone('手动补录')
  await app.input(gameShare(kayle))
  assert(!(await app.read()).text.includes('手动补录'),'更改输入应撤销上一次的预览')
  await app.click('解析')
  await phone(kayle.name)
  await app.click('打开阵容')
  checkBoard(await glasses(kayle.name),kayle)
  await selectGuide(app,original)
  console.log('来牌、无效码、未知码与已收录游戏码通过')
} finally { await app.close() }
