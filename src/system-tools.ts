import { AppFunction, AppToolDesc, paramDesc } from 'rapp'
import { showForAssistant } from './assistant.ts'
import { session } from './session.ts'

@AppFunction('金铲铲助手的眼镜攻略查询')
export class StrategyFunctions {
  @AppToolDesc('当用户要在金铲铲助手中查看金铲铲之战的阵容、站位、推荐装备、分阶段运营或转阵候选时调用。在应用中显示结果，不代替用户确认换阵。')
  show_jcc_guide(
    @paramDesc('简短的中文查询，例如「爵士天使装备」「我有狗头和泰坦」「看中期」「转阵」。保留英雄和装备名。') query:string,
  ) {
    return showForAssistant(session,query)
  }
}
