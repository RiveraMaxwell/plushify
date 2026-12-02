# Cloud saves — as built

Implementation reference for the Riverify cloud saves (client + server + vault). Companion docs:

| Doc | What it is |
|---|---|
| **this file** | what exists today: identity, lifecycle, API, caption table, config, deploy, limits, gaps |
| [`CLOUD_SAVE_DESIGN.md`](./CLOUD_SAVE_DESIGN.md) | the pre-implementation design (plan). Where it drifted, see [§14](#14-known-gaps-and-drift) |
| [`../../cloud/README.md`](../../cloud/README.md) | server runbook: storage modes, API table, VPS facts |
| [`CLOUD_SAVES_REMOVAL.md`](./CLOUD_SAVES_REMOVAL.md) | how to take the whole feature back out |

## 1. What exists

| Piece | Path | Notes |
|---|---|---|
| Client | `app/src/cloud/` | `config.ts`, `client.ts`, `meta.ts`, `thumbnail.ts`, `CloudSavePanel.tsx`, `CloudImportPanel.tsx`, `cloud.css`, 3 test files |
| Server | `cloud/` | `main.ts`, `server.ts`, `store.ts`, `telegram.ts`, `validate.ts`, `zip.ts`, `retention.ts`, `errors.ts`, `cloud.test.ts` |
| Deploy | `cloud/deploy/` | `riverify-cloud.env(.example)`, `riverify-cloud.service`, `riverify-tunnel.service` |
| Deploy tool | `cloud/vps.mjs` + `cloud/.vps.json` | pushes files / restarts units over the VPS MCP endpoint |
| Zero deps | — | Node ≥ 22.18 runs the TypeScript directly (type stripping). No `node_modules`, no build step. |

## 2. Mental model

Three things are called "id". Keeping them apart is the whole design:

| Name | Where it comes from | What it is | Secret? |
|---|---|---|---|
| **local project id** | `crypto.randomUUID()` in the app | Dexie primary key, `/workspace/:id`, snapshots | No (it is in the URL) |
| **cloud id** | the server (`newCloudId()`) | 26-char Crockford base32; **the only credential** (no accounts) | **Yes** |
| **storage key** | the server | `${cloudId}/v${n}`, `${cloudId}/thumb` | Internal (never sent to clients) |

A save, end to end:

```
browser (Showcase → Cloud save)            VPS (node, cloud/server.ts)              Telegram private channel (forum)
────────────────────────────────           ──────────────────────────────           ────────────────────────────────
createProjectArchive(project) ─┐
cloudMeta(project)             ├─ POST /v1/projects ─► validateUpload (zip+sha256)
                               │   x-filename, x-meta  store.put(key, bytes,'file', caption)
                               └──────────────────────────────────────────────► sendDocument ─► FILE  topic (caption table)
                               ◄─ 201 {cloudId, version, meta, …}
PUT  …/:id            ──────────────────► v2 stored, v1 superseded
                                          store.move(v1, 'backup')  ────────────► re-post stored file_id into BACKUP
                                                                                  + deleteMessage(v1)   [zero upload bytes]
PUT  …/:id/thumbnail  ──────────────────► PNG magic only                ────────► sendPhoto  ──► THUMB topic
POST …/:id/restore    ──────────────────► new version from stored ref  ────────► sendDocument(file_id) ─► FILE
                                          {restoredFrom, version:n+1}
DELETE …/:id          ──────────────────► deleteMessage per version+thumb + drop row
GET  …/:id/file       ◄────────────────── bytes (sha256 re-verified before send)
GET  …/:health        ◄────────────────── {ok, mode, projects, busy, queued, retentionDays}
```

Every upload body is a `.riverify` archive — the exact bytes **Export project** would have produced
(`createProjectArchive`), so a cloud save and a local export are byte-identical for the same document.

## 3. Identity

### 3.1 The local project id (workspace UUID)

`crypto.randomUUID()` — 122 random bits, hyphenated, e.g. `51d9c829-6b1f-4f27-9a3c-2f0f1d5c7e11`.

| Minted by | File |
|---|---|
| `createProject()` | `app/src/types/project.ts:267` |
| `duplicateProject()` | `app/src/persistence/duplicateProject.ts:18` |
| `.riverify` (zip) import | `app/src/persistence/riverifyArchive.ts:128` |
| `.riverify` (JSON) import | `app/src/persistence/projectImport.ts:51,58` |

The last three **replace** an id that already exists in the file, on purpose: `saveProject` is a
Dexie `put()`, so honouring an archived id would silently overwrite an unrelated local project.

Routing:

```
/workspace/:documentId   route App.tsx:925, page component Editor (App.tsx:804)
  → useDocumentSession(documentId)      app/src/hooks/useDocumentSession.ts:49
  → getProject(id)                      app/src/persistence/database.ts  (Dexie `projects`)
  → debounced saveProject() on every edit (180 ms), auto-snapshot every 60 s
```

Same id keys autosave, undo snapshots and the dashboard list.

### 3.2 The cloud id

```ts
// cloud/server.ts:369
crypto.getRandomValues(new Uint8Array(16))  →  26 chars of '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
```
≈ 128 bits of entropy; `I`, `L`, `O`, `U` excluded so an id can be read aloud. Collisions are
re-rolled (`while (projects.has(cloudId)) cloudId = newCloudId()`). It is the capability: whoever has
the id can read, replace **and delete** the save. Logs therefore print only 6 characters
(`short(cloudId)`); the full id does appear in the vault caption, but that caption only ever lands in
your own private channel.

### 3.3 Why the workspace UUID is *not* the cloud id

| Reason | Detail |
|---|---|
| It leaks from the URL | `/workspace/<uuid>` sits in history, screenshots, support tickets, snapshot ids. Making it the key would mean anyone who saw a workspace URL could wipe the cloud save. |
| It is not stable | Imports and duplicates re-mint it, so two machines holding the same plush would still collide on *different* ids — the link is what carries identity today. |
| Revocation would break | `DELETE` + save again would rebuild the *same* id, resurrecting old shared links. A fresh `cloudId` per save keeps dead links dead. |
| Exports would carry it | The archive already embeds the document's `id`; if that id were the key, every handed-out `.riverify` would be a write credential. |

So the UUID travels only as **caption metadata** (`Project UUID` row, `x-meta` header) — display
only, never a key, never an auth check.

### 3.4 Where the local→cloud mapping lives

`localStorage` on the origin, deliberately not in the document (no Dexie migration, no archive field,
so removal leaves nothing behind):

| Key | Shape |
|---|---|
| `riverify.cloud.invite` | the invite code, typed once per browser |
| `riverify.cloud.copies` | `{ "<localProjectId>": { cloudId, version, savedAt, thumbnail? } }` |

`app/src/cloud/config.ts` owns both. Opening a shared link on `/import` re-remembers the mapping for
the *imported* copy, so later "Update cloud copy" edits that same save instead of forking a new one.

### 3.5 The share link

```ts
cloudLink(cloudId) === `${location.origin}/import?cloud=${cloudId}`   // config.ts:72
```
`parseCloudId()` accepts a bare id, that link, or any text containing a 26-char Crockford id
(case-insensitive). No route was added for sharing; `/import` already exists.

## 4. Lifecycle

| Action | Client | Server | Vault (Telegram) |
|---|---|---|---|
| **Save** (first time) | `createProjectArchive` + `cloudMeta` → `POST /v1/projects` | `validateUpload`, mint `cloudId`, `VersionRow v1`, `ProjectRow` in the `Map` | `sendDocument` → `file` topic, caption = table |
| **Update** | `PUT /v1/projects/:id` (same body) | `v(n+1)` stored; previous row kept; retention applied; returns `{version, dropped}` | new `sendDocument` → `file`; **old** message re-posted as `file_id` into `backup`, then deleted |
| **Restore** | `POST …/restore {version}` | new version pointing at the *same* `ref`; returns `{version, restoredFrom}` | `sendDocument(file_id)` → `file` — no bytes uploaded |
| **Preview** | `PUT …/thumbnail` (PNG bytes) | magic-byte check, `thumbnailKey = <id>/thumb` | `sendPhoto` → `thumb` topic |
| **List** | `GET …/versions` | `versionSummary()` strips `key`/`ref` | — |
| **Download** | `GET …/file[?version=n]` | re-verifies `sha256` before answering; `x-riverify-sha256` header | download via `getFile` |
| **Delete** | `DELETE …/:id` | `deleteMessage` per version + thumb, drop the row | — |
| **Sweep** | — | every 6 h (`sweep: true` in `main.ts`) re-runs retention over every project | expired versions deleted |

Retention rule (`cloud/retention.ts`, pure, one test):

1. keep the current version, always;
2. keep the newest *previous* version, even if older than the window (one rollback always exists);
3. keep anything inside 30 days;
4. drop the rest.

Locked archives (`.riverify` with the `RIVERIFY3` header) are stored as opaque bytes: no name,
no metadata, no thumbnail, and `PUT …/thumbnail` is skipped by the client. The cloud import panel
refuses a locked save — the import screen has no unlock prompt yet.

## 5. Server data model

```ts
// cloud/server.ts
interface VersionRow {
  version: number
  key: string          // "${cloudId}/v${n}"
  ref: string          // opaque storage handle: a Telegram file_id. Never sent to clients.
  name: string; filename: string; bytes: number; sha256: string; hasPassword: boolean
  createdAt: string
  meta?: CloudMeta     // caption facts this upload carried
}

interface CloudMeta {           // client-supplied display facts — never a key, never a check
  projectId?: string            // the local workspace UUID
  pieces?: number; colors?: number; pages?: number
  size?: [number, number, number]   // centimetres, length × width × height
}

interface ProjectRow {
  cloudId: string; name: string; bytes: number; sha256: string; version: number
  hasPassword: boolean; createdAt: string; updatedAt: string
  versions: VersionRow[]; thumbnailKey?: string; meta?: CloudMeta
}
```

`describe(row)` is what every read returns:
`{cloudId, name, bytes, sha256, version, versions, hasPassword, thumbnail, meta, createdAt, updatedAt}`
— plus `dropped` on update and `restoredFrom` on restore. A **restore rolls the metadata back too**,
along with the name, bytes and checksum.

Storage abstraction (`cloud/store.ts`): `put(key, bytes, topic?, caption?)`, `putRef(key, ref, topic?,
caption?)`, `move(key, topic)`, `get`, `remove`, `list`. Two implementations — `MemoryStore` (no
Telegram) and `TelegramStore`. `topic` is `file | thumb | backup | log | debug`; only the Telegram
driver acts on it. `caption` rides along so `move()` can re-post a superseded message with its own
table.

## 6. HTTP API

Base URL: `VITE_CLOUD_URL` (client) / `PORT` (server, default 8787). All ids are looked up uppercased.

| Method | Path | Body / headers | Answers |
|---|---|---|---|
| `POST` | `/v1/projects` | archive bytes; `x-filename: name.riverify`, `x-meta` (JSON, ≤512 B), `x-invite` when gated | `201` + `describe()` |
| `PUT` | `/v1/projects/:id` | same, but `x-invite` is not consulted | `200` + `describe()` + `dropped` |
| `GET` | `/v1/projects/:id` | — | `200` + `describe()` |
| `DELETE` | `/v1/projects/:id` | — | `200` `{deleted:true, objects:n}` |
| `GET` | `/v1/projects/:id/file` | `?version=n` optional | `200` bytes, `content-disposition`, `x-riverify-sha256` |
| `GET` | `/v1/projects/:id/versions` | — | `200` `{cloudId, currentVersion, versions:[…]}` (no `key`/`ref`) |
| `POST` | `/v1/projects/:id/restore` | `{version:n}` | `200` + `describe()` + `restoredFrom` |
| `PUT` | `/v1/projects/:id/thumbnail` | PNG bytes | `200` `{thumbnail:true}` |
| `GET` | `/v1/projects/:id/thumbnail` | — | `200` PNG (or JPEG if Telegram re-encoded), `cache-control: private, max-age=300` |
| `POST` | `/v1/projects/lookup` | `{ids:[…]}` (≤100) | `200` `{projects:[…]}` — only the ids that exist |
| `POST` | `/v1/debug` | `{text:"…"}` or plain text (≤8 KiB), invite-protected | `200` `{posted:true}` — note into the `debug` topic |
| `GET` | `/v1/health` | — | `200` `{ok, mode, projects, busy, queued, retentionDays}` |
| `OPTIONS` | any | preflight | `204` + CORS headers |

Error codes (`cloud/errors.ts` → status):

| Code | Status | Raised when |
|---|---|---|
| `invalid_body` | 400 | empty upload, malformed JSON body / debug note |
| `needs_invite` | 403 | `CLOUD_INVITE` set, `x-invite` missing/wrong — upload and debug note only |
| `not_found` | 404 | unknown `cloudId`, unknown version, unknown route |
| `too_large` | 413 | body over the limit (15 MiB upload, 512 KiB thumb, 8 KiB note) |
| `wrong_type` | 415 | not `.riverify` (by filename) / thumbnail not PNG |
| `not_riverify` | 415 | not a zip, no manifest, format version not 4/5 |
| `corrupt` / `bad_checksum` / `zip_bomb` / `bad_entry` | 422 | archive integrity and path rules, download checksum mismatch |
| `rate_limited` | 429 | 20 uploads/IP/day or 300/day global |
| `upstream` | 503 | Telegram unreachable / rejected, queue full |
| `internal` | 500 | anything else (logged, stack printed) |

Error body shape: `{ "error": { "code": "too_large", "message": "…", "limit": 15728640 } }`.
The client (`CloudError`) surfaces `message`/`code` verbatim, so the panels never translate a status.

**Where the invite gate applies**: `requireInvite()` runs on `POST /v1/projects` (create) and
`POST /v1/debug` only. Every route that names an existing save (`PUT`, `DELETE`, `GET`, `restore`,
`thumbnail`) is gated by holding the 26-char cloud id — see gap 4 in [§14](#14-known-gaps-and-drift).
The client sends `x-invite` on every request regardless, so tightening the server needs no client
change.

### Example: create a save

```powershell
curl.exe -H "x-filename: umbreon.riverify" `
  -H "x-invite: <code>" `
  -H "x-meta: {\"projectId\":\"51d9c829-6b1f-4f27-9a3c-2f0f1d5c7e11\",\"pieces\":14,\"colors\":5,\"size\":[24.3,12,30.1],\"pages\":4}" `
  --data-binary "@..\test_file\umbreon.riverify" `
  http://127.0.0.1:8787/v1/projects
```

Response (trimmed — real sha256 and timestamps):

```json
{"cloudId":"3D3S6N01WKCQ0TVEPPDW6ZSZ43","name":"umbreon","bytes":176649,
 "sha256":"…","version":1,"versions":1,"hasPassword":false,"thumbnail":false,
 "meta":{"projectId":"51d9c829-…","pieces":14,"colors":5,"pages":4,"size":[24.3,12,30.1]},
 "createdAt":"2026-10-26T13:05:00.000Z","updatedAt":"2026-10-26T13:05:00.000Z"}
```

## 7. The vault caption (the table)

Telegram's Bot API has no table markup, so the caption is a monospace `<pre>` block with the label
column padded to one width and `parse_mode=HTML` (set in `cloud/telegram.ts`). It is built in
`cloud/server.ts` `caption()` for every `file`/`backup` message; `thumb` messages keep the storage
key as their caption.

| Row | Value | Source |
|---|---|---|
| title line | `<b>Name</b> · vN · 173 KB` | `validateUpload` (document `name`) + `bytes` |
| `Cloud ID` | the cloud id | server |
| `Project UUID` | the local workspace UUID | `meta.projectId` |
| `Pieces` | unique pattern templates | `archiveSummary(project).pieces` |
| `Colors` | fabrics in the material plan | `materialPlan.fabrics.length` |
| `L × W × H` | centimetres, 1 decimal | `dimensionsFromFrameScale(model, scale, frame)` |
| `Pages` | print sheets + cover | `createPrintLayout(…).pages.length + 1` |
| `Saved` | `YYYY-MM-DD HH:MM UTC` | version `createdAt` |

Missing values render as `—`. Rules:

- **The client computes it** (`app/src/cloud/meta.ts` → `cloudMeta(project)`), because the server would
  need the print layout and the coordinate-frame maths to derive it, and it carries neither.
- It travels as the `x-meta` header on `POST`/`PUT`. ≤512 B, JSON, all fields optional.
- The server is **lenient**: a bad field is dropped, a bad header is ignored, and the save still
  succeeds — a caption must never fail an upload. `x-meta: not json` still returns `201`.
- `PUT` without the header keeps the previous table, so an older client cannot blank the vault.
- Locked uploads ignore `x-meta` entirely (the bytes are opaque, so the stats would describe nothing).
- The metadata is **stored per version**, returned by `describe()` and `GET /versions`, rolls back on
  restore, and moves with the message into the `backup` topic (the caption is remembered by the driver
  and re-posted with the `file_id`).

Rendered example (`test_file/umbreon.riverify`, demo `x-meta`):

```
umbreon · v1 · 173 KB
Cloud ID      3D3S6N01WKCQ0TVEPPDW6ZSZ43
Project UUID  51d9c829-6b1f-4f27-9a3c-2f0f1d5c7e11
Pieces        14
Colors        5
L × W × H     24.3 × 12 × 30.1 cm
Pages         4
Saved         2026-10-26 13:05 UTC
```

Caveat: the two id rows are 50 characters wide, so on a narrow phone the UUID row wraps. Values stay
copyable because the token is never broken by the server.

## 8. Preview images

`app/src/cloud/thumbnail.ts` turns `StudioDocument.thumbnail` (the Showcase PNG data URL captured by
`ModelSnapshot`) into something the cloud accepts:

1. only `data:image/png;base64,` inputs are used;
2. the render is drawn onto **white** at 512 → 320 → 192 px until it fits 512 KiB — white because that
   is how it appears on the printed cover, and because Telegram's `sendPhoto` re-encodes to JPEG, where
   transparency would come back black;
3. no canvas / no decode → the raw bytes go, or nothing if they are too big. **A missing preview never
   fails a save.**

Server side: `PUT …/thumbnail` accepts PNG magic bytes only (never decodes an image), stores it in the
`thumb` topic so the vault stays browsable, and `GET …/thumbnail` answers `image/png` — or `image/jpeg`
when Telegram re-encoded it, decided by the magic bytes. The preview is a browsing aid; the archive
stays byte-identical.

## 9. Client

| File | Responsibility |
|---|---|
| `config.ts` | `VITE_CLOUD_URL` gate, invite + copy mapping in `localStorage`, `parseCloudId`, `cloudLink`, `CLOUD_MAX_BYTES` (15 MiB) |
| `client.ts` | `request()` wrapper (invite header, offline → `CloudError('offline')`, server message/code passthrough), `saveCloudProject(cloudId?, bytes, filename, meta?)`, `fetchCloudProject`, `downloadCloudProject`, `listCloudVersions`, `restoreCloudVersion`, `uploadCloudThumbnail`, `deleteCloudProject` |
| `meta.ts` | `cloudMeta(project)` — the caption numbers, computed from the document |
| `thumbnail.ts` | PNG flatten/resize pipeline |
| `CloudSavePanel.tsx` | Showcase inspector: Save / Update, invite field, link + copy, Versions list + Restore, Upload preview, Delete |
| `CloudImportPanel.tsx` | `/import` page: paste link or id (or `?cloud=<id>`), fetch, hand to the normal review screen as a `File` |
| `cloud.css` | panel styling |

**Gating**: every function is behind `cloudEnabled()` (`VITE_CLOUD_URL` non-empty). Without it both
panels render `null` and no request is made — but the code is still in the bundle (it is a runtime gate,
not tree-shaking; see [§14](#14-known-gaps-and-drift)).

**Wiring**:

- `App.tsx` passes `cloud={<CloudSavePanel project={activeProject} />}` into the Showcase inspector
  (`// CLOUD-SAVES` markers), `DocumentTool.tsx` renders it under the export button.
- `ProjectImportWorkspace.tsx` renders `<CloudImportPanel onFile={chooseFile} />` and, on confirm,
  `rememberCloudCopy(imported.project.id, cloud)` — that is what keeps an imported copy linked to the
  cloud save it came from.
- The panel refuses archives over 15 MiB with a message telling the user to export locally instead of
  showing a 413.

## 10. Configuration

Client (`app/.env.local`, gitignored, `*.local`) — a URL, never a secret:

```
VITE_CLOUD_URL=https://chris-narrow-permits-dryer.trycloudflare.com
```

Server (`/etc/riverify/cloud.env`, mode 600 root:root; template `cloud/deploy/riverify-cloud.env.example`):

| Variable | Current value | Effect |
|---|---|---|
| `PORT` | `8787` | bind port (tunnel points here) |
| `CLOUD_INVITE` | `6a963ce1d13c4da87c` | required `x-invite` for every write |
| `CLOUD_ORIGIN` | `https://riverify.app,http://localhost:5173,http://localhost:5199` | CORS allowlist (comma list; unset = no CORS headers) |
| `TELEGRAM_BOT_TOKEN` | set | Telegram mode (unset → in-memory storage) |
| `TELEGRAM_CHAT_ID` | `-1004405889254` | the private vault channel |
| `TELEGRAM_TOPIC_FILE` | `10` | current versions |
| `TELEGRAM_TOPIC_THUMB` | `114` | previews (`sendPhoto`) |
| `TELEGRAM_TOPIC_BACKUP` | `11` | superseded versions |
| `TELEGRAM_TOPIC_LOG` | `12` | one line per save/restore/delete/expiry/error + startup |
| `TELEGRAM_TOPIC_DEBUG` | `13` | `CLOUD_DEBUG=1` request traces, `/v1/debug` notes |
| `CLOUD_DEBUG` | `1` | per-request trace line into the debug topic |
| `CLOUD_RETENTION_DAYS` | — | **not read** (see [§14](#14-known-gaps-and-drift)) |

CORS: allowed headers are exactly `content-type, x-filename, x-invite, x-meta`; methods
`GET, POST, PUT, DELETE, OPTIONS`; `x-riverify-sha256` is exposed. A browser origin missing from the
list gets the first entry as `access-control-allow-origin`, which the browser then rejects — that is why
a new dev port (`5199`, `5174`, …) needs an env edit plus `systemctl restart riverify-cloud`.

## 11. Limits and guards

| Guard | Value | Where |
|---|---|---|
| Upload size | 15 MiB (`MAX_CLOUD_BYTES`), client pre-checks too | `validate.ts`, `config.ts` |
| Inflated size / entries / compression ratio | 40 MiB / 200 / 20× | `validate.ts` (zip-bomb defence) |
| Accepted archive format versions | 4 and 5, schema-3 document only | `validate.ts` |
| Thumbnail | PNG magic bytes, ≤ 512 KiB | `server.ts` |
| Debug note | ≤ 8 KiB, ≤ 3500 chars posted | `server.ts` |
| Concurrency | 3 uploads, queue 16, wait 120 s → `503 upstream` | `Gate` |
| Daily uploads | 20 per IP, 300 global — counted on create and update only; in-process, resets with the process or the day roll | `Quota` |
| Invite | `x-invite` must equal `CLOUD_INVITE` on create + debug note (§14 gap 4) | `requireInvite` |
| Retention | 30 days, keep current + newest previous | `retention.ts` |
| Download integrity | `sha256` re-verified server-side before bytes leave | `sendFile` |

## 12. Deploy

| Item | Value |
|---|---|
| Host | `43.134.176.39` (Tencent Cloud, OpenCloudOS; `ubuntu` user, passwordless sudo) |
| Public URL | `https://chris-narrow-permits-dryer.trycloudflare.com` — a Cloudflare **quick tunnel**: the URL changes if `riverify-tunnel` restarts |
| Bind | `127.0.0.1:8787` |
| Code | `/opt/riverify/cloud/` (owned by `ubuntu`, no `node_modules`) |
| Env | `/etc/riverify/cloud.env` (600 root:root; systemd reads it as PID 1) |
| Units | `riverify-cloud.service`, `riverify-tunnel.service` (both enabled; the tunnel deliberately has no `Requires=` on the server, so restarting the server keeps the URL) |
| Node | `/usr/bin/node` v22.23.3 — native type stripping, no build |

Push files and restart through the VPS MCP helper (`cloud/vps.mjs`, credentials in `cloud/.vps.json`).
Write a steps file (delete it afterwards) and run it:

```json
[
  {"push": "server.ts", "to": "/opt/riverify/cloud/server.ts"},
  {"push": "store.ts",  "to": "/opt/riverify/cloud/store.ts"},
  {"push": "telegram.ts","to": "/opt/riverify/cloud/telegram.ts"},
  {"service": {"unit": "riverify-cloud", "action": "restart"}},
  {"run": "sleep 2; systemctl is-active riverify-cloud; journalctl -u riverify-cloud -n 5 --no-pager"}
]
```

```powershell
cd cloud
node vps.mjs _deploy-steps.json
```

Editing the local `cloud/` files does nothing until they are pushed and the unit restarted. The same is
true of the env: `cloud/deploy/riverify-cloud.env` is gitignored and is only ever a local copy —
`riverify-cloud.env.example` is the committed template, and `/etc/riverify/cloud.env` on the VPS is what
actually runs.

Verify after a deploy:

```powershell
# preflight — proves the CORS allowlist and header list the browser needs
curl.exe -i -X OPTIONS -H "Origin: http://localhost:5173" -H "Access-Control-Request-Method: POST" -H "Access-Control-Request-Headers: x-meta" https://<tunnel>/v1/projects
curl.exe https://<tunnel>/v1/health
```

Ops:

```bash
sudo systemctl status riverify-cloud riverify-tunnel
sudo journalctl -u riverify-cloud -f
sudo systemctl restart riverify-cloud
```

## 13. Tests

| Command | Covers |
|---|---|
| `cd cloud && node --test cloud.test.ts` | 16 checks: container validation (checksums, format versions, path traversal, zip bomb, locked header), retention window, create/update/restore/delete round trip, restore re-using the stored ref, superseded version → `backup`, thumbnails PNG-only, invite gate, debug topic, lookup, and the caption table (rows, column alignment, per-version metadata, garbage `x-meta` still `201`) |
| `cd cloud && node verify-real.ts ..\test_file` | every real export in `test_file/` through `validateUpload` |
| `cd app && npx vitest run src/cloud` | 13 tests: `client.ts` headers/params/errors, `config.ts` copy mapping + `parseCloudId`, `meta.ts` numbers, `thumbnail.ts`, both panels |
| `cd app && npx tsc --noEmit && npx oxlint src/cloud && npm run build` | types, lint, production build |

The cloud suite is the only place the API runs end to end (in-memory store, plus a fake store whose refs
differ from keys to mirror Telegram `file_id`s).

## 14. Known gaps and drift

Prototype shortcuts (accepted; also listed in `cloud/README.md`):

1. **Metadata is `Map`s, not SQLite.** A restart forgets every `cloudId`; the Telegram bytes and their
   captions survive but are orphaned. This is the one shortcut that is unacceptable for production.
2. **Quota and gate are in-process** — they reset with the process, and are not shared across workers.
3. **No checksum dedupe**: the same archive uploaded twice makes two saves (only restore dedupes, via
   the stored `ref`).
4. **Auth is "know the id" + a shared invite code**, and the invite only guards *creating* a save
   (plus the debug note): updating, restoring, retitling and deleting an existing save need the
   `cloudId` alone. Anyone holding a `cloudId` can read, replace and delete; a leaked link cannot be
   revoked without deleting the save (which mints a new id next time).
5. **No gallery, no `/cloud/:cloudId` route.** Previews are uploaded and served; nothing lists them.
6. **Locked archives cannot be cloud-imported** — the import screen has no unlock prompt yet.
7. **The quick-tunnel URL rotates** if `riverify-tunnel` restarts; `app/.env.local` then needs an edit.

Drift from [`CLOUD_SAVE_DESIGN.md`](./CLOUD_SAVE_DESIGN.md) (design first, build second — this is the delta):

| Design said | Built |
|---|---|
| `enabled.ts` + `CLOUD_ENABLED` folded at build time, lazy `import()` so a self-host build drops the cloud code | runtime `cloudEnabled()` + static import: the code ships in every bundle, gated at runtime |
| `build:cloud` script, `.env.example`, CI grep over `dist/` | none |
| `CLOUD_RETENTION_DAYS` configurable | hard-coded 30; the env var only appears in the startup log line |
| `CLOUD_MAX_CONCURRENCY`, `CLOUD_QUEUE_MAX`, `CLOUD_QUEUE_WAIT_MS`, `CLOUD_DAILY_IP`, `CLOUD_DAILY_GLOBAL` | fixed 3 / 16 / 120 s / 20 / 300 in code |
| sweeper also deletes orphan vault messages the index does not know | the sweep only prunes versions of *known* projects |
| caption `cloud:<cloudId> v3 · name · size` | the `x-meta` table (§7) |
| `Retry-After: 30` on `503` | not sent |
| `forbidden_origin` rejection | CORS only (spoofable outside a browser, by design) |

## 15. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `Request header field x-meta is not allowed by Access-Control-Allow-Headers in preflight response` | the deployed server predates the header | push `server.ts` to the VPS and restart `riverify-cloud` (§12) |
| `… is not allowed by Access-Control-Allow-Origin` | browser origin missing from `CLOUD_ORIGIN` (or the unit still runs the old env) | add the origin to `/etc/riverify/cloud.env`, restart the unit |
| `The cloud save server is unreachable` (`offline`) | tunnel rotated, server down, no network | check `/v1/health`; update `VITE_CLOUD_URL` if the tunnel URL changed |
| `This cloud save server is invite-only.` (403) | wrong or missing invite code | type it in the Showcase panel (kept in `riverify.cloud.invite`) |
| `That cloud save does not exist.` (404) for an id that worked yesterday | the server restarted and lost its in-memory index (gap 1) | re-upload; the orphaned vault messages stay in Telegram |
| `Daily cloud upload limit reached…` (429) | 20/day/IP or 300/day global | wait for the day roll, or restart the server (counters are in-process) |
| `Cloud saves are limited to 15 MB.` (413) | archive too big | export locally instead |
| `That file is not a Riverify project archive.` / `…accept archive versions 4 and 5 only…` (415) | not a `.riverify` zip, or an older format | re-export from the app |
| `The stored copy does not match its recorded checksum.` (422) | truncated/corrupted object in the vault | re-upload that version |
| `This cloud save is password-protected…` | locked archive | open it from a local file instead |
| `No preview image yet. Riverify captures one while the Showcase is open…` | `StudioDocument.thumbnail` not captured yet | leave the Showcase open a moment, then save again or press "Upload preview image" |
| Caption shows `—` rows | upload came from a client older than `x-meta` (or the project is locked) | save again with the current client; each version gets its own table |
| Caption columns look shifted on a phone | the 36-char UUID row wraps | cosmetic; the values stay copyable |
| A message seems to have lost its table | the previous version moved to the `backup` topic (the caption travels with it) | look in `backup` |
| Vault has objects but the API knows nothing | server restarted (gap 1) | re-upload; SQLite is the fix |
