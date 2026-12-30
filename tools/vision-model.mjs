// Offline calibration only. Inputs are local diagrams supplied by the user and
// S19 gallery references identified by numeric id. No artwork is included in RApp.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { inflateSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { describe } from '../src/vision/feature.ts'
import { center,illustrated } from '../src/vision/grid.ts'
import { markedBoard } from '../src/vision/anchors.ts'
import { readPng } from '../src/vision/png.ts'
import { shortName } from '../src/search.ts'
import { names,equipment } from './labels.mjs'

// Keys use the same article / image numbers as the guide collection. Only
// labeled cells are used, never the title or the identity of an entire board.
const examples={
  761:[[24,"璐璐"],[27,"月男"]],
  762:[[26,"蚂蚱"]],
  764:[[4,"蔚"]],
  768:[[25,"卡莎"],[27,"德莱文"]],
  770:[[5,"酒桶"],[6,"奇亚娜"],[20,"伊芙琳"]],
  777:[[27,"芸阿娜"]],
  778:[[1,"瑟提"],[25,"EZ"]],
  782:[[25,"巴德"]],
  38604:[[0,"加里奥"],[1,"莉莉娅"],[2,"努努"],[3,"日女"],[4,"凯隐"],[21,"巴德"],[26,"史密奇"],[27,"泽丽"]],
  38605:[[1,"芮尔"],[3,"狗头"],[4,"乌鸦"],[5,"奎桑提"],[17,"吸血鬼"]],
  38606:[[27,"琴女"]],
  38607:[[4,"盖伦"],[14,"佛耶戈"],[25,"梅尔"],[27,"阿狸"]],
  38608:[[1,"牛头"],[2,"洛克"],[19,"派克"],[27,"阿萝拉"]],
  38609:[[3,"扎克"],[10,"尤克琴"],[11,"俄洛伊"],[14,"男枪"],[15,"砂槌"],[17,"宝石"],[21,"岩雀"],[22,"猫咪"],[27,"佐伊"]],
  38611:[[1,"安妮"],[2,"布隆"],[4,"龙女"],[21,"卢锡安"],[27,"金克丝"]],
  38612:[[4,"锤石"],[27,"烬"]],
  38613:[[0,"奥拉夫"],[21,"纳尔"],[25,"德莱文"],[26,"薇恩"],[27,"卡牌"]],
  38614:[[14,"阿卡丽"],[21,"妮蔻"]],
  38615:[[3,"可酷伯"],[22,"芬妮"],[23,"提莫"],[26,"璐璐"]],
  38616:[[19,"永恩"],[22,"卡莎"]],
  38617:[[3,"猴子"],[19,"盲僧"],[21,"风女"],[23,"拉露恩"],[25,"女枪"],[27,"霞"]],
  38704:[[21,"炸弹人"],[27,"小炮"]],
  38705:[[5,"蒙多"]],
  38707:[[4,"阿木木"],[16,"艾克"],[19,"阿卡丽"],[20,"亚索"],[26,"女枪"],[27,"赛娜"]],
  38713:[[3,"掘墓"],[23,"派克"],[27,"卡牌"]],
  39005:[[8,"鳄鱼"],[21,"艾希"]],
  39104:[[2,"地狱像"],[27,"天使"]],
  39108:[[3,"莉莉娅"],[9,"武器"],[22,"烈娜塔"]],
  39208:[[21,"铁男"]],
  39209:[[22,"阿狸"],[24,"凯隐"]],
  39215:[[26,"豹女"]],
  39302:[[4,"凯南"],[21,"烈娜塔"]],
  39409:[[21,"死歌"],[25,"天使"]],
  39418:[[4,"安妮"],[23,"酒桶"],[27,"死歌"]],
  39804:[[26,"金克丝"]],
}

// Two screenshots of the editor have nonstandard margins. Measurements are
// only used to obtain individual reference patches during calibration.
const measurements={38614:[121,33.6,48.55],39804:[114,31.6,47.7]}

