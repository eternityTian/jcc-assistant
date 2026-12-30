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

// The last row starts half a tile to the right. Keep the equipment below
// it, and leave the rest of the poster outside the comparison view.
export function boardBounds(im:Pick<Picture,'width'|'height'>,grid:Grid) {
  const first=center(grid,0),last=center(grid,27)
  const x=Math.max(0,Math.floor(first.x-grid.dx*.5))
  const y=Math.max(0,Math.floor(first.y-grid.dx*.54))
  const right=Math.min(im.width,Math.ceil(last.x+grid.dx*.5))
  const bottom=Math.min(im.height,Math.ceil(last.y+grid.dx*.54))
  return {x,y,width:right-x,height:bottom-y}
}

// Estimate position = intercept + gridIndex * pitch by least squares.
export function fitAxis(pairs:[number,number][]) {
  const n=pairs.length
  let sx=0,sy=0,sxx=0,sxy=0
  for (const [x,y] of pairs) {
    sx+=x; sy+=y; sxx+=x*x; sxy+=x*y
  }
  const slope=(sxy*n-sx*sy)/(n*sxx-sx*sx)
  return [(sy-slope*sx)/n,slope]
}

// Cropped diagrams keep the hexagon pitch but lose their original margins.
// Each row contributes five thin horizontal samples through the upright sides
// of the hexagons. Fit even and odd rows together to avoid a half-cell shift.
export function croppedCharts({width:w,height:h,stride,channels,bytes}:Picture):Grid[] {
  if (w/h<1.8 || w/h>2.7) return []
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
  // The left column of traits can be partially or completely cropped out.
  // Testing only the original margin can shift every unit by a full column.
  let best=0,x=0,dx=0
  const sides=[-.448,.448]
  function score(origin:number,step:number) {
    let sum=0
    for (let col=0;col<7;col++) for (const side of sides) {
      sum+=even[Math.round(origin+step*(col+side))]??0
      sum+=odd[Math.round(origin+step*(col+side+.5))]??0
    }
    return sum
  }
  for (let step=h*.235;step<=h*.287;step+=h*.0015) {
    for (let x0=w*.04;x0<w*.301;x0+=h*.005) {
      const sum=score(x0,step)
      if (sum>best) { x=x0; dx=step; best=sum }
    }
  }
  // Compare whole-column translations at exactly the same subpixel offset.
  // Otherwise the search stride alone can favour six columns over seven.
  const origin=x
  for (const shift of [-2,-1,1,2]) {
    const x0=origin+dx*shift
    if (x0<.04*w || x0>.301*w || x0+6*dx>w) continue
    const sum=score(x0,dx)
    if (sum>best) { x=x0; best=sum }
  }
  if (best<900 || x+dx*6>w) return []
  const candidates:Grid[]=[]
  for (let y=h*.122;y<=h*.232;y+=h*.009)
    candidates.push({layout:'站位图',x,y,dx,dy:dx*.837})
  return candidates
}

// Match opposite edges on the flat part of each empty hex. A vertical
// stroke can be a trait label. A full-width pair is a stronger landmark.
export function snapChart(im:Picture,grid:Grid) {
  const {width,height,channels:c,stride,bytes}=im
  const pitch=grid.dx,lo=Math.floor(pitch*.35),hi=Math.ceil(pitch*.53)
  const rows:[number,number][]=[],cols:[number,number][]=[]
  function extent(p:number,step:number) {
    for (let i=lo;i<=hi;i++) {
      const q=p+step*i
      if (Math.abs(bytes[q]-bytes[p])+Math.abs(bytes[q+1]-bytes[p+1])+Math.abs(bytes[q+2]-bytes[p+2])>17) return i
    }
    return 0
  }
  function edge(x:number,y:number,horizontal:boolean) {
    if (x<hi || x>=width-hi || y<0 || y>=height || (!horizontal && (y<hi || y>=height-hi))) return
    const p=y*stride+1+x*c,step=horizontal?c:stride
    if (bytes[p]+bytes[p+1]+bytes[p+2]>190) return
    const a=extent(p,-step),b=extent(p,step)
    if (a && b && Math.abs((a+b)/pitch-.89)<.046) return (horizontal?x:y)+.5+(b-a)*.5
  }
  for (let pos=0;pos<28;pos++) {
    const {x,y}=center(grid,pos),row=Math.floor(pos/7),col=pos%7+(row%2)*.5
    for (const k of [-.14,-.095,.095,.14]) {
      const cx=edge(Math.floor(x),Math.floor(y+pitch*k),true)
      const cy=edge(Math.floor(x+pitch*k),Math.floor(y),false)
      if (cx!==undefined) cols.push([col,cx])
      if (cy!==undefined) rows.push([row,cy])
    }
  }
  if (cols.length<6 || rows.length<6) return
  const [left,dx]=fitAxis(cols),[top,dy]=fitAxis(rows)
  if (!Number.isFinite(left+top+dx+dy) || Math.abs(dx/pitch-1)>=.02 || Math.abs(dy/grid.dy-1)>=.02) return
  return {...grid,x:Math.round(left),y:top-.5,dx,dy}
}
