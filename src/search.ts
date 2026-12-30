import type { Guide } from './model.ts'
import { guides, featured } from './catalog.ts'
import { options, type Loadout } from './data/options.ts'
import { transfer } from './transfer.ts'

// Alias forms include colloquial names and common zh-CN speech recognition variants.
const aliases: Record<string,string[]> = {
  狗头:['内瑟斯','狗投','狗头人','沙漠死神'], 天使:['凯尔','凯儿'], 亚索:['压缩','亚锁','亚瑟'],
  永恩:['永恩恩','永恩儿','永嗯','咏恩'], 盖伦:['盖轮','盖仑','盖论','德玛'],
  兄弟双C:['兄弟双西','兄弟双希','兄弟双吸','兄弟双期','兄弟双溪','兄弟双膝','永恩兄弟','永恩双c'],
  蔷薇双C:['蔷薇双西'], 卡奇九五:['卡奇','卡其九五'], 卡史九五:['卡史','卡使九五'],
  心钢月男:['七钢月男','7钢月男','心刚月男','心之钢月男'], 月卡九五:['月男九五','月卡95'],
  凯南专属:['他是电他是光','电光凯南','专属凯南'], 主唱艾希:['芬妮艾希','艾希芬妮','主唱寒冰'],
  艾希:['寒冰射手','寒冰','爱惜','艾西','艾熙','爱希'], 薇恩:['vn','维恩','微恩','威恩'],
  护卫:['互为','护位','护胃'], 护卫奶狗:['奶狗','大天使狗头'], 护卫狗头:['户外狗头','护卫沟头','互为狗头','护卫狗投'],
  芬妮:['萨勒芬妮','萨勒芬尼','萨拉芬妮','芬尼'], 日女:['蕾欧娜','曙光女神','女坦'],
  俄洛伊:['俄洛依','触手妈','俄罗伊','厄洛伊'], 拉露恩:['拉露嗯','拉路恩'],
  虚空杖:['虚空之杖'], 阿狸:['狐狸','阿里','阿离','阿梨'], 金克丝:['金克斯','金克思','暴走萝莉','jinx'],
  芸阿娜:['云阿娜','芸阿纳','云阿纳'], 铁男:['莫德凯撒','铁南','铁铠冥魂'],
  月男:['厄斐琉斯','厄斐留斯','月难','亚飞','月南','厄飞琉斯'], 心之钢:['心钢','心刚','心之刚','七钢','7钢'],
  天才阿狸:['编舞永恩'], 卡牌:['崔斯特','卡牌大师'], EZ:['伊泽瑞尔','伊泽','ez','小黄毛'],
  史密奇:['史密斯','史米奇','史密琪','史密齐'], 阿萝拉:['阿罗拉','萝拉'],
  琴女:['娑娜','琴女士','索娜'], 奎桑提:['黑哥','奎桑堤'], 豹女:['奈德丽','奈德利'],
  奇亚娜:['琪亚娜','奇亚纳','琪亚纳'], 盲僧:['李青','瞎子'], 掘墓:['约里克','掘墓人'],
  烈娜塔:['烈娜达','炼金男爵','列娜塔'], 武器:['贾克斯','武器大师'], 牛头:['阿利斯塔'],
  乌鸦:['斯维因','斯维恩'], 死歌:['卡尔萨斯','死哥'], 阿木木:['木木'], 猫咪:['悠米','猫猫'],
  女枪:['厄运小姐'], 男枪:['格雷福斯'], 龙女:['希瓦娜'], 宝石:['塔里克'], 酒桶:['古拉加斯'],
  蒙多:['蒙多医生'], 炸弹人:['吉格斯'], 小炮:['崔丝塔娜'], 蚂蚱:['玛尔扎哈','马尔扎哈'],
  卡莎:['卡沙'], 璐璐:['露露'], 大龙:['纳什男爵'], 真伤:['真实伤害'], 五杀:['五杀乐队','5杀','误杀'],
  编舞:['编舞师'], 迅击:['迅捷','迅击鼓手'], 爵士:['爵士乐','绝世','爵式'], 爵士天使:['爵士天使2.0','爵士天使二点零'],
  羊刀:['羊叨','阳刀','杨刀','鬼索','鬼索的狂暴之刃'], 泰坦:['泰坦的坚决','泰坦坚决','泰坦之力'],
  饮血:['饮血剑','饮血刀','汲取剑'], 无尽:['无尽之刃'], 法爆:['法暴','法宝','珠光护手'],
  轻语:['最后的轻语'], 巨杀:['巨人杀手','巨人捕手'], 板甲:['石像鬼','石像鬼石板甲'], 血手:['斯特拉克'],
  蓝霸符:['蓝buff','蓝霸服','蓝巴福'], 大天使:['大天使之杖'], 夜刃:['夜之锋刃'],
  物理:['物理装','ad装'], 法系:['法装','法强装','ap装','大棒多'], 九五:['95','九伍'],
  离子:['离子火花'], 七离子:['7离子'], 合奏十七:['合奏2.0','合奏17','合奏十七2.0'],
  投机者:['投机者之刃','投机之刃','投机者之任'], 死舞:['死亡之舞','死亡之蔑','死武'],
  没羊刀:['没有羊刀','无羊刀','做不出羊刀','没攻速','没有攻速'], 弓:['反曲弓','攻速弓','攻速'],
  大剑:['暴风大剑','大剑多'], 大棒:['无用大棒'], 水滴:['眼泪','女神之泪'], 连指:['连指手套'],
  收集者:['收集者之刃','金币收集者'], 烁刃:['纳沃利烁刃','硕刃'], 卢登:['卢登的激荡'], 光盾:['光盾徽章'], 金丹:['金蛋神器'],
  五杀铁男:['5杀铁男','五杀铁南'],
  霞:['逆羽'], 风女:['迦娜'], 赛娜:['塞纳','塞娜','赛纳'], 德莱文:['德莱闻','德莱纹'],
  莉莉娅:['莉莉亚','丽丽娅','莉莉雅','莉莉丫'], 凯隐:['凯影','凯瘾'], 瑟提:['瑟题','腕豪'],
  吸血鬼:['弗拉基米尔'], 佛耶戈:['破败王','佛爷戈','佛爷哥','佛耶哥'], 妮蔻:['妮扣','妮寇'],
  科技枪:['科技枪刃','海克斯科技枪刃'], 青龙刀:['朔极之矛'], 鬼书:['莫雷洛秘典'], 冕卫:['免卫','冕位'], 偷偷:['窃贼手套','秘法手套'],
  正义:['正义之手'], 杀人剑:['死亡之刃','锐利之刃'], 狂徒:['狂徒铠甲'], 海妖:['海妖之怒'],
  护臂:['探索者的护臂'], 巨九:['巨型九头蛇'], 头盔:['适应性头盔'], 振奋:['振奋盔甲'], 日炎:['日炎斗篷'],
  猴子:['孙悟空','悟空'], 鳄鱼:['雷克顿'], 岩雀:['塔莉垭'], 烬:['戏命师'], 努努:['努努和威朗普'],
}

