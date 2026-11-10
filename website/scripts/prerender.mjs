import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createServer } from 'vite'

const root = resolve(import.meta.dirname, '..')
const server = await createServer({ configFile: resolve(root, 'vite.config.ts'), optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true }, appType: 'custom' })
try {
  const { render } = await server.ssrLoadModule('/src/entry-server.tsx')
  for (const path of ['/', '/download/', '/changelog/']) {
    const file = resolve(root, 'dist', path.slice(1), 'index.html')
    const template = await readFile(file, 'utf8')
    // React's streaming output can contain padding NULs on this Windows runtime.
    const body = (await render(path)).replace(/\0/g, '')
    if (!body.includes('WordMaster') || !body.includes('<main')) throw new Error(`Incomplete HTML for ${path}`)
    await writeFile(file, template.replace('<div id="root"></div>', `<div id="root">${body}</div>`))
    console.log(`Prerendered ${path}: ${body.length} characters`)
  }
} finally {
  await server.close()
}
