import AppKit
import Foundation

// Wait for a new invitation, leaving any intervening unrelated copy untouched.
let board = NSPasteboard.general
let before = board.changeCount
let saved = (board.pasteboardItems ?? []).map { item in
    let copy = NSPasteboardItem()
    for type in item.types {
        guard let data = item.data(forType: type), copy.setData(data, forType: type) else {
            print("当前剪贴板不能完整暂存，已停止。")
            exit(1)
        }
    }
    return copy
}
guard board.changeCount == before else { exit(1) }
print("请在眼镜模拟器窗口按 Q 打开邀请页，然后按 P 复制。")
fflush(stdout)
let deadline = Date().addingTimeInterval(120)
while board.changeCount == before && Date() < deadline {
    Thread.sleep(forTimeInterval: 0.15)
}
guard board.changeCount != before else { print("等待设备邀请超时"); exit(1) }
Thread.sleep(forTimeInterval: 0.25)
let target = board.changeCount
guard board.string(forType: .string)?.hasPrefix("rncc-tcp://10.0.2.2:10012/") == true else {
    print("未检测到本机设备邀请，保留新剪贴板内容。")
    exit(1)
}
let task = Process()
task.executableURL = URL(fileURLWithPath: "/usr/bin/env")
task.arguments = ["node", "tools/pair.mjs", "display"]
var status: Int32 = 1
do {
    try task.run()
    task.waitUntilExit()
    status = task.terminationStatus
} catch {
    print("无法启动配对脚本")
}
if board.changeCount == target {
    board.clearContents()
    if saved.isEmpty || board.writeObjects(saved) {
        print("已恢复复制前的剪贴板。")
    } else {
        print("剪贴板未能恢复。")
        status = 1
    }
}
exit(status)
