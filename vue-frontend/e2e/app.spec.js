import { fileURLToPath } from 'node:url'
import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import * as allure from 'allure-js-commons'

// Allure report structure: every scenario is grouped by what it is about (no-ops without ALLURE=1).
const FEATURES = [
  [/accessibility/, 'Accessibility', 'normal'],
  [/reporting|muting|comments switch/, 'Safety and privacy', 'critical'],
  [/photo|deleted/, 'Posts', 'critical'],
  [/password|demo account|register/, 'Authentication', 'blocker']
]
test.beforeEach(async () => {
  const title = test.info().title
  await allure.parentSuite('End-to-end')
  const [, feature, severity] = FEATURES.find(([pattern]) => pattern.test(title)) ?? [null, 'Other', 'normal']
  await allure.feature(feature)
  await allure.severity(severity)
})

// Step screenshots for the docs: only when E2E_SCREENSHOTS=1 is set, otherwise a no-op.
// They are written to docs/tests/e2e/ and overwrite the previous ones.
const SCREENSHOT_DIR = new URL('../../docs/tests/e2e/', import.meta.url)
// The Vue DevTools overlay is always hidden; toasts only stay when `toasts: true`.
async function snap(page, name, { toasts = false, clipTo, maxHeight = 560, ...options } = {}) {
  if (!process.env.E2E_SCREENSHOTS) return
  const path = fileURLToPath(new URL(`${name}.png`, SCREENSHOT_DIR))
  const style = `#__vue-devtools-container__ { display: none !important; }${toasts ? '' : ' .toast-host { display: none !important; }'}`
  let clip
  if (clipTo) {
    // Crop the full page to one card (from its top, at most maxHeight tall).
    await page.evaluate(() => window.scrollTo(0, 0))
    const box = await clipTo.boundingBox()
    clip = { x: box.x - 16, y: box.y - 16, width: box.width + 32, height: Math.min(box.height, maxHeight) + 32 }
  }
  await page.screenshot({ path, animations: 'disabled', style, fullPage: !!clip, clip, ...options })
}

// A fresh account per run, so "today" is always still free to post.
function newUser() {
  const id = `${Date.now()}${Math.floor(Math.random() * 1000)}`
  return { firstName: 'Erika', lastName: 'Tester', email: `e2e-${id}@example.com`, password: 'E2e-Test1!' }
}

async function register(page, user) {
  await page.goto('/')
  await page.getByRole('link', { name: 'Create an account' }).click()
  await page.getByLabel('First name').fill(user.firstName)
  await page.getByLabel('Last name').fill(user.lastName)
  await page.getByLabel('Email').fill(user.email)
  await page.getByLabel('Password').fill(user.password)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { level: 1, name: `Hi ${user.firstName}` })).toBeVisible()
}

// Opens the "⋮" menu of an entry and picks an item. The menu closes on any scroll (by design),
// and Playwright's own scroll-into-view can race with that, so the two clicks are retried together.
async function chooseFromMenu(page, entry, item) {
  await expect(async () => {
    await entry.getByRole('button', { name: 'More options' }).click()
    await page.getByRole('menuitem', { name: item }).click({ timeout: 2000 })
  }).toPass({ timeout: 15000 })
}

test('wrong password shows an error and stays on the login page', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Email').fill('anna@justone.com')
  await page.getByLabel('Password').fill('definitely-wrong')
  await page.getByRole('button', { name: 'Log in', exact: true }).click()

  await expect(page.getByRole('alert')).toContainText('Email or password is wrong')
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await snap(page, '01-wrong-password')
})

