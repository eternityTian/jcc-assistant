import test from 'node:test'
import assert from 'node:assert/strict'
import {crc32,deflateSync,inflateSync} from 'node:zlib'
import {readPng} from '../src/vision/png.ts'
import {cropBoard,pickScreenshot} from '../src/vision/photo.ts'
import {center,illustrated,snapChart} from '../src/vision/grid.ts'
import {onPhone} from '../src/vision/steps.ts'
import {describe,readPatterns,difference,closest} from '../src/vision/feature.ts'
import {cards,compact,items,portraits} from '../src/data/sight.ts'
import {recognize,scanSteps} from '../src/vision/recognize.ts'
import {validate} from '../src/personal.ts'

function word(n) {
  const b=Buffer.alloc(4)
  b.writeUInt32BE(n)
  return b
}
function chunk(name,bytes) {
  const body=Buffer.concat([Buffer.from(name),bytes])
  return Buffer.concat([word(bytes.length),body,word(crc32(body))])
}
function png(channels=3,filter=0,tail=0) {
  const w=13,h=10,stride=w*channels+1
  const source=Buffer.alloc(stride*h)
  const coded=Buffer.alloc(source.length+tail)
  for(let i=0;i<source.length;i++) {
    if (i%stride===0) { coded[i]=filter; continue }
    source[i]=(i*73+(i*i>>3))&255
    const left=i%stride>channels?source[i-channels]:0
    const top=i>=stride?source[i-stride]:0
    const corner=i>=stride&&i%stride>channels?source[i-stride-channels]:0
    const p=left+top-corner
    const paeth=[left,top,corner].sort((a,b)=>Math.abs(p-a)-Math.abs(p-b))[0]
    coded[i]=source[i]-[0,left,top,(left+top)>>1,paeth][filter]
  }
  const data=deflateSync(coded)
  return {
    source,stride,
    bytes:Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
      chunk('IHDR',Buffer.concat([word(w),word(h),Buffer.from([8,channels===4?6:2,0,0,0])])),
      chunk('IDAT',data.subarray(0,4)),chunk('IDAT',data.subarray(4)),chunk('IEND',Buffer.alloc(0))]),
  }
}
const inflate=(buf,maxOutputLength)=>inflateSync(buf,{maxOutputLength})
test('选图解码支持 RGB、RGBA、分块数据与五种逐行过滤方式',()=>{
  for (const n of [3,4]) for (const filter of [0,1,2,3,4]) {
    const {bytes,source,stride}=png(n,filter)
    const result=readPng(bytes,inflate)
    assert.equal(result.channels,n)
    assert.equal(result.stride,stride)
    for (let i=0;i<source.length;i++) if (i%stride!==0) assert.equal(result.bytes[i],source[i])
  }
})
test('截断、超限、未知格式和不合法的像素长度在识别前拒绝',()=>{
  const {bytes}=png()
  for (const bad of [bytes.subarray(1),bytes.subarray(0,-1),png(4,7).bytes,png(4,1,64).bytes]) {
    assert.throws(()=>readPng(bad,inflate))
  }
  for(const [i,value] of [[16,1],[20,1],[25,3],[28,1],[33,0xff]]) {
    const bad=Buffer.from(bytes)
    bad[i]=value
    assert.throws(()=>readPng(bad,()=>assert.fail('不应解压异常图片')),/无法读取/)
  }
  assert.throws(()=>readPng(bytes,(_,max)=>new Uint8Array(max-1)),/无法读取/)
})
test('只读本次选择，成功、超限和读取错误都会移除导入缓存，取消不访问文件',async()=>{
  const path='imports/01/board..v1.png'
  const calls=[]
  let entries=[{path,sizeBytes:500}]
  const storage={
    importFiles:async opt=>{
      assert.equal(opt.image.ops.format,'png')
      assert.equal(opt.image.ops.resize.mode,'fit')
      return entries
    },
    promises:{
      readFile:async p=>{calls.push('read '+p);return png().bytes},
      unlink:async p=>calls.push('clean '+p),
    },
  }
  const codec={decodeSync:(b,opts)=>{assert.equal(opts.format,'zlib');return inflate(b,opts.maxOutputBytes)}}
  const pick=()=>pickScreenshot(storage,codec,im=>im)
  assert.equal((await pick()).width,13)
  assert.deepEqual(calls.splice(0),['read '+path,'clean '+path])
  await assert.rejects(pickScreenshot(storage,codec,async()=>{throw Error('没认出棋盘')}),/棋盘/)
  await assert.rejects(pickScreenshot(storage,codec,()=>assert.fail('取消后仍在识图'),()=>false),/CANCELLED/)
  assert.deepEqual(calls.splice(0),['read '+path,'clean '+path,'read '+path,'clean '+path])
  storage.promises.readFile=async()=>{throw Error('读失败')}
  await assert.rejects(pick(),/读失败/)
  entries=[{path,sizeBytes:7000000}]
  await assert.rejects(pick(),/图片过大/)
  assert.deepEqual(calls.splice(0),['clean '+path,'clean '+path])
  entries=[]
  assert.equal(await pick(),undefined)
  for(const path of ['original.jpg','imports/../file','imports/./file']) {
    entries=[{path}]
    await assert.rejects(pick(),/路径/)
  }
  assert.deepEqual(calls,[])
})
function blank(width,height) {
  const stride=1+width*3
  return {width,height,channels:3,stride,bytes:new Uint8Array(stride*height)}
}

