import { appContext, logger, speechRecognition, storage } from 'rapp'
import { GlassesScene } from './glasses.ts'
import { PhoneScene } from './phone.ts'
import { session } from './session.ts'
import { StrategyFunctions } from './system-tools.ts'

const key='jcc.s19.profile'
export async function main() {
  const snapshot=await storage.get<string>(key).catch(()=>'unavailable')
  session.load(snapshot,data=>storage.set(key,data),speechRecognition,target=>appContext.isSceneVisible(target))
  appContext.onSceneVisibilityChanged(e=>{ if (!e.visible) session.hidden(e.target) })
  await appContext.runScene(GlassesScene,{on:'glasses'})
  await appContext.runScene(PhoneScene,{on:'phone'})
  // Agent integration is optional. Local search and speech do not depend on it.
  try {
    const api=await appContext.provideAppFunction(StrategyFunctions)
    if(api.functions.some(f=>f.name==='show_jcc_guide')) void logger.info('JCC guide tool registered').catch(()=>{})
  } catch {
    void logger.debug('JCC guide tool unavailable').catch(()=>{})
  }
}