test('demo account logs in and shows the month with seeded posts', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Try the demo account' }).click()

  await expect(page.getByRole('heading', { level: 1, name: /^Hi / })).toBeVisible()
  await expect(page.getByText(/\d+ of \d+ days posted/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Guestbook' })).toBeVisible()
  await snap(page, '02-demo-month', { fullPage: true })
})

test('register, post a text, comment, sign the guestbook, log out and back in', async ({ page }) => {
  const user = newUser()
  const poem = 'Morning light\non the window,\ncoffee still warm.'

  // Register: logs in right away, nothing posted today yet.
  await register(page, user)
  await expect(page.getByText('You haven’t posted today yet.')).toBeVisible()

  // Post today's text.
  const todayCard = page.locator('.today-card')
  await todayCard.getByRole('radio', { name: 'Text' }).click()
  await page.getByLabel('Your words for today').fill(poem)
  await snap(page, '03-writing-a-text-post')
  await todayCard.getByRole('button', { name: 'Post', exact: true }).click()

  await expect(page.getByText('Posted for today. See you tomorrow!')).toBeVisible()
  await expect(page.getByText('Done for today ✓')).toBeVisible()
  await expect(todayCard.locator('blockquote')).toHaveText(poem)
  await snap(page, '04-posted-for-today', { toasts: true })

  // One post per day: the editor is gone, only change/delete is offered.
  await expect(todayCard.getByRole('button', { name: 'Change post' })).toBeVisible()
  await expect(page.getByLabel('Your words for today')).toHaveCount(0)

  // The calendar shows it; opening it shows the full text and the comments.
  await page.getByRole('button', { name: /Your text for today/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('blockquote')).toHaveText(poem)
  await expect(dialog.getByText('No comments yet')).toBeVisible()

  await dialog.getByRole('textbox', { name: 'Comment' }).fill('Lovely start of the day!')
  await dialog.getByRole('button', { name: 'Send' }).click()
  const comment = dialog.locator('.comment').filter({ hasText: 'Lovely start of the day!' })
  await expect(comment).toBeVisible()
  await expect(comment.getByText('You', { exact: true })).toBeVisible()
  await expect(comment.getByText('Erika T.')).toBeVisible() // never the email
  await snap(page, '05-comment-on-the-post')

  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)

  // Guestbook entry, visible with the short author name.
  const message = 'Hello everyone – first day on JustOne!'
  await page.getByLabel('New entry').fill(message)
  await page.getByRole('button', { name: 'Post entry' }).click()
  const entry = page.locator('.entry').filter({ hasText: message })
  await expect(entry).toBeVisible()
  await expect(entry.getByText('Erika T.')).toBeVisible()
  await snap(page, '06-guestbook-entry', {
    clipTo: page.locator('section.card').filter({ has: page.getByRole('heading', { name: 'Guestbook' }) }),
  })

  // Log out and back in: the post is still there (stored on the server).
  await page.getByRole('button', { name: 'Log out' }).click()
  // Back on the login form - not on the register form the account was created with.
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Log out' })).toHaveCount(0)
  await snap(page, '07-logged-out')

  // A fresh page load stays logged out: the tokens were removed from localStorage.
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await page.getByLabel('Email').fill(user.email)
  await page.getByLabel('Password').fill(user.password)
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await expect(page.getByText('Done for today ✓')).toBeVisible()
  await expect(todayCard.locator('blockquote')).toHaveText(poem)
})

test('today’s post can be deleted after confirming', async ({ page }) => {
  await register(page, newUser())

  const todayCard = page.locator('.today-card')
  await todayCard.getByRole('radio', { name: 'Text' }).click()
  await page.getByLabel('Your words for today').fill('Short-lived thought')
  await todayCard.getByRole('button', { name: 'Post', exact: true }).click()
  await expect(page.getByText('Done for today ✓')).toBeVisible()

  await todayCard.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByRole('button', { name: 'Delete post' })).toBeVisible()
  await snap(page, '08-confirm-delete')
  await page.getByRole('button', { name: 'Delete post' }).click()

  await expect(page.getByText('Today’s post was deleted. You can post something new.')).toBeVisible()
  await expect(page.getByText('You haven’t posted today yet.')).toBeVisible()
  await expect(page.getByRole('button', { name: /Add post – today/ })).toBeVisible()
  await snap(page, '09-deleted', { toasts: true })
})

