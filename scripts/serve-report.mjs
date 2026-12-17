// Serves allure-report/ on http://localhost:5310 (the Allure pages load their data with fetch, so file:// does not work).
//   node scripts/serve-report.mjs            stop with Ctrl+C
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize, resolve } from 'node:path'

const dir = resolve(import.meta.dirname, '..', 'allure-report')
const port = Number(process.env.PORT ?? 5310)
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain' }

createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0])
  const file = normalize(join(dir, url === '/' ? 'justone-dashboard.html' : url))
  if (!file.startsWith(dir) || !existsSync(file) || statSync(file).isDirectory()) {
    res.writeHead(404).end('Not found')
    return
  }
  res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file))
}).listen(port, () => console.log(`Test dashboard: http://localhost:${port}  (stop with Ctrl+C)`))
