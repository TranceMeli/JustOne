import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

// Set ALLURE=1 to write Allure results next to the other suites (see scripts/run-all-tests.ps1).
const ALLURE_RESULTS = fileURLToPath(new URL('../allure-results', import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    // The devtools overlay is only useful in the browser, not in unit tests.
    !process.env.VITEST && vueDevTools(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.js'],
    include: ['tests/**/*.test.js'],
    reporters: process.env.ALLURE ? ['default', ['allure-vitest/reporter', { resultsDir: ALLURE_RESULTS }]] : ['default'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{js,vue}'],
      exclude: ['src/main.js'],
      reporter: ['text-summary', 'text', 'html', 'json-summary'],
    },
  },
})
