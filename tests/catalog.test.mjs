import test from 'node:test'
import assert from 'node:assert/strict'
import {guides,featured,citation} from '../src/catalog.ts'
import {codes} from '../src/data/codes.ts'
import {validate,exportBuild,decode,shareID,gameShare} from '../src/personal.ts'
import {boardCell} from '../src/session.ts'
import {artifacts,roster,change} from '../src/search.ts'
import {fit,wrapPlan,units,itemRows} from '../src/fit.ts'

test('预装攻略完整且编号、格位、英雄和装备均有效',()=>{
  assert.equal(guides.length,43)
  assert.equal(new Set(guides.map(g=>g.id)).size,guides.length)
  assert.equal(new Set(guides.map(g=>g.name)).size,guides.length)
  assert.equal(roster.length,85)
  assert.equal(featured.length,11)
  assert.deepEqual(guides.slice(0,11).map(g=>g.id),featured)
  for(const ids of Object.values(artifacts)) for(const id of ids) assert(guides.some(g=>g.id===id))
  for(const g of guides) {
    validate(g)
    assert(g.id>0 && g.board.length>=6 && g.gear.length>0)
    assert(citation(g).includes('林小北'))
    assert([g.traits,g.when,...g.stages,g.tip].every(s=>s.trim()))
  }
})

test('全部 65 个分享码对应有效的 S19 攻略，解码不丢数字精度',()=>{
  assert.equal(codes.length,65)
  assert.equal(new Set(codes.map(c=>c[0])).size,65)
  assert.equal(new Set(codes.map(c=>c[1])).size,42)
  for(const [code,id,title] of codes) {
    const digits=shareID(code)
    assert.match(digits,/^\d{30}$/)
    assert.equal(digits,Buffer.from(code,'base64').toString('ascii'))
    for (const value of [code,'【阵容码】#'+title+'#'+code,'复制这段话\n＃'+title+'＃\n'+code.slice(0,14)+'\n'+code.slice(14)+'，进入游戏']) {
      const read=decode(value)
      assert.equal(read.kind,'known')
      assert.equal(read.guide.id,id)
    }
  }
  for(const g of guides) {
    if(g.id===751) assert.equal(gameShare(g),'')
    else assert.equal(decode(gameShare(g)).guide.id,g.id)
  }
})

test('助手码精确往返所有预装字段，只分配新的本地编号',()=>{
  for(const g of guides) {
    const share=exportBuild(g)
    assert(share.startsWith('JCC1:'))
    const decoded=decode(share)
    assert.equal(decoded.kind,'custom')
    assert.deepEqual(decoded.guide,{...g,id:0})
    assert.equal(exportBuild(decoded.guide),share)
  }
})

test('4×7 棋盘左右镜像可逆，不挪动前后排或改变原数据',()=>{
  for(const g of guides) {
    for(let r=0;r<4;r++) for(let c=0;c<7;c++) {
      assert.equal(boardCell(g,r*7+c,true),boardCell(g,r*7+6-c))
    }
  }
  const guard=guides[0]
  assert.equal(boardCell(guard,21),'烈娜塔')
  assert.equal(boardCell(guard,21,true),'芬妮')
  assert.equal(boardCell(guard,3,true),'狗头')
})

test('215 段攻略分行后信息完整，均能用大字号装入 510 像素',()=>{
  for(const g of guides) for(const t of [g.when,...g.stages,g.tip]) {
    const lines=wrapPlan(t)
    assert(lines.length<=2)
    assert.equal(lines.join(''),t)
    for(const line of lines) {
      assert(units(line)<=21)
      assert(fit(line,510,24)>=23)
    }
  }
  assert.equal(wrapPlan('字'.repeat(38))[0].length,19)
  const prompt=wrapPlan(guides[2].when)
  assert(prompt.every(v=>v.length>5))
})

test('所有预装阵容两两转阵，共用、换下和补上无重叠或漏牌',()=>{
  for(const from of guides) for(const to of guides) {
    const {keep,add,drop}=change(from,to)
    assert.deepEqual(new Set([...keep,...add]),new Set(to.board.map(x=>x[1])))
    assert.deepEqual(new Set([...keep,...drop]),new Set(from.board.map(x=>x[1])))
    assert.equal(new Set([...keep,...add,...drop]).size,keep.length+add.length+drop.length)
    const rows=[keep,drop,add].flatMap(itemRows)
    assert(rows.length<=5)
    assert(rows.every(row=>fit(row,445,21)>=18))
  }
})
