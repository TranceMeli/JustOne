# Tests

JustOne has automated tests for both halves of the app: **67 backend tests** (xUnit) and **81 frontend tests** (Vitest), plus 6 end-to-end tests. The backend and frontend suites run without a browser, without a real database and without network access – a full run of both takes about 10 seconds.

| | Backend | Frontend |
| --- | --- | --- |
| Framework | xUnit, `Microsoft.AspNetCore.Mvc.Testing` | Vitest, Vue Test Utils, jsdom |
| Location | [`tests/JustOne.Tests`](tests/JustOne.Tests) | [`vue-frontend/tests`](vue-frontend/tests) |
| Kind | Integration tests through the real HTTP pipeline + unit tests | Component and logic tests with a mocked API |
| Tests | 67 ✓ | 81 ✓ |

## Running the tests

### Backend

```bash
cd tests/JustOne.Tests
dotnet test
```

The test project starts the real API in memory (`WebApplicationFactory<Program>`). Every test class gets its own **in-memory SQLite database** with all migrations applied, and uploaded files go to a **temporary folder** that is deleted afterwards – your `justone.db` and `wwwroot/uploads` are never touched. The seeded accounts (`admin@justone.com`, `anna@justone.com`) exist in every test database, just like in the app.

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

Playwright starts the real backend in demo mode with its own throwaway database (`asp-backend/e2e.db`, deleted before every run) and the Vite dev server on port 5175, then drives Chromium. Port 5250 must be free – stop a running backend first. [`e2e/app.spec.js`](vue-frontend/e2e/app.spec.js) covers 6 scenarios: wrong password, demo login, the full journey (register → text post → open it from the calendar → comment → guestbook entry → log out → log back in, post still there), deleting today's post after confirming, uploading a photo as today's post, and a two-account scenario (two separate browser contexts) that reports, blocks and unblocks a guestbook author and checks that a private guestbook stays hidden from the other account.

To refresh the step screenshots in [`docs/tests/e2e`](docs/tests/e2e), run the same tests with `E2E_SCREENSHOTS=1` (a normal run doesn't write any images):

```bash
E2E_SCREENSHOTS=1 npm run test:e2e        # Git Bash / macOS / Linux
```

```powershell
$env:E2E_SCREENSHOTS=1; npm run test:e2e; Remove-Item Env:E2E_SCREENSHOTS   # PowerShell
```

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

**Components** – [`components/`](vue-frontend/tests/components)

| Component | Checks |
| --- | --- |
| `PostCalendar` | Monday-first weekdays, progress, accessible labels for every day, only posts and today are buttons, text excerpt on the tile, events, skeleton while loading, error with "Try again" |
| `TodayCard` | Photo/GIF ↔ text switch, character counter, empty text can't be posted, text sent as form field, image preview + upload, wrong type and > 10 MB rejected **before** uploading, `409` explained, editing an existing post uses `PUT`, delete only after confirming, cancel keeps the post |
| `ImageModal` | Date as title, image or text (with line breaks), arrow keys navigate, Escape closes, "previous" disabled on the first post |
| `Comments` | Names and "You" badge, empty state, **Enter** sends, **Shift+Enter** doesn't, text is kept when sending fails, emoji picker |
| `Guestbook` | Public hint, everyone's entries, own entry marked, new entry on top, empty state |
| `Register` | Visible labels, registers with the entered data, lists Identity's rejection reasons and marks the password field invalid, explains an unreachable server, switch to login |
| `Login` | Visible labels, login with the entered data, demo button logs in as Anna, wrong password explained, switch to registration |
| `EntryMenu` | Opens on click, emits the chosen action and closes, closes on an outside click |
| `ReportDialog` | Defaults to the first reason, submits the chosen one, cancel sends nothing |
| `ManageSafetyDialog` | Loads blocked/muted accounts when opened, unblock/unmute updates the list, empty states |
| `Comments` / `Guestbook` safety menu | Menu only on others' items; block/mute removes every item by that author right away; report sends the right target type and ID; a `403` while commenting explains whether it's a block or the owner turned comments off |
| `ManageSafetyDialog` privacy switches | Loads and reflects the current settings, toggling saves both at once, reverts and shows a toast on failure |

## Results

### Backend – 67 passed

![Backend test run: 67 passed](docs/tests/backend-tests.png)

### Frontend – 81 passed

![Frontend test run: 81 passed](docs/tests/frontend-tests.png)

### End-to-end – 6 passed

![End-to-end test run with Playwright: 6 passed](docs/tests/e2e-tests.png)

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

- Mute and the "Allow comments" switch in the end-to-end tests: another account can't reach someone else's posts through the UI, so a refused comment is only checked by xUnit and Vitest. Reporting, blocking, unblocking and the private guestbook are covered end to end through the guestbook.
- A moderation queue for reports – they are stored and can be queried directly, but nothing in the app lists them yet.
- Automated accessibility checks (e.g. axe) – contrast and labels are covered by the design tokens and the component tests above, but not scanned.
- Code coverage reports (`dotnet test --collect:"XPlat Code Coverage"` and `@vitest/coverage-v8` would add them).
