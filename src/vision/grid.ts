import type { Picture } from './png.ts'

export type Grid={layout:'攻略图'|'站位图'|'阵容图'|'游戏截图'|'棋盘裁图',x:number,y:number,dx:number,dy:number}
export function illustrated({width:w,height:h}:Pick<Picture,'width'|'height'>):Grid {
  return w/h<1.8 ?
    {layout:'攻略图',x:w*626/1280,y:h*60/802,dx:w*87.8/1280,dy:h*73.5/802} :
    {layout:'站位图',x:w*414/1640,y:h*110/674,dx:w*172/1640,dy:h*144/674}
}
export function center(grid:Grid,i:number) {
  const row=Math.floor(i/7)
  return {x:grid.x+(i%7+(row%2)*.5)*grid.dx,y:grid.y+grid.dy*row}
}

// Cropped diagrams keep the hexagon pitch but lose their original margins.
// Each row contributes five thin horizontal samples through the upright sides
// of the hexagons. Fit even and odd rows together to avoid a half-cell shift.
export function croppedCharts({width:w,height:h,stride,channels,bytes}:Picture):Grid[] {
  if (w/h<2.1 || w/h>2.7) return []
  const traces=[new Float32Array(w),new Float32Array(w)]
  const gap=Math.round(h*.015)
  for (let row=0;row<4;row++) {
    const trace=traces[row%2]
    const y=Math.round(h*(.17+.218*row))
    for (let x=1;x<w-1;x++) {
      let sum=0
      for (let j=-2;j<=2;j++) {
        const left=(y+j*gap)*stride+1+(x-1)*channels,right=left+2*channels
        sum+=Math.min(100,Math.abs(bytes[left]-bytes[right])+
          Math.abs(bytes[left+1]-bytes[right+1])+Math.abs(bytes[left+2]-bytes[right+2]))
      }
      trace[x]+=sum/5
    }
  }
  const radius=h*.006
  const [even,odd]=traces.map(trace=>{
    const out=new Float32Array(w)
    for (let x=1;x<w-1;x++) for(let k=-Math.floor(radius);k<=radius;k++)
      out[x]+=(trace[x+k]??0)*(1-Math.abs(k)/(radius+1))
    return out
  })
  let best=0,x=0,dx=0
  for (let step=h*.235;step<=h*.287;step+=h*.0015) {
    for (let x0=w*.22;x0<w*.301;x0+=h*.005) {
      let sum=0
      for (let col=0;col<7;col++) for (const side of [-.448,.448]) {
        sum+=even[Math.round(x0+step*(col+side))]??0
        sum+=odd[Math.round(x0+step*(col+side+.5))]??0
      }
      if (sum>best) { x=x0; dx=step; best=sum }
    }
  }
  if (best<900 || x+dx*6>w) return []
  const candidates:Grid[]=[]
  for (let y=h*.122;y<=h*.232;y+=h*.009)
    candidates.push({layout:'站位图',x,y,dx,dy:dx*.837})
  return candidates
}