// Small, JPEG-compressed equipment in the purple editor has a heavy black
// frame. These labels were reviewed on individual images at source scale.
const compact={
  38708:[[20,'无尽 夜刃 饮血'],[26,'鬼书 饮血 夜刃']],
  38709:[[3,'狂徒 振奋 冰甲'],[25,'蓝霸符 青龙刀 帽子']],
  38711:[[10,'偷偷'],[26,'饮血 血手 泰坦']],
  38715:[[21,'青龙刀 无尽 杀人剑']],
  38811:[[19,'无尽 蓝霸符 正义']],
  38905:[[8,'薄暮']],
  38914:[[8,'虚空杖 饮血 帽子']],
  39006:[[17,'五杀转'],[18,'羊刀 泰坦 夜刃']],
  39009:[[1,'冰甲 离子'],[2,'泰坦 大天使 冕卫'],[8,'法爆 正义 夜刃']],
  39107:[[3,'板甲 血手 冕卫']],
  39111:[[1,'冰甲 离子'],[2,'泰坦 大天使 冕卫']],
  39114:[[10,'离子']],
  39204:[[4,'泰坦 饮血 冕卫']],
  39413:[[27,'青龙刀 无尽 链枷']],
  39912:[[10,'鬼书 虚空杖']],
}

const folder=process.argv[2]||'build/vision'
const load=p=>readFileSync(join(folder,p))
const png=path=>readPng(load(path),(data,maxOutputLength)=>inflateSync(data,{maxOutputLength}))
const game=JSON.parse(load('gamedata.txt')).data
const dictionaries={portraits:[],cards:[],items:[],compact:[]}
function add(kind,label,image,x,y,width) {
  const d=describe(image,x,y,width)
  assert(d && d.variation>=8 && label.length<=(kind==='items'||kind==='compact'?4:3),'请核对 '+label)
  const mask=Array.from(d.mask,w=>w.toString(16).padStart(8,'0')).join('')
  dictionaries[kind].push([label,mask])
}
for (const file of readdirSync(join(folder,'refs')).sort()) {
  const m=file.match(/^(hero|item)-(\d+)\.png$/)
  if (!m) continue
  const hero=m[1]==='hero'
  const {name}=game[hero?'hero':'equip'].find(e=>e.id===m[2])
  const im=png('refs/'+file)
  assert.equal(im.width,im.height)
  const label=hero?(names[name]??shortName(name)):(equipment[name]??name.replace('纹章','转'))
  add(hero?'portraits':'items',label,im,im.width/2,im.height/2,im.width*(hero?.68:.87))
}
for (const [id,cells] of Object.entries(examples)) {
  const im=png('boards/'+id+'.png')
  const grid=illustrated(im)
  if (measurements[id]) {
    const [x,y,dx]=measurements[id].map(value=>value*im.width/462)
    Object.assign(grid,{x,y,dx,dy:dx*.837})
  }
  for(const [pos,label] of cells) {
    const {x,y}=center(grid,pos)
    add('cards',label,im,x,y,grid.dx*.70)
  }
  if (id==='39302') {
    // The illustrated guide uses a different icon for the same item.
    const {x,y}=center(grid,3)
    add('items','饮血',im,x,y+grid.dx*.338,grid.dx*.181)
  }
}
for (const [id,cells] of Object.entries(compact)) {
  const im=png('boards/'+id+'.png'),grid=markedBoard(im)
  assert(grid,'请核对图中空格位置 '+id)
  for (const [pos,labels] of cells) {
    const {x,y}=center(grid,pos),kit=labels.split(' ')
    kit.forEach((item,i)=>{
      const dx=.011+.187*(i-(kit.length-1)/2)
      add('compact',item,im,x+grid.dx*dx,y+grid.dx*(.38-.006*Math.floor(pos/7)),grid.dx*.14)
    })
  }
}
for(const [key,entries] of Object.entries(dictionaries)){
  assert(entries.length>=(key==='compact'?40:80),key+' 样本不足')
  console.log(key,entries.length,'patterns /',new Set(entries.map(r=>r[0])).size,'labels')
}
const result='// S19 comparison features, generated by tools/vision-model.mjs\n'+
  Object.entries(dictionaries).map(([key,list])=>'export const '+key+': [string,string][] = [\n'+list.map(entry=>'  '+JSON.stringify(entry)+',\n').join('')+']\n').join('')
if (process.argv.includes('--write')) writeFileSync('src/data/sight.ts',result)
else assert.equal(readFileSync('src/data/sight.ts','utf8'),result)
