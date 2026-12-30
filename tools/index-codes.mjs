import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { guides } from '../src/catalog.ts'

// Index the local, user-supplied archive without shipping article text, images or URLs.
// Updates require a manual cross-check of differing compositions that share a title.
const args=process.argv.slice(2)
const root = args.find(arg=>arg!=='--check') || '../../jcc-strategy-lab'
const overrides = new Map([
  ['爵士95',752],['合奏2.0',754],['古典烬',746],['海之歌（需转）',38609],['赌kdakda',38614],
  ['德佛',38616],['国风',39413],['运营真伤亚索',760],['璐璐月男',761],['编舞永恩',762],
  ['天才阿狸（铲理解主养永恩）',762],['芬妮艾希',765],['7离子',38914],['月男九五',779],
  ['赌琪亚娜',770],['七钢月男',780],['爵士天使2.0',783],
])
const mapped = new Map()
for (const album of readdirSync(root).sort()) {
  if (!album.startsWith('S19-')) continue
  const dir = join(root,album)
  for (const article of JSON.parse(readFileSync(join(dir,'manifest.json'),'utf8'))) {
    const body = readFileSync(join(dir,article.folder,'正文.txt'),'utf8')
    for (const [,title,code] of body.matchAll(/#([^#\n]+)#([A-Za-z0-9+/=]+)/g)) {
      const key = title.split('-').slice(1).join('-').toLowerCase()
      const number = Buffer.from(code,'base64').toString()
      if (!/^[0-9]{30}$/.test(number)) throw Error('未知格式 '+article.folder)
      const id = key === '五杀铁男' ? (number.endsWith('1798173056414') ? 400 : 776)
        : overrides.get(key) ?? guides.find(g=>g.name.toLowerCase()===key)?.id
      if (!guides.some(g=>g.id===id)) throw Error('请核对 '+title)
      if (mapped.has(code) && mapped.get(code).id !== id) throw Error('同码冲突 '+title)
      if (!mapped.has(code) || mapped.get(code).date < article.date)
        mapped.set(code,{id,title,date:article.date})
    }
  }
}
const rows = [...mapped.entries()].sort(([a],[b]) => {
  const ta = Buffer.from(a,'base64').toString().slice(-13)
  const tb = Buffer.from(b,'base64').toString().slice(-13)
  return tb.localeCompare(ta) || a.localeCompare(b)
}).map(([code,{id,title}])=> '  '+JSON.stringify([code,id,title])+',')
if (!rows.length) throw Error('未读取到阵容码')
const content='// 林小北 S19 金铲铲分享码。由 tools/index-codes.mjs 生成，相同玩法展示整理后的攻略。\nexport const codes: [string, number, string][] = [\n'+ rows.join('\n')+'\n]\n'
if(args.includes('--check')) {
  if(content!==readFileSync('src/data/codes.ts','utf8')) throw Error('资料与本地索引不同，请逐条核对后重新生成')
  console.log('已核对 '+mapped.size+' 个不同阵容码')
} else {
  writeFileSync('src/data/codes.ts',content)
  console.log('已索引 '+mapped.size+' 个不同阵容码')
}
