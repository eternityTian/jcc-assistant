import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {listing,links,pictures,read,source,scenes,plain,portalPolicy} from '../tools/park/store.mjs'
import {hash,validateImage} from '../tools/park/verify.mjs'
import {policies} from '../tools/park/policies.mjs'
import {desk} from '../tools/park/desk.mjs'

test('中文首发的清单与开发者故事共用同一身份，公开反馈邮箱单独维护',()=>{
  const info=listing('20261231')
  const {manifest,cards,archive,meta}=info
  assert.equal(manifest.locale,'zh')
  assert.equal(manifest.exportId,meta.package+'_'+manifest.app.versionName+'_20261231')
  assert.equal(archive,meta.package+'_'+manifest.app.versionName+'.rpk')
  assert.equal(manifest.app.appName,'金铲铲助手')
  assert.match(manifest.app.introduction,/《金铲铲之战》/)
  assert.match(manifest.app.introduction,/雷鸟 iO/)
  assert(!Object.hasOwn(manifest.app,'webIntroduction'))
  assert(info.webIntroduction.length<=100)
  assert(manifest.app.introduction.length<=50)
  assert.match(info.webIntroduction,/预选的 3 套/)
  assert.equal(cards.cards[0].apps[0].introduction,manifest.app.introduction)
  assert.deepEqual(manifest.app.screenshots,pictures)
  assert.equal(manifest.app.icon,'icon_override.png')
  assert.equal(manifest.app.appOverrideIcon,manifest.app.icon)
  assert.equal(cards.cards[0].apps[0].icon,manifest.app.icon)
  assert.equal(cards.cards[0].apps[0].packageName,meta.package)
  assert.equal(cards.cards[0].cardType,2)
  assert.equal(info.contact,'ettiancoder@gmail.com')
  assert(!JSON.stringify(manifest).includes('signing'))
  assert.throws(()=>listing('../file/'))
})

test('三张网页图与高清图分别验收，入口图标透明、线条纯白',()=>{
  validateImage(read('res/app_icon.png'),60,60,'入口图标')
  validateImage(read('docs/park/assets/store.png'),256,256,'商店图标')
  for (const [target,scale] of [['web',1],['detail',2]]) {
    const images=scenes.map(name=>read('docs/park/assets/'+target+'/'+name+'.png'))
    assert.equal(new Set(images.map(hash)).size,3)
    for(const asset of images) {
      const png=validateImage(asset,338*scale,210*scale,'商城图')
      assert.equal(png.data[3],0)
    }
  }
  assert.throws(()=>validateImage(read('docs/park/assets/store.png'),256,256,'入口图标'))
})

test('网页、协议填报与应用权限的说明一致，无模板占位符或外部跟踪',t=>{
  const tmp=mkdtempSync(join(tmpdir(),'jcc-park-'))
  t.after(()=>rmSync(tmp,{recursive:true,force:true}))
  policies(tmp)
  assert.equal(readFileSync(join(tmp,'.nojekyll')).length,0)
  for(const [file,sections] of [['index.html',8],['terms.html',5]]) {
    const html=readFileSync(join(tmp,file),'utf8')
    assert.equal((html.match(/<h2>/g)??[]).length,sections)
    assert.match(html,/href="mailto:ettiancoder@gmail\.com"/)
    assert.match(html,/href="index\.html"/)
    assert.match(html,/href="terms\.html"/)
    assert(!/<script|<iframe|<img|【|TODO/.test(html))
    if (file==='index.html') {
      assert.match(html,/href="https:\/\/rayneo\.cn\/xr-richtex\/\?parentTag=venusPrivacyAgreement&amp;tag=/)
      assert.match(html,/href="mailto:privacy@rayneo\.com"/)
    }
  }
  const policy=portalPolicy()
  for (const feature of ['剪贴板','麦克风','图片','雷鸟','语音','停止'])assert(policy.includes(feature))
  assert.equal(plain(policy),plain(source('privacy.md')))
  assert(!policy.includes('【'))
  for(const target of [links.privacy,links.terms])assert(new URL(target).pathname.startsWith('/eternityTian/jcc-assistant/blob/park-docs/zh/'))
})

test('本地工作台使用安全转义并保留本机相对路径',()=>{
  const info=listing('20261231')
  info.webIntroduction='<img src="invalid">'
  const html=desk(info,{version:'test',archiveSha256:'a',signerKeyId:'b'},'package.zip')
  assert(html.includes('&lt;img src=&quot;invalid&quot;&gt;'))
  assert(!html.includes('<img src="invalid">'))
  assert(!html.includes('{{'))
  assert(!html.includes('file:///'))
  for(const file of [...pictures,'JCC-Assistant.rpk','developer-public.spki.der'])assert(html.includes('upload/'+file))
})
