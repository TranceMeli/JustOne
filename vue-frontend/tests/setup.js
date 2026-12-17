import { afterEach, beforeEach, expect, vi } from 'vitest'

// Allure report structure (only when ALLURE=1): layer, feature and severity of every test.
const FEATURES = [
  [/stores[\\/]auth|Register|api[\\/]axios/, 'Authentication', 'critical'],
  [/usePostCalendar|PostCalendar/, 'Calendar', 'normal'],
  [/useTheme/, 'Theme', 'minor'],
  [/TodayCard|ModalAndLogin/, 'Posts and login', 'critical'],
  [/Community/, 'Comments and guestbook', 'normal'],
  [/Safety/, 'Safety and privacy', 'critical'],
  [/Shell/, 'App shell', 'normal']
]
if (process.env.ALLURE) {
  const allure = await import('allure-js-commons')
  beforeEach(async () => {
    const file = expect.getState().testPath ?? ''
    const [, feature, severity] = FEATURES.find(([pattern]) => pattern.test(file)) ?? [null, 'Other', 'normal']
    await allure.parentSuite('Frontend')
    await allure.feature(feature)
    await allure.severity(severity)
  })
}

// jsdom has no matchMedia - useTheme.js reads it when the module loads.
if (!window.matchMedia) {
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {}
  })
}

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})