test('长截图只把原棋盘区域交给预览，颜色、透明度和行边界正确',async()=>{
  for (const channels of [3,4]) {
    const width=960,height=1450,stride=1+width*channels
    const bytes=new Uint8Array(height*stride)
    const bounds={x:390,y:720,width:420,height:183}
    const im={bytes,width,height,stride,channels}
    const row=j=>(bounds.y+j)*stride+1+channels*bounds.x
    for (let j=0;j<bounds.height;j++)
      for(let i=0;i<bounds.width*channels;i++) bytes[row(j)+i]=(i+j*5)%256
    let preview
    const result=await cropBoard({
      registerImage(png) {
        preview=readPng(png,inflate)
        const buf=Buffer.from(png)
        for(let i=8;i<buf.length;) {
          const end=i+8+buf.readUInt32BE(i)
          assert.equal(buf.readUInt32BE(end),crc32(buf.subarray(i+4,end)))
          i=end+4
        }
        return {result:Promise.resolve('memory:region'),dispose:()=>{}}
      },
    },'imports/phone.png',bounds,im,{encode:async data=>deflateSync(data),crc32})
    assert.equal(result.resource,'memory:region')
    assert.equal(preview.width,bounds.width)
    assert.equal(preview.height,bounds.height)
    assert.equal(preview.channels,channels)
    for(let j=0;j<bounds.height;j++) {
      const current=preview.bytes.subarray(j*preview.stride+1,(j+1)*preview.stride)
      assert.deepEqual([...current],[...bytes.subarray(row(j),row(j)+current.length)])
    }
    result.dispose()
  }
})
test('特征库只含简称与固定长度的比较结果，同名样本不造成歧义',()=>{
  for(const list of [portraits,cards,items]) {
    assert(new Set(list.map(r=>r[0])).size>=80)
    const models=readPatterns(list)
    for (const [name,hex] of list) {
      assert.match(hex,/^[0-9a-f]{96}$/)
      assert(name.length<=(list===items?4:3))
      const [{mask}]=readPatterns([[name,hex]])
      const m=closest(mask,models)
      assert.equal(m.name,name)
      assert.equal(m.delta,0)
      assert(m.gap>0)
      assert.equal(difference(mask,mask.map(v=>~v)),384)
    }
  }
  for (const [name,mask] of compact) {
    assert(items.some(e=>e[0]===name))
    assert.match(mask,/^[a-f0-9]{96}$/)
  }
})
test('纯色、模糊背景、裁切越界和小图不能自动生成阵容',()=>{
  assert.throws(()=>recognize(blank(320,180)),/太小/)
  for(const [w,h] of [[1280,576],[1280,802],[1280,526],[800,420],[640,800]]) {
    const im=blank(w,h)
    assert.equal(describe(im,1,1,50),undefined)
    assert.throws(()=>recognize(im),/没认出/)
    for(let i=0;i<im.bytes.length;i+=3) im.bytes[i]=35+Math.floor(i*45/im.bytes.length)
    assert.throws(()=>recognize(im),/没认出/)
  }
})

