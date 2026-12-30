// A local Mac helper specifically for this app. Never passes a passphrase as
// an argument, an environment variable, a file, or text on the terminal.
import Foundation
import Security

let package = "com.ettiancoder.rayneo.jccassistant"
let service = "RayNeo Park · 金铲铲助手"
let fm = FileManager.default
let base = URL(fileURLWithPath: fm.currentDirectoryPath).standardizedFileURL
let keyPath = fm.homeDirectoryForCurrentUser
    .appendingPathComponent(".rapp/signing/applications/\(package)/release.pem")
let login = fm.homeDirectoryForCurrentUser.appendingPathComponent("Library/Keychains/login.keychain-db")
let profile = base.appendingPathComponent(".rapp/signing-release.json")
let publicKey = base.appendingPathComponent("developer-public.spki.der")
let cli = base.appendingPathComponent("node_modules/@rayneo/rapp-pack/packer/cli.mjs")
func stop(_ message: String) -> Never {
    FileHandle.standardError.write(Data(("Park 签名未完成 · " + message + "\n").utf8))
    exit(1)
}
func requireStatus(_ status: OSStatus) {
    if status != errSecSuccess { stop("登录钥匙串返回 \(status)") }
}
func json(_ url: URL) throws -> [String:Any] {
    guard let object = try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String:Any] else {
        stop("JSON 配置有误")
    }
    return object
}

func invoke(_ command: [String], _ password: Data, _ node: URL) throws {
    let task = Process()
    task.executableURL = node
    task.arguments = [cli.path] + command + ["--passphrase-fd", "0"]
    task.environment = ["HOME":fm.homeDirectoryForCurrentUser.path,
                        "PATH":node.deletingLastPathComponent().path + ":/usr/bin:/bin",
                        "LANG":"en_US.UTF-8", "TMPDIR":fm.temporaryDirectory.path]
    let input = Pipe()
    task.standardInput = input
    try task.run()
    try input.fileHandleForWriting.write(contentsOf: password)
    try input.fileHandleForWriting.close()
    task.waitUntilExit()
    if task.terminationStatus != 0 { stop("请检查本地 SDK 返回的错误。已保存的密钥和口令必须继续复用。") }
}

func run() throws {
    umask(0o077)
    guard CommandLine.arguments.count == 2, let mode = CommandLine.arguments.last,
          ["init", "build"].contains(mode) else {stop("请指定 init 或 build")}
    let creating = mode == "init"
    guard base.lastPathComponent == "jcc-assistant",
          try json(base.appendingPathComponent("manifest.json"))["package"] as? String == package,
          fm.fileExists(atPath:cli.path),
          cli.resolvingSymlinksInPath().path == cli.path else {stop("请在已安装锁定依赖的金铲铲助手工程执行")}
    guard let node = ["/opt/homebrew/bin/node", "/usr/local/bin/node"].first(where:{fm.isExecutableFile(atPath:$0)}) else {
        stop("未找到系统安装的 Node.js")
    }
    let binary = URL(fileURLWithPath:node).resolvingSymlinksInPath()
    if creating {
        guard ![keyPath,profile,publicKey].contains(where:{fm.fileExists(atPath:$0.path)}) else {
            stop("已有签名材料，拒绝重复生成。请保留原签名。")
        }
    } else {
        guard [keyPath,profile,publicKey].allSatisfy({fm.fileExists(atPath:$0.path)}),
              try json(profile)["keyPath"] as? String == keyPath.path else {stop("请先恢复原始签名材料")}
    }
    var keychain: SecKeychain?
    requireStatus(SecKeychainOpen(login.path, &keychain))
    guard let keychain else {stop("未找到登录钥匙串")}
    let match: [String:Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrAccount as String: package,
        kSecAttrService as String: service,
    ]
    var lookup = match
    lookup[kSecMatchSearchList as String] = [keychain]
    lookup[kSecReturnData as String] = true
    var result: CFTypeRef?
    if creating {
        var bytes = Data(count:32)
        defer {bytes.resetBytes(in:0..<bytes.count)}
        requireStatus(bytes.withUnsafeMutableBytes { ptr in
            SecRandomCopyBytes(kSecRandomDefault,ptr.count,ptr.baseAddress!)
        })
        var secret = bytes.base64EncodedData()
        defer {secret.resetBytes(in:0..<secret.count)}
        var add = match
        add[kSecAttrLabel as String] = service
        add[kSecAttrComment as String] = "RayNeo Park RPK release signing · " + package
        add[kSecValueData as String] = secret
        add[kSecUseKeychain as String] = keychain
        // SecItemAdd is exclusive. Never overwrite an existing entry.
        requireStatus(SecItemAdd(add as CFDictionary,nil))
        requireStatus(SecItemCopyMatching(lookup as CFDictionary,&result))
        guard let stored = result as? Data, stored == secret else {stop("无法确认口令已存入钥匙串")}
        print("已确认新口令存入本地登录钥匙串")
        try invoke(["signing","init","--type","app-release"],secret,binary)
    } else {
        requireStatus(SecItemCopyMatching(lookup as CFDictionary,&result))
        guard var stored = result as? Data, !stored.isEmpty else {stop("缺少原签名口令")}
        result = nil
        defer {stored.resetBytes(in:0..<stored.count)}
        try invoke(["build","--mode","release"],stored,binary)
    }
}
do {try run()} catch {stop("签名文件或 SDK 子进程操作失败。请保留已保存的原始密钥。")}
