import { appContext, speechRecognition, storage } from 'rapp'
import { GlassesScene } from './glasses.ts'
import { PhoneScene } from './phone.ts'
import { session } from './session.ts'

const key='jcc.s19.profile'
export async function main() {
  const snapshot=await storage.get<string>(key).catch(()=>'unavailable')
  session.load(snapshot,data=>storage.set(key,data),speechRecognition)
  appContext.onSceneVisibilityChanged(e=>{ if (!e.visible) session.hidden(e.target) })
  await appContext.runScene(GlassesScene,{on:'glasses'})
  await appContext.runScene(PhoneScene,{on:'phone'})
}
