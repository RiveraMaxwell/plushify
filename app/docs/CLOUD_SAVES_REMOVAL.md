# Cloud saves in `/app` — what was added, how to keep it, how to remove it

Prototype wiring for the server in [`../../cloud/`](../../cloud/README.md) and the design in
[`CLOUD_SAVE_DESIGN.md`](./CLOUD_SAVE_DESIGN.md). As-built reference for the whole feature:
[`CLOUD_SAVES.md`](./CLOUD_SAVES.md). Two surfaces only:

| Surface | Where | What it does |
|---|---|---|
| Showcase inspector | under **Export project**, in `DocumentToolInspector` | Save / update a cloud copy, upload its preview image, copy its link, list and restore versions, delete it |
| Import page (`/import`) | under the dropzone | Paste a link or id (or open `/import?cloud=<id>`) → downloads the archive and feeds the normal review screen |

Everything is behind `VITE_CLOUD_URL`. **Unset = both panels render `null`** and no request is made, so
a build without the variable behaves exactly like before. The code still ships in the bundle — it is
gated at runtime, not tree-shaken away.

## Keep it

1. `app/.env.local` (gitignored, `*.local`) — one line:
   ```
   VITE_CLOUD_URL=https://chris-narrow-permits-dryer.trycloudflare.com
   ```
   The quick tunnel URL rotates when `riverify-tunnel` restarts on the VPS; update this line and
   restart `npm run dev`. Prefer `app/.env.development.local` once a stable host exists.
2. Because the URL is cross-origin, the server needs this browser origin in `CLOUD_ORIGIN`
   (`/etc/riverify/cloud.env`, comma list, then `sudo systemctl restart riverify-cloud`):
   ```
   CLOUD_ORIGIN=https://riverify.app,http://localhost:5173
   ```
3. The invite code is typed once in the Showcase panel and kept in `localStorage`
   (`riverify.cloud.invite`). It is deliberately **not** in the bundle — it is a shared secret.
4. Which local project owns which cloud save lives in `localStorage` under `riverify.cloud.copies`.
   Clearing site data for the origin forgets the mapping; the cloud copy itself stays (open its link
   on `/import` to get it back).
5. Each save message in the vault carries a caption table: name, cloud id, the local project UUID,
   unique pieces, colors, L × W × H (cm) and print pages. `meta.ts` computes it from the document at
   upload time and sends it as the `x-meta` header — nothing is written into the project or the
   archive, and the server only stores it with the version it arrived on.

## Remove it

Five steps, no leftovers:

1. Delete the folder `app/src/cloud/` — client, config, caption metadata, both panels, their CSS and
   the tests.
2. `app/src/App.tsx` — delete the two lines marked `// CLOUD-SAVES` (the import) and the
   `cloud={<CloudSavePanel project={activeProject} />}` prop in the `Showcase:` inspector node.
3. `app/src/features/workbench/tools/DocumentTool.tsx` — delete the `cloud?: ReactNode` prop and the
   `{cloud}` line under the export button.
4. `app/src/features/preparation/ProjectImportWorkspace.tsx` — delete the `CloudImportPanel` import, the
   `rememberCloudCopy` import (marked `CLOUD-SAVES`), the `cloud?: CloudCopy` field on `Review`, the
   `cloud?` parameter of `chooseFile`, the `cloud` value in its `setReview({…})`, the
   `if (review.cloud) rememberCloudCopy(…)` line in `confirmImport`, and the `<CloudImportPanel … />` line.
   The `cloud` argument only exists so a save opened from a link keeps updating the *same* cloud copy
   instead of forking a new one.
5. Delete `app/.env.local` (or just the `VITE_CLOUD_URL` line) and, optionally, the server-side
   `CLOUD_ORIGIN` entry.

Then `npm run lint && npm test && npm run build`. Nothing else references the folder:

- No Dexie migration, no new table — the mapping is `localStorage`, so a user who opens the app after
  the removal just has two unused keys (`riverify.cloud.invite`, `riverify.cloud.copies`).
- No field in the document or the `.riverify` archive: an exported/imported file is unchanged.
- No new dependency: `fetch`, `Blob`, `File` and `localStorage` are platform APIs. The archive comes
  from the existing `createProjectArchive()`, the same writer as **Export project**.

## Known gaps (prototype, not bugs)

- **Password-locked archives cannot be imported from the cloud.** The panel refuses them with a
  message: the import screen has no unlock prompt yet, and the backend stores locked bytes opaquely.
  Uploading a locked archive works (server accepts the `RIVERIFY3` container).
- **No gallery yet.** The preview image *is* uploaded: every save sends the plush render the print
  cover uses (`thumbnail.ts` puts it on white and downscales to ≤ 512 KiB) to `PUT …/thumbnail`, and
  `GET …/thumbnail` serves it back. Nothing in the app displays it yet — the design's gallery and the
  `/cloud/:cloudId` route are not part of this prototype. Sharing uses `/import?cloud=<id>`, which
  needs no new route. Telegram re-encodes the upload into a JPEG, so the stored preview is not
  byte-identical to the local snapshot.
- **The server forgets saves on restart** until metadata moves into SQLite (`cloud/README.md`
  "Deliberate prototype shortcuts"). The Telegram bytes survive, the ids do not.
- Upload budget is 15 MB per save and 20 uploads/day per address (server-side); the panel checks the
  size before sending so the user sees the number instead of a 413.
