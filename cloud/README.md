# Riverify cloud saves — prototype

Working implementation of the server half of [`app/docs/CLOUD_SAVE_DESIGN.md`](../app/docs/CLOUD_SAVE_DESIGN.md),
kept **outside `app/`** so nothing in the app build, lint, or test run touches it yet. As-built
reference for both halves (client + server + vault): [`app/docs/CLOUD_SAVES.md`](../app/docs/CLOUD_SAVES.md).
Load & chaos simulation plan (honest day, spam, chaos events, JSONL logs, report):
[`SIM_PLAN.md`](./SIM_PLAN.md).

Zero npm dependencies, no install step: Node ≥ 22.18 runs the TypeScript directly (native type stripping),
and the platform supplies `fetch`, `FormData`, `Blob`, `crypto.subtle` and `node:zlib`.

```powershell
cd cloud
node --test cloud.test.ts     # 16 checks: validation, retention, API round trip, restore refs, previews, captions
node verify-real.ts ..\test_file   # every real export in test_file/ through the upload validator
node main.ts                  # serve on http://127.0.0.1:8787 (memory storage)
```

## Storage modes

| Mode | When | Persistence |
|---|---|---|
| `memory` | `TELEGRAM_BOT_TOKEN` unset | Process lifetime only — fine for API work |
| `telegram` | both bot vars set | Survives restarts while the vault channel lives |

```
TELEGRAM_BOT_TOKEN=123:abc       # bot token from @BotFather
TELEGRAM_CHAT_ID=-1001234567890  # private channel used as the vault
PORT=8787  CLOUD_ORIGIN=https://riverify.app  CLOUD_INVITE=some-code
```

`CLOUD_ORIGIN` is a comma list of browser origins allowed to call the API, so the dev server and the
deployed site can share one instance: `CLOUD_ORIGIN=https://riverify.app,http://localhost:5173`.
Unset = no CORS headers (same-origin or non-browser clients only).

Telegram mode needs one manual step first: create the private channel, add the bot as an admin with
"Post Messages" and "Delete Messages", then send any message so `getUpdates` shows the chat id.

## API

| Method | Path | Does |
|---|---|---|
| `POST` | `/v1/projects` | upload (body = bytes, `x-filename: name.riverify`, `x-meta` JSON, `x-invite` when enabled) → `201` |
| `PUT` | `/v1/projects/:id` | upload a new version → `200` with `version` |
| `GET` | `/v1/projects/:id` | metadata |
| `GET` | `/v1/projects/:id/file` | bytes of the current (or `?version=n`) version, `x-riverify-sha256` |
| `GET` | `/v1/projects/:id/versions` | version list, storage keys and refs stripped |
| `POST` | `/v1/projects/:id/restore` | `{"version":n}` → republished as a new version, no upload |
| `PUT` | `/v1/projects/:id/thumbnail` | PNG only, ≤ 512 KiB — posted to the vault with `sendPhoto` |
| `GET` | `/v1/projects/:id/thumbnail` | the preview back out (`image/png`, or `image/jpeg` when Telegram re-encoded it) |
| `POST` | `/v1/projects/lookup` | `{"ids":[…]}` → metadata of the ids that exist |
| `DELETE` | `/v1/projects/:id` | delete every object of the save |
| `GET` | `/v1/health` | mode, counts, gate state |

```powershell
curl.exe -H "x-filename: umbreon.riverify" --data-binary "@..\test_file\umbreon.riverify" http://127.0.0.1:8787/v1/projects
```

### `x-meta` — the vault caption

The client sends the facts it alone knows as one JSON header (≤ 512 bytes), on `POST` and `PUT`:

```json
{"projectId":"51d9c829-6b1f-4f27-9a3c-2f0f1d5c7e11","pieces":14,"colors":5,"size":[24.3,12,30],"pages":4}
```

| Field | Shape | Shown as |
|---|---|---|
| `projectId` | local workspace UUID | `Project UUID` |
| `pieces` | integer ≥ 0 | `Pieces` (unique templates, same count as the export dialog) |
| `colors` | integer ≥ 0 | `Colors` |
| `size` | 3 numbers, cm, length × width × height | `L × W × H` |
| `pages` | integer ≥ 0 | `Pages` (cover + print sheets) |

It is decoration, never identity: the server stores it per version (so `GET /versions` and restores
carry it), renders it in the caption, and drops anything malformed without failing the upload. A
locked upload ignores it — those bytes are opaque. A `PUT` without the header keeps the previous
table, so an older client cannot blank the vault.

Telegram has no table markup in the Bot API, so every save message carries the values as a monospace
block (`parse_mode=HTML`, labels padded to one column):

> **Fennec plush** · v1 · 2.1 MB
> ```
> Cloud ID     23G9PZ9W8XQ4HJKMNPQRSTVWXY
> Project UUID 51d9c829-6b1f-4f27-9a3c-2f0f1d5c7e11
> Pieces       14
> Colors       5
> L × W × H    24.3 × 12 × 30 cm
> Pages        4
> Saved        2026-10-26 12:34 UTC
> ```

## Deployed: `43.134.176.39`

