# Tests

JustOne has automated tests for both halves of the app: **80 backend tests** (xUnit) and **99 frontend tests** (Vitest), plus 12 end-to-end tests (including automated accessibility scans). The backend and frontend suites run without a browser, without a real database and without network access – a full run of both takes about 10 seconds.

| | Backend | Frontend | End-to-end |
| --- | --- | --- | --- |
| Framework | xUnit, `Microsoft.AspNetCore.Mvc.Testing` | Vitest, Vue Test Utils, jsdom | Playwright (Chromium) |
| Location | [`tests/JustOne.Tests`](tests/JustOne.Tests) | [`vue-frontend/tests`](vue-frontend/tests) | [`vue-frontend/e2e`](vue-frontend/e2e) |
| Kind | Integration tests through the real HTTP pipeline + unit tests | Component and logic tests with a mocked API | Real browser, real backend with a throwaway database |
| Tests | 80 ✓ | 99 ✓ | 12 ✓ |

## Running the tests

### Backend

```bash
cd tests/JustOne.Tests
dotnet test
```

The test project starts the real API in memory (`WebApplicationFactory<Program>`). Every test class gets its own **in-memory SQLite database** with all migrations applied, and uploaded files go to a **temporary folder** that is deleted afterwards – your `justone.db` and `wwwroot/uploads` are never touched. The seeded accounts (`admin@justone.com`, `anna@justone.com`) exist in every test database, just like in the app.

**Startup and demo mode** – [`ProgramTests.cs`](tests/JustOne.Tests/ProgramTests.cs), [`DemoDataTests.cs`](tests/JustOne.Tests/DemoDataTests.cs)

| Test | Checks |
| --- | --- |
| CORS | Outside development only `http://localhost:5173` may call the API; in development any localhost port (Vite moves to 5174, 5175, …) but no other host and no malformed origin |
| Swagger | Not published outside development; in development it describes the API with a bearer scheme (this test found a real bug: Swagger crashed on the upload endpoints) |
| Static files | An uploaded image is served at its `/uploads/...` URL without a token |
| Tokens | A tampered token is rejected with `401` |
| Demo data | Anna and her three friends can log in; previous and current month are filled except for exactly three missed days per user and today; photos land in the uploads folder and are served; comments exist on some posts; the guestbook has 7 entries |
| Demo data, edge cases | A second run changes nothing; without a `SeedData` folder the seeder skips itself and the app still starts; the demo flag is ignored outside development |

### Frontend

```bash
cd vue-frontend
npm test            # run once
npm run test:watch  # re-run on every change
```

Components are mounted in jsdom. The Axios client is replaced by mocks, so the tests decide exactly what "the server" answers – including errors and conflicts.

### End-to-end (Playwright)

```bash
cd vue-frontend
npx playwright install chromium   # once
npm run test:e2e
```

