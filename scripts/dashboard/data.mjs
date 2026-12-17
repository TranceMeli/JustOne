// Reads every input of the test dashboard and computes the figures the pages share.
// Inputs: allure-results/ (this run), allure-history.jsonl (earlier runs), coverage-backend/ (Cobertura XML),
//         vue-frontend/coverage/coverage-summary.json, npm audit and dotnet list package --vulnerable.
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

export const root = resolve(import.meta.dirname, '..', '..')
const frontendDir = join(root, 'vue-frontend')
const resultsDir = join(root, 'allure-results')
const historyFile = join(root, 'allure-history.jsonl')

export const SUITES = [
  { key: 'xUnit.net', name: 'Backend (xUnit)', short: 'Backend' },
  { key: 'vitest', name: 'Frontend (Vitest)', short: 'Frontend' },
  { key: 'playwright', name: 'Browser (Playwright)', short: 'Browser' },
]
export const LAYERS = [
  { key: 'e2e', name: 'End-to-end' },
  { key: 'integration', name: 'API integration' },
  { key: 'unit', name: 'Unit and component' },
]

export const label = (t, name) => t.labels?.find((l) => l.name === name)?.value
export const duration = (t) => Math.max(0, (t.stop ?? t.start ?? 0) - (t.start ?? 0))
export const isOk = (t) => t.status === 'passed'
export const isFailed = (t) => t.status === 'failed' || t.status === 'broken'
export const suiteOf = (t) => SUITES.find((s) => s.key === label(t, 'framework'))
// Backend tests run against the real API, except the small "Unit tests" feature; frontend tests are unit and component tests.
export const layerOf = (t) => {
  const fw = label(t, 'framework')
  if (fw === 'playwright') return 'e2e'
  if (fw === 'xUnit.net' && label(t, 'feature') !== 'Unit tests') return 'integration'
  return 'unit'
}
export const groupOf = (t) => label(t, 'feature') ?? ''

// Time from the first to the last test of a group (tests partly run in parallel).
const span = (list) => (list.length ? Math.max(...list.map((t) => t.stop ?? 0)) - Math.min(...list.map((t) => t.start ?? 0)) : 0)

// ---------- This run ----------
export const results = existsSync(resultsDir)
  ? readdirSync(resultsDir).filter((f) => f.endsWith('-result.json')).map((f) => JSON.parse(readFileSync(join(resultsDir, f), 'utf8')))
  : []
if (results.length === 0) {
  console.error('No results in allure-results/. Run scripts/run-all-tests.ps1 first.')
  process.exit(1)
}
export const total = results.length
export const failures = results.filter(isFailed)
export const rate = (results.filter(isOk).length / total) * 100

export const perSuite = SUITES.map((s) => {
  const list = results.filter((t) => label(t, 'framework') === s.key)
  return { ...s, count: list.length, ok: list.filter(isOk).length, seconds: span(list) / 1000 }
})
export const totalSeconds = perSuite.reduce((sum, s) => sum + s.seconds, 0)
export const perLayer = LAYERS.map((l) => {
  const list = results.filter((t) => layerOf(t) === l.key)
  return { ...l, count: list.length, ok: list.filter(isOk).length }
})
export const slowest = [...results].sort((a, b) => duration(b) - duration(a)).slice(0, 8)
  .map((t) => ({ name: t.name, group: groupOf(t), suite: suiteOf(t)?.name ?? '', seconds: duration(t) / 1000 }))
export const accessibility = results.filter((t) => label(t, 'feature') === 'Accessibility')
export const flaky = results.filter((t) => t.flaky || (t.retries ?? 0) > 0)

