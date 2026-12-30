import { Column, ForEach, Image, Row, Space, state } from 'rapp'
import type { BoardImage } from './vision/photo.ts'
import { needsReview, type PhotoDraft } from './vision/review.ts'
import { button, card, danger, full, gold, grid, icon, ink, line, mint, muted, panel, ratio, rule, sea, soft, text, white } from './palette.ts'

export class ImportNotice {
  private readonly items=state<string>([])
  set(value:string) { this.items.set(value?[value]:[]) }
  render() {
    return Column({},[
      ForEach(this.items,msg=>Column({},[
        text(msg,14,msg.startsWith('正在')?mint:danger),Space(8),
      ]).style({width:full}),v=>v),
    ]).style({width:full})
  }
}

export function imageEntry(choose:()=>void) {
  return Row({align:'center',justify:'between'},[
    icon('photo',29),
    Column({},[
      line('选择一图流或截图',18,mint),Space(4),
      line('无需阵容码 · 识别英雄、站位和装备',13,white),
    ]).style({width:ratio(.76)}),
    icon('arrow',19),
  ]).style({width:full,padding:16,background:sea,borderRadius:16}).onClick(choose)
}

type Actions={
  back:()=>void
  replace:()=>void
  compare:()=>void
  highlight:(hero:string)=>void
  edit:()=>void
  save:()=>void
}

export function photoPanel(draft:PhotoDraft,small:boolean,feedback:ImportNotice,
    image:BoardImage|undefined,original:boolean,actions:Actions) {
  const {guide:g,scan,binding}=draft
  const layout=scan.layout==='攻略图'?'一图流':scan.layout
  const board=scan.unsure.length?{
    ...g,board:[...g.board,...scan.unsure.map((n):[number,string]=>[n,'?'])],
  }:g
  const unsure=needsReview(scan)
  const message=(scan.smallIcons?'装备图标较小，请对照原图核对。':'')+
    (scan.unsure.length?'请核对标有「?」的格子。':'')+
    (scan.partial.length?'请补查'+scan.partial.join('、')+'的装备。':'')
  return Column({},[
    Row({align:'center',justify:'between'},[
      button('返回导入',actions.back,ratio(.27),card,soft,40,14),
      line('识别结果',18,white,ratio(.38),'center'),
      button('重新选图',actions.replace,ratio(.27),sea,mint,40,14),
    ]).style({width:full}),
    Space(12),feedback.render(),
    Column({},[
      Row({justify:'between',align:'center'},[
        line(g.name,g.name.length>8?(small?13:15):g.name.length>7?17:20,gold,ratio(.61)),
        line(g.board.length+' 格 · '+g.gear.length+' 人带装',13,muted,ratio(.39),'end'),
      ]).style({width:full}),
      Space(6),
      Row({justify:'between',align:'center'},[
        line(layout+(binding?' · 保存后绑定该码':' · 独立导入'),14,soft,ratio(.67)),
        image?button(original?'看识别结果':'看原图',actions.compare,ratio(.32),panel,mint,36,14):Space(0),
      ]).style({width:full}),
      Space(8),
      original && image?Image({res:image.resource,fit:'fit'}).style({width:full,height:176}):grid(board,small),
      Space(10),rule(),Space(6),
      g.gear.length?Column({},[
        ForEach(g.gear,([hero,items],i)=>Row({align:'center'},[
          line(hero,15,i===0?gold:mint,ratio(.22)),text(items,15,white,ratio(.55)),
          i===0?line('主力',14,gold,ratio(.23),'center'):
            button('设主力',()=>actions.highlight(hero),ratio(.23),sea,mint,36,13),
        ]).style({width:full,padding:{top:3,bottom:3}}),([hero])=>hero),
      ]).style({width:full}):text('未识别到装备，可在编辑时补充。',14,muted),
    ]).style({width:full,padding:12,background:card,borderRadius:16}),
    Space(12),
    text(unsure?message:'请核对站位和出装，保存后同步到眼镜。',14,unsure?danger:soft),
    Space(12),
    unsure?button('核对并编辑',actions.edit,full,gold,ink):
      Row({justify:'between'},[
        button('核对并编辑',actions.edit,ratio(.46),panel,white),
        button('保存选用',actions.save,ratio(.51),gold,ink),
      ]).style({width:full}),
    Space(16),
  ]).style({width:full})
}
