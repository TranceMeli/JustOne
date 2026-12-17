# JustOne

A social network with one simple rule: **one post per day, nothing more** – a photo, a GIF or a few words. No endless feed, no pressure to post constantly, just a daily moment collected in a monthly overview.

**Status:** actively in development – a portfolio project built for software developer job applications.

[![Tests](https://img.shields.io/github/actions/workflow/status/TranceMeli/JustOne/allure.yml?branch=main&label=tests&style=for-the-badge)](https://github.com/TranceMeli/JustOne/actions/workflows/allure.yml)
[![Test dashboard](https://img.shields.io/badge/test%20dashboard-live-4352EA?style=for-the-badge)](https://trancemeli.github.io/JustOne/justone-dashboard.html)
[![Allure report](https://img.shields.io/badge/Allure%20report-open-orange?style=for-the-badge)](https://trancemeli.github.io/JustOne/)
![Tests passed](https://img.shields.io/badge/tests-191%20passed-brightgreen?style=for-the-badge)
![Backend coverage](https://img.shields.io/badge/backend%20coverage-95%25-brightgreen?style=for-the-badge)
![Frontend coverage](https://img.shields.io/badge/frontend%20coverage-87%25-green?style=for-the-badge)
![Accessibility](https://img.shields.io/badge/accessibility-axe--core%20clean-brightgreen?style=for-the-badge)

![.NET](https://img.shields.io/badge/.NET%2010-512BD4?style=for-the-badge&logo=dotnet&logoColor=white)
![C#](https://img.shields.io/badge/C%23-239120?style=for-the-badge&logo=csharp&logoColor=white)
![ASP.NET Core](https://img.shields.io/badge/ASP.NET%20Core-5C2D91?style=for-the-badge&logo=dotnet&logoColor=white)
![Entity Framework Core](https://img.shields.io/badge/EF%20Core-512BD4?style=for-the-badge&logo=dotnet&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-07405E?style=for-the-badge&logo=sqlite&logoColor=white)
![JWT](https://img.shields.io/badge/JWT-000000?style=for-the-badge&logo=jsonwebtokens&logoColor=white)
![Swagger](https://img.shields.io/badge/Swagger-85EA2D?style=for-the-badge&logo=swagger&logoColor=black)
![Vue.js](https://img.shields.io/badge/Vue.js-4FC08D?style=for-the-badge&logo=vuedotjs&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Pinia](https://img.shields.io/badge/Pinia-FFD859?style=for-the-badge&logo=vue.js&logoColor=black)
![Axios](https://img.shields.io/badge/Axios-5A29E4?style=for-the-badge&logo=axios&logoColor=white)

## Screenshots

### Monthly calendar

The month as a real calendar (Monday to Sunday) with a "days posted" counter. Photos, GIFs and text posts (with a quote mark and their first words) sit side by side; missed days are marked with an icon and text, not only by color. Next to it is the one task of the day: the "Today" card. Below it, the guestbook that everyone can read.

![JustOne calendar view with today card, guestbook and footer](docs/screenshot.jpeg)

### Posts and comments

The post view follows the theme and adapts to the content: portrait images and texts sit next to the comments, landscape images are shown above them. Arrow keys switch to the previous/next post, Escape closes it.

| Portrait photo | Landscape image | Text post |
| --- | --- | --- |
| ![Comments next to a portrait photo](docs/comments-screenshot.jpeg) | ![Comments below a landscape image](docs/comments-landscape-screenshot.jpeg) | ![A short poem with comments](docs/text-screenshot.jpeg) |

### Dark mode

Its own dark palette (not an inverted light theme): raised surfaces get lighter, text is a soft white. The theme follows the system setting and can be switched in the header.

![JustOne calendar in dark mode](docs/dark-screenshot.jpeg)

### Login and mobile view

Forms with visible labels, a demo-account button and error messages that explain what to do. On phones the most important card – today's post – comes first; switch between "Photo / GIF" and "Text" to write a few lines instead.

| Login | Mobile | Writing a text post |
| --- | --- | --- |
| ![Login page](docs/login-screenshot.jpeg) | <img src="docs/mobile-screenshot.jpeg" alt="Calendar on a phone" width="260"> | <img src="docs/mobile-text-screenshot.jpeg" alt="Writing a short poem on a phone" width="260"> |

## Concept

Every user sees their month as a grid of boxes, one per day. A day's post is either an image (photo or GIF) or a short text of up to 500 characters – a poem, a thought, a quote. The box shows it; if nothing was posted, it's marked as missed. Posting is only possible for the **current day**. There's no posting for past dates.

## Features

- **Auth with JWT + refresh tokens**: short-lived access token, refresh token with rotation and theft detection (a reused, already-invalidated token automatically revokes all active sessions for that account)
- **Role system**: `Admin`, `Manager`, `User`; Manager and Admin can moderate other users' posts (replace the image or delete it)
- **Self-registration**: new accounts always start as `User`; role upgrades only by an admin
- **Monthly calendar**: dynamic day count per month, navigation from January to the current month, counter of posted days
- **One post per day**: enforced server-side (not just in the frontend), including change/delete for today's post
- **Photo, GIF or text**: today's post can be an image (animated GIFs included) or up to 500 characters of text; it can be switched between both later
- **Time-zone aware**: "today" is determined in the user's own time zone (sent by the browser), not in UTC
- **Safe uploads**: only JPG, PNG, GIF and WebP images up to 10 MB are accepted
- **Daily comments**: comments attached directly to a post, with author display
- **Public guestbook**: everyone sees all entries; authors are shown as "First name + initial", never by email (comments too)
- **Comment box**: auto-growing text field, emoji picker, Enter to send, character counter
- **Feedback for every state**: skeletons while loading, errors with a "Try again" action, confirmation before deleting, toasts after posting
- **Report, block and mute**: report a comment or guestbook entry with a reason, block someone (they can no longer comment on your posts, you stop seeing their content) or mute them (silent, one-sided) – manage both lists from the "Privacy & safety" button in the header
- **Privacy settings**: turn off comments on your posts entirely, or make your guestbook entries visible only to yourself
- **Dark mode**: follows the system, switchable (system / light / dark) in the header
- **Accessible**: WCAG AA contrast for all text, keyboard-operable calendar and dialogs, visible focus, labelled form fields, `prefers-reduced-motion` respected
- **Responsive design**: two columns on desktop, one column on phones with today's task first

## Prerequisites

- [.NET 10 SDK](https://dotnet.microsoft.com/download) and the EF Core CLI: `dotnet tool install --global dotnet-ef`
- [Node.js](https://nodejs.org/) 22.18+ or 24.12+

## Quick start

```bash
git clone https://github.com/TranceMeli/JustOne.git
cd JustOne
```

Start the backend (first terminal):

```bash
cd asp-backend
dotnet restore
dotnet ef database update
dotnet run
```

The API runs at `http://localhost:5250` (the address the frontend expects), Swagger UI at `http://localhost:5250/swagger`.

Start the frontend (second terminal):

```bash
cd vue-frontend
npm install
npm run dev
```

The app runs at `http://localhost:5173` (Vite picks the next free port, e.g. 5174, if that one is taken – the backend accepts any localhost port in development). Log in with the demo account below, or create your own account.

## Usage

On first start the roles and two accounts are seeded:

| Email | Password | Role |
| --- | --- | --- |
| `admin@justone.com` | `Admin123!` | Admin (moderation) |
| `anna@justone.com` | `Demo123!` | User – used by the "Try the demo account" button |

These are demo credentials for local development only – change or remove them before running JustOne anywhere public.

### Demo data (optional)

To see the app with content – like in the screenshots – start the backend in demo mode. It uses its own database (`demo.db`), so your normal data stays untouched:

```bash
cd asp-backend
dotnet run -- --DemoData:Enabled=true --ConnectionStrings:DefaultConnection="Data Source=demo.db"
```

On the first start this creates three friends for Anna (`lena@`, `max@`, `sara@justone.com`, password `Demo123!`) and fills the previous and the current month for all four with photos, GIFs and short texts (only 2–3 missed days per user, today stays open), plus comments and guestbook entries. Photos and GIFs are generated illustrations from [`asp-backend/SeedData`](asp-backend/SeedData) – no third-party images. Delete `demo.db` to start over. Demo mode only works in the Development environment.

## Configuration

Settings live in [`asp-backend/appsettings.json`](asp-backend/appsettings.json). Like any ASP.NET Core setting they can be overridden on the command line (`--JwtSettings:Key=...`) or with environment variables (`JwtSettings__Key=...`).

| Setting | Description | Default |
| --- | --- | --- |
| `JwtSettings:Key` | Secret used to sign tokens. **Replace it with a long random value** for anything beyond local development and keep it out of the repository | demo key from `appsettings.json` |
| `JwtSettings:Issuer` | Token issuer | `TranceMeli` |
| `JwtSettings:Audience` | Token audience | `JustOne-api` |
| `JwtSettings:ExpiryMinutes` | Lifetime of an access token | `60` |
| `JwtSettings:RefreshTokenDays` | Lifetime of a refresh token | `7` |
| `ConnectionStrings:DefaultConnection` | SQLite database file | `Data Source=justone.db` |
| `DemoData:Enabled` | Fill the database with demo content (Development environment only) | `false` |

## Design

The design follows common UI/UX guidelines (Nielsen heuristics, WCAG, 60-30-10 color rule). The mockups and the reasoning behind them are in [`docs/mockups`](docs/mockups/index.html).

All colors are defined once as fixed scales (50–900) in [`theme.css`](vue-frontend/src/assets/theme.css). Components only use semantic roles such as `--accent`, `--surface` or `--missed`, so light and dark mode switch automatically.

| Color | Base | Role |
| --- | --- | --- |
| ![indigo](https://img.shields.io/badge/-%20-5b6cff?style=flat-square) Indigo | `#5b6cff` | primary color: logo, primary buttons, links, focus, today, progress |
| ![pink](https://img.shields.io/badge/-%20-ff2e63?style=flat-square) Pink | `#ff2e63` | secondary color: missed days, avatars |
| ![gray](https://img.shields.io/badge/-%20-252a34?style=flat-square) Gray | `#252a34` | text, header and footer, dark mode surfaces |
| ![red](https://img.shields.io/badge/-%20-c42b2b?style=flat-square) Red | `#c42b2b` | errors and delete only (independent of the brand) |

Typography: one system font stack (Segoe UI, SF Pro, Roboto …), sizes in `rem` from 12 to 32 px, body text 16 px with line height 1.5.

### Icons

All icons are [Material Symbols](https://fonts.google.com/icons) (Outlined, Apache License 2.0) by Google. To keep the app fast and independent of external servers, the font is **self-hosted as a 3 KB subset** with only the icons in use ([`assets/fonts`](vue-frontend/src/assets/fonts/material-symbols-outlined.woff2)). [`AppIcon.vue`](vue-frontend/src/components/AppIcon.vue) maps the app's icon names to Material names.

To add an icon, add it to the map in `AppIcon.vue` and download a new subset (names sorted alphabetically, comma-separated) from the Google Fonts CSS API, e.g. `https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0,0&icon_names=add,check,close` – open the `src: url(...)` it returns and save the `woff2` file over the existing one.

## Tech Stack

**Backend:** ASP.NET Core 10 (controller-based Web API), Entity Framework Core with SQLite, ASP.NET Core Identity, JWT bearer auth with refresh token rotation, Swagger/Swashbuckle

**Frontend:** Vue 3 (Composition API), Vite, Pinia, Axios

**Tests:** xUnit with `WebApplicationFactory` and in-memory SQLite (backend), Vitest with Vue Test Utils and jsdom (frontend)

## Project Structure

```
JustOne/
├── asp-backend/               # ASP.NET Core backend
│   ├── Controller/            # Auth, Posts, Comments, Guestbook, Safety, Settings
│   ├── Entities/              # Post, Comment, RefreshToken, GuestbookEntry, Report, UserBlock, UserMute, ...
│   ├── Models/                # Request/response DTOs
│   ├── Data/                  # AppDbContext, DbSeeder, DemoDataSeeder
│   ├── Migrations/            # EF Core migrations
│   ├── SeedData/              # Generated demo photos and GIFs (demo mode)
│   └── Auth/                  # JWT settings, TokenService
├── docs/                      # Screenshots for this README, test runs, design mockups
├── tests/JustOne.Tests/       # Backend tests (xUnit, see tests.md)
└── vue-frontend/              # Vue 3 frontend
    ├── e2e/                   # End-to-end tests (Playwright) and their fixtures
    ├── src/
    │   ├── components/        # AppHeader, AppFooter, PostCalendar, TodayCard, ImageModal,
    │   │                      # Comments, Guestbook, Login, Register, ConfirmDialog, ToastHost,
    │   │                      # EntryMenu, ReportDialog, ManageSafetyDialog
    │   ├── assets/            # theme.css (design tokens: colors, type, spacing; light + dark)
    │   ├── composables/       # usePostCalendar, useTheme, useToast
    │   ├── stores/            # auth (Pinia)
    │   └── api/               # Axios client with auth interceptor
    └── tests/                 # Component and logic tests (Vitest, see tests.md)
```

## Tests

**191 automated tests** – 80 for the backend (xUnit, the real API against an in-memory database) and 99 for the frontend (Vitest + Vue Test Utils) – plus 12 end-to-end tests with Playwright (four of them accessibility scans with axe-core). What they cover and the latest results are in [**tests.md**](tests.md).

```bash
cd tests/JustOne.Tests && dotnet test     # backend
cd vue-frontend && npm test               # frontend
cd vue-frontend && npm run test:e2e       # end-to-end (real browser and backend, port 5250 must be free)
cd vue-frontend && npm run test:coverage  # frontend with a coverage report
```

To run all three suites and open them as one test dashboard (pyramid, trend, coverage, every test) plus the full Allure report, use `powershell -File scripts\run-all-tests.ps1` – see [tests.md](tests.md#all-suites-with-the-allure-dashboard).

## Contributing

Contributions and suggestions are welcome: open an issue first for bigger changes, and make sure the tests above pass before you open a pull request.

## Support

Questions and bug reports: [GitHub Issues](https://github.com/TranceMeli/JustOne/issues).

## License

This project is licensed under the [MIT License](LICENSE).
