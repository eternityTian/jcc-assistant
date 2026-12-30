import test from 'node:test'
import assert from 'node:assert/strict'
import {Session,phaseText} from '../src/session.ts'
import {guides,featured} from '../src/catalog.ts'
import {options,available} from '../src/data/options.ts'
import {pivots,search,shortName,tokens} from '../src/search.ts'
import {readProfile,exportBuild,decode,maxCustom} from '../src/personal.ts'
import {fit} from '../src/fit.ts'

const local=(write=async()=>{})=>{ const s=new Session(); s.load(null,write); return s }

test('所有预装攻略支持按名称、装备和运营口令直达',()=>{
  const s=local()
  for(const g of guides) {
    for (const [suffix,page] of [['','board'],['装备','gear'],['怎么运营','plan']]) {
      s.command('帮我打开'+g.name+suffix)
      assert.equal(s.current.id,g.id,g.name+suffix)
      assert.equal(s.page,page,g.name+suffix)
    }
  }
})
test('口语、别名和实际 ASR 误听',()=>{
  const s=local()
  for(const [input,id,page,phase] of [
    ['我想看护卫狗头站位',773,'board',0],['看中七。',773,'plan',2],['看中7',773,'plan',2],
    ['前期怎么过渡',773,'plan',1],['我要看四阶段',773,'plan',3],['看技巧',773,'plan',4],
    ['请打开绝世天使装备',783,'gear',0],['爵士天使的转职',783,'emblem',0],
    ['兄弟双西的后期思路',775,'plan',3],['看兄弟双C的神器',775,'relic',0],
    ['七钢月男',780,'board',0],['心之刚月男',780,'board',0],
    ['月卡95',779,'board',0],['他是电他是光',766,'board',0],
    ['互为狗头。',773,'board',0],['狗投怎么出装',773,'gear',0],['内瑟斯出装',773,'gear',0],
  ]) {
    s.command(input)
    assert.deepEqual([s.current.id,s.page,s.phase],[id,page,phase],input)
  }
  assert.equal(shortName('厄斐琉斯'),'月男')
  assert.equal(shortName('凯尔'),'天使')
  assert.equal(shortName('蕾欧娜'),'日女')
  assert.equal(shortName('金克斯'),'金克丝')
})
test('已有英雄、装备与条件给出可解释候选，优先覆盖最多条件',()=>{
  for(const [q,id] of [
    ['我有狗头和泰坦能玩什么',773],['来了狗头和莉莉娅',773],['二星安妮',748],
    ['我要羊刀',783],['没有羊刀',775],['法系装备',783],['大剑多',775],['光盾',765],
    ['死亡之舞',775],['护臂',400],['护卫转',773],['一把投机者之刃',783],
  ]) assert.equal(search(q)[0]?.guide.id,id,q)
  assert(!search('天使').some(m=>m.guide.id===39111))
  assert.deepEqual(tokens('大天使之杖'),['大天使'])
  const s=local()
  s.command('我有盖伦，亚索和永恩')
  assert.equal(s.page,'list')
  assert.equal(s.current.id,773)
  assert.equal(s.matches[0].hits.length,3)
  s.command('第二个')
  assert.equal(s.page,'board')
  assert.equal(s.current.id,s.matches[1].guide.id)
  s.command('并不存在的内容')
  assert.deepEqual(s.matches,[])
  s.command('第三套')
  assert.equal(s.page,'list')
  s.command('返回')
  assert.equal(s.page,'board')
})
test('神器、转职有独立项目，不混入常规三件套',()=>{
  assert.equal(Object.keys(options).length,34)
  assert.equal(Object.values(options).filter(x=>x.relic.length).length,32)
  for(const [id,extra] of Object.entries(options)) {
    assert(guides.some(g=>g.id===Number(id)))
    for(const type of ['relic','emblem']) {
      assert(extra[type].length<=3)
      for(const [hero,items] of extra[type]) {
        assert(hero.length<=3 && items)
        assert(fit(items,390,22)>=20)
      }
    }
  }
  const s=local()
  s.command('投机者之刃给谁')
  assert.equal(s.page,'list')
  assert.match(s.matches[0].reason,/给天使/)
  s.command('第一套')
  assert.equal(s.page,'relic')
  s.command('我有护卫转')
  assert.match(s.matches[0].reason,/给盖伦/)
  s.command('第一个')
  assert.equal(s.page,'emblem')
  assert.deepEqual(available(0),['gear'])
})