// ---------- Earlier runs ----------
function runOf(testResults, time) {
  const list = Object.values(testResults)
  const sec = (s) => span(list.filter((t) => label(t, 'framework') === s.key)) / 1000
  return {
    time,
    ids: new Set(Object.keys(testResults)),
    total: list.length,
    ok: list.filter(isOk).length,
    failed: list.filter(isFailed).length,
    other: list.filter((t) => !isOk(t) && !isFailed(t)).length,
    perSuite: SUITES.map((s) => ({ ...s, seconds: sec(s) })),
    seconds: SUITES.reduce((sum, s) => sum + sec(s), 0),
  }
}
const history = existsSync(historyFile)
  ? readFileSync(historyFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
  : []
export const allRuns = history.map((h) => runOf(h.testResults ?? {}, h.timestamp))
export const trend = allRuns.slice(-15)

// ---------- Coverage ----------
const pct = (m) => (typeof m?.pct === 'number' ? m.pct : null)
export let frontendCoverage = null
const summaryFile = join(frontendDir, 'coverage', 'coverage-summary.json')
if (existsSync(summaryFile)) {
  const raw = JSON.parse(readFileSync(summaryFile, 'utf8'))
  const prefix = (frontendDir + '/').replace(/\\/g, '/')
  frontendCoverage = {
    total: raw.total,
    files: Object.entries(raw).filter(([p]) => p !== 'total').map(([p, m]) => ({
      file: p.replace(/\\/g, '/').replace(prefix, ''), side: 'Frontend',
      statements: pct(m.statements), branches: pct(m.branches), functions: pct(m.functions), lines: pct(m.lines),
      open: m.statements.total - m.statements.covered, count: m.statements.total, m,
    })),
  }
}

// Cobertura (Coverlet) XML: one <class> per C# class, several classes can share a file.
export let backendCoverage = null
function findCobertura(dir) {
  if (!existsSync(dir)) return null
  const found = []
  const walk = (d) => readdirSync(d).forEach((n) => {
    const p = join(d, n)
    if (statSync(p).isDirectory()) walk(p)
    else if (n === 'coverage.cobertura.xml') found.push(p)
  })
  walk(dir)
  return found.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0] ?? null
}
const coberturaFile = findCobertura(join(root, 'coverage-backend'))
if (coberturaFile) {
  const xml = readFileSync(coberturaFile, 'utf8')
  const files = new Map()
  for (const m of xml.matchAll(/<class [^>]*?filename="([^"]+)"[^>]*>([\s\S]*?)<\/class>/g)) {
    const file = m[1].replace(/\\/g, '/').replace(/^.*?\/asp-backend\//, 'asp-backend/')
    const f = files.get(file) ?? { lines: 0, covered: 0, branches: 0, branchesCovered: 0 }
    for (const l of m[2].matchAll(/<line number="\d+" hits="(\d+)"([^>]*)>/g)) {
      f.lines++
      if (Number(l[1]) > 0) f.covered++
      const b = l[2].match(/condition-coverage="[^"(]*\((\d+)\/(\d+)\)"/)
      if (b) { f.branchesCovered += Number(b[1]); f.branches += Number(b[2]) }
    }
    files.set(file, f)
  }
  const rate = (a, b) => (b ? (a / b) * 100 : null)
  const list = [...files.entries()].map(([file, f]) => ({
    file, side: 'Backend', statements: null, functions: null,
    branches: rate(f.branchesCovered, f.branches), lines: rate(f.covered, f.lines),
    open: f.lines - f.covered, count: f.lines, raw: f,
  }))
  const sum = (k) => list.reduce((s, f) => s + f.raw[k], 0)
  backendCoverage = {
    lines: { pct: rate(sum('covered'), sum('lines')), covered: sum('covered'), total: sum('lines') },
    branches: { pct: rate(sum('branchesCovered'), sum('branches')), covered: sum('branchesCovered'), total: sum('branches') },
    files: list,
  }
}

// ---------- Security scans ----------
function run(command, args, cwd) {
  // One command string instead of an argument list: npm and dotnet need the shell on Windows.
  const r = spawnSync([command, ...args].join(' '), { cwd, encoding: 'utf8', shell: true })
  return r.status === 0 || r.stdout ? r.stdout : null
}
function npmScan() {
  try {
    const m = JSON.parse(run('npm', ['audit', '--json'], frontendDir)).metadata.vulnerabilities
    return { total: m.total, severe: m.critical + m.high }
  } catch { return null }
}
function nugetScan() {
  let total = 0, severe = 0
  for (const project of ['asp-backend/JustOne.csproj', 'tests/JustOne.Tests/JustOne.Tests.csproj']) {
    try {
      const out = JSON.parse(run('dotnet', ['list', project, 'package', '--vulnerable', '--include-transitive', '--format', 'json'], root))
      for (const p of out.projects ?? [])
        for (const f of p.frameworks ?? [])
          for (const pk of [...(f.topLevelPackages ?? []), ...(f.transitivePackages ?? [])])
            for (const v of pk.vulnerabilities ?? []) { total++; if (/high|critical/i.test(v.severity)) severe++ }
    } catch { return null }
  }
  return { total, severe }
}
export const npm = npmScan()
export const nuget = nugetScan()

// ---------- Metadata ----------
const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' }).stdout.trim()
export const branch = process.env.GITHUB_HEAD_REF || process.env.GITHUB_REF_NAME || git('rev-parse', '--abbrev-ref', 'HEAD')
export const commit = git('rev-parse', '--short', 'HEAD')
export const runUrl = process.env.GITHUB_RUN_ID
  ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
  : null
export const generated = new Date()
