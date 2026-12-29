import {spawnSync} from 'node:child_process'
import {AppAgentTools} from '@rayneo/rapp-pack/packer/dev/agent-tools.mjs'

const serial = 'emulator-5562'
const display = process.argv[2] === 'display'
function adb(args, input) {
  const result = spawnSync('adb', ['-s', serial, ...args], {input, encoding: 'utf8', timeout: 12000})
  if (result.status !== 0) throw Error('ADB 调用失败')
  return result.stdout
}

// RayNeo 1.1.10 reports a focused Flutter field that the SDK helper misses.
// Check the app, DevTool title and exact focused field before and after input.
function pairingField() {
  const xml = adb(['exec-out', 'uiautomator', 'dump', '/dev/tty'])
  const fields = (xml.match(/<node [^>]*>/g) ?? []).filter(n =>
    n.includes('package="com.rayneo.venus.pub"') && n.includes('class="android.widget.EditText"'))
  const validPage = display
    ? xml.includes('添加模拟器') && xml.includes('粘贴模拟器配对文本')
    : /="DevTool"/.test(xml)
  if (!validPage || fields.length !== 1 || !fields[0].includes('focused="true"') ||
      !fields[0].includes('password="false"')) throw Error('请先点击对应的空白配对输入框')
  return fields[0].match(/ text="([^"]*)"/)?.[1].replaceAll('&amp;', '&')
}

async function getProjectTicket() {
  const tools = await AppAgentTools.open(process.cwd())
  try {
    const status = await tools.status()
    if (status.device) throw Error('工程已有连接，请先检查 npm run smoke')
    if (status.serial !== serial || status.address !== '127.0.0.1' || status.port !== 17893) {
      throw Error('开发服务与本机配置不匹配，请使用 npm run lab')
    }
    const {pairing} = await tools.command({type: 'control.pair'}, undefined, {requireDevice: false})
    const ticket = pairing?.ticket
    if (!/^rapp-dev:\/\/pair\?v=3&e=127\.0\.0\.1:17893&f=[\w-]+&t=[\w-]+$/.test(ticket)) {
      throw Error('配对文本格式或目标不符')
    }
    return ticket
  } finally {
    await tools.close()
  }
}

function getDisplayTicket() {
  const ticket = spawnSync('/usr/bin/pbpaste', [], {encoding: 'utf8', maxBuffer: 4096}).stdout
  if (!/^rncc-tcp:\/\/10\.0\.2\.2:10012\/[\w-]+\?[\w=&.-]+$/.test(ticket)) {
    throw Error('请先在本机眼镜模拟器窗口按 P 复制设备邀请')
  }
  return ticket
}

async function pair() {
  if (adb(['emu', 'avd', 'name']).split(/\r?\n/)[0] !== 'RayNeo_API_35') throw Error('虚拟手机不匹配')
  if (pairingField() !== '') throw Error('请先清空配对输入框')
  const ticket = display ? getDisplayTicket() : await getProjectTicket()
  // Both ticket formats above use a strict allowlist before reaching the device shell.
  adb(['shell', '-T'], "input text '" + ticket + "'\n")
  if (pairingField() !== ticket) throw Error('配对文本核对失败，请清空后重试')
  console.log(display ? '已核对设备邀请，请点「连接」。' : '已核对配对文本，请在 DevTool 点「核对工程并连接」。')
}

pair().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
