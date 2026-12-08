# AGENTS.md

Pandora Box — a personal media watchlist app (movies/series with tags, ratings, viewing history).

> `README.md` is stale Svelte-template boilerplate. Ignore it; this file is the source of truth.

## Stack & layout

Bun **workspaces** monorepo: one `bun.lock` at the root, one manifest per app, exact versions via `bunfig.toml`.

- Root `package.json` — repo tooling only (biome, lefthook, typescript/vue-tsc, vitest/jsdom/testing-library, `@playwright/test`, drizzle-kit, `@tsconfig/node26`). Everything root-owned runs from the root: scripts, `vite.config.ts`, `vitest.config*.ts`, `playwright.config.ts`.
- `client/package.json` — the Vue 3 SPA. Layered (FSD-style): `app/` → `pages/` → `entities/` → `shared/` (add a `features/` layer once a user action is shared by more than one page slice). Dependencies point downward only. Its `dependencies` hold the runtime stack (vue, pinia, vue-router, UnoCSS presetWind4, `hc` from `hono/client`, valibot) **and the build tooling** (vite, unocss, `@vitejs/plugin-vue`, `@vue/tsconfig`), because the client image installs `--production` only.
- `server/package.json` — the Bun + Hono API's runtime deps: `hono`, `valibot`, `drizzle-orm`, `wretch`. Layered: `views/` (Hono controllers + valibot contracts, auth middleware) → `app/` (use-cases) → `domain/` (drizzle entities/schema, search-provider interface, session) ← `infra/` (db, env, repositories).
- `e2e/` — Playwright browser tests (`builders/`, `fixtures/`, `mocks/`, `page-objects/`, `tests/`).
- `server/e2e/` — server HTTP e2e, run by `test:server`: real requests through `app.request` against a migrated `:memory:` database.
- `drizzle/` — generated SQL migrations. `data/` — local SQLite db. `public/` — static assets.

## Commands

```sh
bun install          # installs every workspace into a hoisted root node_modules
bun run dev          # vite dev server (client) on :5173, proxies /api → :3000
bun run server       # API server with --watch on :3000
npm run lint         # biome check .   (npm, not bun, for scripts)
npm run format       # biome check --write .
mise run lint:docker # radolint on Dockerfile* (hadolint-compatible, .hadolint.yaml)
npm run test:client  # vitest --run (jsdom; client tests colocated in __tests__/ dirs)
npm run test:server  # vitest --run (node env; server tests + server HTTP e2e)
npm run test:unit    # test:client + test:server
npm run typecheck    # typecheck:server + typecheck:client
npm run typecheck:server  # tsc -p server/tsconfig.json --noEmit
npm run typecheck:client  # vue-tsc -p client/tsconfig.app.json --noEmit
npm run typecheck:perf    # the same vue-tsc run with --extendedDiagnostics
npm run test:pw      # playwright (chromium only; auto-starts dev server on :5173)
npm run test         # unit + pw  (manual full run)
bun run perf:series  # GET /api/v1/series baseline over a real socket; --compare <json> gates p95/rps at 10%
npm run db:generate  # generate migration from schema  (needs DATABASE_URL)
npm run db:migrate   # apply migrations (also runs automatically on server start)
npm run db:studio    # drizzle studio
```

Git hooks are managed by lefthook (`lefthook.yml`, installed via the `prepare` script):

- pre-commit: `biome check --write` on staged files, fixes re-staged (`stage_fixed`); server typecheck when a `server/**/*.ts` file is staged, client `vue-tsc` when a `client/**/*.{ts,vue}` file is staged; `radolint` when a `Dockerfile*` is staged (or on both Dockerfiles when `.hadolint.yaml` is).
- pre-push: `test:server`, `test:client`, `test:pw` as parallel jobs.

`npm run typecheck` runs the server `tsc` project and the client `vue-tsc` project. `typecheck:client` follows `AppType` into the server graph, which is intentional: the `hc` client depends on exactly that graph, so `client/tsconfig.app.json` also includes `bun-types` to resolve `bun:sqlite`.

## Path aliases & imports

- Client: `@/*` → `client/*`; **`@/server/*` → `server/domain/*`** — the client imports server domain types through this alias. Keep domain entities dependency-free so both sides can use them. **`@server/*` → `server/*`** is for the type-only `AppType` / per-resource app types; never import server runtime code from the SPA.
- Server: `@server/*` → `server/*` (`@server/domain`, `@server/infra`, `@server/views`, `@server/app`, `@server/shared`; see `server/tsconfig.json`). The shared prefix lets `vue-tsc` follow the server graph without colliding with client `@/*` paths.
- Import order is enforced by Biome's `organizeImports` (`assist` in `biome.json`): `node:*`/bun, external, internal (`@/...` in FSD layer order: `@/app`, `@/features`, `@/entities`, `@/shared`), then relative. Alphabetized. Run `npm run lint` / `npm run format` before committing — the pre-commit hook fixes and re-stages staged files.

