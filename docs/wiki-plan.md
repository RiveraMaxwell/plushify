# Wiki — Implementation Plan

Static in-app wiki, same architecture as credits, linked from the workspace. Plan only — no code until approved.

## Pattern reference (credits)

| Piece | Path | Role |
|---|---|---|
| Static data | `app/public/credits/credits.json` + images | Shipped with app, hand-edited |
| Parser | `app/src/features/credits/credits.ts` | Guarded `parseCredits` (http(s)-only hrefs, empty sections dropped) |
| Page | `Credits` inline in `App.tsx`, route `/credits` | Fetches JSON, renders sections |
| Editor | `credits-editor/` (repo root) | Zero-dep node server + single-file HTML editor + `check.mjs` + `open.bat`, port 5199, edits the folder on disk |

Wiki mirrors this exactly: static JSON in `public/`, guarded parser, route, standalone editor.

## What makes the wiki richer ("more settings for custom text")

Credits = one flat list of fixed sections. Wiki = **pages**, each a list of **typed blocks**:

- Multiple pages with `id`, `title`, `group`, `summary`
- `group` reuses the workspace tool groups (`Prepare` / `Cut` / `Compose` / `Verify` / `Print`) so pages sit next to the tool they explain
- Block types give the custom-text freedom credits lacks:

| Block | Fields | Renders as |
|---|---|---|
| `text` | `text` | Paragraph (inline HTML allowed, same trust model as credits) |
| `heading` | `text` | Section heading |
| `steps` | `items: [{title, text}]` | Numbered how-to steps (the tool-tutorial workhorse) |
| `note` | `text` | Coral-accented callout box |
| `list` | `items: [string]` | Bullet list |
| `image` | `src`, `caption?`, `width?`, `align?` | Framed image + caption, sized and aligned |
| `links` | `links: [{label, href}]` | Link list |
| `divider` | — | Horizontal rule |

## Data model — `app/public/wiki/wiki.json`

```json
{
  "title": "Riverify Wiki",
  "pages": [
    {
      "id": "cutter",
      "title": "Cutter",
      "group": "Cut",
      "summary": "Draw the cut graph that turns a mesh into pieces.",
      "blocks": [
        { "type": "text", "text": "..." },
        { "type": "heading", "text": "Drawing cuts" },
        { "type": "steps", "items": [{ "title": "...", "text": "..." }] },
        { "type": "note", "text": "..." },
        { "type": "image", "src": "/wiki/cutter.png", "caption": "..." },
        { "type": "links", "links": [{ "label": "...", "href": "https://..." }] },
        { "type": "list", "items": ["..."] },
        { "type": "divider" }
      ]
    }
  ]
}
```

Images live beside `wiki.json` in `app/public/wiki/`, referenced as `/wiki/<name>` — same convention as credits.

## App-side files

1. **`app/public/wiki/wiki.json`** — seed content: index page + one page per tool from `tool-wiki-coverage.md` (preparation, cutter, pattern, color, marking, size, print), starter blocks only, LO fleshes out via the editor.
2. **`app/src/features/wiki/wiki.ts`** — parser mirroring `credits.ts` guards: `safeHref` (http(s) only), unknown block types dropped, empty blocks/pages dropped, all fields string-coerced, missing `pages` array → empty.
3. **`app/src/features/wiki/wiki.test.ts`** — parser unit tests: `javascript:` href rejected, unknown type dropped, empty page dropped, steps items coerced.
4. **`app/src/features/wiki/WikiPage.tsx`** — viewer: `Header backLabel="Back to dashboard"` + sidebar (pages grouped by `group`, active page highlighted) + content column rendering blocks. Deep link: `/wiki?page=cutter`.
5. **`app/src/features/wiki/wikiPage.test.tsx`** — render test mirroring `creditsPage.test.tsx`: stubbed fetch, `MemoryRouter`, real `App.css` read from disk.
6. **`app/src/App.tsx`** — add `<Route path="/wiki" element={<WikiPage />} />` + imports.
7. **Workspace link** — `WorkbenchLayout.tsx` editor-nav rail: a `<Link to="/wiki">` pinned at the rail bottom (`margin-top:auto`), icon `public/editor-icons/wiki.svg` (new, 24×24 filled-path style matching `overview.svg`), `title="Wiki"`. Rail is the workspace navigation, so this is the "linked in workspace" spot; dashboard Header stays untouched.
8. **`app/src/App.css`** — `.wiki-*` block after the credits section, same conventions: coral links, cream cards, Newsreader headings, DM Mono labels, 520px breakpoint.

## Editor — `wiki-editor/` (repo root, mirrors credits-editor)

- **`server.mjs`** — port 5198, default folder `app/public/wiki`. Endpoints: `GET/PUT /api/wiki`, `GET /api/folder`, `GET /api/images`, `POST /api/image`, `GET /wiki/<name>`. Same `imageName` sanitizer (path separators stripped), PUT validates JSON before writing.
- **`index.html`** — single-file editor, three columns:
  - Left: page list — add / remove / reorder, fields `id` / `title` / `group` / `summary`
  - Middle: block editor for the active page — add block (type picker), reorder, remove, per-type fields
  - Right: live preview rendering blocks the way the app does
  - Toolbar: Save (PUT), Reload, Download JSON, image upload with datalist of existing `/wiki/` images
- **`check.mjs`** — temp-copy check: inline script parses, every `$('id')` exists, all endpoints exercised, `../../escape.png` sanitized, source folder bytes unchanged.
- **`open.bat`** — same one-liner as credits.

## Order of work

1. This plan MD
2. `wiki.json` seed + `wiki.ts` + `wiki.test.ts`
3. `WikiPage.tsx` + route + rail link + `wiki.svg` + App.css + `wikiPage.test.tsx`
4. `wiki-editor/`: `server.mjs`, `index.html`, `check.mjs`, `open.bat`
5. Validate: `npm --prefix app test -- --run` and `node wiki-editor/check.mjs`

## Assumptions (correct me)

- Deep links via `/wiki?page=<id>` — assumed yes, makes per-tool "?" links possible later
- Wiki linked from workspace rail only, not dashboard Header — per "linked in workspace"
- `text` blocks render inline HTML like credits (hand-edited file, same trust model)
