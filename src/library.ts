import { Column, ForEach, Row, Space, textFieldController, type State } from 'rapp'
import { session as s, type Filter } from './session.ts'
import { guides } from './catalog.ts'
import { type Match } from './search.ts'
import { button, card, full, gold, headerChip, icon, ink, input, line, mint, muted, panel, ratio, sea, soft, text, white } from './palette.ts'

const labels:Record<Filter,string> = {推荐:'林小北  ·  19.2D',全部:'S19 阵容库',收藏:'我的收藏',自建:'我的阵容',最近:'最近使用',转阵:'转阵候选'}
const empty:Record<Filter,string> = {
  推荐:'暂时没有推荐',全部:'暂无内容',收藏:'在对局页点收藏，即可把常用阵容留在这里。',
  自建:'从一图流、阵容码导入或手动新建，保存后就会出现在这里。',最近:'选用阵容后，就能在这里快速切回。',转阵:'没有可用的转阵候选。',
}

function result(m:Match,index:number) {
  const g=m.guide
  const starred=s.favorites.includes(g.id)
  const active=s.current.id===g.id
  const head=g.gear[0]
  const info=head?head[0]+'   '+head[1].split(' ').join(' · '):g.board.slice(0,5).map(x=>x[1]).join('  ')
  return Column({},[
    Column({},[
      Row({justify:'between',align:'center'},[
        line((starred?'★  ':'')+g.name,18,active||starred?gold:white,ratio(.77)),
        active?line('当前',13,mint,ratio(.22),'end'):icon('arrow',18),
      ]).style({width:full}),
      Space(6),
      line(s.isPivot?m.reason:info,14,s.isPivot?mint:soft),
      Space(5),
      s.hand.length?text('符合 '+m.hits.length+'/'+s.hand.length+' 项   '+m.hits.join('  '),13,s.isPivot?soft:mint):
        line(!s.isPivot&&s.query&&m.hits.length?m.reason:g.traits || g.board.length+' 名英雄',13,s.query&&!s.isPivot?mint:muted),
    ]).style({width:full,padding:14,background:active?0x1a3238:card,borderRadius:16}).onClick(()=>s.choose(index)),
    Space(10),
  ]).style({width:full})
}
function filter(f:Filter) {
  return headerChip(f,!s.query&&s.filter===f,()=>s.browse(f),ratio(.187))
}
function pager(start:number) {
  const n=Math.ceil(s.matches.length/6)
  return Row({align:'center',justify:'between'},[
    button('上一页',()=>s.go(start===0?(n-1)*6:start-6),ratio(.32),card,soft,40,14),
    line((start/6+1)+' / '+n,14,muted,ratio(.35),'center'),
    button('下一页',()=>s.go((start+6)%(n*6)),ratio(.32),panel,white,40,14),
  ]).style({width:full})
}
export function library(draft:State<string>,openCodes:()=>void,openPicker:()=>void,small:boolean) {
  const ctrl=textFieldController()
  const run=()=>{
    void ctrl.blur().catch(()=>{})
    const q=draft.get().trim()
    if (s.hand.length && q===s.query) s.matchHand(s.hand,s.isPivot)
    else if (s.isPivot) s.browse('转阵',q)
    else if (q) s.command(q)
    else s.browse('全部')
  }
  const start=Math.floor(s.offset/6)*6
  const set=s.matches.slice(start,start+6)
  return Column({},[
    Row({justify:'between',align:'center'},[
      input(draft,s.isPivot?'按来牌筛选转阵候选':'如「狗头和泰坦」「看中期」',80,1,ctrl,run,ratio(.78)),
      button('查找',run,ratio(.20),gold,ink,48),
    ]).style({width:full}),
    Space(10),
    Row({align:'center',justify:'between'},[
      button(s.hand.length?'调整来牌  ·  '+s.hand.length+' 项':'选来牌',()=>{
        void ctrl.blur().catch(()=>{});openPicker()
      },ratio(.40),sea,mint,42,small?13:14,s.hand.length?'':'hand'),
      s.continuous?button((s.liveSource==='phone'?'手机':'眼镜')+'连听  ·  停止',()=>s.stopContinuous(),ratio(.57),mint,ink,42):
        Row({justify:'between'},[
          button('手机语音',()=>{void ctrl.blur().catch(()=>{});s.speak('phone')},ratio(.48),panel,mint,42,small?13:15),
          button('手机连听',()=>{void ctrl.blur().catch(()=>{});s.startContinuous('phone')},ratio(.48),mint,ink,42,small?13:15),
        ]).style({width:ratio(.57)}),
    ]).style({width:full}),
    Space(14),
    s.isPivot?Row({justify:'between'},[
      button('‹  原阵容',()=>s.show('board'),ratio(.34),card,soft,40,14),
      button('清空来牌',()=>s.browse('转阵'),ratio(.30),sea,mint,40,14),
      button('阵容库',()=>s.browse('推荐'),ratio(.30),card,soft,40,14),
    ]).style({width:full}):Row({justify:'between'},[
      filter('推荐'),filter('全部'),filter('收藏'),filter('自建'),filter('最近'),
    ]).style({width:full}),
    Space(14),
    Row({justify:'between',align:'center'},[
      line(s.hand.length?(s.isPivot?'从 '+s.current.name+' 转阵':'按来牌匹配度排序'):
        s.query?(s.isPivot?'转阵  ':'搜索  ')+s.query:s.isPivot?'从 '+s.current.name+' 转阵':labels[s.filter],15,white,ratio(.72)),
      line(s.matches.length+' 套',14,muted,ratio(.27),'end'),
    ]).style({width:full,height:28}),
    Space(8),
    set.length?Column({},[
      ForEach(set,(m,i)=>result(m,i+start),m=>m.guide.id),
      s.matches.length>6?pager(start):Space(0),
    ]).style({width:full}):Column({},[
      text(s.query?'没有找到匹配的阵容。试试简称、核心装备或羁绊。':empty[s.filter],16,soft),
      Space(14),
      button('查看全部 '+guides.length+' 套预装阵容',()=>s.browse('全部'),full,panel,mint),
      Space(10),button('导入或新建阵容',openCodes,full,sea,mint),
    ]).style({width:full,padding:16,background:card,borderRadius:16}),
    Space(16),
  ]).style({width:full})
}

