# Riverify Cloud — plan (Telegram-backed, single-link)

Status: **plan, nothing implemented**. Replaces the earlier Discord-based draft: that one is deleted,
not archived. This document is the whole plan — nothing lives elsewhere.

Storage moved from Discord to **Telegram**; the trust model collapsed to **one link**; version history
is the only backup. Everything from the previous draft that only existed to serve Discord's or the
old key model's problems is gone.

---

## 1. TL;DR

- **One credential.** A cloud project is a random `cloudId`. Anyone who has the link
  (`https://app/cloud/<cloudId>`) can open, replace, lock, unlock-by-password, and **delete** it. That is
  the whole model; keeping the link safe is the user's job.
- **No write key, no recovery code, no accounts, no Google, no operator recovery.** If the user loses
  the link, the copy is gone. The app says this in plain words before the first upload.
- **Password stays optional** (`RIVERIFY3` container): it hides the *content* from Telegram, the
  operator, and anyone holding the link. It does **not** stop that person from replacing or deleting the
  copy — only the link does.
- **Storage is Telegram.** A private channel; one message per version with the `.riverify` document as an
  attachment; one message for the thumbnail. Bot API limits: **50 MB upload, 20 MB download**, so the
  product cap is **15 MiB**.
- **Backup = rolling 30 days of versions.** Old versions stay on Telegram for 30 days, then are deleted.
  The UI lists them; "Restore this version" re-points the project at an old `file_id`, so it costs **zero
  upload bandwidth** (§6.4).
- **Simplest possible server**: one Node process, no dependencies, SQLite index, `fetch` calls to
  `api.telegram.org`, one in-memory byte budget. No queue scheduler, no admin tooling, no mirror jobs.
- **Cloud exists only in the hosted build.** `VITE_CLOUD_URL` unset → the cloud UI is not compiled in.

### 1.1 What was cut from the previous draft

| Cut | Why |
|---|---|
| `writeKey`, recovery codes, key rotation | One link does everything; the user owns the risk |
| Google Sign-In binding, `owner_sub` | Same reason |
| Operator recovery CLI, `/recovery` page, `admin_log` | Cannot verify ownership when the ID *is* the credential; the 30-day version history is the recovery |
| `notes` / `tags` / manual-search metadata | Existed for operator review; nothing to review now |
| R2/Drive cold-storage mirror, `mirror.ts`, `reindex.ts` | One storage system; nightly SQLite copy is the only backup machinery left |
| Origin allowlist + `forbidden_origin` | Spoofable by anything that is not a browser; CORS alone is enough |
| Version retention "last 3" | Superseded by time-based 30 days |
| Thumbnail-per-version message rules, sweeper job | One thumbnail per project; retention deletes orphans on its own pass |
| Integrity levels L0–L3 essay, queue scheduler design, traffic-saver list | Replaced by four lines of rules (§5, §6.5, §10) |

---

## 2. The model

### 2.1 One link, all powers

```
cloudId   26 chars Crockford base32 (128 random bits)   → the ID *is* the credential
password  optional, client-side, never sent             → protects content only
```

| Who | Can |
|---|---|
| Anyone with `cloudId` | Open, download, replace, change thumbnail, delete, list versions |
| Anyone without it | Nothing (no listing endpoint, no enumeration) |
| Telegram | Stores ciphertext or plaintext depending on the password |
| Operator | Same as "anyone with the ID", plus the vault channel; cannot decrypt locked copies |
| Password holder (without ID) | Nothing — the ID is still required to fetch |

Copy that must appear in the upload panel, verbatim:

```
Anyone with this link can open, replace, or delete this copy.
Riverify cannot recover it — keep the link safe, and keep a local .riverify export.
```

### 2.2 Why this is acceptable

It is the same trust model as a "secret URL" paste service: the link is the password. For a plush
project the worst case is someone replacing or deleting a cloud copy — annoying, never dangerous, and
recoverable from the user's local export or from a retained version. Making the user hold a second secret
(write key) produced a worse product: two things to lose, a recovery flow the operator cannot honestly
run, and a UI explaining the difference.

### 2.3 What is explicitly *not* protected

- **Deletion.** Anyone with the link can delete the project. Retained versions die with it.
- **Provenance.** Nothing proves a cloud copy was uploaded by its author; validation only proves the
  bytes form a valid Riverify container (§5).
- **Privacy of unlocked copies.** They sit in the operator's Telegram channel in plaintext. Locking is the
  answer, and the UI says so.
- **Permanence.** Telegram is not a backup service. Assume a copy can vanish.

---

## 3. Telegram as storage

### 3.1 Limits that shape the design

| Limit | Value | Consequence |
|---|---|---|
| `sendDocument` (bot → Telegram) | **50 MB** | Uploads of 15 MiB are comfortable. |
| `getFile` (bot downloads) | **20 MB** | **The hard cap: our product limit is 15 MiB.** A 15 MiB file plus the bot's own re-read stays under 20 MB. |
| `file_id` reuse | Persistent, re-sendable | Dedupe and version restore cost **zero upload bandwidth** (§6.4). |
| `getFile` `file_path` | Valid ~1 hour | The bot re-fetches the path on every download; we never hand a URL to the client. |
| Rate limits | ~1 message/second per chat, 20/minute in a group, 30/second overall | Still faster than the 20 Mbps pipe (§10). One upload per 2 s is plenty. |
| Message delete | Bot can delete its own messages | Retention and delete-with-the-project are one call each. |
| Edit media | `editMessageMedia` supports documents | Not used: a new message per version keeps history simple. |
| Free of charge | Bot API is free | No bill. The cost is the VPS traffic (§10). |