Playwright starts the real backend in demo mode with its own throwaway database (`asp-backend/e2e.db`, deleted before every run) and the Vite dev server on port 5175, then drives Chromium. Port 5250 must be free – stop a running backend first. [`e2e/app.spec.js`](vue-frontend/e2e/app.spec.js) covers 12 scenarios: wrong password, demo login, the full journey (register → text post → open it from the calendar → comment → guestbook entry → log out → log back in, post still there), deleting today's post after confirming, uploading a photo as today's post, two accounts in separate browser contexts (report, block and unblock a guestbook author; a private guestbook stays hidden from the other account), muting (silent, reversible), the "Allow comments" switch surviving a reload, and four accessibility scans with [axe-core](https://github.com/dequelabs/axe-core) against the WCAG 2.0/2.1 A and AA rules: login and registration, calendar with post dialog and privacy dialog, the same screens in the dark theme, and the entry menu, report dialog, text editor and delete confirmation.

To refresh the step screenshots in [`docs/tests/e2e`](docs/tests/e2e), run the same tests with `E2E_SCREENSHOTS=1` (a normal run doesn't write any images):

```bash
E2E_SCREENSHOTS=1 npm run test:e2e        # Git Bash / macOS / Linux
```

```powershell
$env:E2E_SCREENSHOTS=1; npm run test:e2e; Remove-Item Env:E2E_SCREENSHOTS   # PowerShell
```

### All suites with the test dashboard and Allure report

One command runs the backend, frontend and end-to-end suites (with coverage) and builds two things from the results: the project's own **test dashboard** and a full [Allure 3](https://allurereport.org/) report:

```powershell
powershell -File scripts\run-all-tests.ps1            # run everything, then show the dashboard on http://localhost:5310
powershell -File scripts\run-all-tests.ps1 -NoOpen    # only build it (allure-report/)
node scripts\serve-report.mjs                          # show the last report again (the pages need a server)
powershell -File scripts\run-all-tests.ps1 -SkipE2E   # without the browser tests
```

The script stops with a hint if port 5250 is taken, always runs all three suites (so the report is complete even when one fails) and exits with 0 only if everything passed. A normal `dotnet test`, `npm test` or `npm run test:e2e` writes nothing extra: the Allure output is switched on by the environment variable `ALLURE=1`, which the script sets.

**The dashboard** has four pages in the colours of the app (`scripts/test-dashboard.mjs`, plain HTML without external files, light and dark): **Dashboard** (key figures, testing pyramid, duration by suite, trend over the runs, slowest tests, coverage, accessibility checks, flaky tests, `npm audit` and NuGet scan), **Tests** (every test, searchable and filterable by suite, layer, failed and slow, sortable by time), **Coverage** (backend and frontend by folder and by file, weakest first) and **Runs** (every earlier run with its change to the one before).

![Test dashboard](docs/tests/dashboard.png)

| Tests | Coverage | Runs |
| --- | --- | --- |
| ![Tests page](docs/tests/dashboard-tests.png) | ![Coverage page](docs/tests/dashboard-coverage.png) | ![Runs page](docs/tests/dashboard-runs.png) |

**The Allure report** (`index.html`, linked from the dashboard) has the steps, screenshots and traces of every test:

![Allure report: 191 tests grouped by layer and feature](docs/tests/allure-report.png)

![Allure graphs: status, severity and history](docs/tests/allure-graphs.png)

- **Structure:** layer (Backend, Frontend, End-to-end) → feature (Authentication, Posts, Comments and guestbook, Safety and privacy, Accessibility, …) with a severity per test. The labels come from attributes in the xUnit classes and from `tests/setup.js` and `e2e/app.spec.js`.
- **Attachments:** Playwright adds a screenshot and a trace for failures, and the raw axe-core result of every accessibility scan (also when it is clean).
- **Trends and flaky tests:** the results of earlier runs are kept in `allure-history.jsonl` (not committed). With the script, Playwright retries a failed test once, so the report can flag it as flaky instead of just failing.
- **Setup:** [`allurerc.mjs`](allurerc.mjs) (report settings), [`scripts/run-all-tests.ps1`](scripts/run-all-tests.ps1), [`tests/JustOne.Tests/allure.runsettings`](tests/JustOne.Tests/allure.runsettings), and the adapters `Allure.Xunit`, `allure-vitest` and `allure-playwright`. `xunit.runner.visualstudio` is pinned to 2.8.x because the 3.x runner cannot load the xUnit v2 Allure reporter.
- **GitHub Pages:** [`.github/workflows/allure.yml`](.github/workflows/allure.yml) runs the same suites on every push to `main`, publishes the dashboard (`justone-dashboard.html`) and the report and carries the history over from run to run. Pull requests only get the report as a downloadable artifact. In the repository settings, Pages needs its source set to "GitHub Actions".

### Code coverage

Measured on the same test suites (generated code such as EF migrations is excluded):

| | Lines | Branches | How |
| --- | --- | --- | --- |
| Backend | 95.3 % | 90.5 % | `dotnet test --settings coverage.runsettings --collect:"XPlat Code Coverage"` in `tests/JustOne.Tests` (Coverlet, Cobertura XML in `TestResults/`) |
| Frontend | 88.9 % | 86.5 % | `npm run test:coverage` in `vue-frontend` (Vitest + v8, HTML report in `coverage/`) |

On the backend every controller is above 79 % (the lowest is `SettingsController`); on the frontend the remaining gaps are mostly error branches of dialogs and `ImageModal`. What is still missing is listed under "Not covered yet".

## What is tested

### Backend

**Authentication** – [`AuthTests.cs`](tests/JustOne.Tests/AuthTests.cs)

| Test | Checks |
| --- | --- |
| Register → login | Tokens are issued, new accounts always get the `User` role, first name is returned |
| Duplicate email, weak password | Rejected with `400`, Identity's reasons are returned |
| Wrong password | `401` |
| Seeded accounts | Admin and demo user can log in with the right roles |
| Protected endpoints | `401` without a token |
| Refresh rotation | Every refresh returns a new refresh token |
| Theft detection | Reusing a rotated token returns `401` **and** revokes the new one as well |
| Revoke | A revoked token can't be refreshed any more |
| Roles | Only admins can assign roles (`403` for users, `400` when assigned twice) |

**Posts** – [`PostsTests.cs`](tests/JustOne.Tests/PostsTests.cs)

| Test | Checks |
| --- | --- |
| Image post | Stored in the upload folder and shown in the calendar |
| Text post | Trimmed, line breaks kept, shown in the calendar |
| One post per day | Second post on the same day → `409` |
| Invalid posts (6 cases) | Image **and** text, nothing at all, blank text, > 500 characters, `.html` file, empty file → `400` |
| Image → text | Changing the post deletes the old image file |
| Update / delete | `404` without a post today; after deleting, a new post is possible |
| Time zones | "Today" comes from the `X-Timezone` header (UTC+14 vs. UTC−12 are different days); unknown zones fall back to UTC |
| Calendar | Invalid months → `400`, one entry per day (29 days in February 2028), only your own posts |
| Moderation | Strangers get `403`, admins may delete any post, and admins may replace another user's image (the old file is deleted; unknown post → `404`, `.html` file → `400`, stranger → `403`) |

**Comments and guestbook** – [`CommunityTests.cs`](tests/JustOne.Tests/CommunityTests.cs)

| Test | Checks |
| --- | --- |
| Author names | Comments and guestbook show "First name + initial" and **never** the email address (checked against the raw JSON) |
| Own entries | `isOwn` is only true for the author |
| Order | Comments oldest first, guestbook newest first |
| Validation | Empty comments, comments > 1000 and guestbook entries > 2000 characters → `400` |
| Missing post | Comments on a non-existent post → `404` |
| Public guestbook | Entries of one user are visible to everybody |

**Privacy settings: allow comments, guestbook visibility** – [`SettingsTests.cs`](tests/JustOne.Tests/SettingsTests.cs)

| Test | Checks |
| --- | --- |
| Defaults | New accounts default to open (comments allowed, guestbook visible) |
| Updating | Settings are saved and returned on the next request |
| Comments off | Everyone but the owner is forbidden (`403`); the owner can still comment on their own post |
| Private guestbook | A private author's entries show up only in their own view, not for anyone else |
| Auth | The settings endpoint requires a token |

**Safety: report, block, mute** – [`SafetyTests.cs`](tests/JustOne.Tests/SafetyTests.cs)

| Test | Checks |
| --- | --- |
| Blocking | Listed, reversible, idempotent, can't target yourself or an unknown user |
| Block effect | A blocked user gets `403` commenting on the blocker's posts; the blocker stops seeing their old comments; someone else still sees them |
| Muting | Same list/idempotency guarantees as blocking, but **silent**: the muted person is never told, can still comment, and still sees their own comments |
| Mute/block effect on the guestbook | A muted or blocked author's entries disappear only from that one viewer's list |
| Reporting | A comment or guestbook entry can be reported with a reason; unknown target type, missing target and an empty reason are all rejected (`400`/`404`) |
| Auth | Every safety endpoint requires a token |

**Unit tests** – [`UnitTests.cs`](tests/JustOne.Tests/UnitTests.cs)

| Test | Checks |
| --- | --- |
| `UserNames.Display` | Name formats incl. missing last/first name – never the full email |
| `TokenService` | Access token contains subject, name, all roles, issuer and the configured lifetime; refresh tokens are random 64-byte values |
| `RefreshToken.IsActive` | Active only while neither expired nor revoked |

### Frontend

**Logic** – [`stores/auth.test.js`](vue-frontend/tests/stores/auth.test.js), [`composables/`](vue-frontend/tests/composables)

| Test | Checks |
| --- | --- |
| Auth store | Session is stored and restored, display name falls back to the email name, admins are recognised |
| Concurrent refresh | Two parallel refreshes send **one** request (otherwise the backend would see token theft) |
| Logout | Clears everything, revokes the refresh token, still works when the server is offline |
| `usePostCalendar` | Days become posted / missed / today / future; image URLs get the backend origin; text posts keep their text |
| Calendar grid | Leading blanks for the weekday of the 1st (Nov 2026 → 6, Oct 2026 → 3) |
| Navigation | Never into the future, "Today" jumps back, each month is loaded once |
| Today's post | Updated optimistically after posting/deleting |
| Errors | Error message on failure, `retry()` loads again |
| `useTheme` | System → light → dark → system, remembered in `localStorage`, invalid values ignored |
| Axios client ([`api/axios.test.js`](vue-frontend/tests/api/axios.test.js)) | Token and `X-Timezone` on every request, none without a login; a `401` refreshes once and repeats the request with the new token; a failed refresh logs out; no endless loop when the repeat is rejected too; other errors don't touch the session |

**Components** – [`components/`](vue-frontend/tests/components)

| Component | Checks |
| --- | --- |
| `PostCalendar` | Monday-first weekdays, progress, accessible labels for every day, only posts and today are buttons, text excerpt on the tile, events, skeleton while loading, error with "Try again" |
| `TodayCard` | Photo/GIF ↔ text switch, character counter, empty text can't be posted, text sent as form field, image preview + upload, wrong type and > 10 MB rejected **before** uploading, `409` explained, editing an existing post uses `PUT`, delete only after confirming, cancel keeps the post |
| `ImageModal` | Date as title, image or text (with line breaks), arrow keys navigate, Escape closes, "previous" disabled on the first post |
| `Comments` | Names and "You" badge, empty state, **Enter** sends, **Shift+Enter** doesn't, text is kept when sending fails, emoji picker |
| `Guestbook` | Public hint, everyone's entries, own entry marked, new entry on top, empty state |
| `Register` | Visible labels, registers with the entered data, lists Identity's rejection reasons and marks the password field invalid, explains an unreachable server, switch to login |
| `App`, `AppHeader`, `AppFooter`, `ToastHost` ([`Shell.test.js`](vue-frontend/tests/components/Shell.test.js)) | Login ↔ registration switch, greeting and the three main cards when logged in, back to the login form (not registration) after logging out; header with theme cycling, user chip, privacy dialog and logout; footer details with the legal pages as plain text; toasts as a polite live region that can be dismissed and disappear on their own |
| `Login` | Visible labels, login with the entered data, demo button logs in as Anna, wrong password explained, switch to registration |
| `EntryMenu` | Opens on click, emits the chosen action and closes, closes on an outside click |
| `ReportDialog` | Defaults to the first reason, submits the chosen one, cancel sends nothing |
| `ManageSafetyDialog` | Loads blocked/muted accounts when opened, unblock/unmute updates the list, empty states |
| `Comments` / `Guestbook` safety menu | Menu only on others' items; block/mute removes every item by that author right away; report sends the right target type and ID; a `403` while commenting explains whether it's a block or the owner turned comments off |
| `ManageSafetyDialog` privacy switches | Loads and reflects the current settings, toggling saves both at once, reverts and shows a toast on failure |

## Results

### Backend – 80 passed

![Backend test run: 80 passed](docs/tests/backend-tests.png)

### Frontend – 99 passed

![Frontend test run: 99 passed](docs/tests/frontend-tests.png)

### End-to-end – 12 passed

![End-to-end test run with Playwright: 12 passed](docs/tests/e2e-tests.png)

#### What the browser saw

Taken by the end-to-end tests themselves, right after the assertions of each step passed.

| 1 · Wrong password | 2 · Demo account | 3 · Writing a text post |
| --- | --- | --- |
| ![Login with an error message after a wrong password](docs/tests/e2e/01-wrong-password.png) | ![Demo account: the month with seeded photos, texts and the guestbook](docs/tests/e2e/02-demo-month.png) | ![New account writes a three-line text in the today card](docs/tests/e2e/03-writing-a-text-post.png) |

| 4 · Posted for today | 5 · Comment on the post | 6 · Guestbook entry |
| --- | --- | --- |
| ![Today card shows the post, calendar tile for today, toast "Posted for today"](docs/tests/e2e/04-posted-for-today.png) | ![Post opened from the calendar with the new comment marked "You"](docs/tests/e2e/05-comment-on-the-post.png) | ![New guestbook entry on top, author shown as "Erika T."](docs/tests/e2e/06-guestbook-entry.png) |

| 7 · Logged out | 8 · Confirm delete | 9 · Post deleted |
| --- | --- | --- |
| ![After logging out the login form is shown, not the register form](docs/tests/e2e/07-logged-out.png) | ![Dialog "Delete today's post?" with Cancel and Delete post](docs/tests/e2e/08-confirm-delete.png) | ![Today is free again with "Add post", toast confirms the deletion](docs/tests/e2e/09-deleted.png) |

| 10 · Photo preview | 11 · Photo posted | 12 · Photo in the modal |
| --- | --- | --- |
| ![A selected photo previewed in the today card, before posting](docs/tests/e2e/10-photo-preview.png) | ![Calendar tile and today card both show the posted photo](docs/tests/e2e/11-photo-posted.png) | ![The same photo opened full-size from the calendar](docs/tests/e2e/12-photo-in-modal.png) |

| 13 · Blocked | 14 · Privacy & safety |
| --- | --- |
| ![After blocking, the author's guestbook entry is gone from the second account's view](docs/tests/e2e/13-blocked-entry-gone.png) | ![Privacy and safety dialog with both switches and the blocked account listed](docs/tests/e2e/14-privacy-dialog.png) |

## Not covered yet

- A refused comment seen from the other account in the end-to-end tests: another account can't reach someone else's posts through the UI, so "Allow comments" and blocking on comments are only checked by xUnit and Vitest (the switch itself and the guestbook side are covered end to end).
- A moderation queue for reports – they are stored and can be queried directly, but nothing in the app lists them yet, so there is nothing to test.
- Error and edge branches in the larger dialogs (`ImageModal`, `ManageSafetyDialog`, `TodayCard`) – the coverage report lists the exact lines.
- Accessibility beyond what axe can detect automatically: reading order with a screen reader, keyboard-only walkthroughs and the mobile layout are not checked by a test.
