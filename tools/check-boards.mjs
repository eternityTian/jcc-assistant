// Read-only comparison with the original, local S19 articles on macOS.
// Only ephemeral, resized screenshots are created. This does not write a model.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { crc32, inflateSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { codes } from '../src/data/codes.ts'
import { diagrams } from '../src/data/diagrams.ts'
import { recognize } from '../src/vision/recognize.ts'
import { readPng } from '../src/vision/png.ts'
import { importSize } from '../src/vision/photo.ts'
import { photoDraft } from '../src/vision/review.ts'
import { gameShare, validate } from '../src/personal.ts'

const root=process.argv[2]||'../../jcc-strategy-lab'
const articles=new Map()
for (const sub of readdirSync(root).filter(d=>d.startsWith('S19-'))) {
  const dir=join(root,sub)
  for (const row of JSON.parse(readFileSync(join(dir,'manifest.json'),'utf8'))) {
    const article=join(dir,row.folder)
    articles.set(Number(row.no),{article,md:readFileSync(join(article,'正文.md'),'utf8')})
  }
}
mkdirSync('build',{recursive:true})
const tmp=mkdtempSync(join('build','read-boards-'))
const file=join(tmp,'board.png')
function sourceFile(source,payload) {
  const poster=source<1000
  const {article,md}=articles.get(poster?source:Math.floor(source/100))
  const dir=join(article,'images')
  const path=readdirSync(dir).find(name=>{
    if (!poster) return parseInt(name)===source%100
    if (!name.endsWith('.png')) return false
    const image=readFileSync(join(dir,name))
    return image.readUInt32BE(16)===2560 && image.readUInt32BE(20)===1605
  })
  assert(path,'请核对配图文件 '+source)
  if (payload) {
    const i=md.indexOf('#'+payload)
    assert(i>=0,'原文已无该编号 '+source)
    if (!poster) {
      const last=Array.from(md.slice(0,i).matchAll(/!\[.*?\]\(images\/([^)]+)\)/g)).at(-1)
      assert.equal(last?.[1],path,'配图与编号顺序变化 '+source)
    }
  }
  return join(dir,path)
}
function scan(source,payload) {
  const original=sourceFile(source,payload)
  const [w,h]=execFileSync('sips',['-g','pixelWidth','-g','pixelHeight',original],{encoding:'utf8'})
    .match(/(?<=: )\d+/g).map(Number)
  const {width,height}=importSize
  const ops=source>=39803 && source<=39812?[]:
    w*height<h*width?['--resampleHeight',String(height)]:['-Z',String(width)]
  return recognize(resize(original,ops))
}
function resize(original,ops) {
  execFileSync('sips',[...ops,'-s','format','png',original,'--out',file])
  try {
    return readPng(readFileSync(file),(b,maxOutputLength)=>inflateSync(b,{maxOutputLength}))
  } finally { unlinkSync(file) }
}

// Full posters also exist without an associated game ID. Keep these two
// manual transcriptions in the audit only. The app sees pixels, never paths.
const additional=[
  {source:75102,board:[[1,'牛头'],[2,'洛克'],[9,'加里奥'],[18,'地狱像'],[19,'派克'],[20,'乌鸦'],[21,'巴德'],[26,'梅尔'],[27,'阿萝拉']],
    gear:[['阿萝拉','青龙刀 帽子 法爆'],['牛头','冰甲 冰甲 振奋'],['洛克','偷偷 法爆 离子'],['派克','偷偷 夜刃 血手'],['梅尔','鬼书 虚空杖']]},
  {source:76202,board:[[3,'盖伦'],[9,'奎桑提'],[10,'日女'],[20,'永恩'],[21,'豹女'],[22,'佛耶戈'],[25,'拉露恩'],[26,'蚂蚱'],[27,'阿狸']],
    gear:[['阿狸','法爆 青龙刀 帽子'],['盖伦','血手 血手 板甲'],['拉露恩','鬼书 法爆 青龙刀'],['日女','离子'],['豹女','偷偷']]},
]

function withMargins(im) {
  const width=im.width+44,height=im.height+98,channels=im.channels
  const stride=1+width*channels,bytes=new Uint8Array(height*stride)
  for (let j=0;j<im.height;j++)
    bytes.set(im.bytes.subarray(j*im.stride+1,(j+1)*im.stride),(j+71)*stride+1+22*channels)
  return {width,height,stride,channels,bytes}
}

// Vary how much of the left-hand trait panel, border and title survives.
// These are pixel bounds on the 1280-wide input, scaled for the smaller run.
const cropBoxes=[
  [582,12,1241,328],[578,0,1249,338],[566,4,1251,341],[550,0,1266,346],
  [529,2,1266,346],[517,7,1249,342],[440,2,1264,354],[402,4,1265,346],
]
function crop(im,box) {
  const [left,top,right,bottom]=box.map(v=>Math.round(v*im.width/1280))
  const width=right-left,height=bottom-top,channels=im.channels
  const stride=width*channels+1,bytes=new Uint8Array(stride*height)
  for (let y=0;y<height;y++) {
    const start=(top+y)*im.stride+1+left*channels
    bytes.set(im.bytes.subarray(start,start+stride-1),1+y*stride)
  }
  return {width,height,channels,stride,bytes}
}