## Server conventions

- Routes are Hono controllers under `/api` (see `server/views/http/app.ts`); request validation uses valibot contracts in `*.contract.ts` files. **Every controller is one chained expression** (`new Hono().use(...).get(...).post(...)`) and the root chains its `.route()` calls — statement-form registration is invisible to `hc`. Handlers pass an explicit status (`c.json(row, 200)`, `c.body(null, 200)` for empty bodies).
- Error bodies are `{ error: { code, message, details? } }` (`server/views/http/error.ts`). Validation failures answer **422** with normalized `{ path, message }[]` details; guards answer 401; private/unknown rows answer 404; `hc` narrows by status.
- Auth is the `auth-session` cookie via `hono/cookie`, with `requireAuth` / `requireAdmin` middleware (`server/views/auth/`). `getSession` takes the Hono `Context` and rotates the session inside the guard; image requests pass `{ rotate: false }`.
- Hono matches routes in registration order: register `/views` **before** `/:id` (both movie and series).
- `server/views/http/app-type.ts` is type-only. It exports one `*AppType` per controller (plus the whole `AppType`) and merges the global 401/500/503 envelopes with `ApplyGlobalResponse`, so `hc` sees guard/error responses. The client builds a separate `hc` client per resource.
- Env vars are valibot-parsed at import time in `server/infra/env` — the server throws without `DATABASE_URL` and `OMDB_URL`.
- Drizzle schema lives in `server/domain/entities/`; after changing it run `npm run db:generate` and commit the migration in `drizzle/`. Migrations apply automatically on server boot.
- Row ids are UUIDv7 (`newId()` in `server/shared/id.ts`), so sorting by id is creation order. Rows created before that are v4; `bun run db:backfill-ids` rewrites them (dry run by default, `--yes` writes). Stop the API first: it moves every id and reference in one transaction, copies posters to the new ids and deletes the old files. It is idempotent, keeps session ids (nobody logs out), and must be rerun after restoring a backup that still carries v4 ids. The API image ships the same script as `build/backfill-ids.js`; with the service stopped, `docker compose run --rm api bun build/backfill-ids.js --yes` runs it against `/data`.
- Search is backed by external OMDB (`OMDB_URL`) behind the `SearchProvider` interface (`server/domain/search-provider`, impl in `server/infra/repositories/search-repository/search-providers`).

### Posters

Posters are stored locally and served from `/images/`.

- **DB split:** `poster` holds the public path (`/images/<id>.<ext>`), `posterSource` holds the original remote URL. Create/update requests still send the _remote_ URL in `poster`; the repository maps it via `posterFieldsFor`/`posterUpdateFor` (`server/infra/repositories/poster-fields.ts`). Changing `posterSource` unlinks the stale file, so switching source re-downloads. Replaying an **unchanged** source is a no-op: the stored path is the corrected one (`<id>.png` for a URL without an extension, say) and re-guessing it would point the row at a file that was never written.
- **Manual upload.** The edit form sends the record fields and a picked file in one request: `PATCH /api/v1/movie/:id/poster` (series mirrors it), multipart with a JSON `data` part validated against the same patch contract and a `file` part. The extension comes from the bytes (`file-type`), never from the file name or the declared MIME; the image allowlist, end-marker check and `IMAGE_MAX_BYTES` cap match the downloader. The row gets the local path and `posterSource` becomes `null` — a manual poster has no origin to re-download from. URL-only saves keep using the JSON `PATCH`.
- **No eager downloads.** Files are fetched lazily on the first request for the path. nginx serves hits straight from the mounted volume and proxies misses to `/images/:fileName` (`server/views/http/image/`), which downloads, stores and serves them in one response. A miss without a valid session (or with a remembered failure) redirects `302` to `posterSource` with `no-store`. `DELETE /api/v1/poster/:id` drops the file and keeps the path, so the next view downloads again; it answers `409` when the row has no source (a manual poster owns its only copy).
- **Files:** flat `IMAGE_DIR/<recordId>.<ext>`, written to a unique `<id>.<ext>.<uuid>.tmp` name and renamed into place, so two requests for one cold miss cannot clobber each other. Extension comes from the response content type, and the row is patched if it differs from the guessed one.
- **Guardrails** (`poster-fetcher.ts`): http(s) only, private/loopback addresses rejected on every redirect hop, image content-type allowlist, `IMAGE_MAX_BYTES` cap enforced while streaming, 4 s per attempt / 10 s total, 3 attempts with backoff, and `Content-Length` plus JPEG/PNG end-marker checks (a truncated JPEG still decodes, so decoding is not a sufficient check). Concurrent requests for one URL are deduped and capped at 3 in flight; a failure is remembered for 10 minutes. Addresses are resolved once for the check and again by `fetch`, so a rebinding host can still slip through — accepted, since planting a poster URL already needs an authenticated write.
- `IMAGE_FETCH=off` disables downloads entirely. `DELETE /api/v1/admin/images/orphans` removes files no row references and returns the count. It also sweeps `.tmp` files older than 10 minutes (a fresh one belongs to a save in flight) and every `.jpeg`, which no code path writes since `jpeg` is normalized to `jpg`.
- **Reads are unauthenticated** — `/images/<id>.<ext>` needs no session, including posters of `private` records. That is the trade for nginx answering hits from disk.
- **Backups are DB-only** (`/api/v1/admin/backup`), so a restore on another machine re-downloads each poster on first view. Restoring localizes rows from a backup taken before the column split, where `poster` still held the remote URL.

