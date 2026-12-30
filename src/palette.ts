import { Column, Dimension, Image, Row, Space, Stack, Text, TextField, type DimensionValue,
  type State, type TextFieldController, type UI } from 'rapp'
import type { Guide } from './model.ts'
import { boardCell } from './session.ts'

export const ratio=Dimension.percent
export const full=Dimension.percent(1)
export const ink=0x0b131c, card=0x13212c, panel=0x192c39, raised=0x22394a
export const white=0xf3f7fc, soft=0xcbd9e4, muted=0x9fb4c7, gold=0xffd184
export const mint=0x77e8c2, sea=0x16413d, warm=0x3d3428, danger=0xff9c95
type Copy=string|State<string>

export function text(str:Copy,size=15,color=white,width:DimensionValue=full) {
  return Text({str}).style({width,fontSize:size,textColor:color})
}
export function line(str:Copy,size=15,color=white,width:DimensionValue=full,align:'start'|'center'|'end'='start') {
  const gravity=align==='end'?'centerEnd':align==='center'?'center':'centerStart'
  return Text({str,align,gravity,maxLines:1}).style({width,fontSize:size,textColor:color})
}
export function icon(name:string,size=19) {
  return Image({res:'@'+name+'.svg',fit:'fit'}).style({width:size,height:size})
}
export function rule() {
  return Row({}).style({width:full,height:1,background:0x273a47})
}
export function section(title:string,note='') {
  return Row({align:'center',justify:'between'},[
    line(title,18,white,ratio(.50)),
    line(note,13,muted,ratio(.49),'end'),
  ]).style({width:full,height:30})
}
export function button(label:Copy,tap:()=>void,width:DimensionValue=full,bg=panel,fg=white,height=44,size=15,symbol='') {
  return Row({align:'center',justify:'center'},[
    symbol?icon(symbol,18):Space(0),
    Space(symbol?6:0),
    Text({str:label,gravity:'center',maxLines:1}).style({fontSize:size,textColor:fg}),
  ]).style({width,height,borderRadius:12,background:bg}).onClick(tap)
}
export function input(bind:State<string>,placeholder:string,limit:number,lines=1,
  controller?:TextFieldController,submit?:()=>void,width:DimensionValue=full) {
  return TextField({bind,placeholder,controller,maxLength:limit,multiline:lines>1,maxLines:lines,minLines:1,
    autoCorrect:false,imeAction:submit?'search':lines>1?'newline':'done',softKeyboard:'auto'})
    .style({width,height:lines===1?48:24*lines+26,fontSize:16,textColor:white,cursorColor:mint,
      placeholderColor:muted,selectionColor:0x396361,padding:12,background:panel,borderRadius:12})
    .onEvent('submit',()=>{ if (submit) submit() })
}

type Board=Pick<Guide,'board'|'gear'>
function cell(g:Board,i:number,mirror:boolean,selected:number,tap:((i:number)=>void)|undefined,small:boolean) {
  const name=boardCell(g,i,mirror)
  const role=name?g.gear.findIndex(([hero])=>hero===name):-1
  const active=i===selected
  const color=active||role===0?ink:role>0?mint:name?white:0x496575
  const asset=active?'focus':!name?'empty':role===0?'carry':role>0?'equip':'unit'
  const node=Stack({gravity:'center'},[
    Image({res:'@cell_'+asset+'.svg',fit:'fill'}).style({width:full,height:full}),
    Text({str:name || (tap?'+':'·'),gravity:'center',align:'center',maxLines:1})
      .style({width:full,height:full,fontSize:(name.length>2?13:16)-(small?2:0),textColor:color}),
  ]).style({width:ratio(.133),height:44})
  if (tap) node.onClick(()=>tap(i))
  return node
}
function rank(g:Board,n:number,mirror:boolean,selected:number,tap:((i:number)=>void)|undefined,small:boolean) {
  const p=n*7
  return Row({align:'center'},[
    Row({}).style({width:ratio(n%2?.066:0),height:1}),
    cell(g,p,mirror,selected,tap,small),cell(g,p+1,mirror,selected,tap,small),
    cell(g,p+2,mirror,selected,tap,small),cell(g,p+3,mirror,selected,tap,small),
    cell(g,p+4,mirror,selected,tap,small),cell(g,p+5,mirror,selected,tap,small),
    cell(g,p+6,mirror,selected,tap,small),
  ]).style({width:full,height:44})
}
export function grid(g:Board,small:boolean,mirror=false,selected=-1,tap?:(i:number)=>void):UI {
  return Column({},[
    rank(g,0,mirror,selected,tap,small),
    rank(g,1,mirror,selected,tap,small),
    rank(g,2,mirror,selected,tap,small),
    rank(g,3,mirror,selected,tap,small),
  ]).style({width:full,height:176})
}
export function headerChip(label:string,on:boolean,click:()=>void,width:DimensionValue) {
  return button(label,click,width,on?gold:card,on?ink:muted,39,15)
}
