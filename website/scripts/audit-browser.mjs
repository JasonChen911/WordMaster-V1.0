import { spawn } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtemp } from 'node:fs/promises'

const root = resolve(import.meta.dirname, '..')
const out = resolve(root, '.tmp-audit')
await mkdir(out, { recursive: true })
const profile = await mkdtemp(resolve(tmpdir(), 'wm-audit-'))
const chrome = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run', '--no-default-browser-check',
  '--remote-debugging-port=0', '--remote-allow-origins=*', `--user-data-dir=${profile}`, 'about:blank',
], { stdio: ['ignore', 'ignore', 'inherit'] })

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
let port
for (let attempt = 0; attempt < 60; attempt++) {
  try { port = Number((await readFile(resolve(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]); break } catch { await wait(100) }
}
if (!port) throw new Error('Chrome remote debugging did not start')

try {
  const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
  const socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
  let id = 0
  const pending = new Map()
  const consoleErrors = []
  socket.onclose = event => { for (const entry of pending.values()) entry.reject(new Error(`Chrome socket closed: ${event.code}`)); pending.clear() }
  socket.onmessage = event => {
    const message = JSON.parse(event.data)
    if (message.id && pending.has(message.id)) {
      const entry = pending.get(message.id)
      pending.delete(message.id)
      message.error ? entry.reject(new Error(message.error.message)) : entry.resolve(message.result)
    }
    if (message.method === 'Runtime.exceptionThrown') consoleErrors.push(message.params.exceptionDetails.text)
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') consoleErrors.push(message.params.args.map(arg => arg.value || arg.description).join(' '))
  }
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const callId = ++id
    pending.set(callId, { resolve, reject })
    socket.send(JSON.stringify({ id: callId, method, params }))
  })
  const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
  const results = []
  for (const path of ['/', '/download/', '/license/']) {
    await send('Page.navigate', { url: `http://127.0.0.1:4173${path}` })
    await wait(1400)
    const metrics = await evaluate(`({path:location.pathname,width:innerWidth,scrollWidth:document.documentElement.scrollWidth,theme:document.documentElement.dataset.theme,rootLength:document.getElementById('root')?.textContent.length||0,background:getComputedStyle(document.body).backgroundColor})`)
    results.push(metrics)
    if (path === '/') {
      const screenshot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
      await writeFile(resolve(out, 'home-mobile-light.png'), Buffer.from(screenshot.data, 'base64'))
      await evaluate(`localStorage.setItem('wordmaster-site-theme','dark')`)
      await send('Page.reload', { ignoreCache: true })
      await wait(1400)
      results.push(await evaluate(`({path:location.pathname,width:innerWidth,scrollWidth:document.documentElement.scrollWidth,theme:document.documentElement.dataset.theme,background:getComputedStyle(document.body).backgroundColor})`))
      const dark = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
      await writeFile(resolve(out, 'home-mobile-dark.png'), Buffer.from(dark.data, 'base64'))
    }
  }
  socket.close()
  console.log(JSON.stringify({ results, consoleErrors }, null, 2))
} finally {
  chrome.kill()
}