// These artifact paths come from 林小北 #395 and the individual guide notes.
export const artifacts: Record<string, number[]> = {
  投机者:[783,765,748,757,780,779], 金丹:[773,765,774], 枯萎:[773,783,765,763,748,755,777],
  电刀:[756,783,781,782,779], 护臂:[400,776,773,775], 死舞:[775,777], 光盾:[765,773],
  收集者:[775,781,782,777], 卢登:[774], 火炮:[400,776,775], 鱼骨头:[765,775,780,779],
  烁刃:[783,780,779,777], 魔蕴:[773,772,751], 帽子专属:[774],
}
const fold = (s: string) => s.toLowerCase().replace(/[ \t\r\n，、。！？,.!?#【】“”‘’·/+：:的]/g,'')
const relics=new Set<string>()
const emblems=new Set<string>()
const terms = new Map<string, string>()
function remember(word: string, key = word) {
  const tag = fold(word)
  if (tag) terms.set(tag, fold(key))
}
for (const g of guides) {
  for (const [,name] of g.board) remember(name)
  for (const [,gear] of g.gear) gear.split(' ').forEach(s=>remember(s))
  for (const word of g.traits.split(/\s+/)) remember(word.replace(/^\d+/,''))
  for (const [,list] of options[g.id]?.relic??[]) for (const name of list.split(' ')) {
    remember(name)
    relics.add(fold(name))
  }
  for (const [,list] of options[g.id]?.emblem??[]) for (const name of list.split(' ')) {
    remember(name+'转')
    remember(name+'纹章',name+'转')
    emblems.add(fold(name+'转'))
  }
}
for (const key of Object.keys(artifacts)) remember(key)
for (const key of ['连胜','连败','物理','法系','大剑','肉装','二星安妮','经济','阵容']) remember(key)
for (const [key, names] of Object.entries(aliases)) {
  remember(key)
  for (const name of names) remember(name,key)
}
const ordered = [...terms.keys()].sort((a,b)=>b.length-a.length)

function normalize(s: string) {
  return fold(s).replace(/95/g,'九五').replace(/真实伤害/g,'真伤')
    // Require the full build name. “越南” alone is not a champion request.
    .replace(/[心新星欣鑫]之?[钢刚港纲缸][月越岳粤悦][男南难楠]/g,'心之钢月男')
    .replace(/心之刚|心刚|心钢/g,'心之钢')
    .replace(/(兄弟|蔷薇|德佛)双[西希溪膝吸喜]/g,'$1双c')
    .replace(/绝世|爵式|爵士乐/g,'爵士').replace(/护胃|护位/g,'护卫').replace(/2星安妮/g,'二星安妮')
    .replace(/转职/g,'转').replace(/编舞师转/g,'编舞转')
}
export const roster = [...new Set(guides.flatMap(g=>g.board.map(x=>x[1])))].sort()
// A longer title wins over one embedded within it, e.g. 七五杀铁男.
// Explicitly reporting cards still uses the normal hand matcher.
const titleKeys=new Map(guides.map(g=>[g.id,normalize(g.name)]))
export function explicitBuild(query:string,pool:Guide[]=guides) {
  const raw=normalize(query)
  if (raw.length<2 || /我有|来[了牌]|拿[了到]|手[里上]/.test(raw)) return
  let longest=1
  let selected:Guide|undefined
  for (const g of pool) {
    const key=titleKeys.get(g.id)??normalize(g.name)
    if (key.length>longest && raw.includes(key)) {
      longest=key.length
      selected=g
    }
  }
  return selected
}
const champions=new Set(roster.map(fold))
export function shortName(value: string) {
  const key = terms.get(fold(value)) ?? fold(value)
  return roster.find(n=>fold(n)===key) ?? value.trim()
}
export function tokens(s: string) {
  let raw = normalize(s)
  const out = new Set<string>()
  for (const word of ordered) {
    if (raw.includes(word)) {
      out.add(terms.get(word)!)
      raw = raw.split(word).join(' ')
    }
  }
  out.delete('阵容')
  return [...out]
}
export interface Match {
  guide: Guide
  hits: string[]
  score: number
  reason: string
  named?:boolean
}
const starting:Record<string,number[]> = {
  没羊刀:[775,771,760], 大剑:[775,771,781,782,759], 水滴:[774,763,755,754,772],
  弓:[783,765,780,748,779,400], 大棒:[783,774,763,755,772], 二星安妮:[748,39713,38914],
  物理:[780,779,781,775,748], 法系:[783,755,774,763,772], 肉装:[773,765,779],
}
export function suggestedMode(query:string):Loadout|undefined {
  const words=tokens(query)
  if (words.some(t=>emblems.has(t))) return 'emblem'
  if (words.some(t=>relics.has(t))) return 'relic'
  return undefined
}
function recipient(g:Guide,t:string) {
  const source=options[g.id]
  if (!source) return
  if (relics.has(t)) return source.relic.find(([,list])=>list.split(' ').map(fold).includes(t))?.[0]
  if (emblems.has(t)) return source.emblem.find(([,list])=>list.split(' ').map(fold).includes(t.slice(0,-1)))?.[0]
}
function weight(g: Guide, t: string) {
  const special=starting[t]?.indexOf(g.id)??-1
  if (special>=0) return 17-special
  if (normalize(g.name).includes(normalize(t))) return 16
  if (g.gear[0] && fold(g.gear[0][0]) === t) return 14
  if (g.gear.some(([hero])=>fold(hero)===t)) return 11
  if (g.board.some(([,hero])=>fold(hero)===t)) return 8
  // A hero used for one round of transition should not rank as a permanent slot.
  if (champions.has(t)) return 0
  if (normalize(g.traits).includes(t)) return 9
  const gear = g.gear.findIndex(([,items])=>items.split(' ').some(item=>fold(item)===t))
  if (gear>=0) return gear===0 ? 10 : 6
  const art = artifacts[t]?.indexOf(g.id) ?? -1
  if (art>=0) return 20-art
  if (recipient(g,t)) return 9
  if (t==='法系' && /法装|法系|法强/.test(g.when)) return 6
  if (t==='物理' && /物理|大剑/.test(g.when)) return 6
  // Opening notes also describe opponents and items the player is missing.
  // Do not turn those mentions into matches for a build, champion or loadout.
  if (['连胜','连败','经济','肉装'].includes(t)) {
    if (normalize(g.when).includes(t)) return 4
    if (normalize(g.stages[0]).includes(t)) return 2
  }
  return 0
}
export function search(query: string, pool: Guide[] = guides): Match[] {
  const raw = normalize(query)
  const title=explicitBuild(query,pool)
  const keys = tokens(query)
  // New heroes and items named in a personal build need not be in this season's dictionary.
  for (const g of pool) if (g.id<0) {
    for (const word of [...names(g),...g.gear.flatMap(p=>p[1].split(' '))]) {
      const key=fold(word)
      if (key && raw.includes(key) && !terms.has(key) && !keys.includes(key)) keys.push(key)
    }
  }
  const results: Match[] = []
  for (const g of pool) {
    const name = normalize(g.name)
    const exact = raw===name || keys.some(t=>normalize(t)===name)
    const named = exact || (name.length>=2 && raw.includes(name) && !/我有|来[了牌]|拿[了到]|手[里上]/.test(raw))
    const hits: string[] = []
    let score = 0
    for (const t of keys) {
      const w = weight(g,t)
      if (w) { score+=w+80; hits.push(t) }
    }
    if (named) score+=raw===name?1500:title===g?1000:exact?500:150
    else if (raw && name.includes(raw)) score+=15
    else if (raw.length>=2 && normalize(g.traits).includes(raw)) score+=9
    if (raw && !score) continue
    if (featured.includes(g.id)) score+=2
    const special=hits.find(t=>recipient(g,t))
    const reason = special?special+'  给'+recipient(g,special):hits.length ? '匹配  '+hits.slice(0,4).join('  ') : g.traits
    results.push({guide:g,hits,score,reason,named})
  }
  return results.sort((a,b)=>b.score-a.score)
}
export function names(g: Guide) { return g.board.map(([,name])=>name) }
export function change(from: Guide, to: Guide) {
  const a = names(from)
  const b = names(to)
  return {keep:b.filter(n=>a.includes(n)), add:b.filter(n=>!a.includes(n)), drop:a.filter(n=>!b.includes(n))}
}
const lanes: Record<number, number[]> = {
  773:[777,763,766], 777:[773,748], 765:[780,773], 783:[400,782,781], 775:[771,780,760],
  780:[779,39117,761], 779:[780,782], 781:[782,757,783], 782:[781,779,783], 748:[39713,38914,780],
  754:[755,783], 400:[776,783], 776:[400,783], 757:[781,748], 756:[783,761], 759:[760,775],
  760:[775,759], 771:[775,760], 39713:[748,780], 38914:[748,39713], 763:[773,766],
}
export function pivots(current: Guide, pool: Guide[], query = ''): Match[] {
  return rankPivots(current,search(query,pool))
}
export function rankPivots(current:Guide, matches:Match[]):Match[] {
  const candidates = matches.filter(m=>m.guide.id!==current.id)
  for (const m of candidates) {
    const next = m.guide
    const {keep,add} = change(current,next)
    const {reusable} = transfer(current,next)
    const lane = lanes[current.id]?.indexOf(next.id) ?? -1
    m.score += keep.length*3 + reusable + (lane<0 ? 0 : 29-lane*6)
    const detail=next.gear[0]?.[0]?'主力 '+next.gear[0][0]:'调整站位'
    m.reason = '保留'+keep.length+'人  '+(add.length ? '补 '+add.slice(0,3).join(' ') : detail)
  }
  return candidates.sort((a,b)=>b.score-a.score)
}
