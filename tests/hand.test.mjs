import test from 'node:test'
import assert from 'node:assert/strict'
import {guides} from '../src/catalog.ts'
import {options} from '../src/data/options.ts'
import {roster} from '../src/search.ts'
import {handMatches,handMode,groupsFor,cleanHand,handLimit} from '../src/hand.ts'
import {Session} from '../src/session.ts'
import {transfer,kitHint} from '../src/transfer.ts'

const items=pairs=>pairs.flatMap(([,list])=>list.split(' '))
const extra=mode=>items(Object.values(options).flatMap(row=>row[mode]))
const groups=kind=>groupsFor(kind,guides[0])
test('点选目录无遗漏、无不可能的选项，首字母页最多五行',()=>{
  for(const [kind,expected] of [
    ['英雄',roster],['装备',guides.flatMap(g=>items(g.gear)).filter(n=>!n.endsWith('转'))],
    ['神器',extra('relic')],['转职',extra('emblem').map(n=>n+'转')],
  ]) {
    const all=groups(kind).slice(kind==='英雄'?1:0).flatMap(g=>g.values)
    assert.deepEqual(new Set(all),new Set(expected),kind)
    assert.equal(all.length,new Set(all).size)
    assert(groups(kind).every(g=>g.values.length>0 && g.values.length<=25))
    for (const name of all) {
      assert(name.length<=4,name)
      const matches=handMatches([name],guides)
      assert(matches.length>0,name)
      for(const m of matches) {
        assert.deepEqual(m.hits,[name])
        if(kind==='英雄') assert(m.guide.board.some(pair=>pair[1]===name))
        if(kind==='装备') assert(items(m.guide.gear).includes(name))
      }
    }
  }
  for (const current of guides) assert(groupsFor('英雄',current)[0].values.includes(current.gear[0][0]))
})

test('来牌去重并按实际命中项数排序，同名装备与羁绊分开',()=>{
  assert.deepEqual(cleanHand(['狗头','狗头','内瑟斯','泰坦']),['狗头','泰坦'])
  assert.equal(cleanHand(roster).length,handLimit)
  assert.equal(handMode(['羊刀']),'gear')
  assert.equal(handMode(['天使','羊刀']),'board')
  assert.equal(handMode(['护卫转']),'emblem')
  assert.equal(handMode(['投机者','天使']),'relic')
  assert(!handMatches(['心之钢'],guides).some(m=>m.guide.id===775))
  const held=['狗头','莉莉娅','泰坦','奎桑提','烈娜塔','芬妮']
  for(const current of [undefined,...guides]) {
    const results=handMatches(held,guides,current)
    assert(results.length)
    assert(!results.some(r=>r.guide.id===current?.id))
    for(let i=1;i<results.length;i++) assert(results[i-1].hits.length>=results[i].hits.length)
  }
  const rows=handMatches(['永恩','亚索'],guides)
  assert(rows.length>2)
  assert(rows.slice(0,2).every(r=>r.hits.length===2))
})
test('阵容建议不替用户选用，神器转职按实际命中打开，转阵只能先预览',()=>{
  const s=new Session()
  s.load(null,async()=>{})
  s.matchHand(['天使','羊刀'])
  assert.equal(s.page,'list')
  assert.equal(s.current.id,773)
  assert.equal(s.matches[0].guide.id,783)
  s.choose(0)
  assert.equal(s.page,'board')
  s.matchHand(['投机者','天使'])
  s.choose(0)
  assert.equal(s.page,'relic')
  s.matchHand(['护卫转','天使'])
  s.choose(s.matches.findIndex(m=>m.guide.id===783))
  assert.equal(s.page,'board')
  s.matchHand(['护卫转'])
  s.choose(0)
  assert.equal(s.page,'emblem')
  s.pick(guides[0])
  s.matchHand(['狗头','莉莉娅','泰坦','奎桑提','烈娜塔','芬妮'],true)
  assert.equal(s.matches[0].guide.id,763)
  s.command('第一套')
  assert.equal(s.page,'compare')
  assert.equal(s.current.id,773)
  s.show('list')
  s.command('第一套')
  s.command('选用')
  assert.equal(s.current.id,763)
  s.browse('推荐')
  assert.deepEqual(s.hand,[])
})

test('一件装备不会被分给两人，尽量保留原携带者',()=>{
  const a={gear:[['狗头','泰坦 饮血 泰坦'],['天使','羊刀']]}
  const b={gear:[['盖伦','泰坦 饮血 泰坦'],['狗头','泰坦 泰坦'],['天使','羊刀']]}
  const plan=transfer(a,b)
  assert.equal(plan.reusable,4)
  assert.equal(plan.missing,2)
  assert.deepEqual(plan.kits[0].move,[{hero:'狗头',item:'饮血'}])
  assert.deepEqual(plan.kits[0].need,['泰坦','泰坦'])
  assert.match(kitHint(plan.kits[0]),/需补 泰坦 泰坦/)
  for (const from of guides) for(const to of guides) {
    const {kits,total,reusable,missing}=transfer(from,to)
    const inventory=items(from.gear)
    assert.equal(total,items(to.gear).length)
    assert.equal(reusable+missing,total)
    for(const kit of kits) {
      const used=[...kit.keep,...kit.move.map(m=>m.item)]
      const desired=to.gear.find(entry=>entry[0]===kit.hero)[1].split(' ')
      assert.deepEqual([...used,...kit.need].sort(),desired.sort())
      for(const item of used) {
        const i=inventory.indexOf(item)
        assert(i>=0)
        inventory.splice(i,1)
      }
    }
    assert.equal(inventory.length,items(from.gear).length-reusable)
  }
})
