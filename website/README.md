# WordMaster 官网

这是 WordMaster 的独立静态官网。网站源代码位于本目录，桌面软件仍位于上一级项目。官网发布在 GitHub Pages。

## 本地运行

需要 Node.js 20 或更新版本。仓库不包含 Windows 安装包；已核对的百度网盘 ZIP 元数据保存在 `src/release.generated.json`，Ubuntu .deb 位于 GitHub Releases。

```powershell
cd website
npm install
npm run dev
```

打开终端输出的本地地址。如果本机存在安装包，开发服务器可以直接读取上一级 `release` 目录中的文件。

## 构建与部署

```powershell
$env:SITE_URL = 'https://你的正式域名'
npm run build
```

将 `dist/` 作为静态站点目录部署。构建会预渲染首页、下载页和更新日志页，并生成使用协议、`robots.txt` 和 `sitemap.xml`。默认沿用已核实的网盘元数据，不会把本地安装包加入网站。只有明确设置 `WORDMASTER_INSTALLER` 时才复制本地安装包。部署前设置 `SITE_URL`，以生成正确的分享卡片与站点地图；未设置时默认使用本地预览地址。

本地构建完成后可运行 `npm run preview` 检查产物。`npm run check:links` 检查四个页面的站内资源。Windows 下也可运行 `node scripts/serve-static.mjs` 后再执行 `node scripts/audit-browser.mjs`，检查 390px 浅色和深色布局。

## 内容来源

- 版本号从 `../version_info.txt` 读取。
- 如提供新的 Windows 安装包，需设置 `WORDMASTER_INSTALLER` 重新生成体积与 SHA-256；网盘镜像必须分别核对，不得复用另一文件的校验值。
- 首页展示的是本项目运行时截取的真实界面。AI 对话演示和记忆曲线明确标为示意。
- `../license_agreement.txt` 是当前 Beta 使用协议。源码仓库公开，但尚未授予开源许可证。Ubuntu 测试包单独发布在 GitHub Releases。

如需公开部署，应先确认正式域名与软件发行授权。
