import type { Session } from './session.ts'

// Present a result in the RApp. The caller receives a view status only.
// Do not expose personal notes, build names, clipboard or microphone access.
export function showForAssistant(s:Session,input:unknown) {
  if (s.voice || s.continuous) return {shown:false,reason:'请先完成应用内语音搜索'}
  if (typeof input!=='string' || !input.trim() || input.length>80 ||
    /[\u0000-\u001f\u007f]/.test(input)) return {shown:false,reason:'请输入简短的阵容查询'}
  const q=input.replace(/[\s。！？，、.?!,“”「」]/g,'')
  if (!q || /收藏|保存|删除|编辑|导入|复制|剪贴板|录音|麦克风|语音/.test(q))
    return {shown:false,reason:'此入口只用于查看攻略'}
  if (s.page==='compare' && /换成|选用|使用|切换|选这套|用这套|就这套|确认换阵/.test(q))
    return {shown:false,reason:'请在应用中确认转阵'}
  s.command(input)
  const list=s.page==='list'
  return {shown:true,view:s.page,found:!list || s.matches.length>0}
}
