import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'

const root = resolve(process.env.SITE_DIST || resolve(import.meta.dirname, '../dist'))
const port = Number(process.env.SITE_PORT || 4173)
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json' }
const server = createServer(async (request, response) => {
  const pathname = new URL(request.url || '/', 'http://localhost').pathname
  const file = resolve(root, `.${pathname}`, pathname.endsWith('/') ? 'index.html' : '')
  if (!file.startsWith(root + sep)) { response.writeHead(403).end(); return }
  try {
    const metadata = await stat(file)
    if (!metadata.isFile()) throw new Error('Not a file')
    const bytes = await readFile(file)
    response.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'content-length': bytes.length })
    response.end(bytes)
  } catch { response.writeHead(404).end('Not found') }
})
server.listen(port, '127.0.0.1', () => console.log(`Static preview http://127.0.0.1:${port}/`))
