import type { compress, files } from 'rapp'
import { readPng } from './png.ts'

// System picker grants only the selected file. Temporary decoded pixels stay
// in the importing session and never enter the profile, logs or clipboard.
export async function pickScreenshot(storage:typeof files,codec:typeof compress) {
  const [entry]=await storage.importFiles({
    accept:['png','jpg','jpeg','webp'],
    image:{ops:{resize:{width:1280,height:850,mode:'fit'},format:'png'}},
  })
  if (!entry) return
  if (!entry.path.startsWith('imports/') || entry.path.split('/').some(p=>p==='..'||p==='.'||!p))
    throw Error('图片导入路径异常')
  try {
    if (entry.sizeBytes>6*1024*1024) throw Error('图片过大，请先裁到棋盘范围')
    const source=await storage.promises.readFile(entry.path)
    return readPng(source,(bytes,maxOutputBytes)=>codec.decodeSync(bytes,{format:'zlib',maxOutputBytes}))
  } finally {
    await storage.promises.unlink(entry.path)
  }
}