### 3.2 Why 15 MiB (again, with Telegram numbers)

- `getFile` refuses anything over 20 MB. A 15 MiB cap leaves 5 MB of headroom, which matters because the
  bot sometimes reads a file back (verify on read, thumbnail, restore).
- Telegram's own upload ceiling (50 MB) is not the binding number; the **download** one is.
- The cap is `15 * 1024 * 1024 = 15 728 640` bytes, one constant shared by client and server.
- Same escape hatch as before, now a real one: a **self-hosted local Bot API server** raises both limits
  (downloads up to 2000 MB) at the cost of running an extra service with `api_id`/`api_hash`. Do not
  build for it; just keep the cap in one constant so raising it later is one env var.

### 3.3 Vault layout

- One **private channel** created by you; the bot is an admin with `post_messages`, `delete_messages`.
  A channel (not a group) means no member chatter and no message-per-minute group limit.
- One message per version: caption `cloud:<cloudId> v3` (+ name and size when unlocked), the `.riverify`
  as `sendDocument`.
- One message per project for the thumbnail: caption `thumb:<cloudId>`, `sendPhoto`.
- `message_id`, `file_id`, `file_unique_id` are stored in SQLite; the channel itself is never the index
  (that is what the DB is for).
- Deletion = `deleteMessage` for every remembered `message_id`, then drop the rows.
- Retention = a nightly pass that deletes version messages older than 30 days and any message the index
  does not know about (the only "sweeper" left, §6.3).

### 3.4 Risks, stated honestly

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Telegram blocked in a user's country/network | Low–medium | Cloud unusable there | Local-first app keeps working; the feature is optional |
| Bot deleted or token revoked | Low | Files unreachable (they belong to the bot) | Keep the token safe; re-creating the bot loses the vault |
| Channel deleted by accident | Low | Everything gone | Nightly SQLite backup is a list of what was lost; tell users exports are the real backup |
| Telegram changes limits or media policy | Low | Uploads stop | Cap lives in one constant + env var; `store.ts` is swappable (§6.6) |
| Someone finds the link | By design | They can read/replace/delete | Password for content, blunt warning for the rest (§2.1) |
| Bot used as free file hosting | Medium | Channel/account action | 15 MiB cap, format validation, invite code, quotas, delete endpoint |

Telegram is a messenger, not a CDN. Nothing here is a guarantee of permanence; the plan treats it as
"good enough, free, and simple", which is exactly the trade the previous draft hand-waved with Discord.

---

## 4. Format: the cloud copy is the user's file

Nothing new is invented for the cloud. It stores exactly the bytes the user's app produced, so a
downloaded cloud copy and a local export of the same version have the **same `sha256`** and the same
importer.

| Thing | Where it already exists | Note |
|---|---|---|
| Archive v5 writer/reader | `app/src/persistence/riverifyArchive.ts` (`createProjectArchive`, `parseProjectData`) | ZIP + `manifest.json` with per-file SHA-256 + `document/schema-3.json` + `assets/markings/*` + `scenes/*.zip` |
| Import cap | `projectImport.ts` → `MAX_PROJECT_FILE_BYTES = 25 MiB` | Unchanged; cloud cap (15 MiB) is separate |
| Password crypto | `riverifyArchive.ts` → `parseLegacyArchive` (`RIVERIFY2`, AES-GCM + PBKDF2 150 000) | Reader only, legacy. The new writer/reader wraps the same primitives. |
| Thumbnail | `types/project.ts` → `thumbnail?: string` (PNG data URL from `ModelSnapshot`) | Cloud uploads a downscaled copy (§7.5) |

### 4.1 Locked container (`RIVERIFY3`, version 1)

Written when the user ticks "Lock project". Still a `.riverify` file; only the magic differs.

```
0   9   magic "RIVERIFY3"
9   1   header version = 1
10  1   kdf id = 1  → PBKDF2-HMAC-SHA256, 150 000 iterations, 32-byte key
11  16  salt
27  12  iv
39  n   AES-256-GCM ciphertext of the inner v5 ZIP (+16-byte tag appended by WebCrypto)
```

- AAD = bytes `[0, 39)`, so swapping the salt or downgrading the header fails the tag.
- Read: sniff magic → derive → decrypt (failure ⇒ "wrong password or damaged") → existing
  `parseCurrentArchive()`.
- Overhead 55 bytes. Password ≥ 8 chars. **No recovery**, stated in the UI at the moment of locking.
- Locked uploads store no name, no thumbnail, and no server-side inspection beyond the header.

### 4.2 Cloud accepts archives only

The raw JSON envelope (`format: "riverify-project"`) and bare documents are rejected with
`not_riverify`: their scene packages travel as inline data URLs, so a small project bloats into a >15 MiB
upload and skips the structural checks. One accepted shape is simpler to validate and to explain.

Archive **v5 and v4** are both accepted: v4 predates scenes but ships the same schema-3 document and the
same checksummed manifest, and every archived export in `test_file/` is a v4 file — refusing it would
refuse real saves. v3 and older stay `not_riverify`; their document is not schema-3 and only the app's
importer can interpret it.

---

## 5. Validation, integrity, and honest limits

The bot extracts in memory, checks structure, hashes, and drops the buffers. It never writes an archive
to disk, and it never extracts on read.

