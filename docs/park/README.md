# RayNeo Park 中文上架资料

「金铲铲助手」是面向国服《金铲铲之战》的雷鸟 iO 阵容助手。首发面向中国大陆中文区，应用标识为 `com.ettiancoder.rayneo.jccassistant`。中文送审版本为 `0.4.0+6`，版本号 `0.4.0`，构建号 `6`。此前的 `v0.4.0` 标签保留了自用开发版 `0.4.0+5`。

## 内容与图标

| 用途 | 源文件 |
| --- | --- |
| 名称、简介、详情、版本说明、开发者故事 | [中文商店文案](zh/store.json) |
| 权限、联系和数据处理说明 | [隐私保护指引](zh/privacy.md) · [用户协议](zh/terms.md) |
| 审核与社区 | [审核体验步骤](zh/review.md) · [社区帖草稿](zh/community.md) |
| 入口图标与商店图标 | [白线源图](assets/entry.svg) · [60 × 60 入口图标](../../res/app_icon.png) · [256 × 256 商店图标](assets/store.png) |
| 英文备用文案 | [介绍](en/listing.md) · [隐私稿](en/privacy.md) |

三张图依次展示站位与出装、中期运营、转阵时的换人对比。点击图片可查看相应的眼镜画面。

<p>
  <a href="assets/raw/listening.png"><img src="assets/web/quick.png" alt="装备速览与正在听" width="32%"></a>
  <a href="assets/raw/plan.png"><img src="assets/web/plan.png" alt="中期搜牌思路" width="32%"></a>
  <a href="assets/raw/pivot.png"><img src="assets/web/pivot.png" alt="保留、换下和补入的棋子" width="32%"></a>
</p>

## 在签名机上构建

普通开发与测试只需要[常规构建步骤](../../README.md#构建与验证)。以下命令在项目根目录执行，使用 Node.js 24.11+、锁定的 `@rayneo/rapp-pack@1.0.0` 和 macOS Swift 编译器。正式签名沿用已配置的签名机与同一身份。

```sh
npm ci
npm test
npm run validate
npm run data:check
mkdir -p build/park/modules
swiftc -module-cache-path build/park/modules tools/park/sign.swift -o build/park/sign-jcc
build/park/sign-jcc build
npm run park:check
npm run park:export
node_modules/.bin/rapp verify dist/park/upload/JCC-Assistant.rpk --release --json
(cd dist/park && shasum -a 256 -c SHA256SUMS)
```

签名工具从本机登录钥匙串读取口令，经标准输入交给 SDK。加密私钥、口令、签名配置都需要妥善备份。换机时恢复原签名材料，先核对公钥，再构建。不要在升级时重新初始化签名，也不要把私钥、口令、签名配置或带有调试信息的日志上传到仓库或控制台。

`park:check` 验证正式签名和公钥是否匹配，对比开发包与正式包的内容，检查申请的权限、文案、图片尺寸和归档文件。仅调整介绍或社区稿时，可复用已通过验证的构建，执行校验和导出即可。应用逻辑、版本、资源或权限变化时需要重新构建并按[验收记录](../validation.md)复测。

## 本地导出与填报

打开 `dist/park/上架工作台.html` 核对和复制内容。每次导出后刷新本地工作台即可。已经填好的雷鸟控制台页面可保持打开。

| 目录 | 内容 |
| --- | --- |
| `dist/park/upload/` | 网页所需的六个独立文件。用 `icon_store.png` 和依次编号的三张 338 × 210 商城图，选择正式包 `JCC-Assistant.rpk`。若表单要求签名公钥，使用 `developer-public.spki.der` |
| `dist/park/copy/` | 可单独粘贴的简介、详情、版本更新说明（`update.txt`）、隐私正文、审核说明和联系信息 |
| `dist/park/export/zh/` | 中文导出目录，包含清单、故事、正式包、公钥、两种图标、三张 676 × 420 高清图和隐私文档。相同十项另存为 ZIP |
| `dist/park/community/` | 帖子和 1080 × 440 眼镜原图。建议先配 `listening.png`、`plan.png`、`pivot.png` |

网页使用「实用工具」分类及 100 字以内的 `webIntroduction`。SDK 清单与开发者卡片使用「效率工具」分类及 50 字以内的 `introduction`。在控制台核对版本、三张图片顺序和隐私正文，最终由发布者确认提交。社区帖另行发布。脚本仅生成本地文件，不会自动提交。

## 协议维护

公开文档使用同一仓库的 `park-docs` 分支，分别为[隐私保护指引](https://github.com/eternityTian/jcc-assistant/blob/park-docs/zh/privacy.md)与[用户协议](https://github.com/eternityTian/jcc-assistant/blob/park-docs/zh/terms.md)。联系邮箱为 [ettiancoder@gmail.com](mailto:ettiancoder@gmail.com)。

修改中文源文件后更新文档日期，运行 `npm run park:policies` 生成 `dist/park/policies/` 下的静态页面。同步该目录中的 `index.html`、`terms.html`、`.nojekyll` 和中文原文到协议分支，保留原文在分支内的 `zh/` 路径。更新后用未登录的浏览器核对公开链接，确保应用商店的隐私正文同步。
