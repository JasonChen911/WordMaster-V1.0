import { Link } from 'react-router-dom'
import { ArrowRight, Check, Download, ExternalLink, HardDrive, Monitor, ShieldCheck } from 'lucide-react'
import Reveal from '../components/Reveal'
import release from '../release.generated.json'

const linux = {
  file: 'WordMaster_0.1.0_ubuntu24.04_amd64.deb',
  bytes: 21965478,
  sha256: '2742cb0ec010ea8d753bf5a28bb86945e4e3c48bca78524ddc73f4eca8508332',
  url: 'https://github.com/JasonChen911/WordMaster-V1.0/releases/download/v0.1.0-linux.1/WordMaster_0.1.0_ubuntu24.04_amd64.deb',
}

const windowsUrl = release.externalUrl || (release.chunked ? '/download-file.html' : '/downloads/WordMaster_Setup.exe')
const lanzouUrl = 'https://wwama.lanzoum.com/iq1JR4ew495e'
const size = (bytes: number) => `${(bytes / 1048576).toFixed(1)} MiB`

export default function DownloadPage() {
  return <>
    <section className="subpage-hero container"><Reveal><span className="eyebrow">Download WordMaster</span><h1>下载 WordMaster</h1><p>选择 Windows 或 Ubuntu 24.04 版本。下载后可按下方校验值核对文件。</p></Reveal></section>

    <section className="download-section container"><Reveal className="download-card"><div className="download-card-main"><div className="download-icon"><img src="/images/wordmaster-logo.webp" alt="" width="64" height="64" loading="lazy" /></div><div><div className="release-badge"><span /> 当前版本 · Beta</div><h2>WordMaster <span>v{release.version}</span></h2><p>Windows 64 位 · Ubuntu 24.04 x64</p></div></div><div className="download-card-action">{release.available ? <div className="download-options"><a href={windowsUrl} target={release.externalUrl ? '_blank' : undefined} rel={release.externalUrl ? 'noopener noreferrer' : undefined} className="button button-primary"><Download size={18} /> Windows 下载 <ArrowRight size={17} /></a><a href={linux.url} target="_blank" rel="noopener noreferrer" className="button button-secondary"><Download size={18} /> Ubuntu 下载 <ArrowRight size={17} /></a></div> : <a href="https://github.com/JasonChen911/WordMaster-V1.0" target="_blank" rel="noopener noreferrer" className="button button-primary">查看 GitHub 源码 <ArrowRight size={17} /></a>}<small>Windows 百度网盘提取码已包含在链接中；Ubuntu 安装包位于 GitHub Releases。</small></div></Reveal></section>

    <section className="download-details container"><Reveal className="detail-panel"><Monitor size={25} /><h3>系统要求</h3><ul><li>Windows 64 位；需要 Microsoft Edge WebView2</li><li>Ubuntu 24.04 x64 桌面系统</li><li>AI 功能需要网络与用户自己的 API Key</li></ul><p>Windows 版在 Windows 11 验证；Linux 版通过 Ubuntu 24.04 自动安装与启动检查。</p></Reveal><Reveal className="detail-panel" delay={0.05}><HardDrive size={25} /><h3>安装方式</h3><ol><li>Windows：下载百度网盘 ZIP、解压，运行其中的 WordMaster_Setup.exe。</li><li>Ubuntu：下载 .deb 后执行 <code>sudo apt install ./WordMaster_0.1.0_ubuntu24.04_amd64.deb</code>。</li><li>首次使用 AI 功能时，在设置中填写自己的 API Key。</li></ol><p>学习数据保存在当前用户的本机数据目录。</p></Reveal></section>

    <section className="integrity-section container"><Reveal><span className="eyebrow">Verify your download</span><h2>下载文件与校验值</h2><p>SHA-256 只对应表中指定的文件。蓝奏云文件尚未核对，不能套用百度网盘 ZIP 的校验值。</p><div className="download-table-scroll"><table className="download-table"><caption className="sr-only">WordMaster 各平台下载文件、版本、大小和 SHA-256</caption><thead><tr><th scope="col">文件与来源</th><th scope="col">版本</th><th scope="col">大小</th><th scope="col">SHA-256</th></tr></thead><tbody>
      {release.available && <tr><th scope="row"><a href={windowsUrl} target={release.externalUrl ? '_blank' : undefined} rel={release.externalUrl ? 'noopener noreferrer' : undefined}>Windows · 百度网盘<br /><small>{release.installerFile}</small></a></th><td>v{release.version}</td><td>{size(release.installerBytes)}</td><td><code>{release.sha256}</code></td></tr>}
      <tr><th scope="row"><a href={linux.url} target="_blank" rel="noopener noreferrer">Ubuntu · GitHub Release<br /><small>{linux.file}</small></a></th><td>v0.1.0 Beta</td><td>{size(linux.bytes)}</td><td><code>{linux.sha256}</code></td></tr>
      <tr><th scope="row"><a href={lanzouUrl} target="_blank" rel="noopener noreferrer">Windows · 蓝奏云<br /><small>提取密码 eqw5</small></a></th><td>待核实</td><td>待核实</td><td>待核实：以实际下载文件为准</td></tr>
    </tbody></table></div><div className="verify-commands"><div><h3>Windows PowerShell</h3><code>Get-FileHash .\{release.installerFile} -Algorithm SHA256</code><code>certutil -hashfile {release.installerFile} SHA256</code></div><div><h3>Ubuntu 终端</h3><code>sha256sum {linux.file}</code></div></div><p>请将命令输出与表中对应文件的 SHA-256 比较；蓝奏云镜像完成独立校验前不提供可信校验值。</p></Reveal></section>

    <section className="privacy-section container" aria-labelledby="privacy-title"><Reveal className="privacy-panel"><div><ShieldCheck size={25} /><h2 id="privacy-title">隐私与数据</h2></div><p>词汇进度、复习记录与历史对话保存在本机，不会自动同步到 WordMaster 服务器。Windows 的用户 API Key 存于系统凭据管理器；Ubuntu 版通过系统密钥环（keyring，通常是 GNOME Keyring）保存，密钥服务不可用时会提示保存失败。</p><p>只有主动使用 AI 导师、AI 阅读等功能时，相关问题和必要上下文才会发送至所配置的 AI 接口。<a href="/license/">查看完整使用协议 <ExternalLink size={14} /></a></p></Reveal></section>

    <section className="download-bottom container"><Reveal><div className="bottom-link-card"><div><span className="eyebrow">Release notes</span><h3>查看更新日志</h3><p>了解目前已实现的学习、AI 与稳定性更新。</p></div><Link to="/changelog/" aria-label="查看更新日志"><ArrowRight size={22} /></Link></div></Reveal><Reveal delay={0.06}><div className="bottom-link-card subdued"><div><span className="eyebrow">GitHub source</span><h3>查看公开源码</h3><p>源码仓库不包含 Windows 安装包；Linux 测试包发布在 Releases。</p></div><a href="https://github.com/JasonChen911/WordMaster-V1.0" target="_blank" rel="noopener noreferrer" aria-label="查看 GitHub 源码"><ArrowRight size={22} /></a></div></Reveal></section>
    <section className="license-footnote container"><Check size={15} /><p>当前版本仍受内部 Beta 使用协议约束。<a href="/license/">查看使用协议 <ExternalLink size={12} /></a></p></section>
  </>
}