```
1. body size ≤ CLOUD_MAX_BYTES (15 MiB)                                 → 413 too_large
2. filename ends with .riverify                                         → 415 wrong_type
3. bytes[0..9) == "RIVERIFY3"   → header sane (v1, kdf 1, ≥55 bytes)     → 422 corrupt
                                  store opaque; hasPassword = true; stop
4. bytes[0..2) == "PK"          → unzipSync in memory
      entries ≤ 200, uncompressed ≤ 40 MiB, ratio ≤ 20×                 → 422 zip_bomb
      entry paths match ^[a-z0-9][a-z0-9._/-]{0,120}$ and no ".."       → 422 bad_entry
      manifest.json: format "riverify-archive", formatVersion 4 or 5
      document parses, schemaVersion 3, sourceMesh/pieceSet/materialPlan present
      every manifest checksum recomputed and matched                    → 422 bad_checksum
      name = document.name (trimmed, ≤120 chars); hasPassword = false
5. anything else                                                         → 415 not_riverify
```

**Integrity rules, in four lines:**

- The server records `sha256` at upload and re-checks it on every read; a mismatch is `409 corrupt` and
  the bytes are never served.
- The manifest's own checksums prove the archive is internally consistent (free, already written).
- Neither proves authorship. Anyone can craft a valid container; validation rejects mistakes, not
  adversaries.
- Abuse control is the invite code, per-IP/global quotas, and the delete endpoint — never more format
  checks.

**What the operator can see:** everything about an unlocked copy (name, structure, thumbnail); for a
locked one, only that it exists, its size, and that it is locked. The upload panel states this.

**Implementation note:** the container checks live in one pure module
(`app/src/persistence/archiveContainer.ts`, fflate + WebCrypto, no React, no Dexie) imported by both the
app and the server, so there is exactly one validator.

---

## 6. Server

One Node ≥ 22.18 process (native type stripping, so `.ts` runs as-is), zero npm dependencies (`fetch`,
`crypto.subtle`, `node:sqlite`). Files:

```
cloud/server.ts     HTTP, routing, CORS, quotas, budget      (~250 lines)
cloud/telegram.ts   the only file that knows Telegram         (~150)
cloud/store.ts      five storage functions, no interface      (~40)
cloud/validate.ts   re-exports the shared container validator (~10)
cloud/db.ts         SQLite helpers + migrations               (~120)
cloud/retention.ts  nightly delete pass                       (~60)
```

### 6.1 API

Raw bodies, no multipart parser. Everything is synchronous request → response; no jobs, no webhooks.

```
POST   /v1/projects
  Content-Type: application/vnd.riverify.project
  X-Riverify-Filename: my-plush.riverify
  X-Riverify-Invite: <code>            (only when CLOUD_INVITE is set)
  body: ≤ 15 MiB archive
  201 →  { cloudId, version: 1, name, bytes, hasPassword, sha256, createdAt }

PUT    /v1/projects/:cloudId            body: new archive → { version: 4, bytes, sha256, updatedAt }
PUT    /v1/projects/:cloudId/thumbnail  body: PNG ≤ 512 KiB, ≤ 512×512 → { hasThumbnail: true }
DELETE /v1/projects/:cloudId            → 204 (messages deleted, rows dropped)

GET    /v1/projects/:cloudId            → metadata (see below)
GET    /v1/projects/:cloudId/file       → the archive, Content-Disposition: attachment
GET    /v1/projects/:cloudId/thumbnail  → PNG, Cache-Control: public, max-age=300
GET    /v1/projects/:cloudId/versions    → [{ version, bytes, sha256, hasPassword, createdAt }]
POST   /v1/projects/:cloudId/restore     body { version } → { version: newest+1 }   (no upload, §6.4)

POST   /v1/projects/lookup              body { ids: string[≤100] } → metadata[]  (gallery; no listing)
GET    /v1/health                       → { ok, telegram, projects, bytes, memory, queued }
```

```ts
export interface CloudMetadata {
  cloudId: string
  name: string            // "Locked project" when hasPassword
  bytes: number
  version: number
  versions: number        // how many versions are still inside the 30-day window
  hasPassword: boolean
  hasThumbnail: boolean
  createdAt: string
  updatedAt: string
}
```

Errors, one shape:

```json
{ "error": { "code": "too_large", "message": "Cloud saves are limited to 15 MB.", "limit": 15728640 } }
```

`invalid_body`, `too_large`, `wrong_type`, `not_riverify`, `corrupt`, `bad_checksum`, `zip_bomb`,
`bad_entry`, `needs_invite`, `rate_limited`, `not_found`, `upstream`, `internal`. There is no
`unauthorized`: knowing the ID *is* the authorisation (§2.1). CORS: `CLOUD_ORIGIN` only; reads and writes
alike are open to that origin, which is the build that has the cloud UI (§7.1).

### 6.2 Telegram layout in code

```ts
// cloud/telegram.ts
sendDocument(chatId, bytes, filename, caption)  → { message_id, file_id }
sendPhoto(chatId, png, caption)                 → { message_id, file_id }
resendDocument(chatId, file_id, filename, caption) → new message_id, no bytes transferred
downloadFile(file_id)                           → Uint8Array (getFile → 1-hour path → GET)
deleteMessage(chatId, message_id)
deleteMessages(chatId, message_ids[])
```

- Caption for unlocked versions: `cloud:<cloudId> v3 · Fennec plush · 4.2MB`.
  Locked: `cloud:<cloudId> v3 · locked`.
- The caption is for you, not for the code: SQLite is the index. It only helps when you look at the
  channel by hand.
- `file_id` is stored per version, which is what makes restore and dedupe free of uploads.

### 6.3 Versions and the 30-day window

Every `PUT` creates a new version: a new Telegram message with the new document. The previous version
stays until it ages out. That is the entire backup feature, and it is what lets a user undo a bad edit
without any operator involvement.

