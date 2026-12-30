// For the dedicated local AVD only. No host audio and no recording.
// Wire format: $ANDROID_HOME/emulator/lib/emulator_controller.proto
import {execFileSync} from 'node:child_process'
import {connect} from 'node:http2'
import {readFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'

function adb(...args) {
  const root=process.env.ANDROID_HOME??join(homedir(),'Library/Android/sdk')
  return execFileSync(join(root,'platform-tools/adb'),['-s','emulator-5562','emu','avd',...args],
    {encoding:'utf8',timeout:5000}).split(/\r?\n/)[0]
}
function credentials() {
  assert.equal(adb('name'),'RayNeo_API_35')
  assert.equal(adb('grpc'),'18558')
  const ini=adb('discoverypath')
  assert.equal(ini.startsWith(join(homedir(),'Library/Caches/TemporaryItems/avd/running/')),true)
  assert.match(ini,/\/pid_\d+(_info)?\.ini$/)
  const config=readFileSync(ini,'utf8')
  assert(/^grpc\.port=18558\s*$/m.test(config),'AVD 端口不匹配')
  const token=config.match(/^grpc\.token=(\S+)/m)?.[1]
  assert(token,'测试需要使用已鉴权的本机 AVD')
  return token
}
export function sample(phrase) {
  mkdirSync('build/qa/voice',{recursive:true})
  const file='build/qa/voice/command.wav'
  execFileSync('/usr/bin/say',['-v','Tingting','--file-format=WAVE','--data-format=LEI16@16000',
    '-r','175','-o',file,phrase],{timeout:10000})
  const wave=readFileSync(file)
  let pcm
  for(let i=12;i+8<=wave.length;){
    const key=wave.toString('ascii',i,i+4)
    const size=wave.readUInt32LE(i+4)
    if (key==='fmt ') {
      assert.equal(wave.readUInt16LE(i+8),1)
      assert.equal(wave.readUInt16LE(i+10),1)
      assert.equal(wave.readUInt32LE(i+12),16000)
      assert.equal(wave.readUInt16LE(i+22),16)
    } else if (key==='data') pcm=wave.subarray(i+8,i+8+size)
    i+=8+size+(size%2)
  }
  assert(pcm?.length>8000 && pcm.length<=144000,'语音样本应为 0.25–4.5 秒')
  return Buffer.concat([Buffer.alloc(16000),pcm,Buffer.alloc(19200)])
}
function frame(samples) {
  // One AudioPacket (16 kHz, mono, S16LE, real-time), prefixed by its gRPC envelope.
  const n=samples.length
  const packet=Buffer.concat([Buffer.from([10,7,8,128,125,24,1,32,1,26,
    ...(n<128?[n]:[(n&127)|128,n>>7])]),samples])
  const header=Buffer.alloc(5)
  header.writeUInt32BE(packet.length,1)
  return Buffer.concat([header,packet])
}

export async function inject(pcm) {
  const token=credentials()
  const channel=connect('http://127.0.0.1:18558')
  const request=channel.request({
    ':method':'POST', ':path':'/android.emulation.control.EmulatorController/injectAudio',
    'content-type':'application/grpc',te:'trailers',authorization:'Bearer '+token,
  }, {endStream:false})
  request.setTimeout(9500,()=>request.close())
  const outcome=new Promise(resolve=>{
    let status
    const read=h=>{ if (h['grpc-status']!==undefined) status=h['grpc-status'] }
    request.on('response',read).on('trailers',read).on('data',()=>{})
    request.on('end',()=>resolve(status)).on('close',()=>resolve(status))
    request.on('error',()=>resolve('ERROR'))
    channel.on('error',()=>resolve('CHANNEL_ERROR'))
  })
  try {
    const start=performance.now()
    for(let i=0;i<pcm.length && !request.closed && !request.destroyed;i+=640) {
      const wait=start+i/32-performance.now()
      if (wait>0) await delay(wait)
      if (!request.closed) request.write(frame(pcm.subarray(i,i+640)))
    }
    request.end()
    const status=await outcome
    assert.equal(status,'0','虚拟麦克风返回 gRPC 状态 '+status)
  } finally {
    channel.close()
    channel.destroy()
  }
}
