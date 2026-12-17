// Builds the project's own test dashboard from the Allure results: four standalone HTML pages without external files.
//   node scripts/test-dashboard.mjs        (run by scripts/run-all-tests.ps1 after the Allure report)
// Output in allure-report/: justone-dashboard.html, justone-tests.html, justone-coverage.html, justone-runs.html
//   scripts/dashboard/data.mjs      reads the inputs and computes the figures
//   scripts/dashboard/layout.mjs    header, navigation, styles
//   scripts/dashboard/pages/*.mjs   one file per page
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { root } from './dashboard/data.mjs'
import { PAGES } from './dashboard/layout.mjs'
import { coveragePage } from './dashboard/pages/coverage.mjs'
import { dashboardPage } from './dashboard/pages/dashboard.mjs'
import { runsPage } from './dashboard/pages/runs.mjs'
import { testsPage } from './dashboard/pages/tests.mjs'

const outDir = join(root, 'allure-report')
mkdirSync(outDir, { recursive: true })

const builders = { dashboard: dashboardPage, tests: testsPage, coverage: coveragePage, runs: runsPage }
for (const p of PAGES) {
  writeFileSync(join(outDir, p.file), builders[p.key]())
  console.log(`Dashboard: ${join(outDir, p.file)}`)
}