| Rule | Value |
|---|---|
| Retention window | **30 days** (`CLOUD_RETENTION_DAYS=30`) |
| Always kept | the current version + at least **one** previous version, even if older than 30 days |
| Deleted by retention | version messages older than the window, and any orphan message the index does not know |
| Run | nightly cron (`cloud/retention.ts`), plus the same pass on every 50th upload |
| Latest version | never deleted by retention |

Retention also serves as the only "sweeper": any message in the vault channel the index does not know
about and that is older than 24 hours gets deleted (the bot's own messages only; humans are never in
that channel).

### 6.4 Restore and dedupe cost no upload bandwidth

Because Telegram lets a bot re-send an existing `file_id`, the server can:

- **Dedupe**: if an upload's `sha256` already exists for that `cloudId`, answer `200` with the current
  version and send nothing.
- **Restore**: `POST /restore {version}` re-sends the old `file_id` to the channel as version `newest+1`
  and repoints `projects.sha256`/`bytes`. The bot moves **zero document bytes** to Telegram; the user
  moves zero bytes to the server. On a 20 Mbps VPS this is the difference between 12 seconds and 200 ms.
- The restored version appears as a *new* version, so the history shows what happened rather than
  rewriting it (`v3 → v7 (restored v3)`), which is one column of text in the caption.

### 6.5 SQLite index

```sql
CREATE TABLE projects (
  cloud_id      TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  bytes         INTEGER NOT NULL,
  sha256        TEXT NOT NULL,
  version       INTEGER NOT NULL,
  has_password  INTEGER NOT NULL,
  thumb_message_id TEXT,
  thumb_file_id    TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE INDEX projects_updated ON projects(updated_at DESC);

CREATE TABLE versions (
  cloud_id    TEXT NOT NULL,
  version     INTEGER NOT NULL,
  message_id  INTEGER NOT NULL,
  file_id     TEXT NOT NULL,
  filename    TEXT NOT NULL,
  bytes       INTEGER NOT NULL,
  sha256      TEXT NOT NULL,
  has_password INTEGER NOT NULL,
  created_at  TEXT NOT NULL,
  PRIMARY KEY (cloud_id, version)
);

CREATE TABLE quota (
  day  TEXT NOT NULL,          -- YYYY-MM-DD (UTC)
  ip   TEXT NOT NULL,          -- hashed, truncated
  used INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, ip)
);

CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);  -- schema_version, chat_id, bot_id
```

No `write_key_hash`, no `notes`, no `admin_log`, no `deleted_at`: deleting is deleting (the UI confirms
it in words). The 30-day versions are the safety net, and they are the same mechanism for everybody.

### 6.6 Store boundary

```ts
// cloud/store.ts — the only file that knows a platform exists
putObject(key: string, bytes: Uint8Array, meta: ObjectMeta): Promise<StoredObject>
putObjectByRef(key: string, ref: string, meta: ObjectMeta): Promise<StoredObject>  // file_id re-send
getObject(key: string): Promise<{ bytes: Uint8Array; meta: ObjectMeta }>
deleteObjects(keys: string[]): Promise<void>
listObjects(): AsyncIterable<StoredObjectMeta>
```

Keys are plain strings (`<cloudId>/v<n>`) so a future swap (local Bot API server, S3, R2) is one file and
one env var. No `StorageProvider` interface until a second implementation exists — that is the whole
point of the boundary.

### 6.7 Limits, memory and deployment

| Knob | Default (2 GB / 20 Mbps VPS) | Why |
|---|---|---|
| `CLOUD_MAX_PROJECT_BYTES` | 15 728 640 | Telegram download ceiling (§3.2) |
| `CLOUD_MAX_UNCOMPRESSED` | 40 MiB | zip-bomb guard |
| `CLOUD_MEMORY_BUDGET_BYTES` | 512 MiB | each job needs ~90 MiB peak (body + unzip + re-read) |
| `CLOUD_MAX_CONCURRENCY` | 3 | bandwidth is the binding limit (§10) |
| `CLOUD_QUEUE_MAX` / `CLOUD_QUEUE_WAIT_MS` | 16 / 120 000 | a short FIFO; past it → `503 upstream` + `Retry-After: 30` |
| `CLOUD_DAILY_IP` / `CLOUD_DAILY_GLOBAL` | 20 / 300 | abuse control |
| `CLOUD_RETENTION_DAYS` | 30 | §6.3 |
| `CLOUD_INVITE` | unset (off) | set it to gate uploads |
| `CLOUD_KEEP_VERSIONS` | 1 minimum | always keep one previous version |

Reserve `body + uncompressedEstimate + 2 × body` per job, release in `finally`, expose the numbers in
`/v1/health`. Reads are never queued: a read verifies `sha256` and streams.

Deployment: `systemd` unit with `EnvironmentFile`, `MemoryMax=1536M`, `Restart=always`; Caddy (or nginx)
in front with `request_body max_size 20MB`, `client_max_body_size 20m`, TLS, and
`flush_interval -1`/streaming so 15 MiB bodies are not buffered to disk; nightly
`sqlite3 .backup` (+ copy off-box) and the retention cron. Env: `TELEGRAM_BOT_TOKEN`,
`TELEGRAM_CHAT_ID`, `CLOUD_ORIGIN`, `TELEGRAM_API_BASE` (for a local Bot API server later) and the knobs
above. Nothing secret ever carries a `VITE_` prefix (§7.1).

---

## 7. Client

### 7.1 Cloud only exists in the hosted build

```ts
// app/src/cloud/enabled.ts
export const CLOUD_ENABLED = Boolean(import.meta.env.VITE_CLOUD_URL)
```