// Associate a known source with each poster before running recognition. These
// six articles reproduce the same boards with different text or formatting.
const sameBoards=new Map([[77802,40010],[75702,39417],[75602,39110],
  [75401,39115],[75002,38716],[74802,40017]])
function posters() {
  const references=new Map([...Object.values(diagrams),...additional].map(d=>[d.source,d]))
  const images=new Map()
  let files=0,positions=0,kits=0,checks=0,cut=0
  for (const [number,{article}] of articles) {
    const dir=join(article,'images')
    for (const name of readdirSync(dir).filter(n=>n.endsWith('.png'))) {
      const source=join(dir,name)
      const bytes=readFileSync(source)
      const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20)
      if (w<2450 || Math.abs(w/h-1.595)>.036) continue
      files++
      const key=bytes.length+'-'+crc32(bytes)
      const index=number*100+parseInt(name)
      const expected=references.get(sameBoards.get(index)??index)??references.get(number)
      if (expected || !images.has(key)) images.set(key,{source,expected})
    }
  }
  for (const {source,expected} of images.values()) {
    assert(expected,'请人工核对未确认的棋盘 '+source)
    positions+=expected.board.length
    kits+=expected.gear.length
    for (const width of [importSize.width,960,750]) {
      const im=resize(source,['-Z',String(width)])
      function verify(picture,cropped=false) {
        const scan=recognize(picture)
        const {guide}=photoDraft(scan)
        const tag=source+' · '+picture.width+'×'+picture.height
        assert.deepEqual(scan.board,expected.board,'独立识图站位 '+tag)
        assert.deepEqual(Object.fromEntries(scan.gear),Object.fromEntries(expected.gear),'独立识图装备 '+tag)
        // A board-only cut does not include the recommended carry below it.
        if (!cropped) assert.equal(guide.gear[0][0],expected.gear[0][0],'首位英雄 '+tag)
        assert.deepEqual([...scan.unsure,...scan.partial],[],'未识别 '+tag)
        assert.equal(gameShare(guide),'')
        validate(guide)
        if (cropped) cut++
        else checks++
      }
      verify(im)
      if (width===960) verify(withMargins(im))
      if (width>=960) for (const box of cropBoxes) verify(crop(im,box),true)
    }
  }
  assert(images.size>=41,'本机一图流样本不完整')
  console.log(files+' 张一图流去重为 '+images.size+' 张，'+positions+' 格，'+kits+' 组装备，'+checks+' 次原图、缩放和留白检查通过')
  console.log(cut+' 次独立棋盘裁图检查通过，含两种分辨率和八种边距')
}
const crops=[
  '0加里奥 1俄洛伊 2史密奇 3盖伦 4日女 5奎桑提 21卢锡安 22猫咪 23阿狸',
  '3龙女 9加里奥 10安妮 11布隆 21猫咪 22梅尔 23史密奇 26金克丝 27卢锡安',
  '3龙女 9加里奥 10安妮 11布隆 21卡牌 22金克丝 23史密奇 26梅尔 27卢锡安',
  '0奥拉夫 1加里奥 2乌鸦 3掘墓 5史密奇 21天使 22卡牌 24巴德 25梅尔',
  '0掘墓 1奥拉夫 2加里奥 3乌鸦 4地狱像 6史密奇 21天使 22梅尔 25薇恩 27卡牌',
  '0奥拉夫 1加里奥 2乌鸦 3掘墓 4史密奇 5洛克 6地狱像 21天使 22梅尔 24盖伦',
  '0乌鸦 1奥拉夫 2地狱像 3掘墓 4佛耶戈 5史密奇 21薇恩 22卡牌 23梅尔 27努努',
  '0芮尔 2掘墓 3武器 4佛耶戈 5奎桑提 21卡牌 22史密奇 23蔚 26纳尔',
  '2掘墓 3武器 4佛耶戈 5芮尔 21卡牌 22史密奇 23蔚 24巴德 26纳尔',
  '0日女 1奎桑提 2加里奥 3芮尔 10努努 21巴德 22阿狸 26史密奇 27泽丽',
]
let total=0,positions=0,kits=0
try {
  for(const [code,id] of codes) {
    const d=diagrams[code]
    if (!d) {
      assert(id===762 && articles.get(762).md.includes('主养永恩'),'无可核对的原文图 '+id)
      continue
    }
    const actual=scan(d.source,code)
    assert.deepEqual(actual.board,d.board,'棋子或格位变化 '+d.source)
    assert.deepEqual(Object.fromEntries(actual.gear),Object.fromEntries(d.gear),'装备变化 '+d.source)
    assert.deepEqual(actual.partial,d.partial?[d.partial]:[],'待核对项变化 '+d.source)
    assert.deepEqual(actual.unsure,[],'出现未识别格 '+d.source)
    total++
    positions+=d.board.length
    kits+=d.gear.length
  }
  console.log(total+' 个游戏码与原文配图对应，核对 '+positions+' 格和 '+kits+' 组装备')
  for (const [i,expected] of crops.entries()) {
    const actual=scan(39803+i)
    assert.equal(actual.board.map(e=>e.join('')).join(' '),expected,'裁图定位偏差 '+(39803+i))
    assert.deepEqual(actual.gear,i===9?[['努努','鬼书']]:[])
    assert.deepEqual(actual.unsure,i===0?[6,13,20,27]:[])
  }
  console.log(crops.length+' 张裁图定位检查通过')
  posters()
} finally {
  rmdirSync(tmp)
}
