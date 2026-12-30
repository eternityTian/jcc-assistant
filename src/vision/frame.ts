import type { Grid } from './grid.ts'
import type { Picture } from './png.ts'

type Line={top:number,bottom:number,x:number,length:number}

// The poster's main board is bounded by a thin light rounded rectangle.
// Pair two long horizontal runs, then check both side strokes before using
// the frame as a local coordinate system. This also works with phone bars.
export function* posterFrames(im:Picture):Generator<void,Grid[]> {
  const {width:w,height:h,bytes,channels:c,stride}=im
  const light=(p:number)=>bytes[p]>215 && bytes[p+1]>215 && bytes[p+2]>215
  const lines:Line[]=[]
  const minimum=Math.max(320,w*.30)
  for (let y=0;y<h;y++) {
    if (y%64===0) yield
    let start=-1
    for (let x=0,p=1+y*stride;x<=w+1;x+=2,p+=2*c) {
      if (x<w && light(p)) {
        if (start<0) start=x
        continue
      }
      if (start<0) continue
      const len=x-start
      if (len>=minimum) {
        const mid=(x+start)/2-.5
        const prev=lines.at(-1)
        if (prev && prev.bottom===y && Math.abs(prev.x-mid)<4) {
          prev.bottom++
          prev.length=Math.max(prev.length,len)
        } else lines.push({top:y,bottom:y+1,x:mid,length:len})
        if (lines.length>56) return []
      }
      start=-1
    }
  }
  function side(x:number,y:number,height:number) {
    let first=-1
    for (let px=Math.max(0,Math.floor(x-height*.06));px<Math.min(w,x+height*.06);px++) {
      let white=0
      for (let j=0;j<16;j++) if (light(1+px*c+Math.floor(y+height*(.19+j*.04))*stride)) white++
      if (white>=14) {
        if (first<0) first=px
      } else if (first>=0) {
        if (px-first<=height*.028) return (first+px)/2
        first=-1
      }
    }
    return -1
  }
  const found:Grid[]=[]
  for (const [i,a] of lines.entries()) {
    if (a.bottom-a.top>12) continue
    for (const b of lines.slice(i+1)) {
      if (b.bottom-b.top>12 || Math.abs(a.x-b.x)>5) continue
      const y=(a.top+a.bottom)/2,height=(b.top+b.bottom)/2-y
      if (height<142 || Math.abs(a.length/height-2.42)>.15 || Math.abs(a.length-b.length)>height*.15) continue
      const x=(a.x+b.x)/2
      const left=side(x-height*1.276,y,height),right=side(x+height*1.276,y,height)
      const scale=(right-left)/860
      if (left<0 || right<0 || Math.abs(337*scale-height)>3) continue
      found.push({layout:'攻略图',x:left+221.5*scale,y:y+52.5*scale,dx:87.8*scale,dy:73.5*scale})
      if (found.length===5) return found
    }
  }
  return found
}