- `npm run build` (self-host/local) leaves `VITE_CLOUD_URL` unset → `CLOUD_ENABLED` folds to `false`, the
  `CLOUD_ENABLED && …` branch is eliminated, and the lazy `import('../../cloud/cloudSavePanel')` inside it
  is dropped from the bundle.
- `npm run build:cloud` sets the variable; the public app gets the button.
- CI check that makes this a fact instead of a hope: `grep -r "Upload to cloud" app/dist && exit 1` for the
  self-host build.
- `VITE_CLOUD_URL` is a URL, not a secret. Nothing secret may ever be a `VITE_*` value: Vite inlines it in
  plain text into `dist/`. The bot token lives only in the VPS env.
- Server side, one `CLOUD_ORIGIN` CORS allowlist. No origin-rejection games: `curl` can forge an `Origin`
  header, so it would only be false comfort (§5).

### 7.2 Files

```
app/src/cloud/enabled.ts              the one constant that decides
app/src/cloud/cloudClient.ts          fetch wrapper, types, error mapping (no React)
app/src/cloud/cloudCopyStore.ts       local list of my cloud copies + link parser
app/src/cloud/thumbnail.ts            downscale the document thumbnail to 384 px
app/src/features/cloud/CloudPanels.tsx  CloudSavePanel + CloudLoadPanel (two exports)
app/src/cloud/cloudClient.test.ts     request shape + error mapping (vitest, fetch stubbed)
```

Edits to existing files: `persistence/database.ts` (Dexie v13 adds `cloudCopies`),
`features/preparation/ProjectImportWorkspace.tsx` (tabs), `features/workbench/tools/DocumentTool.tsx`
(button + panel), `App.tsx` (`/cloud/:cloudId` route), `App.css` (panel styles).

### 7.3 Client module

```ts
const BASE = import.meta.env.VITE_CLOUD_URL as string | undefined

export async function createCloudProject(archive: Uint8Array, filename: string): Promise<CloudMetadata & { cloudId: string }>
export async function updateCloudProject(cloudId: string, archive: Uint8Array, filename: string): Promise<{ version: number }>
export async function uploadCloudThumbnail(cloudId: string, png: Blob): Promise<void>
export async function getCloudMetadata(cloudId: string): Promise<CloudMetadata>
export async function downloadCloudProject(cloudId: string): Promise<Uint8Array>
export async function listCloudVersions(cloudId: string): Promise<CloudVersion[]>
export async function restoreCloudVersion(cloudId: string, version: number): Promise<{ version: number }>
export async function deleteCloudProject(cloudId: string): Promise<void>
export async function lookupCloudProjects(cloudIds: string[]): Promise<CloudMetadata[]>
```

- Every call: `AbortSignal.timeout(90_000)` (15 MiB over 20 Mbps needs headroom), `credentials: 'omit'`.
- Non-2xx → `CloudError(code, message, limit?)`; the panels map codes to the copy in §7.6.
- `createCloudProject` is never retried automatically (a retry would create a second project); `PUT` is
  safe to retry because identical bytes dedupe to the current version (§6.4).
- No credential ever travels with a request beyond the `cloudId` in the URL — there is nothing else to
  send.

### 7.4 Local list (Dexie v13)

```ts
export interface CloudCopy {
  projectId: string     // local StudioDocument.id
  cloudId: string
  version: number
  updatedAt: string
}
```

- New table `cloudCopies` in `database.ts` version 13. The version 13 `stores()` call must repeat every
  existing table (`projects`, `importDrafts`, `documentSnapshots`); Dexie drops what is not listed.
- It exists only so the import page can show "your cloud copies" as a thumbnail grid without a server-side
  listing. It is a convenience, not a credential store (there is no credential).
- Nothing cloud-related goes into the document: anything in the document is exported by
  `toStoredDocument()` → `createProjectArchive()` / `exportPlush()`, and a `cloudId` in every shared file
  would be a leak, not a feature.

### 7.5 UI

**A. Upload — in the Showcase inspector, under "Export project"**

```
[ Upload to cloud ]
   ↓
┌ Cloud save ──────────────────────────────────────┐
│ Fennec plush · 1.8 MB ·  Lock project [ ]         │
│ Preview: [thumbnail]  (or "No preview yet")       │
│ ⚠ Anyone with this link can open, replace, or     │
│   delete this copy. Riverify cannot recover it.   │
│ [Cancel]                              [Upload]    │
└───────────────────────────────────────────────────┘
   ↓ success
│ Saved to cloud · v1                               │
│ Link: https://app/cloud/01HZX...          [Copy]  │
│ Keep it somewhere safe. A local export is still   │
│ the only reliable backup.                         │
```

- The warning is not dismissible and appears before the first upload (and again on every upload of a new
  project, never on update).
- Missing thumbnail does **not** block: show "No preview yet — open Showcase once so Riverify can capture
  one" and keep the button enabled.
- Password checkbox → single field + the line "Riverify never stores this password. If you lose it, the
  project cannot be recovered." Locking never blocks upload either.
- Size preflight before the request: `createProjectArchive()` → if `> CLOUD_MAX_BYTES`, show the exact
  number and the two options (export locally / remove scene packages). No 15 MiB upload to learn the cap.
- Existing local copy → the button becomes "Update cloud copy v3 → v4" and the panel shows the link again.

**B. Load — in the import page, tab "From cloud"**

```
[ From file ] [ From cloud ]

  Link, ID, or full URL   [ 01HZX… or https://app/cloud/01HZX… ]  [ Load ]
  Your cloud copies
  ┌────────┐ ┌────────┐ ┌────────┐
  │  img   │ │  img   │ │  —     │   name · v3 · 2 days ago
  └────────┘ └────────┘ └────────┘
```

