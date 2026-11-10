import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const pages = ['index.html', 'download/index.html', 'changelog/index.html', 'license/index.html']
const broken = []
for (const page of pages) {
  const html = readFileSync(resolve('dist', page), 'utf8')
  if (html.includes('\0')) broken.push(`${page}: NUL byte in HTML`)
  for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const url = match[1]
    if (!url.startsWith('/') || url.startsWith('//')) continue
    const pathname = url.split(/[?#]/)[0]
    const target = resolve('dist', pathname.slice(1), pathname.endsWith('/') ? 'index.html' : '')
    if (!existsSync(target)) broken.push(`${page}: ${url}`)
  }
  if (page !== 'license/index.html' && !html.includes('<div id="root"><')) broken.push(`${page}: empty root`)
}
console.log(broken.length ? `Broken local links:\n${broken.join('\n')}` : `Checked ${pages.length} pages: no broken local links; application routes are prerendered.`)
if (broken.length) process.exitCode = 1
