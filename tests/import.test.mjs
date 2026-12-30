import test from 'node:test'
import assert from 'node:assert/strict'
import {DraftBoard,parseGear,startDraft} from '../src/draft.ts'
import {guides} from '../src/catalog.ts'
import {codes} from '../src/data/codes.ts'
import {Session} from '../src/session.ts'
import {decode,shareID,exportBuild,gameShare,validate,maxShareLength} from '../src/personal.ts'

const unknown=Buffer.from('987654321098765432109876543210').toString('base64')
const raw='【阵容码】#小助手-护卫狗头#'+unknown

test('未知编号不能靠相同标题冒充已知阵容，手动绑定后再次导入可用',async()=>{
  const match=decode(raw)
  assert.equal(match.kind,'unknown')
  assert.equal(match.title,'护卫狗头')
  assert.equal(shareID(unknown),'987654321098765432109876543210')
  let saved
  const s=new Session()
  s.load(null,async v=>{saved=v})
  const draft=startDraft(guides[0],'自己改的狗头',match.gameCode)
  assert.equal(draft.id,0)
  s.save(draft)
  const id=s.current.id
  assert.equal(gameShare(s.current),raw)
  assert.throws(()=>s.save(draft),/绑定/)
  await s.flush()
  const next=new Session()
  next.load(saved,async()=>{})
  for (const code of [raw,unknown,'#错误名称#'+unknown]) {
    const r=decode(code,next.custom)
    assert.equal(r.kind,'known')
    assert.equal(r.local,true)
    assert.equal(r.guide.id,id)
    assert.equal(r.guide.name,'自己改的狗头')
  }
  const copy=decode(exportBuild(next.current))
  assert.equal(copy.guide.gameCode,undefined)
  next.remove(id)
  assert.equal(decode(raw,next.custom).kind,'unknown')
})
test('解析只按有效 ID 匹配，不按标题或前缀猜测',()=>{
  const [code,id]=codes[0]
  assert.equal(decode('【阵容码】#完全不同的标题#'+code).guide.id,id)
  assert.equal(decode('〖阵容码〗#标题#'+code).guide.id,id)
  for(const input of ['', ' ', 'x'.repeat(maxShareLength+1), 'TFTSet19-'+code,
    '【阵容码】##老版##@@H4sIAAAAAA', '【阵容码】#foo#'+code+'x',code.slice(0,-1),
    code+'=','A'.repeat(40),raw+'\n'+raw,'JCC1:garbage','JCC1:[1,2]', 'JCC1:null']) {
    assert.equal(decode(input).kind,'invalid',input.slice(0,20))
  }
})
test('助手码校验越界、重复、异常字段、别名冲突和不可用装备',()=>{
  const g=startDraft(guides[1])
  for(const patch of [
    {name:''},{name:[]},{name:'无效\n名'},{name:'名字\u202e测试'},{name:'太'.repeat(11)},
    {board:[]},{board:[[0,'狗头'],[0,'盖伦']]},{board:[[0,'内瑟斯'],[1,'狗头']]},
    {board:[[-1,'天使']]},{board:[[28,'天使']]},{board:[[15.5,'天使']]},{board:[[1,'伊泽瑞尔']]},
    {gear:[['狗头','板甲']]},{gear:[['天使','']]},{gear:[['天使','羊刀'],['天使','羊刀']]},
    {gear:[['天使',null]]},{gear:[[1,false]]},{gear:[['天使','字'.repeat(16)]]},
    {traits:'一'.repeat(17)},{tip:'太'.repeat(39)},{stages:['a','b']},{stages:[null,null,null]},
  ]) {
    const invalid={...g,...patch}
    assert.throws(()=>validate(invalid))
    assert.equal(decode(exportBuild(invalid)).kind,'invalid')
  }
})
test('编辑模板绝不改动来源，棋子可互换、清空、补入和批量放置',()=>{
  const original=guides[0]
  const before=JSON.stringify(original)
  const draft=new DraftBoard(startDraft(original))
  draft.tap(21)
  assert.equal(draft.unit,'烈娜塔')
  draft.tap(27)
  draft.tap(27)
  assert.equal(draft.unit,'烈娜塔')
  draft.tap(25)
  draft.tap(25)
  assert.equal(draft.remove(),'烈娜塔')
  draft.tap(25)
  draft.put('金克斯')
  assert(draft.board.some(([i,h])=>i===25&&h==='金克丝'))
  draft.tap(25)
  assert.equal(draft.put('烈娜塔'),'金克丝')
  assert.equal(JSON.stringify(original),before)
  const b=new DraftBoard()
  b.put('内瑟斯，蕾欧娜  / 凯尔 + 厄斐琉斯')
  assert.deepEqual(b.board.map(x=>x[1]),['狗头','日女','天使','月男'])
  const snapshot=JSON.stringify(b.board)
  assert.throws(()=>b.put('卡牌 内瑟斯'),/重复/)
  assert.equal(JSON.stringify(b.board),snapshot)
  assert.throws(()=>b.put(' '))
  b.put('A B C D E F G H')
  assert.equal(b.board.length,12)
  assert.throws(()=>b.put('Z'),/12/)
  b.tap(0);b.tap(0)
  assert.equal(b.selected,-1)
})
test('新建、编辑、复制与装备字段区别明确',()=>{
  const g=startDraft()
  assert.equal(g.name,'')
  assert.equal(g.id,0)
  const custom={...guides[1],id:-1,gameCode:raw}
  assert.deepEqual(startDraft(custom),custom)
  const copy=startDraft(custom,'新阵容','')
  assert.equal(copy.id,0)
  assert.equal(copy.gameCode,undefined)
  assert.deepEqual(parseGear(['内瑟斯  泰坦，饮血 / 泰坦','  ','凯尔：羊刀+巨杀']),[['狗头','泰坦 饮血 泰坦'],['天使','羊刀 巨杀']])
  assert.throws(()=>parseGear(['狗头']),/装备/)
})
test('本机新英雄与装备也可以被查找',()=>{
  const g={...startDraft(),name:'临时打法',board:[[5,'甲兵'],[26,'乙将']],gear:[['乙将','法杖 灵玉']]}
  const s=new Session()
  s.load(null,async()=>{})
  s.save(g)
  const id=s.current.id
  s.pick(guides[1])
  s.command('我有甲兵和灵玉')
  assert.equal(s.current.id,id)
  assert.equal(s.page,'board')
})
test('同一玩法的各版游戏码保持导入的准确编号，重启后仍可复制原版',async()=>{
  let snapshot
  const s=new Session()
  s.load(null,async s=>{ snapshot=s })
  const set=codes.filter(([,id])=>id===783)
  assert(set.length>1)
  for(const [code,id,title] of set) {
    const r=decode('【阵容码】#外部备注#'+code)
    s.openCode(r.payload)
    assert.equal(s.current.id,id)
    assert.equal(s.share,'【阵容码】#'+title+'#'+code)
    await s.flush()
    const next=new Session()
    next.load(snapshot,async()=>{})
    assert.equal(next.share,s.share)
    next.pick(guides[0])
    assert.notEqual(next.share,s.share)
    next.pick(guides[1])
    assert.equal(next.share,s.share)
  }
  const invalid=JSON.parse(snapshot)
  invalid.variants[783]=unknown
  const loaded=new Session()
  loaded.load(JSON.stringify(invalid),async()=>{})
  assert.equal(loaded.share,gameShare(guides[1]))
  assert.throws(()=>loaded.openCode(unknown),/重新解析/)
})
test('给同一未知编号换标题也不能重复绑定，坏绑定不影响已保存棋盘',()=>{
  const s=new Session()
  s.load(null,async()=>{})
  s.save(startDraft(guides[0],'绑定 A',raw))
  assert.throws(()=>s.save(startDraft(guides[1],'绑定 B','#别名#'+unknown)),/绑定/)
  assert.throws(()=>s.save(startDraft(guides[1],'绑定 B',gameShare(guides[1]))),/绑定/)
  assert.throws(()=>s.save(startDraft(guides[1],'绑定 B','任意内容')),/无效/)
  const old=s.current
  s.openCode(unknown)
  assert.equal(s.share,raw)
  s.load(JSON.stringify({custom:[old,{...old,id:-2,gameCode:'#新标题#'+unknown}]}),async()=>{})
  assert.equal(s.custom.length,2)
  assert.equal(s.custom[1].gameCode,undefined)
})
