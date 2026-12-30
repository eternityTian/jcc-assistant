import test from 'node:test'
import assert from 'node:assert/strict'
import { photoDraft,chooseCarry,needsReview } from '../src/vision/review.ts'
import { cropBoard,importSize } from '../src/vision/photo.ts'
import { boardBounds,center,illustrated } from '../src/vision/grid.ts'
import { onPhone } from '../src/vision/steps.ts'
import { codes } from '../src/data/codes.ts'
import { guides } from '../src/catalog.ts'
import { diagrams } from '../src/data/diagrams.ts'
import { decode, gameShare, validate, exportBuild } from '../src/personal.ts'
import { startDraft,parseGear } from '../src/draft.ts'
import { Session } from '../src/session.ts'

const unknown='【阵容码】#占位测试#'+Buffer.from('987654321098765432109876543210').toString('base64')
const unlisted=()=>({
  layout:'攻略图',bounds:{x:35,y:4,width:630,height:320},unsure:[],partial:[],
  board:[[1,'牛头'],[2,'洛克'],[9,'加里奥'],[18,'地狱像'],[19,'派克'],[20,'乌鸦'],[21,'巴德'],[26,'梅尔'],[27,'阿萝拉']],
  gear:[['牛头','冰甲 冰甲 振奋'],['洛克','偷偷 法爆 离子'],['派克','偷偷 夜刃 血手'],['阿萝拉','青龙刀 帽子 法爆'],['梅尔','鬼书 虚空杖']],
})

test('一图流独立导入不需要编号，保存后可重新打开、分享和改动主力',async()=>{
  const scan=unlisted()
  const before=structuredClone(scan)
  const draft=photoDraft(scan)
  const other=chooseCarry(draft,'阿萝拉')
  const {guide}=other
  assert.equal(draft.autoName,true)
  assert.equal(guide.id,0)
  assert.equal(guide.gameCode,undefined)
  assert.equal(guide.officialId,undefined)
  assert(guide.name.includes('阿萝拉'))
  validate(guide)
  assert.deepEqual(guide.board,before.board)
  assert.deepEqual(guide.gear[0],['阿萝拉','青龙刀 帽子 法爆'])
  assert.deepEqual(guide.gear[1],['牛头','冰甲 冰甲 振奋'])
  assert.deepEqual(parseGear(guide.gear.map(g=>g.join(' '))),guide.gear)
  assert.deepEqual(draft.guide.gear,scan.gear)
  assert.equal(chooseCarry(other,'无'),other)
  assert.deepEqual(scan,before)
  const s=new Session()
  let snapshot
  s.load(null,async value=>{snapshot=value})
  s.save(guide)
  await s.flush()
  assert(!/gameCode|officialId|bounds|imports\/|memory:|unsure|partial/.test(snapshot))
  const next=new Session()
  next.load(snapshot,async()=>{})
  assert.equal(next.current.id,-1)
  assert.equal(next.share,'')
  assert.equal(next.gearPages,2)
  assert.deepEqual(next.current.board,scan.board)
  assert.deepEqual(next.current.gear,guide.gear)
  assert.equal(decode(unknown,next.custom).kind,'unknown')
  const shared=decode(exportBuild(next.current))
  assert.equal(shared.kind,'custom')
  assert.deepEqual(shared.guide,guide)
})

test('已知配图只建议名称和主力，不能复制攻略、编号或覆盖识别到的出装',()=>{
  let n=0
  for (const [code,id] of codes) {
    const d=diagrams[code]
    if (!d || d.partial) continue
    const scan={...unlisted(),board:d.board,gear:d.gear.toReversed()}
    const {guide,autoName}=photoDraft(scan)
    const src=guides.find(g=>g.id===id)
    assert(!autoName)
    assert(guide.name.includes(src.name))
    assert.equal(gameShare(guide),'')
    assert.deepEqual(guide.gear[0],d.gear[0])
    assert.deepEqual(Object.fromEntries(guide.gear),Object.fromEntries(d.gear))
    assert.deepEqual(guide.board,d.board)
    assert.deepEqual(guide.stages,['','',''])
    assert.equal(guide.traits,'')
    validate(guide)
    const changed=structuredClone(scan)
    changed.gear[0][1]='新装备'
    const other=photoDraft(changed)
    assert(other.autoName)
    assert.deepEqual(other.guide.gear,changed.gear)
    assert.equal(other.guide.id,0)
    assert.equal(other.guide.gameCode,undefined)
    n++
  }
  assert(n>50)
})