test('转阵先预览，支持按来牌继续筛选、环绕和确认',()=>{
  const s=local()
  s.command('我有卡牌和月男怎么转阵容')
  assert(s.isPivot)
  assert.equal(s.matches[0].guide.id,779)
  assert(!s.matches.some(m=>m.guide.id===773))
  s.command('第一套')
  assert.equal(s.page,'compare')
  assert.equal(s.current.id,773)
  assert.equal(s.preview.id,779)
  s.command('上一套')
  assert.equal(s.compareIndex,s.matches.length-1)
  s.command('下一套')
  assert.equal(s.compareIndex,0)
  s.command('选用')
  assert.equal(s.current.id,779)
  s.command('转阵')
  s.command('现在我有艾希')
  assert.equal(s.page,'list')
  assert.equal(s.isPivot,true)
  assert.equal(s.matches[0].guide.id,765)
  s.show('board')
  for(const g of guides) {
    const rows=pivots(g,guides)
    assert.equal(rows.length,guides.length-1)
    assert(!rows.some(m=>m.guide.id===g.id))
    assert(rows.every(m=>m.reason.includes('保留')))
  }
})

test('两端共用的分页、最近、收藏、镜像与运营导航',()=>{
  const s=local()
  let a=0,b=0
  const off=s.subscribe(()=>a++)
  s.subscribe(()=>b++)
  s.command('推荐阵容')
  assert.deepEqual(s.matches.map(m=>m.guide.id),featured)
  assert.equal(s.total,4)
  s.turn(-1);assert.equal(s.currentPage,4);assert.equal(s.visible.length,2)
  s.turn(1);assert.equal(s.currentPage,1)
  s.go(100);assert.equal(s.currentPage,4)
  s.command('第一套')
  s.command('收藏')
  s.command('收藏')
  assert.equal(s.favorites.length,1)
  s.command('镜像');assert(s.mirror)
  s.command('运营');s.turn(-1)
  assert.equal(s.phase,4)
  assert.equal(phaseText(s.current,s.phase),s.current.tip)
  s.show('board');s.show('plan')
  assert.equal(s.phase,4)
  s.command('最近使用');s.choose(0)
  assert(s.mirror)
  s.pick(guides[1]);assert(!s.mirror)
  s.command('我的收藏');s.choose(0);s.command('取消收藏')
  assert(!s.favorites.length)
  assert.equal(a,b)
  off()
  s.command('全部阵容')
  assert.equal(a+1,b)
})

test('保存按编辑顺序串行落地；失败提示，重试后恢复',async()=>{
  let fail=true
  const saved=[]
  const s=local(async data=>{
    if(fail) throw Error('unwritable')
    saved.push(readProfile(data))
  })
  s.favorite()
  await s.flush()
  assert.match(s.warning,/保存失败/)
  fail=false
  s.pick(guides[1])
  s.pick(guides[2])
  s.favorite()
  await s.flush()
  assert.equal(s.warning,'')
  assert.deepEqual(saved.map(p=>p.active),[783,775,775])
  assert.deepEqual(saved.at(-1).favorites,[775,773])
  const next=new Session()
  next.load(JSON.stringify(saved.at(-1)),async()=>{})
  assert.equal(next.current.id,775)
  assert.deepEqual(next.results('最近').map(m=>m.guide.id),[775,783])
  assert.equal(next.results('收藏').length,2)
})
test('损坏的存档不会覆盖磁盘，局部无效条目单独略过',async()=>{
  const s=new Session()
  let writes=0
  s.load('{invalid',async()=>{writes++})
  s.pick(guides[1])
  assert(s.warning)
  await s.flush()
  assert.equal(writes,0)
  const a={...guides[0],id:-1}
  const b={...guides[0],id:-2,board:[[99,'有误']]}
  const data=readProfile(JSON.stringify({active:-2,custom:[b,a,a],history:[1,-1,-2,-1],favorites:[-1,2]}))
  assert.deepEqual(data.custom,[a])
  assert.equal(data.active,773)
  assert.deepEqual(data.history,[-1])
  assert.deepEqual(data.favorites,[-1])
})
test('自建容量、原位修改、删除和依赖清理',()=>{
  const s=local()
  const copy=decode(exportBuild(guides[0])).guide
  for (let i=0;i<maxCustom;i++) s.save({...copy,name:'测试'+i})
  assert.throws(()=>s.save(copy),/上限/)
  const old=s.current
  s.favorite()
  s.save({...old,name:'替换'})
  assert.equal(s.current.id,old.id)
  assert.equal(s.custom.length,maxCustom)
  s.remove(old.id)
  assert(!s.favorites.includes(old.id))
  assert(!s.results('最近').some(m=>m.guide.id===old.id))
  assert.throws(()=>s.save(old),/删除/)
  assert.equal(s.current.id,773)
})
