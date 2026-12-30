import assert from 'node:assert/strict'
import {boardCell} from '../src/session.ts'

export function checkDisplay(view) {
  assert.deepEqual(view.viewport,{width:540,height:220})
  assert.deepEqual(view.layout.issues,[])
  assert.equal(view.layout.truncated,false)
  for (const line of view.lines) {
    if (!line.includes('Text "') && !line.includes(' [click]')) continue
    const rect=line.match(/@(-?\d+),(-?\d+) (\d+)x(\d+)/)
    assert(rect,'无法定位眼镜文本或按钮')
    const [x,y,w,h]=rect.slice(1).map(Number)
    assert(x>=0 && y>=0 && x+w<=540 && y+h<=220 && w>0 && h>0,'眼镜节点超出画布 '+line)
  }
  return view
}
export function checkBoard(view,g,mirror=false,quick=false) {
  checkDisplay(view)
  assert.equal(view.text[0],g.name)
  const units=view.lines.filter(line=>line.includes(' Text "') && line.includes(' 65x29'))
  assert.equal(units.length,g.board.length,g.name+' 站位人数有误')
  for (let pos=0;pos<28;pos++) {
    const hero=boardCell(g,pos,mirror)
    if (!hero) continue
    const row=Math.floor(pos/7)
    const [x,y]=[17+68*(pos%7)+34*(row%2),43+32*row]
    assert(units.some(line=>line.includes('Text "'+hero+'" @'+x+','+y+' ')),g.name+' 的 '+hero+' 应在第 '+(pos+1)+' 格')
  }
  assert(view.text.includes(quick?'菜单':mirror?'还原':'镜像'))
}
export async function checkIdle(app) {
  const glass=await app.read('glasses')
  assert(!glass.text.includes('语音搜索'),'请先结束语音会话')
  const phone=await app.read('phone')
  assert(phone.text.includes('对局') && !phone.text.includes('保存选用'),'请先回到对局')
  assert(!phone.lines.some(x=>x.includes(' TextField ') && !x.includes('[inputText] ""')),'请先结束输入并回到对局')
}
export async function selectGuide(app,g) {
  await app.click('阵容库')
  await app.input(g.name)
  await app.click('查找')
  const view=await app.see('glasses',g.name)
  if (view.text.includes('还原')) await app.click('还原','glasses')
  checkBoard(await app.see('glasses','镜像'),g)
}