test('只在未收录编号下主动选图才绑定，重选及编辑不会把编号带入独立导入',()=>{
  const binding=decode(unknown)
  assert.equal(binding.kind,'unknown')
  let linked=photoDraft(unlisted(),binding)
  assert.equal(linked.guide.name,'占位测试')
  linked=chooseCarry(linked,'派克')
  assert.equal(linked.guide.name,'占位测试')
  const scan={...unlisted(),gear:[]}
  const replacement=photoDraft(scan,linked.binding)
  assert.equal(replacement.guide.gameCode,unknown)
  const edit=g=>startDraft(g,g.name,g.gameCode)
  const direct=photoDraft(scan)
  assert(!direct.binding)
  validate(direct.guide)
  assert.equal(gameShare(edit(direct.guide)),'')
  const s=new Session()
  s.save(edit(direct.guide))
  assert.equal(decode(unknown,s.custom).kind,'unknown')
  s.save(edit(replacement.guide))
  assert.equal(s.share,unknown)
  assert.equal(decode(unknown,s.custom).guide.id,s.current.id)
  assert.equal(s.custom.length,2)
  assert.equal(gameShare(s.custom[1]),'')
})

test('疑似格与装备不完整时先核对，问号不写入实际阵容',()=>{
  assert(!needsReview(unlisted()))
  for (const issue of [{unsure:[0,27]},{partial:['牛头']},{smallIcons:true}]) {
    const scan={...unlisted(),...issue}
    const draft=photoDraft(scan)
    assert(needsReview(draft.scan))
    assert(!JSON.stringify(draft.guide).includes('?'))
    assert.equal(draft.guide.gameCode,undefined)
  }
})

test('主力头像只能影响识别出的出装顺序，不新增英雄或推荐装备',()=>{
  const scan=unlisted()
  const draft=photoDraft({...scan,carry:'阿萝拉'})
  assert.deepEqual(draft.guide.gear[0],['阿萝拉','青龙刀 帽子 法爆'])
  assert.deepEqual(draft.guide.board,scan.board)
  assert.deepEqual(chooseCarry(draft,'梅尔').guide.gear[0],['梅尔','鬼书 虚空杖'])
  for(const carry of ['其他','加里奥']) {
    const g=photoDraft({...scan,carry}).guide
    assert.deepEqual(g.gear,scan.gear)
    assert.deepEqual(g.board,scan.board)
  }
})

test('对照图保留半格错位和最后一排装备，所有边界在原图内',()=>{
  assert(importSize.width*importSize.height<=1280*1600)
  const im={width:1280,height:803}
  const grid=illustrated(im)
  const box=boardBounds(im,grid)
  assert(box.x>im.width*.4 && box.y>=0)
  assert(box.x+box.width<=im.width && box.y+box.height<im.height*.45)
  for(let pos=0;pos<28;pos++) {
    const {x,y}=center(grid,pos)
    assert(x-grid.dx*.45>=box.x && x+grid.dx*.45<=box.x+box.width)
    assert(y-grid.dx*.45>=box.y && y+grid.dx*.48<=box.y+box.height)
  }
  assert.deepEqual(boardBounds({width:640,height:300},{...grid,x:20,y:15,dx:99,dy:85}),
    {x:0,y:0,width:640,height:300})
})

test('图片对照只保留棋盘，加载或裁切失败不妨碍已有识别结果',async()=>{
  for (const fail of ['','load','render']) {
    const calls=[]
    function task(label){
      return {
        result:fail===label?Promise.reject(Error(label)):Promise.resolve('memory:'+label),
        dispose:()=>calls.push(label),
      }
    }
    const {bounds}=unlisted()
    const result=await cropBoard({
      load:path=>{assert.equal(path,'imports/test.png');return task('load')},
      render:opts=>{
        assert.equal(opts.image,'memory:load')
        assert.deepEqual(opts.ops.crop,bounds)
        return task('render')
      },
    },'imports/test.png',bounds,{width:1280,height:802})
    if (fail) {
      assert.equal(result,undefined)
      assert.deepEqual(calls,fail==='load'?['load']:['render','load'])
    } else {
      assert.equal(result.resource,'memory:render')
      assert.deepEqual(calls,['load'])
      result.dispose()
      assert.deepEqual(calls,['load','render'])
    }
  }
})

test('切换页面会中断尚未结束的识别，过期结果不能进入预览',async()=>{
  let steps=0
  function* task(){ while (steps<40) { steps++; yield } return 42 }
  await assert.rejects(onPhone(task(),()=>steps<3),/CANCELLED/)
  assert.equal(steps,3)
  assert.equal(await onPhone(task()),42)
})
