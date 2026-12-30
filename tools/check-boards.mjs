// Read-only comparison with the original, local S19 articles on macOS.
// Only ephemeral, resized screenshots are created. This does not write a model.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { inflateSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { codes } from '../src/data/codes.ts'
import { diagrams } from '../src/data/diagrams.ts'
import { recognize } from '../src/vision/recognize.ts'
import { readPng } from '../src/vision/png.ts'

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
  const max=Math.min(1280,Math.floor(w*850/h))
  const ops=source>=39803 && source<=39812?[]:
    max<1280?['--resampleHeight','850']:['-Z','1280']
  execFileSync('sips',[...ops,'-s','format','png',original,'--out',file])
  try {
    const im=readPng(readFileSync(file),(b,maxOutputLength)=>inflateSync(b,{maxOutputLength}))
    return recognize(im)
  } finally { unlinkSync(file) }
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
} finally {
  rmdirSync(tmp)
}
