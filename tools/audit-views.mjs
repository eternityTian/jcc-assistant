// Opt-in integration test on a dedicated AVD. Traverses guides, so "recent" changes.
import assert from 'node:assert/strict'
import {openLab} from './scenes.mjs'
import {checkBoard,checkDisplay,checkIdle,selectGuide} from './check-display.mjs'
import {guides} from '../src/catalog.ts'
import {phases,phaseText} from '../src/session.ts'
import {available,options,loadoutLabels} from '../src/data/options.ts'

const app=await openLab()
const click=label=>app.click(label,'glasses')
const expect=async label=>checkDisplay(await app.see('glasses',label))
const compact=s=>s.replace(/\s+/g,'')
let boards=0,gears=0,notes=0,quick=0,strips=0

async function audit(g) {
  await selectGuide(app,g)
  boards++
  await click('镜像')
  checkBoard(await expect('还原'),g,true)
  boards++
  await app.see('phone','还原')
  await app.click('还原')
  checkBoard(await expect('镜像'),g)
  const titles={gear:'核心装备',relic:'神器备选',emblem:'转职备选'}
  for (const type of available(g.id)) {
    await click(loadoutLabels[type])
    const grid=await expect(titles[type])
    const desired=type==='gear'?g.gear:options[g.id][type]
    const rendered=grid.text.slice(2,-6).join('')
    assert.equal(compact(rendered),compact(desired.flat().join('')),g.name+' '+titles[type])
    gears++
  }
  await click('速览')
  for(const [index,[hero,items]] of g.gear.entries()) {
    const label=(index+1)+'/'+g.gear.length
    const glance=await expect(label)
    checkBoard(glance,g,false,true)
    assert(glance.text.includes(hero+' '+items),'速览装备不一致 '+g.name+' '+hero)
    await app.see('phone','高亮 '+hero)
    quick++
    if(index<g.gear.length-1) await click(label)
  }
  await click('单行')
  for(let step=0;step<g.gear.length;step++) {
    const i=(g.gear.length-1+step)%g.gear.length
    const label=(i+1)+'/'+g.gear.length
    const kit=g.gear[i].join(' ')
    const strip=await expect(kit)
    assert.deepEqual(strip.text,[label,kit,'展开','菜单','语音'])
    for(const line of strip.lines.filter(row=>row.includes(' Text ')||row.includes(' [click]'))) {
      const y=Number(line.match(/@\d+,(\d+)/)?.[1])
      assert(y>=176,'单行模式占用上方视野 '+line)
    }
    strips++
    if(step<g.gear.length-1) await click(label)
  }
  await click('展开')
  checkBoard(await expect('单行'),g,false,true)
  await click('菜单')
  await click('运营')
  for(let i=0;i<phases.length;i++) {
    if (i) await click('下段')
    const view=await expect(phases[i])
    assert.equal(view.text[0],g.name)
    const rendered=view.text.slice(3,-6).join('')
    assert.equal(compact(rendered),compact(phaseText(g,i)),g.name+' '+phases[i])
    notes++
  }
}

try {
  await checkIdle(app)
  for(const [index,g] of guides.entries()) {
    await audit(g)
    console.log((index+1)+'/'+guides.length,g.name,'通过')
  }
  await selectGuide(app,guides[0])
  console.log('已检查眼镜端 '+boards+' 次站位、'+gears+' 页装备与备选、'+quick+' 次速览、'+strips+' 次单行、'+notes+' 段运营')
} finally { await app.close() }
