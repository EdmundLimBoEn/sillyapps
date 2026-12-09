# sillyapps.co

Landing page for [sillyapps.co](https://sillyapps.co). Edmund Lim's list of small free apps. One page and a waitlist. Not a store and not a blog.

The static files live in `site/`. The waitlist API lives in `functions/`. There is no build step.

## Preview locally

Static page only, from the repo root:

```sh
python3 -m http.server 8787 --directory site
```

Open [http://127.0.0.1:8787](http://127.0.0.1:8787). That server does not run Pages Functions, so the form cannot save signups.

To exercise the waitlist API and admin board, copy `.dev.vars.example` to `.dev.vars`, then:

```sh
npx wrangler d1 migrations apply sillyapps-waitlist --local
npx wrangler pages dev
```

That serves on [http://127.0.0.1:8788](http://127.0.0.1:8788) by default. Open `/admin` and paste `dev-waitlist-token` from `.dev.vars`. Local D1 uses the `database_id` in `wrangler.jsonc`. That is enough for `wrangler pages dev`.

Checks (Node.js and Python 3 with SQLite are required for the regression tests):

```sh
node scripts/check-site.mjs
node scripts/test-waitlist.mjs
```

## How the waitlist works

The form on the home page POSTs JSON to `/api/waitlist` (`functions/api/waitlist.js`).

The function:

1. Reads JSON (or a regular form body).
2. Rejects a missing or malformed email.
3. Treats a filled hidden `company` field as spam and returns success without writing a row.
4. Inserts into the D1 `waitlist` table. The email is the primary key, so a repeat signup is a no-op.

Name is optional. Duplicate emails stay one row. The page tells people their address is only used for a launch note.

Edmund exports later with a GET. Launch mail itself is out of scope.

### Export signups

After Jeremy sets `WAITLIST_ADMIN_TOKEN`:

```sh
curl -fsS -H "Authorization: Bearer $WAITLIST_ADMIN_TOKEN" \
  https://sillyapps.co/api/waitlist > waitlist.csv
```

JSON instead of CSV:

```sh
curl -fsS -H "Authorization: Bearer $WAITLIST_ADMIN_TOKEN" \
  "https://sillyapps.co/api/waitlist?format=json"
```

If the secret is unset, that route returns 404 on purpose.

CSV columns are `email,name,created_at,emailed,note`. `emailed` is `1` or `0`. JSON includes those fields plus the filtered `count`, overall `total`, and a 7-day `days` series. Both JSON and CSV return one page: `limit` defaults to 100 (maximum 100), and `offset` defaults to 0. Invalid pagination returns 400. JSON provides `limit`, `offset`, and `next_offset` (null on the last page); CSV provides `X-Next-Offset` (empty on the last page). Keep filters unchanged and follow the next offset to export every page, omitting repeated CSV headers. Rows are ordered by creation time then email; changes to the waitlist between requests can shift offsets. The board has Previous/Next controls and downloads only the current page. Search with `q`, `from`, `to` (YYYY-MM-DD), and `emailed=0|1`.

## Waitlist admin

The board is at [https://sillyapps.co/admin](https://sillyapps.co/admin). It is not linked from the home page. Use the same `WAITLIST_ADMIN_TOKEN`. Do not add another secret.

Paste the token on `/admin`. A successful login sets an HttpOnly `waitlist_admin` cookie (`SameSite=Strict`, `Secure`, `Path=/`) containing a random 32-byte session ID. Only its SHA-256 hash is stored in D1, with a 12-hour expiry. The board can search, filter by date, export CSV or JSON, toggle **emailed**, edit a note, and delete a row. Logout deletes the session from D1 and clears the cookie. Expired sessions are cleaned up on login and logout. Existing token cookies are rejected; log in again.

Cookie login requires `migrations/0003_admin_sessions.sql`. Session timestamps are Unix milliseconds. Bearer-token API access remains available.

Public signup is unchanged. The form still POSTs JSON to `/api/waitlist`. A filled honeypot is dropped. Production also caps POSTs per client IP (8 per fixed 10-minute window, shared through D1). Repeat emails stay one row. Admin authentication allows 20 failed attempts per fixed 10-minute window. Both limits require `migrations/0004_rate_limits.sql`, store only purpose-prefixed SHA-256 IP hashes, and clean up windows older than a day during requests. Limiter database errors allow signup to proceed but deny admin access with 503.

### Apply the emailed and note columns

Jeremy: apply the new remote migration, then push `main`. CI already deploys from the repo root.

```sh
npx wrangler d1 migrations apply sillyapps-waitlist --remote
```

That runs `migrations/0002_waitlist_admin_fields.sql`. Existing rows stay. `emailed` defaults to `0`. `note` is empty. If Wrangler reports no pending migrations, the columns are already on the remote database.

The bearer-token API can still list, search, export, and delete before migration 0002. Toggles and notes require migration 0002; browser login requires migration 0003.

Admin API (same token as export):

```sh
# JSON list
curl -fsS -H "Authorization: Bearer $WAITLIST_ADMIN_TOKEN" \
  "https://sillyapps.co/api/waitlist?format=json&q=ada"

# Toggle emailed / set a note
curl -fsS -X PATCH -H "Authorization: Bearer $WAITLIST_ADMIN_TOKEN" \
  -H "content-type: application/json" \
  -d '{"email":"ada@example.com","emailed":true,"note":"sent launch mail"}' \
  https://sillyapps.co/api/waitlist

# Delete a row
curl -fsS -X DELETE -H "Authorization: Bearer $WAITLIST_ADMIN_TOKEN" \
  "https://sillyapps.co/api/waitlist?email=ada@example.com"
```

## Add an app card

Copy an `<article class="app-card">` in `site/index.html`. Keep the same fields:

- `data-app` as a stable id
- no per-app accent colour; cards are monochrome by design
- name, one-line `pitch`, blurb, platform badges (`notes`)
- a primary download button for apps with a release link, or a waitlist button that points at `#waitlist`
- an optional `btn-ghost` GitHub link when the source is public

Snippets links directly to its latest GitHub DMG release. For apps still on the waitlist, Edmund will mail waitlistees when a real link exists. Do not add TestFlight or other store download links; App Store links are allowed only for released apps.

Bump the `app-index` number (`01`, `02`, `03`, then `04`). Add a matching `SoftwareApplication` block in the JSON-LD script if the app should show up in search rich results.

## Deploy on Cloudflare Pages

Jeremy owns production deploy for project `sillyapps` and domain `sillyapps.co`. DNS is out of scope. Previous deploys were a direct upload of `site/` only. This revision adds Pages Functions, so deploy from the repo root. A `site/`-only upload will not include `/api/waitlist`.

### 1. Create the D1 database

```sh
npx wrangler login
npx wrangler d1 create sillyapps-waitlist
```

Copy the printed `database_id` UUID into `wrangler.jsonc` in place of `00000000-0000-0000-0000-000000000000`. Keep the binding name `DB` and the database name `sillyapps-waitlist`.

### 2. Apply the schema on the remote database

```sh
npx wrangler d1 migrations apply sillyapps-waitlist --remote
```

That creates table `waitlist` (`email`, `name`, `created_at`) and, on later revisions, adds `emailed` and `note`.

### 3. Bind D1 to the Pages project

`npx wrangler pages deploy` from this repo reads `wrangler.jsonc` and should attach `DB`. If the dashboard still shows no D1 binding after a deploy:

1. Open Workers & Pages → project `sillyapps` → Settings → Bindings.
2. Add a D1 binding.
3. Variable name `DB`.
4. Database `sillyapps-waitlist`.
5. Redeploy.

Use the same binding in Production. Add it on Preview too if preview URLs should accept signups.

### 4. Set the export secret

Pick a long random token. Do not commit it.

```sh
echo "your-long-random-token" | npx wrangler pages secret put WAITLIST_ADMIN_TOKEN --project-name sillyapps
```

No other secrets are required. Turnstile is not wired, so there is no Turnstile site key to create. The form uses a honeypot instead.

### 5. Deploy

From the repo root, with `main` checked out:

```sh
npx wrangler pages deploy
```

`wrangler.jsonc` already sets project name `sillyapps` and output dir `./site`. To be explicit:

```sh
npx wrangler pages deploy --project-name sillyapps --branch main
```

Do not run `npx wrangler pages deploy site`. That uploads the asset folder without the root `functions/` directory.

### Git-connected project

If the Pages project is connected to `EdmundLimBoEn/sillyapps`, use:

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Framework preset | None |
| Build command | leave empty |
| Build output directory | `site` |
| Root directory | `/` |

Functions still come from `/functions` at the repo root, not from `site/`. Each push to `main` publishes production. Bindings in `wrangler.jsonc` apply on that deploy. Still run the D1 create and migration commands once. Still set `WAITLIST_ADMIN_TOKEN`.

### Custom domain `sillyapps.co`

The apex domain should already be attached to project `sillyapps`. After a successful deploy, `https://sillyapps.co` serves `site/` and `https://sillyapps.co/api/waitlist` serves the function. Preview hostnames stay on `*.pages.dev`. Keep production on `main`.

### Confirm production

1. Open `https://sillyapps.co` and submit the form with a real email you control.
2. Confirm the success message.
3. Export with the curl command above and check that the email is in the CSV.

If submit returns "Could not join right now", the D1 binding or the remote migration is missing. Check Bindings, then rerun `npx wrangler d1 migrations apply sillyapps-waitlist --remote`, then redeploy.