| Item | Value |
|---|---|
| Public URL | `https://chris-narrow-permits-dryer.trycloudflare.com` (quick tunnel — **changes if `riverify-tunnel` restarts**) |
| Local bind | `127.0.0.1:8787` |
| Code | `/opt/riverify/cloud/` (owned by `ubuntu`, no `node_modules`) |
| Env | `/etc/riverify/cloud.env` (mode 600 root:root, read by systemd as PID 1) |
| Units | `riverify-cloud.service`, `riverify-tunnel.service` (both enabled) |
| Node | `/usr/bin/node` v22.23.3 — type stripping, no build step |

```bash
sudo systemctl status riverify-cloud riverify-tunnel
sudo journalctl -u riverify-cloud -f
sudo systemctl restart riverify-cloud    # keeps the tunnel URL, see the unit comment
```

Redeploy after editing files here — `vps.mjs` reads a steps file, because cmd.exe mangles quoting:

```json
[
  { "push": "server.ts", "to": "/opt/riverify/cloud/server.ts" },
  { "run": "sudo systemctl restart riverify-cloud && curl -sS http://127.0.0.1:8787/v1/health" }
]
```

```
node vps.mjs steps.json
```

Credentials for that helper: `cloud/.vps.json` (gitignored). Once port 443 is open in the Tencent
security group, a Caddy site block on `cloud.43-134-176-39.sslip.io` replaces the rotating tunnel URL.

Storage: `mode: telegram` — the vault channel is live, so saves survive restarts. `TELEGRAM_BOT_TOKEN`
and `TELEGRAM_CHAT_ID` live only in `/etc/riverify/cloud.env` (600 root:root). The local copy
`cloud/deploy/riverify-cloud.env` is gitignored for that reason; `riverify-cloud.env.example` is the
committed template. Editing the local copy does nothing until it is pushed and the unit restarted.

## Vault topics

The channel is a forum; five topics carry everything. Ids go in `/etc/riverify/cloud.env` as
`TELEGRAM_TOPIC_FILE` / `_THUMB` / `_BACKUP` / `_LOG` / `_DEBUG` (blank → the channel's General topic).

| Topic | Holds | Written by |
|---|---|---|
| `file` | the current version of every save | `POST /v1/projects`, `PUT`, `POST …/restore` |
| `thumb` | one preview render per save, posted with `sendPhoto` | `PUT …/thumbnail` |
| `backup` | superseded versions, re-filed by `file_id` | automatic on update/restore — no upload bytes |
| `log` | one line per save, restore, delete, expiry, error | every mutating request, startup |
| `debug` | request traces (`CLOUD_DEBUG=1`) and notes | `POST /v1/debug` (invite-protected, body `{"text":"…"}`) |

A save posts to `file`; when it is replaced, the *old* message is re-posted into `backup` from its
existing `file_id` and the original message is deleted, so history stays browsable at zero upload cost.
The re-post reuses the caption the message was created with, so a superseded version keeps its table.
Previews are posted into `thumb` as photos, so they never interleave with the documents. A missing topic
id falls back to General — a topic id is the id of the topic's opening message, which Telegram returns
from `createForumTopic` (the `thumb` topic in the live channel was created that way, id 114).
`log`/`debug` note posts never throw — bookkeeping must not fail a save. Cloud ids in `log` are
truncated to six characters because the id is the credential.

## What this already proves

- The stdlib ZIP reader (no fflate) reads real app exports: all 7 files in `test_file/` validate,
  0.16–0.60 MiB each, 60–370 ms end to end (inflate + per-entry SHA-256 + JSON parse).
- Restore re-publishes a stored ref instead of re-uploading. The test drives it through a store whose
  refs differ from keys, which is the Telegram `file_id` case — restore costs zero upload bytes.
- Upload → download round trip is byte-identical on a real 176 649-byte archive.
- Retention keeps the current version plus the newest previous one even after the 30-day window empties.

## Deliberate prototype shortcuts

- Metadata is `Map`s, not SQLite; a restart forgets every save (Telegram mode keeps the bytes, orphaned).
- Archive **v4 and v5** are accepted. Real exports are v4; the design doc said v5 only and has been fixed.
- Quotas (20/IP/day, 300/day) and the gate (3 concurrent, queue 16, 120 s) are in-process, so they reset
  with the process and are not shared across workers.
- No invite code unless `CLOUD_INVITE` is set — decide that before the server faces the internet.
- Thumbnails are validated by magic bytes only, never decoded, and Telegram's `sendPhoto` re-encodes
  them to JPEG — the preview is a browsing aid, never the artifact. The archive stays byte-identical.

## Before moving this into the app

1. SQLite (`node:sqlite`) for projects, versions, message ids — the restart hole above is the only
   genuinely unacceptable shortcut.
2. A live Telegram run: 15 MiB upload, `getFile` download, `putRef` restore, `deleteMessage`. The driver
   is written but has never spoken to the API; this is the one unverified integration.
3. Client side in `app/`: the panels now live in `app/src/cloud/` (Showcase inspector + import page);
   see `app/docs/CLOUD_SAVES_REMOVAL.md` for what was wired and how to take it back out. Still open:
   `/cloud/:cloudId` route, Dexie `cloudCopies`, a gallery that renders the stored previews.

4. Move `validate.ts` into `app/src/persistence/` and import it from both sides so the client and the
   server cannot drift on what a valid container is.
