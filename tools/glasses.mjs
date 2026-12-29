import {spawn} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
import {SimulatorService} from '@rayneo/rapp-pack/packer/dev/simulator.mjs'

const home = join(homedir(), 'Library/Android/RayNeoDev')
const executable = process.env.SIMULATOR_PATH ??
  join(home, '1.0.1+8/RayNeo Emulator.app/Contents/MacOS/lvgl_host')
const address = '127.0.0.1'
const port = 10012
const api = new SimulatorService({address, port})
const child = spawn(executable, [
  '--management-stdio', '--transport', 'tcp', '--bind', address, '--port', String(port),
  '--proxy-data-dir', join(home, 'isolated'),
], {stdio: ['pipe', 'pipe', 'ignore']})
child.on('error', error => console.error('无法启动雷鸟模拟器', error.code, executable))
child.stdin.on('error', () => {})
const stop = () => child.stdin.end()
process.once('SIGTERM', stop)
process.once('SIGINT', stop)

// Android Emulator routes 10.0.2.2 back to the Mac loopback interface.
const key = randomBytes(32).toString('base64url')
child.stdin.write(JSON.stringify({managementKey: key, advertiseAddress: '10.0.2.2'}) + '\n')
const stdout = createInterface({input: child.stdout})
const deadline = setTimeout(() => {console.error('眼镜模拟器启动超时'); child.kill()}, 15000)
try {
  const {value} = await stdout[Symbol.asyncIterator]().next()
  const ready = JSON.parse(value ?? '{}')
  if (ready.type !== 'management.ready' || ready.protocol !== 1 || !Number.isInteger(ready.port)) {
    throw Error('眼镜模拟器未返回管理端口')
  }
  while (child.exitCode === null) {
    const s = await api.management({key, managementPort: ready.port}, 'GET', '/status')
    if (s.error || s.externalError) throw Error('请检查端口 10012 是否已被占用')
    if (s.instanceId === ready.instanceId && s.listening && s.runtimeReady &&
        s.externalReady && s.transport === 'tcp' && s.bind === address && s.port === port) {
      console.log('眼镜模拟器已就绪。首次连接可在眼镜窗口按 Q 显示设备邀请。')
      break
    }
    await new Promise(resolve => setTimeout(resolve, 150))
  }
} catch (e) {
  console.error('启动检查失败', e.message)
  child.kill()
  process.exitCode = 1
} finally {
  clearTimeout(deadline)
}
