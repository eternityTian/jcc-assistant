#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
avd=RayNeo_API_35
port=5562
export ANDROID_SERIAL="emulator-$port"
data="$HOME/Library/Android/RayNeoDev"

if [[ "$1" == phone-voice ]]; then
  # Synthetic input only. The endpoint is local and requires a fresh AVD token.
  exec emulator -avd "$avd" -port "$port" -no-boot-anim -no-audio -no-snapshot -no-metrics \
    -grpc 18558 -grpc-use-token
elif [[ "$1" == phone ]]; then
  exec emulator -avd "$avd" -port "$port" -no-boot-anim -no-audio -no-snapshot -no-metrics
fi

if [[ "$1" == lab ]] && ! adb get-state >/dev/null 2>&1; then
  mkdir -p "$data"
  echo "正在启动 $avd"
  nohup bash tools/local.sh phone </dev/null >"$data/avd.log" 2>&1 &
  phone_pid=$!
  for ((i=0; i<150; i++)); do
    if [[ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == 1 ]]; then break; fi
    if ! kill -0 "$phone_pid" 2>/dev/null; then echo "虚拟手机启动失败，查看 $data/avd.log" >&2; exit 1; fi
    sleep 1
  done
fi

if [[ "$(adb emu avd name | head -1 | tr -d '\r')" != "$avd" ]] ||
   [[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" != 1 ]]; then
  echo "请先在另一终端运行 npm run phone，等待 $avd 启动。" >&2
  exit 1
fi
case "$1" in
  lab)
    if ! lsof -nP -iTCP:10012 -sTCP:LISTEN -Fc 2>/dev/null | grep -qx clvgl_host; then
      node tools/glasses.mjs &
      display_pid=$!
      trap 'kill "$display_pid" 2>/dev/null || true' EXIT
      for ((i=0; i<60; i++)); do
        if ! kill -0 "$display_pid" 2>/dev/null; then echo '眼镜模拟器启动失败' >&2; exit 1; fi
        if lsof -nP -iTCP:10012 -sTCP:LISTEN -Fc 2>/dev/null | grep -qx clvgl_host; then break; fi
        sleep .25
      done
      if ! lsof -nP -iTCP:10012 -sTCP:LISTEN -Fc 2>/dev/null | grep -qx clvgl_host; then
        echo '未检测到本机眼镜模拟器。' >&2
        exit 1
      fi
    fi
    if ! adb shell dumpsys activity activities | grep 'topResumedActivity' | grep -q 'com.rayneo.venus.pub/'; then
      adb shell am start -n com.rayneo.venus.pub/com.rayneo.venus.MainActivity
    fi
    if node_modules/.bin/rapp devices 2>/dev/null | grep -q '"serial": "emulator-5562"'; then
      echo '金铲铲助手 服务正在运行。可用 npm run smoke 检查连接。'
      if [[ -n "${display_pid:-}" ]]; then wait "$display_pid"; fi
    else
      bash tools/local.sh dev
    fi
    ;;
  dev)
    # The 1.0.0 CLI's built-in launcher waits for a certificate field absent in 1.0.1+8.
    exec node_modules/.bin/rapp dev --usb --serial "$ANDROID_SERIAL" --port 17893 \
      --no-simulator --simulator-port 10012 --no-open --no-qr
    ;;
  pair) exec node tools/pair.mjs ;;
  display) exec node tools/pair.mjs display ;;
  invite) exec swift tools/invite.swift ;;
  *) exit 2 ;;
esac
