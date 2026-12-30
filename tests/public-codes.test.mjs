import test from 'node:test'
import assert from 'node:assert/strict'
import { codes } from '../src/data/codes.ts'
import { published } from '../src/data/public.ts'
import { diagrams } from '../src/data/diagrams.ts'
import { guides } from '../src/catalog.ts'
import { Session,boardCell } from '../src/session.ts'
import { startDraft,parseGear } from '../src/draft.ts'
import { decode,exportBuild,gameCount,gameShare,official,palmCount,publicationBuild,readProfile,shareID,validate } from '../src/personal.ts'

const byRef=ref=>published.find(p=>p.ref===ref)
const long=published.filter(p=>p.ref.startsWith('d'))
const short=published.filter(p=>p.ref.startsWith('q'))
const payload=p=>p.code.split('#').at(-1)
const makeSession=()=>{
  const s=new Session()
  s.load(null,async()=>{})
  return s
}

test('林小北分享文本按原文配图预览，切换整理版也保留实际粘贴的编号',async()=>{
  const s=new Session()
  let raw
  s.load(null,async value=>{ raw=value })
  assert.equal(Object.keys(diagrams).length,64)
  for(const [code,id,title] of codes) {
    const base=guides.find(g=>g.id===id)
    const d=diagrams[code]
    s.openCode(code)
    assert.equal(s.current.id,id)
    assert.equal(s.share,'【阵容码】#'+title+'#'+code)
    assert.equal(s.showingDiagram,!!d)
    if (!d) {
      assert.equal(id,762)
      assert.equal(s.current.gear[0][0],'永恩')
      continue
    }
    validate(s.current)
    assert.deepEqual(s.current.board,d.board)
    assert.deepEqual(s.current.gear,d.gear)
    assert.equal(s.current.gear[0][0],base.gear[0][0])
    assert.deepEqual(parseGear(d.gear.map(pair=>pair.join(' '))),d.gear)
    for(const [pos,name] of d.board) assert.equal(boardCell(s.current,pos),name)
    await s.flush()
    const again=new Session()
    again.load(raw,async()=>{})
    assert.deepEqual(again.current,s.current)
    assert.deepEqual(decode(exportBuild(s.current)).guide.board,d.board)
    again.toggleDiagram()
    assert.deepEqual(again.current,base)
    assert.equal(again.share,s.share)
    again.toggleDiagram()
    assert.deepEqual(again.current,s.current)
    again.pick(base)
    assert(!again.showingDiagram)
    assert.deepEqual(again.current,base)
  }
})

test('同一合奏攻略的多条码分别还原原图，损坏的来源关联不会替换当前站位',()=>{
  const variants=codes.filter(([,id])=>id===754)
  assert.equal(variants.length,3)
  const s=makeSession()
  const set=new Set()
  for (const [code] of variants) {
    s.openCode(code)
    set.add(JSON.stringify(s.current.board))
  }
  assert.equal(set.size,3)
  const [other,id]=codes[0]
  s.load(JSON.stringify({active:id,showDiagram:true,variants:{[id]:variants[0][0]},custom:[]}),async()=>{})
  assert(!s.showingDiagram)
  s.openCode(other,false)
  assert(!s.showingDiagram)
  assert(s.diagram)
})

test('公开快照的全部格子、装备和编号都能保存、读取及分享',()=>{
  assert.equal(gameCount,94)
  assert.equal(palmCount,14)
  assert.equal(long.length,29)
  assert.equal(short.length,16)
  assert.equal(new Set([...codes.map(c=>c[0]),...long.map(payload)]).size,gameCount)
  for(const row of published) {
    const result=decode(row.code)
    assert.equal(result.kind,'published')
    assert(result.options.includes(row))
    const g=publicationBuild(row)
    validate(g)
    assert.equal(g.board.length,new Set(g.board.map(([pos])=>pos)).size)
    assert.deepEqual(parseGear(g.gear.map(pair=>pair.join(' '))),g.gear)
    for(const [i,h] of row.board) assert.equal(boardCell(g,i),h)
    const [stored]=readProfile(JSON.stringify({custom:[{...g,id:-1}]})).custom
    assert.deepEqual(stored,{...g,id:-1})
    const {gameCode,officialId,...safe}=g
    assert.deepEqual(decode(exportBuild(stored)),{kind:'custom',guide:safe})
    if (result.short) {
      assert.equal(gameShare(stored),'')
      assert.equal(official(stored.officialId),row)
      assert.equal(decode(row.code.slice(-6)).kind,'published')
    } else {
      assert.equal(shareID(payload(row)),Buffer.from(payload(row),'base64').toString())
      assert.equal(gameShare(stored),row.code)
      assert.equal(decode(payload(row),[stored]).guide.id,-1)
    }
  }
})

