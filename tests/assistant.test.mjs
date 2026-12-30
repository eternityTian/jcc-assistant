import test from 'node:test'
import assert from 'node:assert/strict'
import {showForAssistant} from '../src/assistant.ts'
import {Session} from '../src/session.ts'
import {guides} from '../src/catalog.ts'

test('系统助手只返回是否展示和视图信息，搜索与应用内共用路径',()=>{
  const s=new Session()
  s.load(null,async()=>{})
  s.save({...guides[1],id:0,name:'个人备注',tip:'只在本机显示'})
  const result=showForAssistant(s,'个人备注')
  assert.deepEqual(result,{shown:true,view:'board',found:true})
  assert(!JSON.stringify(result).includes('个人'))
  const gear=showForAssistant(s,'爵士天使装备')
  assert.deepEqual(gear,{shown:true,view:'gear',found:true})
  assert.equal(s.current.id,783)
  showForAssistant(s,'看中期')
  assert.equal(s.phase,2)
  assert.equal(showForAssistant(s,'不存在的东西').found,false)
  showForAssistant(s,'转阵')
  assert.equal(s.page,'list')
  showForAssistant(s,'第一套')
  assert.equal(s.page,'compare')
  assert.equal(showForAssistant(s,'选用').shown,false)
  assert.equal(s.current.id,783)
})
test('拒绝非查询操作，不覆盖收音中的本地会话',()=>{
  const s=new Session()
  s.load(null,async()=>{})
  for (const q of [null,'','   ','x'.repeat(81),'收藏','请帮我加入，收 藏','编辑阵容','删除','打开麦克风','复制剪贴板']) {
    assert.equal(showForAssistant(s,q).shown,false)
  }
  assert.deepEqual(s.favorites,[])
  assert.equal(s.page,'board')
  s.speak('phone')
  assert.equal(showForAssistant(s,'爵士天使').shown,false)
  assert.equal(s.current.id,773)
  s.cancel()
  s.load(null,async()=>{},{})
  s.startContinuous()
  assert.equal(showForAssistant(s,'爵士天使').shown,false)
  assert.equal(s.current.id,773)
  s.stopContinuous()
})
