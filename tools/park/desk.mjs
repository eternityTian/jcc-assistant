import {text,source,plain,links,captions,webCategory,portalPolicy} from './store.mjs'

const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const link=(href,label,style='')=>'<a class="'+style+'" href="'+esc(href)+'" target="_blank" rel="noreferrer">'+esc(label)+'</a>'
function copy(title,content,extra='',limit=0) {
  const n=Array.from(content).length
  return '<article><div class="row"><h3>'+esc(title)+'</h3>'+(limit?'<small>'+n+' / '+limit+'</small>':'')+
    '<button type="button" aria-label="复制'+esc(title)+'">复制</button></div><div class="content" tabindex="0">'+esc(content)+
    '</div>'+extra+'</article>'
}
export function desk(info,id,zip) {
  const {app}=info.manifest
  const story=info.cards.cards[0]
  const [title,...post]=plain(source('community.md')).split('\n')
  const values={
    name:esc(app.appName),author:esc(app.developerName),version:esc(id.version),
    category:esc(webCategory),mail:esc(info.contact),intro:esc(info.webIntroduction),packageName:esc(app.packageName),
    hash:esc(id.archiveSha256),key:esc(id.signerKeyId),
    console:link(links.park,'打开 RayNeo Park ↗','primary'),
    forum:link(links.forum,'打开雷鸟社区 ↗','secondary'),
    archive:link(zip,'下载整套中文资料包','secondary'),
    images:app.screenshots.map((file,i)=>'<figure><a href="upload/'+file+'" target="_blank" rel="noreferrer"><img src="upload/'+file+
      '" alt="'+esc(captions[i])+'" width="338" height="210"></a><figcaption><b>0'+(i+1)+'</b>'+esc(captions[i])+'</figcaption></figure>').join(''),
    first:copy('应用简介',info.webIntroduction,'',100)+copy('应用详情',app.detailIntroduction,'',1500),
    privacy:copy('隐私协议正文',portalPolicy(),'<p class="hint">编辑框支持 Markdown。粘贴后选择「预览」，确认标题、日期和服务商链接完整。</p>'),
    public:copy('隐私保护指引链接',links.privacy)+copy('用户协议链接',links.terms)+copy('公开反馈邮箱',info.contact),
    second:copy('版本更新说明',app.updateDescription)+copy('审核说明',plain(source('review.md'))),
    story:copy('开发者故事标题',story.title)+copy('开发者故事',story.subtitle,'',50),
    community:copy('帖子标题',title)+copy('帖子正文',post.join('\n').trim()),
    gallery:['listening','plan','pivot','gear','quick','phone-quick-listening'].map((p,i)=>link('community/'+p+'.png',
      ['站位与语音','中期运营','转阵对比','核心装备','常规速览','手机连听'][i])).join(''),
  }
  return text('tools/park/workbench.html').replace(/\{\{([a-zA-Z]+)\}\}/g,(_,name)=>{
    if (!Object.hasOwn(values,name))throw Error('工作台未填写 '+name)
    return values[name]
  })+'\n'
}
