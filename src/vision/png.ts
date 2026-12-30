import { complete } from './steps.ts'

// Input comes from the host image picker after it has decoded and resized the file.
// Reject palette/interlaced output instead of interpreting it as RGB.
export type Picture={width:number,height:number,stride:number,channels:number,bytes:Uint8Array}
type Inflate=(packed:Uint8Array,limit:number)=>Uint8Array
function supported(value:unknown): asserts value {
  if (!value) throw Error('无法读取图片，请换一张清晰的一图流或棋盘截图')
}
function paeth(a:number,b:number,c:number) {
  const x=Math.abs(b-c),y=Math.abs(a-c),z=Math.abs(a+b-2*c)
  return x<=y && x<=z?a:y<=z?b:c
}
export function readPng(source:Uint8Array,inflate:Inflate):Picture {
  return complete(decodePng(source,inflate))
}
export function* decodePng(source:Uint8Array,inflate:Inflate):Generator<void,Picture> {
  const u32=(i:number)=>((source[i]<<24)|(source[i+1]<<16)|(source[i+2]<<8)|source[i+3])>>>0
  supported(source.length>=57 && source.length<=6*1024*1024 && u32(0)===0x89504e47 && u32(4)===0x0d0a1a0a)
  supported(u32(8)===13 && u32(12)===0x49484452 && source[24]===8 &&
    (source[25]===2||source[25]===6) && !(source[26]||source[27]||source[28]))
  const width=u32(16),height=u32(20),channels=source[25]===6?4:3
  supported(width>=8 && height>=8 && width<=1600 && height<=1600 && width*height<=1280*1600)
  const stride=width*channels+1
  const parts:Uint8Array[]=[]
  let pos=33,length=0,end=false
  while (pos+12<=source.length) {
    const n=u32(pos),kind=u32(pos+4)
    supported(pos+12+n<=source.length)
    if (kind===0x49444154) {
      supported(parts.length<2048)
      parts.push(source.subarray(pos+8,pos+8+n))
      length+=n
    }
    if (kind===0x49454e44) { end=n===0; break }
    pos+=12+n
  }
  supported(end && length)
  const packed=new Uint8Array(length)
  pos=0
  for (const part of parts) { packed.set(part,pos); pos+=part.length }
  const bytes=inflate(packed,stride*height)
  supported(bytes.length===stride*height)
  for (let row=0,line=0;row<bytes.length;row+=stride,line++) {
    if (line%32===0) yield
    const filter=bytes[row]
    if (filter===0) continue
    supported(filter<=4)
    for (let i=row+1;i<row+stride;i++) {
      const left=i>row+channels?bytes[i-channels]:0
      const up=row?bytes[i-stride]:0
      if (filter===1) bytes[i]+=left
      else if (filter===2) bytes[i]+=up
      else if (filter===3) bytes[i]+=(left+up)>>1
      else bytes[i]+=paeth(left,up,row && i>row+channels?bytes[i-stride-channels]:0)
    }
  }
  return {width,height,stride,channels,bytes}
}