### Offsite backup

The database is also copied to Firebase Realtime Database as JSON: the payload of
`GET /api/v1/admin/backup` verbatim (raw rows, so `passwordHash` travels with it), written under
`/backups/<YYYY-MM-DD>`. The key is the UTC day, so a second run that day overwrites it; Realtime
Database keys cannot contain `.`, which rules out a finer timestamp. After a successful write the
endpoint lists the tree with `shallow=true` and deletes everything past the newest 14 keys; a prune
failure is logged and does not fail the run.

- `POST /api/v1/backup/offsite` is the machine route: timing-safe `Authorization: Bearer $BACKUP_TOKEN`
  in its own plugin, so the token can never reach `/admin`. `POST /api/v1/admin/backup/offsite` is
  the same use-case behind the admin cookie, for the button on `pages/admin/backup`, and
  `GET /api/v1/admin/backup/offsite` lists the retained keys for that page.
- Firebase auth is a service-account key → RS256 assertion → OAuth2 access token, cached until a
  minute before expiry and sent in a header (never `?access_token=`). Database rules stay deny-all:
  the access token is admin-scoped and bypasses them.
- `FIREBASE_DB_URL`, `FIREBASE_SERVICE_ACCOUNT_B64` (base64 of the JSON key, so the PEM newlines
  survive env) and `BACKUP_TOKEN` (16+ chars) are all optional; until all three are set the routes
  answer `503`. Compose passes unset values as empty strings, which the env schema reads as absent.
- The upload is inline: a failure answers `502` with the upstream reason and nothing is written to
  disk. Scheduling lives outside the app — a host crontab `curl -fsS -X POST … -H "Authorization: Bearer …"`.

### Attribution and visibility

- Every movie/series has a required `createdBy` (set from the session on insert, never accepted from the client) and a required `createdAt` (UTC ISO-8601, set by the server on insert, never accepted from the client). `createdBy` references `user.id`; the schema declares the foreign key but SQLite enforcement stays off (`server/infra/db/db.ts` sets `PRAGMA foreign_keys = OFF`), so the server validates references itself. Rows created before the column existed carry the migration timestamp.
- `private=false` rows are shared: any authenticated user may read, edit and delete them. `private=true` rows belong to their creator alone: other users, **including admins**, get `404` from every record route, poster upload and poster re-download. There is no admin override in the API.
- `createdBy` changes only when a user claims a global row by flipping it to For Me (the editor becomes the creator) or through the admin attribution page (`/admin/attribution`, `GET/PATCH /api/v1/admin/attribution`). That page lists shared rows only and supports bulk + per-row reassignment. A private row must be made Global by its owner before an admin can move it.
- `GET /api/v1/user` is the name directory (`id` + `username`) for attribution labels. `GET /api/v1/user/current` still returns the full session user.
- The creator and the added date are displayed only in the details (view) mode. The add and edit forms do not show the `Added by` field; the edit form only hints that making a global row private claims it.
- The home added-by filter is hidden by default; the filter button on the line below the toolbar shows/hides its chips, and hiding it clears the creator filter. Sort and filter buttons share the left end of that line; tag chips follow them without a label. Entering For Me clears the creator filter. The sort button cycles season → title → rating → add date; Add date is newest first with the title as tie-breaker.
- Import is admin-only: new rows get the importer as creator and the current time as `createdAt`; existing rows keep theirs, and old `userId` values in the import JSON are ignored. Full backup/restore remains a server-owner exception and still includes other users' private rows; a legacy backup maps `userId` → `createdBy`, assigns ownerless rows to the first admin in the backup, gets the restore time as `createdAt`, and drops the retired `recommendedBy` key.

