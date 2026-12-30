import type { compress, files, ImageLoader, ImageLoadTask } from 'rapp'
import { decodePng, type Picture } from './png.ts'
import { onPhone } from './steps.ts'
import type { Scan } from './recognize.ts'

// Leave enough horizontal pixels when the poster is embedded in a phone screenshot.
export const importSize={width:1280,height:1600}

// System picker grants only the selected file. Temporary decoded pixels stay
// in the importing session and never enter the profile, logs or clipboard.
export async function pickScreenshot<T>(storage:typeof files,codec:typeof compress,
    read:(picture:Picture,path:string)=>T|Promise<T>,current:()=>boolean=()=>true) {
  const [entry]=await storage.importFiles({
    accept:['png','jpg','jpeg','webp'],
    image:{ops:{resize:{...importSize,mode:'fit'},format:'png'}},
  })
  if (!entry) return
  if (!entry.path.startsWith('imports/') || entry.path.split('/').some(p=>p==='..'||p==='.'||!p))
    throw Error('图片导入路径异常')
  try {
    if (entry.sizeBytes>6*1024*1024) throw Error('图片过大，请先裁到棋盘范围')
    const source=await storage.promises.readFile(entry.path)
    const steps=decodePng(source,(bytes,maxOutputBytes)=>codec.decodeSync(bytes,{format:'zlib',maxOutputBytes}))
    const picture=await onPhone(steps,current)
    return await read(picture,entry.path)
  } finally {
    await storage.promises.unlink(entry.path)
  }
}

export type BoardImage={resource:string,dispose:()=>void}

// Only the temporary crop is retained while comparing. Older hosts may
// support file import without rendering, so a failed crop must not lose a scan.
export async function cropBoard(loader:ImageLoader,path:string,bounds:Scan['bounds'],picture:Picture,
    codec:typeof compress):Promise<BoardImage|undefined> {
  let original:ImageLoadTask|undefined,crop:ImageLoadTask|undefined
  try {
    if (picture.width*picture.height>1048576) {
      // The loader has a stricter source pixel budget than the picker.
      // Repack just the board without writing another file or losing detail.
      crop=loader.registerImage(await boardPng(picture,bounds,codec))
    } else {
      original=loader.load(path)
      const image=await original.result
      crop=loader.render({image,ops:{crop:bounds,format:'png'}})
    }
    const resource=await crop.result
    return {resource,dispose:()=>crop?.dispose()}
  } catch {
    crop?.dispose()
    return
  } finally { original?.dispose() }
}

async function boardPng(im:Picture,box:Scan['bounds'],codec:typeof compress) {
  const {x,y,width,height}=box
  if (x<0 || y<0 || width<1 || height<1 || x+width>im.width || y+height>im.height ||
      width*height>1048576) throw Error('图片过大')
  const row=width*im.channels
  const data=new Uint8Array((row+1)*height)
  for (let j=0;j<height;j++) {
    const i=(y+j)*im.stride+1+x*im.channels
    data.set(im.bytes.subarray(i,i+row),j*(row+1)+1)
  }
  const packed=await codec.encode(data,{format:'zlib',level:2})
  const png=new Uint8Array(packed.length+57)
  png.set([137,80,78,71,13,10,26,10])
  const words=new DataView(png.buffer)
  let at=8
  function chunk(name:string,value:Uint8Array) {
    words.setUint32(at,value.length)
    for (let i=0;i<4;i++) png[at+4+i]=name.charCodeAt(i)
    png.set(value,at+8)
    const end=at+8+value.length
    words.setUint32(end,codec.crc32(png.subarray(at+4,end)))
    at=end+4
  }
  const header=new Uint8Array(13)
  const shape=new DataView(header.buffer)
  shape.setUint32(0,width)
  shape.setUint32(4,height)
  header[8]=8
  header[9]=im.channels===4?6:2
  chunk('IHDR',header)
  chunk('IDAT',packed)
  chunk('IEND',new Uint8Array(0))
  return png
}
