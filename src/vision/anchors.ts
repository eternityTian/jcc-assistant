import type { Grid } from './grid.ts'
import type { Picture } from './png.ts'

type Point={x:number,y:number,n:number}

// Empty cells on the purple lineup screen contain faint plus signs. Use them
// as landmarks. No need to know which cells have units, or the device model.
function crosses({width:w,height:h,stride,channels:c,bytes:b}:Picture) {
  const size=Math.round(w*.006)
  const skip=w>=870?2:1
  const du=size*c,dv=size*stride
  const centres:Point[]=[]
  const left=Math.floor(w*.034)
  for (let y=Math.floor(h*.032);y<h*.81;y+=skip) {
    let p=y*stride+1+left*c
    for (let x=left;x<w*.976;x+=skip,p+=c*skip) {
      if (b[p+2]-b[p+1]<18 || b[p+1]>=b[p]-5 || b[p+1]>107) continue
      const low=b[p]-7
      if (b[p-du-dv]>=low || b[p+du-dv]>=low || b[p-du+dv]>=low || b[p+du+dv]>=low) continue
      const bg=(b[p-du-dv]+b[p+du-dv]+b[p-du+dv]+b[p+du+dv])/4
      if (b[p-du]<bg+5 || b[p+du]<bg+5 || b[p-dv]<bg+5 || b[p+dv]<bg+5) continue
      const same=centres.find(v=>Math.abs(v.x-x)<size && Math.abs(v.y-y)<size)
      if (same) {
        same.n++
        same.x+=(x-same.x)/same.n
        same.y+=(y-same.y)/same.n
      } else centres.push({x,y,n:1})
      if (centres.length>100) return []
    }
  }
  return centres
}

// Estimate position = intercept + gridIndex * pitch by least squares.
function fit(pairs:[number,number][]) {
  const n=pairs.length
  let sx=0,sy=0,sxx=0,sxy=0
  for (const [x,y] of pairs) {
    sx+=x; sy+=y; sxx+=x*x; sxy+=x*y
  }
  const slope=(sxy*n-sx*sy)/(n*sxx-sx*sx)
  return [(sy-slope*sx)/n,slope]
}

export function markedBoard(im:Picture):Grid|undefined {
  const w=im.width,h=im.height
  if (w/h<1.38 || w/h>1.96) return
  const points=crosses(im)
  let best=7,result:Grid|undefined
  if (points.length<=best) return
  for (const pitch of [.13,.124,.115]) for (const start of [.08,.132]) {
    let x=w*.087,y=w*start,dx=w*pitch,dy=dx*.88
    for (const scale of [.31,.15,.055,.035]) {
      const horizontal:[number,number][]=[],vertical:[number,number][]=[]
      const used=new Set<number>()
      for (const p of points) {
        const row=Math.round((p.y-y)/dy),half=row%2*.5,col=Math.round((p.x-x)/dx-half)
        if (row<0 || row>3 || col<0 || col>6) continue
        if (Math.abs(p.y-y-dy*row)>dy*scale || Math.abs(p.x-x-(col+half)*dx)>dx*scale) continue
        horizontal.push([col+half,p.x])
        vertical.push([row,p.y])
        used.add(row*7+col)
      }
      if (used.size<6) break
      const [left,width]=fit(horizontal),[top,height]=fit(vertical)
      if (!Number.isFinite(left+width+top+height) || width<=0 || height<=0) break
      x=left; dx=width; y=top; dy=height
      if (scale===.035 && used.size>best && Math.abs(dy/dx-.89)<.035 &&
          dx>w*.102 && dx<w*.145 && x>dx*.34 && y>dx*.34 && x+dx*6.82<w && y+dy*3.5<h) {
        best=used.size
        result={x,y,dx,dy,layout:'阵容图'}
      }
    }
  }
  return result
}
