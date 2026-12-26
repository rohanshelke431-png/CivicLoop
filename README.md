# CivicLoop

A neighbourhood issue tracker for residents, department officers and administrators. A resident can pin a broken streetlight on a map, attach a photo and see when the responsible team takes action.


## Run a local demo

Install Node.js 24 and npm. Extract the ZIP and open a terminal in the **CivicLoop** folder containing `package.json`. On Windows, open that folder in VS Code and use **Terminal → New Terminal**.

```sh
npm ci
npm run seed
npm run build
npm start
```

Open [http://127.0.0.1:4000](http://127.0.0.1:4000). Keep the terminal running. Press Ctrl+C to stop it. On later visits, use `npm start`. If PowerShell blocks npm scripts, use `npm.cmd` in place of `npm` in each command.

The optional seed step creates nine fictional Pune reports. Run it once on an empty development database. It prints a randomly generated password in your terminal for these three demo accounts. Keep the password private. If you skip seeding, register through **Sign in → New here? Create an account**.

| Demo account | Try this |
| --- | --- |
| citizen@example.test | Report an issue in Roads, choose a public landmark, add a pin and submit. Check My reports. |
| officer@example.test | Open Staff queue, select that report, claim it, then mark it In Progress and Resolved. |
| admin@example.test | Open Manage users to assign a department. Open a report to re-route, assign or reopen it. |

Sign back in as the citizen and open the bell to review updates. Use the refresh button to pick up changes made by another account. Map tiles need internet access. Written locations and the list view work without tiles.

## Storage and configuration

The React client and Express API share one npm project. The production build is served from Express. During development `npm run dev` starts Vite at [http://127.0.0.1:5173](http://127.0.0.1:5173) and proxies API calls to port 4000.

- **Local demo** uses `.data/store.json` when `MONGO_URI` is empty. This is a single-process, small-data option. Stop the app before using either CLI command that writes data.
- **MongoDB** uses Mongoose. Copy `.env.example` to `.env` in the project root. Set `MONGO_URI` to a connection string for a dedicated database, for example `mongodb://127.0.0.1:27017/civicloop`. Restart the app. MongoDB and local mode keep separate data. An unavailable configured database stops startup.
- **First administrator** on a fresh unseeded database: register an account, stop the app, then run `npm run admin -- your-email@example.com` with that registered email. Restart the app and sign in. Registration always creates a citizen.
- **Privacy**: never commit `.env`, database files, demo passwords or user uploads. For development, use fictional locations and photos. Titles, descriptions, photos, pins, comments and contributor display names are visible to visitors.

## Workflow and design

| Area | Implementation |
| --- | --- |
| Dashboard | React, Vite, responsive CSS, Lucide icons, Leaflet and OpenStreetMap. Filter by category and status, search, sort or switch between list and map. |
| Reports | Express 5, Zod validation, optional coordinates and up to three JPEG, PNG or WebP files. Multer accepts up to 5 MB per photo. Sharp decodes, resizes and re-encodes to WebP, omitting original metadata. |
| Access | bcrypt password hashing, expiring opaque sessions in HTTP-only cookies, sign-out revocation, write-request header checks, rate limits and server-side role checks. |
| Updates | Reported → In Progress → Resolved. An administrator can reopen a resolved issue. A revision number prevents a stale edit from silently overwriting a newer change. |
| Departments | Six fixed departments match the categories. An officer can claim a report in their department and update their assigned cases. An administrator can change roles, route reports and assign officers. |
| Community | One toggleable vote per account per report, public comments, activity history and the latest 50 updates on the resident's own reports. |

### API overview

Routes share the `/api/v1` prefix. Browser requests use same-origin cookies. Writes require the header `X-CivicLoop: 1`. Updates to reports include the latest `rev`.

| Method | Path |
| --- | --- |
| GET | `/health`, `/auth/me`, `/issues`, `/issues/stats`, `/issues/:id`, `/photos/:id` |
| POST | `/auth/register`, `/auth/login`, `/auth/logout` |
| POST | `/issues` with multipart form fields and optional repeated `image` files |
| GET | `/issues/mine`, `/issues/queue`, `/notifications`, `/admin/users` |
| PATCH | `/issues/:id/:action` with action vote, comment, claim, assign, route or status |
| PATCH | `/admin/users/:id` |
| POST | `/notifications/read` |

## Verify and extend

Run `npm run check` for the API workflow tests and a production build. Tests use a temporary local directory. To exercise MongoDB, set `TEST_MONGO_PORT` to the port of a disposable MongoDB server on 127.0.0.1 before running `npm test`. A unique test database is created. Discard the test server after use.

Start with `client/src/App.jsx` for the dashboard and `client/src/Forms.jsx` for account and report dialogs. The API lives in `server/src/app.js`, the report and permission rules in `server/src/domain.js`, and the two persistence adapters in `server/src/store.js`.

This is a portfolio demo reconstructed with AI assistance from an in-progress CivicLoop dashboard and project notes. Sample reports are fictional. It has no connection to municipal systems. The feed loads the small report set before filtering and pagination. For a public service, plan for moderation, account recovery, server-side pagination, separate media storage, backups, and an appropriate tile provider. Use HTTPS, set `SECURE_COOKIE=true` and `PUBLIC_ORIGIN` to your exact HTTPS origin, configure proxy and rate limiting for your host, and avoid demo accounts in a live database.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Icons from [Lucide](https://lucide.dev/).
