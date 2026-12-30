import test from 'node:test'
import assert from 'node:assert/strict'
import {guides} from '../src/catalog.ts'
import {restoreGameName} from '../src/speech-names.ts'
import {Session} from '../src/session.ts'

// One constructed transcription for each built-in guide. The substitutions
// exercise the local name matcher, not audio quality or a live ASR service.
const variants={
  护卫狗头:'互为沟投',爵士天使:'绝世天时',兄弟双C:'兄弟双膝',心钢月男:'新钢越南',
  月卡九五:'月卡95',主唱艾希:'主唱爱惜',合奏十七:'合奏时期',卡奇九五:'卡其95',
  五杀铁男:'误杀铁南',爵士金克丝:'绝世金克思',主宰死歌:'主宰四哥',卡史九五:'卡使九五',
  离子九五:'李子95',护卫芸阿娜:'护胃云阿那',七五杀铁男:'75杀铁南',主宰薇恩:'主宰威恩',
  编舞阿狸:'编舞阿里',永恩亚索:'咏恩压缩',真伤亚索:'真伤亚锁',真伤赛娜:'真商赛那',
  护卫烈娜塔:'护位列娜塔',凯南专属:'凯楠专属',高能流行:'高能流星',德莱文卡莎:'德来文卡沙',
  赌奇亚娜:'赌琪亚纳',猫咪阿狸:'猫咪阿梨',璐璐亚飞:'露露亚飞',天才阿狸:'天才阿里',
  护卫武器:'护胃武器',古典乐烬:'古典乐进',牛头萝拉:'牛头罗拉',爵士九五:'爵式95',
  蔷薇双C:'蔷薇双西',国风九五:'国风95',七离子:'七里子',天才蚂蚱:'天才马扎',
  护卫奶狗:'护位奶狗',编舞月男:'编舞越南',编舞铁男:'边舞铁南',四射德莱文:'四舍德莱文',
  七海之歌:'七海之哥',赌KDA:'赌K的A',德佛双C:'德佛双希',
}
test('预装阵容的完整语音名称、同音、数字和中英混读都能恢复，保留请求动作',()=>{
  assert.deepEqual(Object.keys(variants).sort(),guides.map(g=>g.name).sort())
  for(const g of guides) {
    const alias=variants[g.name]
    assert.equal(restoreGameName(g.name),g.name)
    assert.equal(restoreGameName('请帮我看看'+alias+'的装备。'),g.name+'的装备',alias)
    assert.equal(restoreGameName(alias+'站位'),g.name+'站位',alias)
  }
})
test('不猜单字、歧义短词和无关长句，尊重自建名称',()=>{
  for(const input of ['头','越南','四哥','我在越南旅游','叔叔新开了一家新港越南料理店','来了月男','第三个','我有永恩和亚索','看中期','捡到一件装备','天时地利人和'])
    assert.equal(restoreGameName(input),input)
  assert.equal(restoreGameName('牛头罗拉装备',[{name:'牛头罗拉'}]),'牛头罗拉装备')
  assert.equal(restoreGameName('立立亚带什么'),'莉莉娅带什么')
  assert.equal(restoreGameName('科加斯'),'科加斯')
})
test('任意预装阵容间按全名切换，完整阵容优先于当前席位、内含简称和上一轮英雄',()=>{
  const s=new Session()
  s.load(null,async()=>{},{})
  s.startContinuous()
  try {
    for(const [suffix,mode] of [['','board'],['站位','board'],['装备','gear'],['的装备','gear'],
        ['看中期','plan'],['的站位和装备','quick'],['怎么运营','plan']]){
      for (const from of guides) for (const target of guides) {
        s.pick(from)
        const phrase=target.name+suffix
        s.command(restoreGameName(phrase),true)
        assert.equal(s.current.id,target.id,from.name+' → '+phrase)
        assert.equal(s.page,mode,from.name+' → '+phrase)
        if (suffix==='看中期') assert.equal(s.phase,2)
      }
    }
  } finally {s.stopContinuous()}
})
