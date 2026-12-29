// Exercises the running RApp only. Use DevTool's guarded observation IDs.
import {AppAgentTools} from '@rayneo/rapp-pack/packer/dev/agent-tools.mjs'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import {fileURLToPath} from 'node:url'

export async function openLab() {
  const client=await AppAgentTools.open(fileURLToPath(new URL('../',import.meta.url)))
  const {result}=await client.simulator({action:'host_status'})
  const link=result?.links?.find(item=>item.selected)
  assert(link?.transport==='tcp' && link.pairingState==='paired' &&
    link.connectionState==='connected' && link.renderReady,'模拟器未连接或未就绪')
  const current=await client.status()
  assert(current.serial==='emulator-5562','请只使用专用虚拟设备 emulator-5562')

  async function read(target='phone') {
    const view=await client.inspect({target})
    assert.equal(view.displayed,true,'未显示 '+target)
    const all=view.tree.split('\n')
    const lines=all.filter(x=>!x.includes(' offscreen'))
    const text=lines.flatMap(x=>x.match(/Text "([^"]+)"/)?.[1]??[])
    return {...view,lines,text}
  }
  async function act(target,locate,op,options={},attempt=0) {
    const view=await read(target)
    const line=locate(view.lines)
    const nodeId=Number(line?.match(/#(\d+)/)?.[1])
    assert(nodeId,'缺少可操作的节点 '+op)
    try { await client.act({op,observationId:view.observationId,nodeId,...options}) }
    catch (error) {
      // Only this code means DevTool did not send the request at all.
      if (error.code!=='STALE_OBSERVATION' || attempt>=3) throw error
      await delay(80)
      return act(target,locate,op,options,attempt+1)
    }
  }
  async function click(label,target='phone') {
    return act(target,lines=>{
      const line=lines.find((v,i)=>{
        if (!v.includes('click')||v.includes(' disabled')) return false
        if (v.includes(JSON.stringify(label))) return true
        for (let j=i+1;j<lines.length&&lines[j].search(/\S/)>v.search(/\S/);j++) {
          if (lines[j].includes(JSON.stringify(label))) return true
        }
        return false
      })
      assert(line,target+' 当前页面没有可点的「'+label+'」')
      return line
    },'click')
  }
  async function input(text,index=0) {
    return act('phone',lines=>lines.filter(line=>line.includes(' TextField '))[index],'input',{text})
  }
  async function scroll(to) {
    return act('phone',lines=>lines.find(line=>line.includes(' Scroll ')),'scroll',to==='end'?{end:true}:{to})
  }
  async function see(target,label) {
    const deadline=Date.now()+6000
    do {
      const view=await read(target)
      if (view.text.includes(label)) return view
      await delay(100)
    } while (Date.now()<deadline)
    assert.fail(target+' 未显示「'+label+'」')
  }
  return {read,see,click,input,scroll,close:()=>client.close()}
}
