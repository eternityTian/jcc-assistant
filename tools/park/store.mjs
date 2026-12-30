import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

export const project=fileURLToPath(new URL('../../',import.meta.url))
export const read=path=>readFileSync(resolve(project,path))
export const text=path=>read(path).toString('utf8').trim()
export const source=path=>text('docs/park/zh/'+path)
export const home='https://github.com/eternityTian/jcc-assistant'
export const links={
  privacy:home+'/blob/park-docs/zh/privacy.md',
  terms:home+'/blob/park-docs/zh/terms.md',
  park:'https://open.rayneo.cn/#/console/rapp/upload',
  forum:'https://bbs.rayneo.cn/',
}
export const pictures=['screenshot_01.png','screenshot_02.png','screenshot_03.png']
export const scenes=['quick','plan','pivot']
export const captions=['站位、三件套和连听','中期搜牌节奏','转阵换人对比']
export const webCategory='实用工具'
export function portalPolicy() {
  return source('privacy.md').replace(/^#{1,2} (.+)$/gm,'**$1**')
}
export function plain(markdown) {
  return markdown.replace(/^#{1,3} +/gm,'').replaceAll('**','')
    .replace(/\[([^\]]+)\]\((https:\/\/[^)]+)\)/g,'$1（$2）')
    .replace(/^\x60\x60\x60(?:text)?\n?/gm,'').trim()
}

export function listing(date) {
  const meta=JSON.parse(text('manifest.json'))
  const {package:packageName,version}=meta
  const {appName,developerName,categoryName,introduction,webIntroduction,detailIntroduction,
    updateDescription,storyTitle,story,contact}=JSON.parse(source('store.json'))
  const [versionName,build]=version.split('+')
  const versionCode=Number(build)
  assert.equal(packageName,'com.ettiancoder.rayneo.jccassistant')
  assert.equal(appName,JSON.parse(text('res/strings/zh-CN.json')).app_name)
  assert.equal(developerName,'志鸿')
  assert.equal(categoryName,'效率工具')
  assert.equal(contact,'ettiancoder@gmail.com')
  assert.match(version,/^\d+\.\d+\.\d+\+[1-9]\d*$/)
  assert.match(date,/^\d{8}$/)
  assert(Number.isSafeInteger(versionCode))
  assert.deepEqual(meta.permissions,['microphone','clipboard'],'新增权限时请先复核协议与商店说明')
  for(const [field,value,limit] of [
    ['名称',appName,24],['导出简介',introduction,50],['网页简介',webIntroduction,100],['详情',detailIntroduction,1000],
    ['故事标题',storyTitle,50],['开发者故事',story,50],['更新说明',updateDescription,500],
  ]) {
    assert(value?.trim() && [...value].length<=limit,field+'应填写且不超过 '+limit+' 字')
    assert(!/https?:\/\/|\{\{|TODO|待填/.test(value),field+'包含链接或占位符')
  }
  for(const path of ['privacy.md','terms.md','review.md','community.md']) {
    assert(source(path).includes(contact),path+' 缺少反馈地址')
  }
  const exportId=[packageName,versionName,date].join('_')
  const icon='icon_override.png'
  const app={packageName,appName,developerName,categoryName,introduction,detailIntroduction,
    versionCode,versionName,updateDescription,icon,appOverrideIcon:icon,screenshots:pictures,privacy:'privacy.md'}
  const manifest={schemaVersion:'1.0',exportId,profile:'glasses-store-v1',locale:'zh',app}
  const cards={schemaVersion:'1.0',cards:[{cardType:2,title:storyTitle,subtitle:story,
    apps:[{packageName,appName,icon,introduction,categoryName}]}]}
  return {meta,manifest,cards,contact,webIntroduction,archive:packageName+'_'+versionName+'.rpk'}
}