test('uploads a photo as today’s post and sees it in the calendar and the modal', async ({ page }) => {
  await register(page, newUser())

  const todayCard = page.locator('.today-card')
  const photo = fileURLToPath(new URL('./fixtures/autumn.jpg', import.meta.url))
  await todayCard.locator('input[type="file"]').setInputFiles(photo)

  await expect(todayCard.locator('img.photo')).toBeVisible()
  await snap(page, '10-photo-preview')
  await todayCard.getByRole('button', { name: 'Post', exact: true }).click()

  await expect(page.getByText('Posted for today. See you tomorrow!')).toBeVisible()
  await expect(todayCard.locator('img.photo')).toBeVisible()
  await snap(page, '11-photo-posted', { toasts: true })

  await page.getByRole('button', { name: /^Your photo for today/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('img')).toBeVisible()
  await snap(page, '12-photo-in-modal')
})

test('reporting, blocking, unblocking and a private guestbook all work across two real accounts', async ({ browser }) => {
  const ownerContext = await browser.newContext()
  const strangerContext = await browser.newContext()
  const ownerPage = await ownerContext.newPage()
  const strangerPage = await strangerContext.newPage()
  const owner = { ...newUser(), firstName: 'Olive' }
  const stranger = { ...newUser(), firstName: 'Sam' }

  await register(ownerPage, owner)
  await register(strangerPage, stranger)

  const message = `Hello from the owner ${Date.now()}`
  await ownerPage.getByLabel('New entry').fill(message)
  await ownerPage.getByRole('button', { name: 'Post entry' }).click()
  await expect(ownerPage.locator('.entry').filter({ hasText: message })).toBeVisible()

  // The stranger sees it too - the guestbook is public by default - and reports it.
  await strangerPage.reload()
  const entry = strangerPage.locator('.entry').filter({ hasText: message })
  await expect(entry).toBeVisible()
  await chooseFromMenu(strangerPage, entry, 'Report')
  await strangerPage.getByRole('button', { name: 'Send report' }).click()
  await expect(strangerPage.getByText('Thanks, we received your report.')).toBeVisible()

  // Blocking removes it from the stranger's own view right away.
  await chooseFromMenu(strangerPage, entry, 'Block')
  await expect(strangerPage.getByText(`${owner.firstName} T. is blocked.`)).toBeVisible()
  await expect(entry).toHaveCount(0)
  await strangerPage.evaluate(() => window.scrollTo(0, 0))
  await snap(strangerPage, '13-blocked-entry-gone')

  // Unblocking from the privacy dialog is reversible.
  await strangerPage.getByRole('button', { name: 'Privacy and safety settings' }).click()
  await strangerPage.evaluate(() => window.scrollTo(0, 0))
  await snap(strangerPage, '14-privacy-dialog')
  await strangerPage.getByRole('button', { name: 'Unblock' }).click()
  await strangerPage.getByRole('button', { name: 'Close' }).click()
  await strangerPage.reload()
  await expect(strangerPage.locator('.entry').filter({ hasText: message })).toBeVisible()

  // The owner makes their guestbook private - a new entry then only shows up for themselves.
  await ownerPage.getByRole('button', { name: 'Privacy and safety settings' }).click()
  await ownerPage.getByRole('switch', { name: 'Guestbook visible to everyone' }).click()
  await ownerPage.getByRole('button', { name: 'Close' }).click()

  const privateMessage = `Private note ${Date.now()}`
  await ownerPage.getByLabel('New entry').fill(privateMessage)
  await ownerPage.getByRole('button', { name: 'Post entry' }).click()
  await expect(ownerPage.locator('.entry').filter({ hasText: privateMessage })).toBeVisible()

  await strangerPage.reload()
  await expect(strangerPage.locator('.entry').filter({ hasText: privateMessage })).toHaveCount(0)

  await ownerContext.close()
  await strangerContext.close()
})

test('muting hides a guestbook author silently and can be undone', async ({ browser }) => {
  const ownerContext = await browser.newContext()
  const strangerContext = await browser.newContext()
  const ownerPage = await ownerContext.newPage()
  const strangerPage = await strangerContext.newPage()
  const owner = { ...newUser(), firstName: 'Mona' }
  const stranger = { ...newUser(), firstName: 'Sven' }

  await register(ownerPage, owner)
  await register(strangerPage, stranger)

  const message = `Muted entry ${Date.now()}`
  await ownerPage.getByLabel('New entry').fill(message)
  await ownerPage.getByRole('button', { name: 'Post entry' }).click()
  await expect(ownerPage.locator('.entry').filter({ hasText: message })).toBeVisible()

  await strangerPage.reload()
  const entry = strangerPage.locator('.entry').filter({ hasText: message })
  await expect(entry).toBeVisible()
  await chooseFromMenu(strangerPage, entry, 'Mute')
  await expect(strangerPage.getByText(`You won't see ${owner.firstName} T.'s entries anymore.`)).toBeVisible()
  await expect(entry).toHaveCount(0)

  // Silent: the muted person still sees their own entry and is not told anything.
  await ownerPage.reload()
  await expect(ownerPage.locator('.entry').filter({ hasText: message })).toBeVisible()

  await strangerPage.getByRole('button', { name: 'Privacy and safety settings' }).click()
  await strangerPage.getByRole('button', { name: 'Unmute' }).click()
  await strangerPage.getByRole('button', { name: 'Close' }).click()
  await strangerPage.reload()
  await expect(strangerPage.locator('.entry').filter({ hasText: message })).toBeVisible()

  await ownerContext.close()
  await strangerContext.close()
})

test('the comments switch is saved and still off after a reload', async ({ page }) => {
  await register(page, newUser())
  const openDialog = () => page.getByRole('button', { name: 'Privacy and safety settings' }).click()
  const commentsSwitch = page.getByRole('switch', { name: 'Allow comments' })

  await openDialog()
  await expect(commentsSwitch).toHaveAttribute('aria-checked', 'true')
  await commentsSwitch.click()
  await expect(commentsSwitch).toHaveAttribute('aria-checked', 'false')
  await page.getByRole('button', { name: 'Close' }).click()

  await page.reload()
  await openDialog()
  await expect(commentsSwitch).toHaveAttribute('aria-checked', 'false')
})

// Automated accessibility scan (axe-core): WCAG 2.0/2.1 A and AA rules.
async function expectNoA11yViolations(page, context) {
  const { violations } = await new AxeBuilder({ page })
    .exclude('#__vue-devtools-container__') // dev-only overlay from vite-plugin-vue-devtools
    .exclude('.panel-entry-btn')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  // The raw axe result stays in the Allure report, so a clean scan is visible as evidence too.
  await test.info().attach(`axe: ${context}`, { body: JSON.stringify(violations, null, 2), contentType: 'application/json' })
  const summary = violations.map((v) => `${v.id} (${v.impact}): ${v.help} – ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)
  expect(summary, `accessibility violations on ${context}`).toEqual([])
}

test('the login and registration pages have no accessibility violations', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await expectNoA11yViolations(page, 'login')

  await page.getByRole('link', { name: 'Create an account' }).click()
  await expect(page.getByRole('heading', { name: 'Create account' })).toBeVisible()
  await expectNoA11yViolations(page, 'registration')
})

test('the calendar, post dialog and privacy dialog have no accessibility violations', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Try the demo account' }).click()
  await expect(page.getByText(/\d+ of \d+ days posted/)).toBeVisible()
  await expectNoA11yViolations(page, 'calendar')

  await page.getByRole('button', { name: /(Photo|Text) from / }).first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expectNoA11yViolations(page, 'post dialog')
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Privacy and safety settings' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expectNoA11yViolations(page, 'privacy dialog')
})

test('the dark theme has no accessibility violations', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('theme', 'dark'))
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await expectNoA11yViolations(page, 'login (dark)')

  await page.getByRole('button', { name: 'Try the demo account' }).click()
  await expect(page.getByText(/\d+ of \d+ days posted/)).toBeVisible()
  await expectNoA11yViolations(page, 'calendar (dark)')

  await page.getByRole('button', { name: /(Photo|Text) from / }).first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expectNoA11yViolations(page, 'post dialog (dark)')
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Privacy and safety settings' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expectNoA11yViolations(page, 'privacy dialog (dark)')
})

test('the entry menu, report dialog and delete confirmation have no accessibility violations', async ({ page }) => {
  await register(page, newUser())

  // The e2e backend runs in demo mode, so the guestbook already holds entries from other people.
  const entry = page.locator('.entry').first()
  await expect(entry).toBeVisible()
  await chooseFromMenu(page, entry, 'Report')
  await expect(page.getByRole('dialog')).toBeVisible()
  await expectNoA11yViolations(page, 'report dialog')
  await page.keyboard.press('Escape')

  const todayCard = page.locator('.today-card')
  await todayCard.getByRole('radio', { name: 'Text' }).click()
  await page.getByLabel('Your words for today').fill('A thought to scan')
  await expectNoA11yViolations(page, 'text editor')
  await todayCard.getByRole('button', { name: 'Post', exact: true }).click()
  await expect(page.getByText('Done for today ✓')).toBeVisible()
  // Scan once the toast has finished fading in; axe would measure its half-transparent colours.
  await expect(page.locator('.toast').first()).toHaveCSS('opacity', '1')
  await expectNoA11yViolations(page, 'calendar with today\'s post')

  await todayCard.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByRole('button', { name: 'Delete post' })).toBeVisible()
  await expectNoA11yViolations(page, 'delete confirmation')
})