- Load: `getCloudMetadata` → if `hasPassword`, ask for the password **before** downloading → `downloadCloudProject`
  → the existing `parseProjectData(bytes, password)` → the existing review screen. The cloud is a byte
  source, not a second importer; `ProjectImportWorkspace` does not grow a second code path.
- On confirm, the project is saved locally as usual and a `cloudCopies` row is written.
- `/cloud/:cloudId` pre-fills and loads immediately; on error the manual field stays usable.

**C. Version history — under the loaded/updated copy (30 days)**

```
Versions (kept 30 days)
  v4  · today 14:02 · 4.2 MB · current
  v3  · 2 days ago · 4.1 MB · [Open] [Make current]
  v2  · 9 days ago · 3.8 MB · [Open] [Make current]
  v1  · 12 days ago · 3.6 MB · [Open] [Make current]
  Older versions were deleted automatically.
```

- `Open` downloads that version and imports it as a new local project (safe, non-destructive).
- `Make current` calls `POST /restore` — instant, no upload, makes it the newest version (§6.4).
- Delete lives at the bottom of the same panel: "Delete cloud copy" with a confirm that names the project
  and says the versions go with it.

### 7.6 Copy that matters

| Situation | Copy |
|---|---|
| First upload | "Anyone with this link can open, replace, or delete this copy. Riverify cannot recover it." |
| Success | "Saved to cloud · v1" + link + "Keep this link safe. A local `.riverify` export is the only reliable backup." |
| Too large | "This project is 16.8 MB. Cloud saves are limited to 15 MB. Remove scene packages, or keep it local." |
| Not a Riverify file | "That file is not a Riverify project archive." |
| Locked | "This project is locked. Enter its password to open it." |
| Wrong password | "That password does not open this project." |
| Not found | "No cloud copy uses that link. Check it, or ask whoever shared it." |
| Rate limited | "Cloud saves are busy. Try again in a minute." |
| Network | "Could not reach cloud saves. Your local projects are unaffected." |
| Delete confirm | "Delete the cloud copy of “Fennec plush”? This removes every kept version and cannot be undone. Your local project is not affected." |
| Update on locked copy | "This cloud copy is locked. Enter its password to replace it." |

### 7.7 Thumbnail and password details

- `thumbnailForCloud(dataUrl, 384)` uses a canvas, keeps alpha, returns PNG (~15–60 KB) or `null`. The
  document's own `thumbnail` (900 px) is left untouched — it feeds the dashboard and the archive.
- The server re-checks PNG magic, `≤ 512 KiB`, `≤ 512×512` (IHDR), so nothing can be smuggled as an image.
- Uploaded after the archive (second request) so a failed thumbnail never fails the save.
- **Password scope**: it protects the uploaded bytes only. Local Dexie stays plaintext as today; updating a
  locked copy requires the password again because the app cannot re-encrypt without it; and a link holder
  can still replace or delete a locked copy (§2.3).

---

## 8. Security and failure modes

### 8.1 Threats

| Threat | Position | Mitigation |
|---|---|---|
| Someone guesses a link | 128-bit random ID, no listing endpoint, `lookup` capped and rate-limited | — |
| Someone you shared with deletes the copy | **Accepted, by design** (§2.1) | Warning copy; local export; 30-day versions protect against *overwrites*, not deletion |
| Tampering with stored bytes | Server stores `sha256` at upload, re-checks on read → `409 corrupt`, never serves | — |
| Malicious archive (zip bomb, traversal) | In-memory validation with entry/size/ratio caps, path regex, never written to disk | — |
| Free file hosting via the bot | 15 MiB cap, `.riverify`-only validation, invite code, quotas, retention | Determined abuse is still possible; quotas cap it |
| Bot token leak | Token only in the VPS env; rotating it re-creates the bot and **loses the vault** — treat it as a last resort | — |
| Telegram-side data loss or outage | Not preventable | Say "keep a local export" in the UI; nightly SQLite copy |
| DoS on the endpoint | 15 MiB body cap read before buffering, 3 concurrent jobs, per-IP/global quotas, proxy limits | — |

Nothing in this design claims privacy for unlocked copies or authorship of any copy. Both are stated in
the UI where the user makes the choice.

### 8.2 Failure modes

| Failure | Result |
|---|---|
| Telegram 429 | honour `retry_after`, retry once, else `503 upstream` + `Retry-After` |
| Telegram 5xx / unreachable | `502/503 upstream`; "Cloud saves are busy"; local project untouched |
| Token revoked / bot removed from channel | all operations fail; `/v1/health` reports `telegram: degraded` |
| Version message deleted by hand | that version disappears from history; the current version still loads |
| Attachment over 20 MB on read (should be impossible) | `413 too_large` with "This copy is too large for the bot to read" |
| SQLite lost, channel intact | rows are lost (IDs are unrecoverable without the DB); the weekly DB copy is the fix |
| Upload interrupted | no message is created (the message is sent only after full validation), so retry is safe |
| Tab closed between `POST` and the Dexie write | the copy exists and the user has the link they were shown; the local list entry is missing — harmless |

### 8.3 What the operator must never do

- Never publish the vault channel or add members.
- Never copy a user's unlocked project out of the vault; the UI says the operator *can* read it, so reading
  it for curiosity is the one thing that makes the promise a lie.
- Never "helpfully" restore or hand out a link because someone claims ownership: with this model there is
  no way to check, and the answer is always "I cannot verify that — the link holder is the owner".

---

## 9. Phases and tests

### P0 — the whole feature