test('实码样例从公开详情的行列换算，装备绑定到原英雄，标题不能替换棋盘',()=>{
  const id='MjIwMDY3MzAyODc5ODA4NTYxNzk2Mjc1NTQzMjQw'
  for (const raw of [id,'【阵容码】#任意名称#'+id,'〖阵容码〗＃泽丽95＃ '+id.slice(0,16)+'\n\u200b'+id.slice(16)+'，复制进游戏']) {
    const r=decode(raw)
    assert.equal(r.kind,'published')
    assert.equal(r.short,false)
    const g=publicationBuild(r.options[0])
    assert.equal(g.name,'泽丽95')
    assert.deepEqual(g.board,[[3,'蒙多'],[9,'努努'],[10,'史密奇'],[14,'日女'],[15,'武器'],[18,'蔚'],[20,'加里奥'],[21,'巴德'],[27,'泽丽']])
    assert.deepEqual(g.gear,[['泽丽','轻语 无尽 青龙刀'],['史密奇','泰坦 饮血 血手'],['蒙多','振奋 狂徒 板甲'],['努努','鬼书'],['蔚','偷偷']])
    g.gear[0][1]='测试'
    assert.equal(r.options[0].gear[0][1],'轻语 无尽 青龙刀')
  }
  assert.equal(decode('【阵容码】#泽丽95#'+id.slice(0,-1)+'x').kind,'unknown')
  assert.equal(decode('【阵容码】 '+id).kind,'published')
  const other=id.slice(0,-1)+'x'
  const post=decode('#铲铲攻略# 〖阵容码〗＃我的  阵容＃\n'+other+' 复制到游戏查看')
  assert.deepEqual(post,{kind:'unknown',title:'我的 阵容',gameCode:'【阵容码】#我的 阵容#'+other})
  assert.equal(decode(byRef('d155').code).options[0].name,'心之钢')
  for (const text of [id+'\n'+id,byRef('d141').code+'\n'+byRef('d155').code,
    byRef('d141').code+' 【金铲铲】3oIYfN','【金铲铲】3oIYfN【金铲铲】11OTEW',
    '【金铲铲】11otew','11OTEW1',id+'A',id+'=']) assert.equal(decode(text).kind,'invalid',text)
})

test('同一掌盟短码的多个版本独立，保存编辑不会把短码发回游戏',async()=>{
  const s=makeSession()
  const r=decode('【金铲铲】11OTEW')
  assert.equal(r.kind,'published')
  assert.equal(r.short,true)
  assert.deepEqual(r.options.map(p=>p.ref),['q5005','q5024'])
  assert.notDeepEqual(r.options[0].board,r.options[1].board)
  for (const p of r.options) {
    const first=publicationBuild(p)
    s.save(startDraft(first))
    assert.equal(s.share,'')
    assert.equal(s.current.officialId,p.ref)
    const edit=startDraft(s.current)
    s.save({...edit,name:'自己改的'})
    assert.equal(s.current.officialId,p.ref)
    assert.throws(()=>s.save(first),/已保存/)
    assert.equal(startDraft(s.current,'副本','').officialId,undefined)
  }
  assert.equal(s.custom.length,2)
  assert.equal(decode('11OTEW',s.custom).options.length,2)
  assert.throws(()=>s.save({...publicationBuild(r.options[0]),gameCode:long[0].code}),/出处/)
})

test('同码手工绑定优先，编辑、重启、删除后仍能找回公开版本',async()=>{
  const s=new Session()
  let snapshot
  s.load(null,async raw=>{snapshot=raw})
  const row=byRef('d145')
  const g=publicationBuild(row)
  s.save(startDraft(g,g.name,g.gameCode))
  const id=s.current.id
  s.save({...s.current,name:'测试别名'})
  await s.flush()
  const next=new Session()
  next.load(snapshot,async()=>{})
  next.openCode(payload(row))
  assert.equal(next.current.name,'测试别名')
  assert.equal(next.share,row.code)
  assert.throws(()=>next.save(g),/绑定/)
  next.remove(id)
  assert.equal(decode(row.code,next.custom).kind,'published')
})

test('装备翻页覆盖第 4 到 12 人，换阵清页码，单行与预览延续选中英雄',()=>{
  const s=makeSession()
  const g=publicationBuild(byRef('q5024'))
  s.save(g)
  s.command('装备')
  assert.equal(s.gearPages,2)
  s.command('下一页')
  assert.equal(s.gearPage,1)
  assert.equal(s.current.gear[3][0],'洛克')
  s.command('下一页')
  assert.equal(s.gearPage,0)
  s.command('上一页')
  assert.equal(s.gearPage,1)
  s.glance(5,true)
  s.show('gear')
  assert.equal(s.gearPage,1)
  const board=Array.from({length:12},(_,i)=>[i,'甲'+i])
  s.save({...g,officialId:undefined,board,gear:board.map(([,h])=>[h,'泰坦 泰坦 饮血'])})
  assert.equal(s.gearPage,0)
  assert.equal(s.gearPages,4)
  s.show('gear')
  s.turn(-1)
  assert.equal(s.gearPage,3)
  s.glance(-1,false)
  assert.equal(s.slot,11)
  s.command('下一位')
  assert.equal(s.slot,0)
  assert.equal(decode(exportBuild(s.current)).guide.gear.length,12)
})
