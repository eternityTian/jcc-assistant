import type { Picture } from './png.ts'

// A compact colour / contrast descriptor. Each bit compares two regions,
// so the shipped dictionary stores comparison outcomes, not picture files.
const side=6
const count=side*side
const words=12
const pairs=new Uint16Array(words*32*2)
let seed=817
function choose(n:number) {
  seed=(seed*48271)%2147483647
  return seed%n
}
for (let i=0;i<pairs.length;i+=2) {
  const a=choose(count),b=(a+1+choose(count-1))%count
  const channel=choose(3)
  const mode=(i>>1)%8
  pairs[i]=a*4+(mode<2?3:channel)
  pairs[i+1]=(mode<5?b:a)*4+(mode<2?3:mode<5?channel:(channel+1+choose(2))%3)
}

export type Pattern={name:string,mask:Uint32Array}
export function readPatterns(data:[string,string][]):Pattern[] {
  return data.map(([name,hex])=>{
    const mask=new Uint32Array(words)
    for (let i=0;i<words;i++) mask[i]=parseInt(hex.slice(i*8,i*8+8),16)
    return {name,mask}
  })
}
export function difference(a:Uint32Array,b:Uint32Array) {
  let total=0
  for (let i=0;i<words;i++) {
    let n=a[i]^b[i]
    n=n-((n>>>1)&0x55555555)
    n=(n&0x33333333)+((n>>>2)&0x33333333)
    total+=(((n+(n>>>4))&0x0f0f0f0f)*0x01010101)>>>24
  }
  return total
}

// Average small patches to tolerate scaling and JPEG noise. The caller
// supplies the width of the centre region, excluding borders and badges.
export function describe(im:Picture,x:number,y:number,w:number,interpolate=false) {
  const {stride,channels,bytes}=im
  const step=w/side
  if (w<5 || x<w/2 || y<w/2 || x+w/2>im.width || y+w/2>im.height) return
  const values=new Float32Array(4*count)
  // For tiny item icons a whole-pixel rounding error can lose an edge.
  // Interpolate at the sample centre instead of averaging unequal blocks.
  const tiny=interpolate && step>=1 && w<16
  let k=0,mean=0,power=0,chroma=0
  for (let row=0;row<side;row++) {
    const top=Math.floor(y+(row-3+.12)*step)
    const bottom=Math.floor(y+(row-2-.12)*step)
    for (let col=0;col<side;col++) {
      const left=Math.floor(x+(col-3+.12)*step)
      const right=Math.floor(x+(col-2-.12)*step)
      let r=0,g=0,b=0
      if (tiny) {
        const fx=x+(col-2.5)*step-.5,fy=y+(row-2.5)*step-.5
        const ix=Math.floor(fx),iy=Math.floor(fy)
        const i=iy*stride+1+ix*channels
        const j=i+stride,tx=fx-ix,ty=fy-iy
        const a=(1-tx)*(1-ty),b1=tx*(1-ty),c=(1-tx)*ty,d=tx*ty
        const xr=ix+1<im.width?channels:0,yr=iy+1<im.height?j:i
        r=bytes[i]*a+bytes[i+xr]*b1+bytes[yr]*c+bytes[yr+xr]*d
        g=bytes[i+1]*a+bytes[i+xr+1]*b1+bytes[yr+1]*c+bytes[yr+xr+1]*d
        b=bytes[i+2]*a+bytes[i+xr+2]*b1+bytes[yr+2]*c+bytes[yr+xr+2]*d
      } else for (let py=top;py<=bottom;py++) {
        let i=py*stride+1+left*channels
        for (let px=left;px<=right;px++) {
          r+=bytes[i];g+=bytes[i+1];b+=bytes[i+2];i+=channels
        }
      }
      const size=tiny?1:(right-left+1)*(bottom-top+1)
      chroma+=(Math.max(r,g,b)-Math.min(r,g,b))/size
      values[k++]=r/size;values[k++]=g/size;values[k++]=b/size
      const light=(r+g*2+b)/(size*4)
      values[k++]=light
      power+=light*light;mean+=light
    }
  }
  const variation=Math.sqrt(Math.max(0,power/count-(mean/count)**2))
  const mask=new Uint32Array(words)
  for (let i=0;i<words*32;i++) if (values[pairs[i*2]]>values[pairs[i*2+1]]) mask[i>>>5]|=1<<(i&31)
  return {mask,variation,chroma:chroma/count}
}

export function closest(features:Uint32Array,models:Pattern[]) {
  let best='',first=words*32,second=first
  for (const model of models) {
    const delta=difference(features,model.mask)
    if (delta<first) {
      if (best!==model.name) second=first
      best=model.name
      first=delta
    } else if (model.name!==best && delta<second) second=delta
  }
  return {name:best,delta:first,gap:second-first}
}