| # | Task | Files |
|---|---|---|
| 1 | Shared container validator extracted from `parseCurrentArchive`, behaviour unchanged | `app/src/persistence/archiveContainer.ts` |
| 2 | Locked container (`RIVERIFY3`) writer/reader | `archiveContainer.ts`, `app/docs/FORMAT.md` |
| 3 | Dexie v13 `cloudCopies` + link parser | `database.ts`, `app/src/cloud/cloudCopyStore.ts` |
| 4 | Client fetch module + error mapping | `app/src/cloud/cloudClient.ts` |
| 5 | Upload + load panels, version history, thumbnail downscale | `CloudPanels.tsx`, `cloud/thumbnail.ts`, `DocumentTool.tsx` |
| 6 | Import page tabs + `/cloud/:cloudId` route | `ProjectImportWorkspace.tsx`, `App.tsx`, `App.css` |
| 7 | Build split (`CLOUD_ENABLED`, `build:cloud`) + CI grep | `app/package.json` scripts, `app/src/cloud/enabled.ts`, CI |
| 8 | Server: HTTP + SQLite + Telegram + validator + budget + quotas | `cloud/*.ts` |
| 9 | Retention cron, systemd unit, Caddy, nightly DB copy | ops |

**Acceptance (manual, 20 min):** upload a project with a thumbnail → open the link in a private window →
review screen matches → import → edit → update (v2) → version list shows v1 and v2 → "Make current" on v1
→ v3 exists and equals v1's bytes → delete → link returns 404. Locked round trip with a wrong password.
One text file renamed `.riverify` → `not_riverify`. One 17 MiB archive → rejected client-side, no request.
`npm run build` → grep finds no "Upload to cloud". Ten simultaneous uploads → queue drains inside the
budget, RSS stays under 1.4 GB.

### P1 — polish

- Invite code enabled; quotas tuned from a month of logs.
- Gallery thumbnails, "your cloud copies" ordering, dashboard cloud badge.
- Offline/retry affordances; friendlier slow-network spinner text.
- `CLOUD_RETENTION_DAYS` configurable per deployment; retention log line per run.

### P2/P3 — only if demanded

- Local Bot API server (raises the 15 MiB cap), chunking, visual search. Each is a separate decision with
  its own trade-offs; none is needed for the feature to be complete.

### Tests (repo style: vitest in `app`, `node --test` in `cloud`)

```
archiveContainer.test.ts   valid v5 passes · modified entry → bad_checksum · ".." path rejected
                           · uncompressed cap · formatVersion 4 rejected
lockedContainer.test.ts    round trip · wrong password · swapped salt fails (AAD) · header-only detection
cloudClient.test.ts        raw body + filename header · 413 → CloudError with limit
                           · never sends a password · rejects >15 MiB before any request
budget.test.ts             two 15 MiB jobs fit 512 MiB · third queues · queue full → 503 · release on throw
telegram.test.ts           caption format · file_id re-send path used by restore · 429 honoured once
retention.test.ts          keeps current + one previous · deletes older than 30 days · deletes unknown ids
```

---

## 10. The VPS (2 vCPU / 2 GB / 40 GB SSD / 20 Mbps / 512 GB per month)

**Bandwidth is the only real limit; CPU and disk are idle.**

| Resource | Reality | Verdict |
|---|---|---|
| 2 vCPU | SHA-256 of 15 MiB ≈ 30–60 ms, unzip + checksums ≈ 100–300 ms | Idle ~95 %. Never the bottleneck. |
| 2 GB RAM | Node ~100 MB, Caddy ~20 MB, SQLite ~32 MB, OS ~200 MB + 512 MiB job budget | Fine with 1024 MiB heap and 2 GB swap |
| 40 GB SSD | DB ~10–20 MB at 10k projects, logs capped 200 MB, no archives stored | ~39 GB spare; not a backup target |
| **20 Mbps** | 2.5 MB/s. A 15 MiB upload moves 30 MB (client → VPS → Telegram) ≈ 12 s; 24 s if the peak is shared across directions. 3 concurrent transfers share that 2.5 MB/s. | **~5 worst-case uploads/minute**, ~25/min at a 3 MiB archive |
| 512 GB/month | 30 MB per upload *and* per download at 15 MiB → ~17 000 transfers; ~85 000 at 3 MiB | Plenty for 50–200 active users |

What that means in practice:

- The spinner shows 10–20 s for a big project. Product copy should say "saved to the cloud, open it
  anywhere", not "instant".
- Telegram's own rate limit (1 msg/s) is looser than the pipe, so the queue exists for **bandwidth**, not
  for the API.
- Retention and restore help here too: restoring an old version moves no document bytes at all (§6.4), and
  the same file re-uploaded dedupes instead of re-sending.
- If the 20 Mbps figure is shared/peak (common), assume 60 %: 1.5 MB/s, ~8 uploads/min at 3 MiB.

```ini
# /etc/systemd/system/riverify-cloud.service
[Service]
User=riverify
EnvironmentFile=/opt/riverify-cloud/.env
ExecStart=/usr/bin/node --max-old-space-size=1024 /opt/riverify-cloud/server.ts
MemoryHigh=1280M
MemoryMax=1536M
Restart=always
```

```ini
# /opt/riverify-cloud/.env (sizing only)
CLOUD_PORT=8787
CLOUD_MAX_PROJECT_BYTES=15728640
CLOUD_MEMORY_BUDGET_BYTES=536870912
CLOUD_MAX_CONCURRENCY=3
CLOUD_QUEUE_MAX=16
CLOUD_QUEUE_WAIT_MS=120000
CLOUD_RETENTION_DAYS=30
```