// Non-visual synthetic patches exercise every step of grid estimation,
// matching, kit alignment and ordering. No game artwork or network is needed.
function patch(im,x,y,w,seed) {
  const table=Uint8Array.from({length:6*6*3},()=>{seed=seed*16807%2147483647;return seed%256})
  for(let j=Math.floor(y-w/2);j<y+w/2;j++) for(let i=Math.floor(x-w/2);i<x+w/2;i++) {
    const cell=(a,b)=>Math.max(0,Math.min(5,Math.floor(3+(a+.5-b)*6/w)))
    const n=3*(cell(i,x)+6*cell(j,y))
    im.bytes.set(table.subarray(n,n+3),j*im.stride+1+i*3)
  }
  return describe(im,x,y,w).mask
}
test('横屏和裁图可按半格错位定位，保留一件、两件及相同装备，识别不足不返回棋盘',()=>{
  for(const [w,h,x0,y0,dx,dy,layout] of [
    [1280,576,481,147,90.7,75.25,'游戏截图'],
    [1000,500,1000/2-3.25*1000/7.3,250-1.5*500/4.065,1000/7.3,500/4.065,'棋盘裁图'],
  ]) {
    const im=blank(w,h)
    const atlas={cards:[],portraits:[],items:[]}
    const board=[[0,'甲'],[9,'乙'],[16,'丙'],[27,'丁']]
    const keys=['甲装','乙装','丙装']
    const kits=[[0],[1,2],[0,1,0],[]]
    for(const [i,[pos,name]] of board.entries()) {
      const r=Math.floor(pos/7)
      const x=x0+dx*((pos%7)+(r%2)*.5),y=y0+dy*r
      patch(im,x,y,.61*dx,i+18)
      kits[i].forEach((key,no)=>{
        const ex=x+(no-(kits[i].length-1)/2)*.2*dx,ey=y+.36*dx
        const mask=patch(im,ex,ey,.18*.87*dx,key+70)
        atlas.items.push({name:keys[key],mask})
      })
      atlas.portraits.push({name,mask:describe(im,x,y,.61*dx).mask})
      if (i===1) assert.throws(()=>recognize(im,atlas),/没认出/)
    }
    const scan=recognize(im,atlas)
    assert.equal(scan.layout,layout)
    assert.deepEqual(scan.board,board)
    assert.deepEqual(scan.gear,[['丙','甲装 乙装 甲装'],['乙','乙装 丙装'],['甲','甲装']])
    validate({...scan,id:0,name:'样例',traits:'',when:'',stages:['','',''],tip:''})
  }
})

test('竖屏中定位主棋盘，忽略下方表格，两个完整棋盘要求用户裁图',async()=>{
  const im=blank(1280,1600)
  const atlas={cards:[],portraits:[],items:[],compact:[]}
  const board=[[0,'甲'],[8,'乙'],[19,'丙'],[27,'丁']]
  const guide=illustrated({width:1280,height:802})
  function frame(top) {
    for(let dy=0;dy<5;dy++){
      for(const y of [top+5+dy,top+342+dy])
        im.bytes.fill(255,y*im.stride+1+430*3,y*im.stride+1+1240*3)
      for(const x of [402+dy,1262+dy]) for(let y=top+25;y<top+330;y++) {
        const i=y*im.stride+1+x*3
        im.bytes.fill(255,i,i+3)
      }
    }
  }
  function fill(top) {
    for(const [pos,name] of board){
      const {x,y}=center(guide,pos)
      const mask=patch(im,x,y+top,guide.dx*.7,50+pos)
      atlas.cards.push({name,mask})
    }
  }
  frame(150)
  fill(150)
  frame(970)
  const scan=await onPhone(scanSteps(im,atlas))
  assert.deepEqual(scan,recognize(im,atlas))
  assert.deepEqual(scan.board,board)
  assert.deepEqual(scan.gear,[])
  assert(scan.bounds.y>=150 && scan.bounds.y+scan.bounds.height<500)
  fill(970)
  assert.throws(()=>recognize(im,atlas),/多个棋盘/)
})

test('单独裁出棋盘后，用空格边缘恢复坐标，删掉说明栏不会使整盘平移',()=>{
  const board=[[0,'甲'],[6,'乙'],[10,'丙'],[18,'丁'],[21,'戊'],[27,'己']]
  for (const margin of [0,57,127]) {
    const im=blank(502+margin,256)
    const grid={x:36+margin,y:44,dx:66,dy:55.24,layout:'站位图'}
    const atlas={cards:[],portraits:[],items:[],compact:[]}
    im.bytes.fill(73)
    for (let n=0;n<28;n++) {
      const {x,y}=center(grid,n)
      for (let j=Math.floor(y)-34;j<=y+34;j++) for (let i=x-30;i<=x+30;i++) {
        const u=Math.abs(i+.5-x),v=Math.abs(j+.5-y)
        if (u>29.5 || v+.577*u>34) continue
        const index=j*im.stride+1+i*3
        im.bytes.fill(35,index,index+3)
      }
    }
    for (const [n,name] of board) {
      const {x,y}=center(grid,n)
      atlas.cards.push({name,mask:patch(im,x,y,grid.dx*.7,100+n)})
    }
    const fitted=snapChart(im,{...grid,x:grid.x+1.5,y:grid.y-1,dx:66.2})
    assert(fitted && Math.abs(fitted.x-grid.x)<1 && Math.abs(fitted.dy-grid.dy)<1)
    const scan=recognize(im,atlas)
    assert.deepEqual(scan.board,board)
    assert.deepEqual(scan.gear,[])
    assert.deepEqual(scan.unsure,[])
  }
  assert.equal(snapChart(blank(620,250),{x:20,y:33,dx:67,dy:56,layout:'站位图'}),undefined)
})