export function voicePanel() {
  const source=s.alternative??'phone'
  return Column({},[
    line('语音搜索',15,mint),Space(8),
    text(s.voice,21,white),Space(8),
    s.partial?Column({},[
      text(s.partial,19,mint),Space(10),
      button('采用这段指令',()=>s.usePartial(),full,sea,mint),Space(10),
    ]).style({width:full}):Space(0),
    text(s.interrupted?'本次没有切换阵容。可以重试眼镜收音，或选择其他输入方式。':
      '看到「正在听」后再说。首次使用请允许麦克风权限。',15,soft),
    Space(12),
    s.interrupted?Row({justify:'between'},[
      button('返回',()=>s.cancel(),ratio(.22),panel,muted),
      button('眼镜连听',()=>s.startContinuous(),ratio(s.alternative ? .35 : .75),sea,mint),
      s.alternative==='phone'?button('用手机说',()=>s.speak('phone'),ratio(.37),mint,ink):Space(0),
    ]).style({width:full}):Row({justify:'between'},[
      button('返回',()=>s.cancel(),ratio(.34),panel,muted),
      s.recordingNow&&!s.ready?button('取消收音',()=>s.cancel(),ratio(.63),sea,mint)
        :button(s.ready?'说完了':!s.alternative?'重试':source==='phone'?'用手机说':'用眼镜说',
          ()=>s.ready?s.speak(s.source??'phone'):s.retryVoice(),ratio(.63),mint,ink),
    ]).style({width:full}),
    Space(14),button('改用文字搜索',()=>s.browse('全部'),full,panel,soft),
  ]).style({width:full,padding:18,background:card,borderRadius:18})
}
