import {guides} from './catalog.ts'
import {roster} from './search.ts'
import type {Guide} from './model.ts'

// Same-sounding characters are safe to compare in a complete game name.
// Never rewrite individual characters throughout the heard sentence.
const sounds=[
  '阿啊','艾爱哎埃','安鞍按','奥澳傲','编边变遍扁','伯博波玻柏','才财材彩菜','唱长场常倡昌厂',
  '弹丹单蛋但','德得的','弟地迪帝第滴底抵敌','典点店电殿垫','赌独堵读度杜毒','俄鹅额厄恶','恩嗯',
  '飞菲非肥费','风丰封峰疯锋凤逢','佛夫芙福付复服富符弗浮附','钢冈刚缸纲岗港杠','高搞糕告',
  '戈歌哥个格各葛割','狗钩勾沟苟构购够','古辜孤姑鼓骨谷股顾故固','鬼贵桂归规','国锅郭果过',
  '海还亥孩害','合河和何喝赫盒核荷','护互户胡虎忽乎呼湖壶沪狐','加家嘉佳甲价假架贾',
  '烬金今斤进近尽劲仅紧锦津晋禁','九玖酒久就旧救','爵觉决绝掘诀','卡喀咖','凯开楷恺',
  '克可科客颗刻课柯','酷库枯裤苦','奎亏盔魁葵','拉啦腊辣','莱来赖',
  '丽狸离莉里梨理李礼历利例力立黎璃哩鲤','烈列猎裂','琳林邻临霖','流刘留柳六琉',
  '卢璐露芦鲁路录陆鹿炉禄撸','洛萝罗落螺络裸骆','蚂马麻玛码妈骂嘛','猫毛茂冒帽矛贸',
  '咪密米迷秘蜜谜弥','木姆母墓暮幕募慕目睦牧穆','娜拿哪那纳呐','奶乃奈耐',
  '南男难楠','能','牛扭纽钮','七器奇期其棋齐骑气起启旗琪琦企祈汽柒妻契',
  '蔷强墙枪抢','人仁认任忍','赛塞腮','桑嗓丧','杀莎砂沙纱傻啥煞','伤商尚上赏',
  '射舍社设蛇摄涉','使十史士师失诗湿石时食实式世事势是适市室试识视示氏柿拾',
  '属树输书叔舒术数熟鼠蜀','双霜爽','丝四斯死思私司寺撕似肆','索梭缩琐锁所',
  '塔他它她踏塌','提梯替题体踢','天添填田甜','铁贴帖','头投偷透',
  '卫薇威微危韦围唯为维伟尾未蔚味胃喂魏位谓','文温闻纹稳问蚊',
  '五武舞乌污无吴午伍雾物屋勿务悟误巫','吸希锡熙西析息悉惜夕溪膝喜细戏系兮席习昔洗',
  '心薪芯欣辛新信鑫','行星兴型形醒幸杏性姓','兄雄胸凶','血学雪穴','亚娅压押鸦鸭呀丫牙雅',
  '耶爷夜叶野也业','伊一医依衣宜仪遗以已意易艺义亿益议异忆翼译逸毅椅',
  '永咏泳涌勇用拥庸','月约越岳粤悦阅跃','芸云匀运晕允蕴韵','宰载再在灾',
  '炸蚱扎渣眨闸榨乍诈','真针诊震振镇阵珍帧','之知支职直值止只纸指治制志智质至致置芝',
  '主珠株蛛朱猪诸竹住注祝柱助驻煮','专砖转赚','子字资紫仔自姿籽','奏邹走揍',
]
const symbols=new Map<string,string>()
for (const group of sounds) for (const c of group) symbols.set(c,group[0])
function compact(input:string) {
  return input.toLowerCase().replace(/[\s。！？，、.?!,「」“”·]/g,'')
    .replace(/95/g,'九五').replace(/17/g,'十七').replace(/7/g,'七').replace(/5/g,'五')
    .replace(/双(?:c|see)/g,'双西').replace(/k[的迪地弟]a/g,'kda')
}
function key(text:string) {
  let code=''
  for (const c of text) code+=symbols.get(c)??c
  return code
}
function index(names:string[]) {
  const map=new Map<string,string>()
  for (const name of names) {
    const code=key(compact(name))
    if (code.length<3) continue
    map.set(code,map.has(code)&&map.get(code)!==name?'':name)
  }
  return map
}
const titles=index(guides.map(g=>g.name))
const heroes=index(roster)
const leading=/^(?:(?:嗯|呃|啊|小雷|雷鸟|金铲铲助手|麻烦|请|帮忙|帮我|给我|我想要|我想|我要|查一下|查找|查|找|打开|看一下|看看|看|来一套|换成|切换到|切到|试试|搜索|搜一下|搜|推荐|那|就|玩|显示|再))*/
const action=/^(?:的)?(?:阵容)?(?:的)?(?:站位和装备|装备和站位|站位|位置|装备|出装|速览|单行|运营思路|运营|思路|怎么打|怎么玩|怎么出装|怎么站|怎么过渡|带什么|看中期|开局|前期|中期|后期|技巧|转阵|神器|转职)?(?:呢|啊|吧|吗)?$/

export function restoreGameName(heard:string,custom:Guide[]=[]) {
  const raw=compact(heard)
  if (custom.some(g=>raw.includes(compact(g.name)))) return heard
  const body=raw.replace(leading,'')
  // A full guide beats a standalone unit, and a longer title beats a
  // contained one. Unrelated prose and ambiguous short fragments stay intact.
  for (let size=Math.min(body.length,8);size>=3;size--) {
    const tail=body.slice(size)
    if (!action.test(tail)) continue
    const code=key(body.slice(0,size))
    const title=titles.get(code)
    if (title) return title+tail
    const hero=heroes.get(code)
    if (hero) return hero+tail
  }
  return heard
}
