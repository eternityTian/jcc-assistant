import {handLimit, spokenItems} from './hand.ts'
import type {Guide} from './model.ts'
import {tokens} from './search.ts'

type FollowUp=
  | {kind:'hand',items:string[],pivot:boolean}
  | {kind:'kit',slot:number}
  | {kind:'command',value:string}

// Track only game entities for the current opt-in session. No transcript log.
export class Dialogue {
  hand:string[]=[]
  unit=''
  guide=0
  focus(g:Guide,slot:number) {
    this.guide=g.id
    this.unit=g.gear[slot]?.[0]??''
  }
  parse(s:string,g:Guide,pivot:boolean):FollowUp {
    const value=s.replace(/^(?:那(?:么)?|然后|接下来|再帮我|顺便|再看一下|再看看|再看|给我看看)+/,'')
      .replace(/(?:呢|吧|呀|啊)$/,'')
    if (/^(?:新的一局|开新局|重新开局|下一局|新开一局|清空来牌|清空手牌|清空这几张牌)$/.test(value)) {
      this.hand=[]
      this.focus(g,0)
      return {kind:'command',value:'站位'}
    }
    const words=tokens(value)
    const items=spokenItems(words)
    const turn=/转阵|换阵|转什么|转哪|怎么转(?!职)|还能转|能转成/.test(value)
    const more=/^(?:我)?(?:刚刚?)?(?:又|还|再|多|加上|补[了上]|算上|另外|外加)/.test(value)
    const remove=/^(?:卖了|卖掉|扔掉|去掉|减去|不要|没有|没了|不算)|(?:卖了|卖掉了|没了)$/.test(value)
    const cards=/我有|手[上里牌]|来[了张牌个]|拿到|抽到|刷到|开到|现在有|已经有|^有/.test(value)
    if (items.length && (cards||more||remove||turn)) {
      const keep=more||remove||turn||/^(?:来|抽到|刷到|拿到)/.test(value)
      const held=remove?this.hand.filter(x=>!items.includes(x)):
        [...new Set([...(keep?this.hand:[]),...items])].slice(-handLimit)
      this.hand=held
      return {kind:'hand',items:held,pivot:turn||pivot && keep}
    }
    if (this.hand.length && (turn&&!words.length&&value!=='确认换阵'||/^(?:我)?(?:这几张牌|这些牌|这些|现在|还能|可以|能)+(?:玩什么|玩啥|走什么|怎么搭|怎么选|怎么组)$/.test(value)))
      return {kind:'hand',items:this.hand,pivot:turn}

    // With no other lineup specified, resolve common questions against the
    // displayed guide. The stages and kits come from that guide only.
    const ask=value.replace(/^(?:我这套|这套|目前|当前|现在|阵容|这把|我|请问|想问一下|问一下|应该|需要|该|想知道|能不能告诉我)+/,'')
    if (/^(?:谁(?:是|来|当)?(?:主[力c西]|[c西]位|[c西])|(?:主[力c西]|[c西]位|核心)(?:英雄)?(?:是|用|给|有)?谁)$/i.test(ask))
      return g.gear.length?{kind:'kit',slot:0}:{kind:'command',value:'装备'}
    if (/^(?:主坦|主T|副[力c西]|前排)(?:是|有|用)?谁$/i.test(ask))
      return {kind:'command',value:'装备'}
    if (/^(?:几级|多少级|几人口|多少人口|什么等级|何时|啥时候|什么时候|哪个阶段|几杠几)(?:开始|要|该|需要|再)?(?:大搜|小搜|搜|搜牌|抽卡|刷牌|发力|启动|提速|[d滴]牌?)$/i.test(ask))
      return {kind:'command',value:'中期'}
    if (/^(?:怎么|如何|咋)(?:玩|打|开局|运营|起手|判断能不能玩)$|^(?:开局条件|运营思路|开局玩什么|怎么玩这套)$/.test(ask))
      return {kind:'command',value:'开局'}
    if (/^(?:前排|后排|全队|棋子)?(?:怎么站位?|如何站位?|站哪边|往哪边站|站位怎么摆|怎么摆|怎么放|怎么排|怎么摆站位)$/.test(ask))
      return {kind:'command',value:'站位'}
    if (/^(?:主[力c西]|核心)(?:需要|要|应该|该)?(?:带|穿|做|出|拿)什么(?:装备)?$/i.test(ask) && g.gear.length)
      return {kind:'kit',slot:0}
    if (/^(?:玩什么|玩啥|有什么推荐|推荐一套|推荐阵容)$/.test(ask))
      return {kind:'command',value:'推荐阵容'}

    const named=g.gear.findIndex(([who])=>words.includes(who.toLowerCase()))
    const last=this.guide===g.id?g.gear.findIndex(([who])=>who===this.unit):-1
    const role=/^(?:这个|这位|上一个)?(?:他|她|它|主[力cC西]|核心|副[力cC西]|主坦|前排)?(?:应该|要|该|的)?(?:带什么|拿什么|穿什么|给什么|装备|出装|怎么出|怎么给|怎么站|站哪|放哪|站位)/.test(value)
    if (named>=0 && items.length===1 && (/(?:装备|出装|怎么出|给什么|带什么|怎么站|站哪|放哪|站位|穿什么)/.test(value)||s.endsWith('呢')))
      return {kind:'kit',slot:named}
    if (role && !/^(?:装备|出装|站位)$/.test(value) && g.gear.length && !words.length) {
      if (/^(主坦|前排|副)/.test(value)) return {kind:'command',value:'装备'}
      return {kind:'kit',slot:/^(主|核心)/.test(value)||last<0?0:last}
    }
    if (items.length===1 && /给谁|谁带|谁拿|谁用/.test(value)) {
      const holders=g.gear.map(([,kit],i)=>kit.split(/\s+/).includes(items[0])?i:-1).filter(i=>i>=0)
      if (holders.length===1) return {kind:'kit',slot:holders[0]}
      if (holders.length>1) return {kind:'command',value:'装备'}
    }
    const phase=ask.match(/^(?:看|看看|讲讲|说说)?(开局|前期|中期|后期)(?:该|要|是|怎么|咋|如何|玩|打|搜|运营|过渡|做|办|上人口|搜牌|成型|思路|几级|几人口|发力|升人口)*$/)
    if (phase) return {kind:'command',value:phase[1]}
    return {kind:'command',value}
  }
}
