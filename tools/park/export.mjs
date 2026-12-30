import assert from 'node:assert/strict'
import {existsSync,lstatSync,mkdirSync,readdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {unzipSync,zipSync} from 'fflate'
import {hash,validateImage,verifyRelease} from './verify.mjs'
import {project,read,source,links,listing,plain,scenes,pictures,portalPolicy,webCategory} from './store.mjs'
import {policies} from './policies.mjs'
import {desk} from './desk.mjs'

const check=process.argv.includes('--check')
const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'})
  .format(new Date()).replaceAll('-','')
const base=resolve(project,'dist/park')
const info=listing(date)
const {manifest,cards,archive}=info
const {exportId,app}=manifest
const {id,rpk,der}=verifyRelease(info)
const store=read('docs/park/assets/store.png')
const icon=read(info.meta.icon)
const json=x=>Buffer.from(JSON.stringify(x,null,2)+'\n')
validateImage(store,256,256,'商店图标')
validateImage(icon,60,60,'入口图标')
const pack={
  'manifest.json':json(manifest),'cards.json':json(cards),
  [archive]:rpk,'developer-public.spki.der':der,
  'icon_store.png':store,'icon_override.png':icon,
  'privacy.md':read('docs/park/zh/privacy.md'),
}
// Store web form uploads each item separately. Keep alternate sizes and text
// out of that directory so they cannot accidentally be selected as screenshots.
const upload={
  'JCC-Assistant.rpk':rpk,'developer-public.spki.der':der,'icon_store.png':store,
}
const uploads=pictures.map((name,i)=>{
  const large=read('docs/park/assets/detail/'+scenes[i]+'.png')
  const small=read('docs/park/assets/web/'+scenes[i]+'.png')
  validateImage(large,676,420,'商城图')
  validateImage(small,338,210,'商城图')
  pack[name]=large
  upload[name]=small
  return hash(large)
})
assert.equal(new Set(uploads).size,pictures.length,'重复配图')
const notes={
  'intro.txt':info.webIntroduction,
  'detail.txt':app.detailIntroduction,
  'update.txt':app.updateDescription,
  'privacy.md':portalPolicy(),
  'privacy.txt':plain(source('privacy.md')),
  'terms.txt':plain(source('terms.md')),
  'review.txt':plain(source('review.md')),
  'community.txt':plain(source('community.md')),
  'links.txt':['隐私保护指引  '+links.privacy,'用户协议  '+links.terms,
    '公开反馈邮箱  '+info.contact,'控制台类型  '+webCategory].join('\n'),
}
const version='JCC-Assistant-'+app.versionName+'-'+app.versionCode
const folder='export/zh/'+exportId
const entries={}
for (const [key,bytes] of Object.entries(pack)) {
  assert(/^[\w.-]+$/.test(key)&&!/\.(pem|p12|key|env|jks)$/i.test(key))
  entries[folder+'/'+key]=bytes
}
for (const [key,bytes] of Object.entries(upload))entries['upload/'+key]=bytes
for (const [key,data] of Object.entries(notes))entries['copy/'+key]=Buffer.from(data)
for (const key of ['listening','quick','plan','pivot','gear','phone-listening','phone-quick-listening']) {
  const src=read('docs/park/assets/raw/'+key+'.png')
  validateImage(src,1080,440,'眼镜原图')
  entries['community/'+key+'.png']=src
}
entries['community/post.md']=read('docs/park/zh/community.md')
const packed=zipSync(pack,{level:9,mtime:new Date(2000,0,1)})
const unzipped=unzipSync(packed)
assert.deepEqual(Object.keys(pack).sort(),Object.keys(unzipped).sort())
for (const [name,data] of Object.entries(pack))assert.equal(hash(data),hash(unzipped[name]))
const zipName=version+'-Park-zh.zip'
entries[zipName]=packed
entries['上架工作台.html']=Buffer.from(desk(info,id,zipName))
entries['SHA256SUMS']=Buffer.from(Object.keys(entries).sort().map(path=>hash(entries[path])+'  '+path+'\n').join(''))
for (const path of [folder,'upload']) {
  const dir=resolve(base,path)
  if(existsSync(dir)) {
    for(const name of readdirSync(dir)) {
      if(name!=='.DS_Store')assert(Object.hasOwn(entries,path+'/'+name),'请核对输出中额外的文件 '+path+'/'+name)
    }
  }
}
if(!check) {
  for (const [name,data] of Object.entries(entries)){
    const path=resolve(base,name)
    mkdirSync(dirname(path),{recursive:true})
    if(existsSync(path)) {
      assert(lstatSync(path).isFile(),'拒绝覆盖非普通文件 '+name)
      // 未改变的图片和安装包可能已被浏览器选中，保留文件及其修改时间。
      if(readFileSync(path).equals(data))continue
    }
    writeFileSync(path,data,{mode:0o600})
    assert.equal(hash(readFileSync(path)),hash(data))
  }
  policies(resolve(base,'policies'))
}
console.log(check?'上架材料校验通过':'已导出至 dist/park/上架工作台.html')
console.log('中国大陆 · 中文 · '+app.appName+' '+id.version+' · '+Object.keys(pack).length+' 个包内文件')
console.log('正式包 SHA-256 '+id.archiveSha256)
console.log('签名公钥已匹配 · 图标和 '+pictures.length+' 组双尺寸商城图合格 · 压缩包回读通过')