```caddyfile
cloud.example.com {
  request_body { max_size 20MB }
  reverse_proxy 127.0.0.1:8787 { flush_interval -1 }
}
```

Watch, in order: `vnstat -m` (traffic vs 512 GB), `free -m` (swap in use), `/v1/health`
(`reserved`, `queued`, `rss`, `telegram`), `journalctl -u riverify-cloud -p warning`.

Upgrade triggers: traffic > 70 % for two months, p95 upload > 45 s, RSS > 1.4 GB sustained, or > 200 daily
active users.

---

## 11. Appendix

### 11.1 Constants

| Name | Value | Where |
|---|---|---|
| `CLOUD_MAX_BYTES` | `15 * 1024 * 1024` (15 728 640) | client preflight + server |
| `CLOUD_MAX_UNCOMPRESSED` | 40 MiB | validator |
| `CLOUD_MAX_ENTRIES` | 200 | validator |
| `CLOUD_MAX_RATIO` | 20× | validator |
| `CLOUD_THUMB_MAX_BYTES` / `_EDGE` | 512 KiB / 512 px | server |
| `CLOUD_MEMORY_BUDGET_BYTES` | 512 MiB (2 GB VPS) | budget |
| `CLOUD_MAX_CONCURRENCY` | 3 | budget |
| `CLOUD_QUEUE_MAX` / `_WAIT_MS` | 16 / 120 000 | budget |
| `CLOUD_RETENTION_DAYS` | 30 | retention |
| `CLOUD_KEEP_VERSIONS` | 1 previous, always | retention |
| `PBKDF2_ITERATIONS` | 150 000 (kdf id 1) | matches `riverifyArchive.ts` |
| `cloudId` | 26 chars Crockford base32 (128 bits) | server |
| Import cap (unchanged) | 25 MiB | `projectImport.ts` |

### 11.2 Error catalog

| Code | HTTP | Meaning |
|---|---|---|
| `invalid_body` | 400 | malformed or empty request |
| `too_large` | 413 | body over 15 MiB (or a read over Telegram's 20 MB) |
| `wrong_type` | 415 | not a `.riverify` filename |
| `not_riverify` | 415 | neither a v5 ZIP nor a `RIVERIFY3` container |
| `corrupt` | 409/422 | container/manifest/document unusable, or `sha256` mismatch on read |
| `bad_checksum` | 422 | a manifest checksum failed |
| `zip_bomb` / `bad_entry` | 422 | size/ratio/entry caps, illegal path |
| `needs_invite` | 403 | invite code missing/wrong (only when enabled) |
| `rate_limited` | 429 | per-IP or global quota |
| `not_found` | 404 | unknown or deleted `cloudId` |
| `upstream` | 502/503 | Telegram failure |
| `internal` | 500 | bug |

### 11.3 Rejected ideas (so they do not come back)

| Idea | Why not |
|---|---|
| Separate write key / recovery code | Two secrets to lose, a recovery flow that cannot verify anyone, and a worse first-run experience. The link is the password (§2). |
| Operator recovery, `/recovery` page, `admin_log` | Cannot verify ownership when the ID is the credential. The 30-day version list is the recovery. |
| `notes`/`tags` metadata, `review.ts` CLI | Existed for operator search during manual recovery. Nothing left to search for. |
| Google Sign-In binding | Accounts in a no-accounts product; ownership cannot be checked anyway. |
| R2/Drive cold mirror | More systems, more secrets, more failure modes. Keep the nightly SQLite copy and be honest that exports are the backup. |
| Per-version thumbnail messages | One thumbnail per project; versions share it. |
| A generic `StorageProvider` interface | One implementation, one file, no abstraction until a second platform exists. |
| Origin-based write rejection | `curl` can forge `Origin`; CORS for browsers is enough. |
| Local Bot API server in P0 | Extra service, `api_id`/`api_hash`, and a bigger attack surface for a limit (15 MiB) nobody hits yet. |
| Chunking >15 MiB uploads | Parts, orphan cleanup, and a second code path; the user can strip scene packages instead. |
| Auto-sync on every edit | Rate limits, surprise bandwidth, no undo story. Uploads stay explicit. |
| Telling the user "your copy is safe" | It is not; the copy can be deleted by anyone with the link, and Telegram is not a backup. The copy says the truth. |
| Server-side "who uploaded this" checks | Not provable with an open client; do not implement security theatre. |

### 11.4 Open questions

1. **Invite code from day one, or open?** With one link and a 15 MiB cap, open uploads are survivable, but
   one bored person can fill the channel. Recommendation: enable it before the first public post.
2. **Vault channel**: private channel created now, bot added as admin? (A group with members would leak
   every unlocked project to them.)
3. **Keep the 30-day window at 30, or make it 14?** 30 days is friendlier; 14 halves storage churn. Same
   one env var.
4. **Scene packages**: accept that scene-heavy projects cannot go to the cloud, or add a "upload without
   scenes" checkbox (lossy, explicit)?
5. **Delete semantics**: hard delete immediately (as designed) or a 24-hour grace where the link returns
   "deleted, contact support"? Hard delete is simpler and matches "you own it".

### 11.5 Docs to touch when this is built

- `app/docs/FORMAT.md`: one row for the locked container (`riverify-locked` v1).
- Create `app/.env.example` with `VITE_CLOUD_URL` (+ `build:cloud` script in `package.json`).
- `cloud/README.md`: env vars, systemd unit, Caddy block, retention cron, nightly DB copy.
- `app/CONTRIBUTING.md`: `cloud/` needs Node ≥ 22.18 (native type stripping) and uses `node --test`.
