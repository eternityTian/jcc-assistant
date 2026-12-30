import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {strict as assert} from 'node:assert'

const root=fileURLToPath(new URL('../../',import.meta.url))
const content=resolve(root,'docs/park/zh')
const contact=JSON.parse(readFileSync(resolve(content,'store.json'))).contact
const pairs=[['privacy','隐私保护指引','index.html'],['terms','用户协议','terms.html']]
const htmlEscape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const style=`
:root{color-scheme:light;--bg:#f4f6f4;--ink:#122e29;--sub:#506661;--teal:#006755;--line:#d6e1dc;--sheet:#fff;--soft:#e8f4ee}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;-webkit-font-smoothing:antialiased}
a{color:var(--teal);text-underline-offset:4px;overflow-wrap:anywhere}
a:focus-visible{outline:3px solid #ab7600;outline-offset:3px}
header,main,footer{max-width:860px;margin:0 auto}
header,footer{padding:25px 10px;display:flex;align-items:center;justify-content:space-between;gap:15px;flex-wrap:wrap}
header b{font-size:21px;letter-spacing:.02em}
nav{display:flex;gap:6px}
nav a{text-decoration:none;font-size:15px;padding:11px 14px;line-height:1.4;display:inline-block;border-radius:9px}
nav a[aria-current]{font-weight:600;background:var(--teal);color:#fff}
main{background:var(--sheet);border:1px solid var(--line);border-radius:22px;padding:clamp(22px,6vw,64px)}
h1{margin:0 0 12px;letter-spacing:-.025em;line-height:1.35;font-size:clamp(26px,4.4vw,36px)}
h2{margin:36px 0 16px;font-size:21px;line-height:1.5;border-top:1px solid var(--line);padding-top:29px}
p{font-size:17px;line-height:1.95;margin:14px 0;overflow-wrap:anywhere}
strong{font-weight:650;color:var(--teal)}
.meta,footer{color:var(--sub);font-size:14px}
.meta{margin:0 0 28px}
.contact{margin:32px 0 0;background:var(--soft);border-radius:12px;padding:18px 22px;font-size:16px}
footer{padding-bottom:42px}
@media(max-width:910px){body{padding:0 18px}}
@media(max-width:525px){body{padding:0 12px}header,footer{padding:19px 8px}header b{font-size:18px}nav a{font-size:14px;padding:10px 8px}nav{gap:3px}main{padding:25px 18px;border-radius:16px}h2{margin:29px 0 14px;padding-top:23px;font-size:19px}p{font-size:16px}.contact{padding:14px}}
@media(prefers-color-scheme:dark){:root{color-scheme:dark;--bg:#101d1b;--sheet:#162522;--ink:#eff8f5;--sub:#b1c6bf;--teal:#83e5c6;--line:#344b44;--soft:#223933}nav a[aria-current]{color:#11271f}}
@media print{header,footer,.contact{display:none}body,main{padding:0;color:#000;background:#fff;border:0}p{font-size:11pt}h2{break-after:avoid}a,strong{color:#000}}
`

function render(file,name,path) {
  const source=readFileSync(resolve(content,file+'.md'),'utf8').trim()
  assert(!/\{\{|TODO|待填写/.test(source))
  assert(source.includes(contact))
  const [head,date,...rest]=source.split(/\n\n+/)
  const title=htmlEscape(head.replace(/^# /,''))
  const body=rest.map(p=>{
    if(p.startsWith('## ')) return '<h2>'+htmlEscape(p.slice(3))+'</h2>'
    return '<p>'+htmlEscape(p).replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>')
      .replace(/\[([^\]]+)\]\((https:\/\/rayneo\.cn\/xr-richtex\/\?[^)]+)\)/g,'<a href="$2" rel="noreferrer">$1</a>')
      .replaceAll('privacy@rayneo.com','<a href="mailto:privacy@rayneo.com">privacy@rayneo.com</a>')
      .replaceAll(contact,'<a href="mailto:'+contact+'">'+contact+'</a>')+'</p>'
  }).join('\n')
  const links=pairs.map(([_,label,target])=>'<a href="'+target+'"'+(target===path?' aria-current="page"':'')+'>'+label+'</a>').join('')
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${title}</title>
<meta name="description" content="金铲铲助手 · ${name}。由独立开发者志鸿提供。">
<style>${style}</style>
</head>
<body>
<header id="top"><b>金铲铲助手</b><nav aria-label="文档切换">${links}</nav></header>
<main>
<h1>${title}</h1>
<p class="meta">${htmlEscape(date)}</p>
${body}
<p class="contact">联系志鸿　<a href="mailto:${contact}">${contact}</a></p>
</main>
<footer><span>金铲铲助手 · 志鸿</span><a href="#top">返回顶部 ↑</a></footer>
</body>
</html>\n`
}

export function policies(directory) {
  mkdirSync(directory,{recursive:true})
  writeFileSync(resolve(directory,'.nojekyll'),'')
  for (const entry of pairs) writeFileSync(resolve(directory,entry[2]),render(...entry))
}
if (process.argv[1]===fileURLToPath(import.meta.url)) policies(resolve(root,'dist/park/policies'))
