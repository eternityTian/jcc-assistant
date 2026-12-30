import { featured, guides } from './catalog.ts'
import { options, type Loadout } from './data/options.ts'
import type { Guide } from './model.ts'
import { rankPivots, type Match } from './search.ts'

export const handLimit=6
export const handTabs=['英雄','装备','神器','转职'] as const
export type HandTab=typeof handTabs[number]
export interface HandGroup { name:string; values:string[] }

// Stable pinyin ranges on the glasses host, which does not require an Intl locale.
const heroGroups:HandGroup[]=[
  {name:'A–H',values:'阿卡丽 阿狸 阿萝拉 阿木木 艾克 艾希 安妮 奥拉夫 巴德 宝石 豹女 布隆 锤石 大龙 德莱文 EZ 俄洛伊 鳄鱼 芬妮 风女 佛耶戈 盖伦 格温 狗头 猴子'.split(' ')},
  {name:'J–M',values:'加里奥 金克丝 烬 酒桶 掘墓 卡牌 卡莎 凯南 凯隐 可酷伯 奎桑提 拉露恩 莉莉娅 烈娜塔 龙女 卢锡安 璐璐 洛克 蚂蚱 盲僧 猫咪 梅尔 蒙多'.split(' ')},
  {name:'N–T',values:'纳尔 男枪 妮蔻 牛头 努努 女枪 派克 奇亚娜 琴女 日女 芮尔 赛娜 瑟提 史密奇 死歌 提伯斯 提莫 天使 铁男'.split(' ')},
  {name:'W–Z',values:'薇恩 蔚 乌鸦 武器 吸血鬼 霞 小炮 亚索 岩雀 伊芙琳 伊莉丝 永恩 月男 芸阿娜 泽丽 扎克 炸弹人 佐伊'.split(' ')},
]
const gearGroups:HandGroup[]=[
  {name:'输出',values:'泰坦 饮血 羊刀 无尽 巨杀 法爆 正义 杀人剑 青龙刀 大天使 科技枪 轻语 蓝霸符 夜刃 帽子 海妖 破防'.split(' ')},
  {name:'防御与功能',values:'板甲 狂徒 振奋 血手 冕卫 心之钢 日炎 冰甲 头盔 薄暮 离子 偷偷 鬼书 虚空杖'.split(' ')},
]
const relicGroups:HandGroup[]=[
  {name:'常用',values:'投机者 收集者 鱼骨头 枯萎 烁刃 死舞 护臂 火炮 电刀 卢登 金丹 光盾 连指 魔蕴 中娅'.split(' ')},
  {name:'其他',values:'智慧 黄昏圣盾 顽强不屈 视界专注 巫妖 秘银 永恒契约 黎明核心 巨九 小斧 三项'.split(' ')},
]
const emblemGroups:HandGroup[]=[
  {name:'转职',values:'护卫 五杀 爵士 心之钢 舞者 编舞 迅击 主宰 主唱 制作人 大触 非主流 经纪人 KDA 法师 摇滚 真伤 天才 海之歌 古典乐'.split(' ').map(n=>n+'转')},
]
const sections:Record<HandTab,HandGroup[]>={英雄:heroGroups,装备:gearGroups,神器:relicGroups,转职:emblemGroups}
const categories=new Map<string,HandTab>()
for (const kind of handTabs) for (const group of sections[kind]) {
  for (const item of group.values) categories.set(item,kind)
}
export function groupsFor(kind:HandTab,current:Guide) {
  if (kind!=='英雄') return sections[kind]
  const wellKnown=guides.filter(g=>featured.includes(g.id)).map(g=>g.gear[0][0])
  const local=current.board.map(([,hero])=>hero).filter(hero=>categories.get(hero)==='英雄')
  const more=guides.flatMap(g=>g.gear.map(([hero])=>hero))
  const values=[...new Set([...wellKnown,...local,...more])].filter(h=>categories.has(h)).slice(0,25)
  return [{name:'常用',values},...heroGroups]
}

export function cleanHand(items:string[]) {
  return [...new Set(items)].filter(v=>categories.has(v)).slice(0,handLimit)
}
const canonical=new Map([...categories.keys()].map(name=>[name.toLowerCase(),name]))
export function spokenItems(words:string[]) {
  return cleanHand(words.map(word=>canonical.get(word)??''))
}
export function handMode(items:string[]):Loadout|'board' {
  if (items.some(v=>categories.get(v)==='转职')) return 'emblem'
  if (items.some(v=>categories.get(v)==='神器')) return 'relic'
  if (items.length && items.every(v=>categories.get(v)==='装备')) return 'gear'
  return 'board'
}

// The picker uses explicit identities. A synergy called 心之钢 is different from the item,
// and picking 永恩 + 亚索 must not be interpreted as asking for a specific guide by name.
function weight(g:Guide,item:string) {
  const kind=categories.get(item)
  if (kind==='英雄') {
    if (!g.board.some(([,hero])=>hero===item)) return 0
    if (g.gear[0]?.[0]===item) return 16
    return g.gear.some(([hero])=>hero===item)?12:8
  }
  const slot=g.gear.findIndex(([,list])=>list.split(' ').includes(item))
  if (kind==='装备' || slot>=0) return slot<0?0:slot===0?12:7
  const section=kind==='转职'?'emblem':'relic'
  const key=section==='emblem'?item.slice(0,-1):item
  const source=options[g.id]?.[section].findIndex(([,list])=>list.split(' ').includes(key))??-1
  return source<0?0:source===0?12:8
}
export function handMatches(items:string[],pool:Guide[],from?:Guide):Match[] {
  const queries=cleanHand(items)
  const matches:Match[]=[]
  for(const guide of pool) {
    const hits:string[]=[]
    let score=0
    for (const item of queries) {
      const w=weight(guide,item)
      if (w) { hits.push(item);score+=256+w }
    }
    if (!hits.length) continue
    const reason=hits.length+'/'+queries.length+' 项  '+hits.join(' ')
    if (featured.includes(guide.id)) score+=2
    matches.push({guide,hits,score,reason})
  }
  return from?rankPivots(from,matches):matches.sort((a,b)=>b.score-a.score)
}
