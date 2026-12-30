import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash,createPublicKey} from 'node:crypto'
import {resolve} from 'node:path'
import {unzipSync} from 'fflate'
import {PNG} from 'pngjs'
import {publicIdentity} from '@rayneo/rapp-pack/signer/protocol.mjs'
import {project,read} from './store.mjs'

export const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const release='build/signed/jcc-assistant.rpk'
const debug='build/jcc-assistant.rpk'

export function validateImage(bytes,width,height,kind) {
  assert(bytes.length>0&&bytes.length<=500000,kind+' 图片超过 500 KB 或为空')
  const png=PNG.sync.read(bytes)
  assert.deepEqual([png.width,png.height],[width,height],kind+' 尺寸不符')
  let painted=0,green=0
  for(let i=0;i<png.data.length;i+=4) {
    if(!png.data[i+3])continue
    painted++
    const [r,g,b]=png.data.subarray(i,i+3)
    if(kind==='入口图标')assert(r===255&&g===255&&b===255,'入口图标须为透明底白色线条')
    if(g>155&&g>r+25&&g>b+15)green++
  }
  assert(painted>width*height*.05,kind+' 图像缺失')
  if(kind==='入口图标')assert(painted<width*height*.7,'入口图标没有足够透明区域')
  if(kind==='商城图')assert(green>width*height*.002&&painted>width*height*.8,'缺少真实眼镜图层或场景')
  return png
}

export function verifyRelease(listing) {
  const {meta}=listing
  const rpk=read(release)
  const cli=resolve(project,'node_modules/@rayneo/rapp-pack/packer/cli.mjs')
  const result=JSON.parse(execFileSync(process.execPath,[cli,'verify',release,'--release','--json'],
    {cwd:project,encoding:'utf8'}))
  const {identity:id}=result
  assert(result.ok && result.cryptographicallyValid && result.trust!=='development','请先使用应用正式签名构建')
  assert.equal(id.appId,meta.package)
  assert.equal(id.version,meta.version)
  assert.equal(id.versionCode,listing.manifest.app.versionCode)
  assert.equal(id.signingPurpose,'application')
  assert.equal(id.system,false)
  assert.equal(id.archiveSha256,hash(rpk))
  const der=read('developer-public.spki.der')
  const key=createPublicKey({key:der,type:'spki',format:'der'})
  assert.deepEqual(key.export({type:'spki',format:'der'}),der,'公钥文件包含额外内容')
  assert.equal(publicIdentity(key).keyId,id.signerKeyId,'公钥和正式签名不匹配')
  const signed=unzipSync(rpk)
  const dev=unzipSync(read(debug))
  assert.deepEqual(Object.keys(signed).sort(),Object.keys(dev).sort(),'两次构建文件列表不符')
  for(const path of Object.keys(signed)) {
    if(path==='META-INF/rpk-signature.json')continue
    assert(hash(signed[path])===hash(dev[path]),'正式包与当前验收包有差异，检查 '+path)
    if(path.startsWith('res/'))assert(hash(signed[path])===hash(read(path)),'资源已更新，请重建 '+path)
  }
  const embedded=JSON.parse(Buffer.from(signed['manifest.json']).toString())
  for (const [name,value] of Object.entries(meta)) assert.deepEqual(embedded[name],value,'包内 manifest 不符 '+name)
  assert.equal(embedded.icon,'res/app_icon.png')
  assert.deepEqual(Buffer.from(signed[embedded.icon]),read(embedded.icon))
  return {rpk,der,id}
}