### Games

Private-only game library, designed in [`doc/games.md`](doc/games.md).

- `game` rows are owner-scoped: there is no `private` column, `getAll` filters on `createdBy`, and every record route (poster upload and re-download included) answers `404` to another user, admins too. Like movies/series, a required server-set `createdAt` (UTC ISO-8601) is shown on the details page; the page sort cycles rating → year → title → add date, newest first.
- Search is server-proxied RAWG behind `GameProvider`; `RAWG_IO_API_KEY` is optional and only `GET /api/v1/game/search` answers `503` without it. Selecting a result opens a prefilled add modal (manual add opens the same modal empty); the row is created first and a picked poster follows through `PATCH /:id/poster`.
- `(createdBy, extId)` is unique, so one user cannot add the same RAWG game twice; NULLs stay distinct, so manual duplicates remain possible. A duplicate answers `409`.
- `released` drives the derived Upcoming chip; the repository derives `year` from it. `plays` is a JSON array, and the `played*` columns are its denormalized last play, written only by `appendPlay` / `clearPlays`.
- `rating` is a 0–10 score seeded on add from RAWG (community score ×2, else Metacritic ÷10, rounded to one decimal) and editable afterwards; the raw provider values stay in `extra`.
- Game posters use the same local pipeline, orphan sweep and backup localization as movies/series.

## Client conventions

- API calls go through `client/shared/api/*`: `client.ts` exposes `apiFetch` (clears auth state on 401/403) and `createClient<T>(baseUrl)`, which wraps `hc<T>` typed against the matching `*AppType`. `request.ts` turns `!ok` responses into `ApiError { code, message, status, details }`; pages keep `try/catch` + `getMessage`.
- `server/e2e` drives real requests through `app.request`; controller unit tests call `app.request` too and stub guards with Hono middleware. Socket-level tests and the perf bench use `Bun.serve({ port: 0, fetch: app.fetch })`.
- Pages are FSD slices with an `index.ts` public API; `client/app/router.ts` imports page components only through it. `pages/admin` is a slice group (`pages/admin/<page>/ui/<page>.vue`) because the admin routes are independent pages sharing one shell.
- `shared/ui` has one deliberate exception to "no business logic in shared": `Details`, `EditForm` and `MarkAsViewed` are the shared movie/series presentation and know attribution, poster and OMDB rules. `entities` may not import each other, so this copy is preferred over duplication; keep new domain components out of `shared`.
- App-wide layout lives in `app/` (`app/ui/navbar.vue`); `shared/ui` holds only context-free components.
- `VITE_SEARCH_URL` is a build-time env used for external search links.
- `client/shared/lib/poster.ts` mirrors the server's `IMAGE_MAX_BYTES` default for the upload pre-check; the server contract enforces the real cap.
- UnoCSS with presetWind4; custom breakpoint `zf: 380px` defined in `vite.config.ts`.

## Deployment

`docker-compose.yml` runs two services: `api` (Bun, SQLite volume at `/data`, posters at `/data/images` via `IMAGE_DIR`) and `webapp` (nginx serving `dist/`, proxying `/api/` to the api service via `client/nginx.conf` template with `$PORT`/`$API_SERVER`). The webapp also mounts `./data/images` read-only at `/usr/share/nginx/html/images`, so nginx answers poster hits itself. Client image needs the `VITE_SEARCH_URL` build arg.

Neither image ships `node_modules` (the API runtime copies only `build/` + `drizzle/`, the webapp `dist/` + `public/`), so the install stages are where the workspace split pays off:

- `Dockerfile` installs `--filter ./server --production --omit=peer`: ~24 MB instead of ~387 MB. `--omit=peer` matters because `drizzle-orm` peers on `typescript` and `bun-types`, and `bun build` inlines everything the server imports.
- `Dockerfile.client` installs `--filter ./client --production --omit=peer`: ~89 MB instead of ~387 MB. That is why vite, unocss, `@vitejs/plugin-vue` and `@vue/tsconfig` sit in `client`'s `dependencies` rather than `devDependencies`; test tooling stays root-owned and never enters the image.
- Both copy `bunfig.toml` into the install stage: `linker = "hoisted"` is what lets the root `vite.config.ts` resolve client-owned packages.

Local posters live in `data/images/`, which is gitignored and excluded from the Docker build context (`data/` in `.dockerignore`).

<!-- hono-cli:start -->
## Hono CLI

- Verify changes with Hono CLI instead of a browser or curl: `bunx hono request <path>`, `bunx hono batch -` for flows. Run `bunx hono --help` first.
<!-- hono-cli:end -->
