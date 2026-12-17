// Allure 3 configuration. Run through scripts/run-all-tests.ps1, or by hand from the repository root:
//   node vue-frontend/node_modules/allure/cli.js generate --clean
//   node vue-frontend/node_modules/allure/cli.js open
export default {
  name: 'JustOne – test report',
  output: './allure-report',
  resultsDir: './allure-results',
  // The history file is what turns single runs into trends. It stays on the machine that ran the
  // tests (or in the GitHub Pages branch, see .github/workflows/allure.yml) and is never committed.
  historyPath: './allure-history.jsonl',
  historyLimit: 30,
  appendHistory: true,
  plugins: {
    awesome: {
      options: {
        reportLanguage: 'en',
        // Layer (Backend / Frontend / End-to-end) first, then what the test is about.
        groupBy: ['parentSuite', 'feature'],
        reportName: 'JustOne – test report'
      }
    }
  }
}
