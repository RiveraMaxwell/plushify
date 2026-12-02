# App.css duplicate selectors — audit & decision report

Date: 2026-09-09 · Scope: `app/src/App.css` (94,494 B → 93,329 B; 580 → 571 lines) · Status: **Option A applied** (9 dead rules + 24 dead declarations removed, 3 inert merges folded; −1,165 B)
Supersedes the "142 duplicated selector kinds" row in `2026-09-09-app-cleanup.md` → "What this plan is NOT" (that figure was wrong — see §1).

---

## 0. TL;DR

You said you are interested, because the only cost is visual and you are willing to look at every change yourself. Fair enough — measured properly, the cleanup splits into two very different piles:

| Pile | Size | Visual risk | Your effort |
|---|---|---|---|
| **Provably dead / provably inert merges (§2 + §3)** | **1,165 B** of 94,494 B (1.2%) — **done** | **Zero — cannot change any computed style** (proof in §4) | none, done |
| **Real consolidation (§5, §6)** | 7.3 KB (7.7%) | **Every item is a pixel decision** | 39 explicit value decisions in 29 groups + 24 order-sensitive merges + 1 load-bearing twin, across ~10 UI areas and 4 breakpoints (520/850/1000/1100) plus `@media print` |

There is **no middle option**: a duplicate selector is either unreachable dead code (free to delete) or it is a live override (deleting it changes rendering). "Merge them all" is not a refactor, it is a re-design of 56 live cascade sites.

**Recommendation: take §2 + §3 now (Option A), then stop, and spend the remaining effort on Option D (§8) instead — the file being 580 lines long, all in one cascade, is the actual problem; its duplication is only the symptom.**

---

## 1. Correction: the "142" number was wrong, and it was the wrong *kind* of wrong

The cleanup plan said:

> "Consolidating the 142 duplicated selector kinds in App.css … Later-wins overrides; every merge is a live visual change needing eyeball QA. Zero functional gain, big risk."

Two measurement errors, both of which **inflated** the count:

1. **Stale baseline.** It was measured before Phase 2 removed ~10 KB of rules for classes no component ever renders. Those contained duplicates too.
2. **Ignoring `@media` context — the important one.** The old count keyed on selector *text alone*, so it scored a rule as "duplicated" when the same selector appeared once at root, once in `@media(max-width:850px)` and once in `@media print`. **Those are not duplicates, they are the responsive design working.** There are **91 such selectors** here (`.editor-shell` lives in 4 contexts, `.print-sheet` 4, `.editor-nav` 3 …). A consolidation driven by the 142 figure would have deleted your breakpoints.

Corrected measurement:

| | |
|---|---|
| Rule entries after resolving selector lists and expanding `@media` | 955 (was 967) |
| Unique `(context, selector)` keys | 896 |
| **True duplicate groups (same context *and* same selector)** | **65 → 53** after Option A |
| … of which **9** were unreachable dead code | removed |
| … of which **3** were provably inert merges | folded |
| … of which **53** still affect rendering | not free — untouched |

---

## 2. Free win #1 — 9 dead rules (633 bytes, **no QA needed**) — **removed**

Why these are provably safe: §4. Each is a fossil layer — a later rule with the *identical* selector in the *identical* context re-declares *every* property, so the earlier one can never win.

| Line | Bytes | Dead rule | Buried by |
|---|---|---|---|
| 257 | 105 | `.editor-shell:not(.print-view) { grid-template-columns:82px … }` | line 336, same media block, now `48px` |
| 99 | 90 | `.markings-workspace { background:radial-gradient(circle at 50% 45%,#1c2c27,#090e0c 72%) }` | line 491 `background:#090e0c` |
| 260 | 78 | `.editor-info-resizer { left:calc(82px + …) }` | line 339, `calc(48px + …)` |
| 258 | 77 | `.editor-shell.info-hidden { grid-template-columns:82px 0 … }` | line 337 |
| 185 | 75 | `.editor-shell.info-hidden { grid-template-columns:96px 0 … }` | line 328 |
| 116 | 64 | `.editor-shell.print-view { grid-template-columns:96px 1fr }` | line 329 |
| 180 | 56 | `@media(max-width:850px) .editor-shell.print-view { grid-template-columns:1fr }` | line 342 — same effect, same value |
| 89 | 46 | `@media(max-width:850px) .editor-brand { min-width:70px; height:68px }` | line 343 (`48px`/`48px`) |
| 110 | 42 | `.size-preview canvas { cursor:crosshair }` | line 347 `cursor:auto` |

Read as history: **the nav rail was resized three times — 96px → 82px → 48px** — and each time a new rule was written *below* the old one instead of replacing it. Lines 256-261 are a whole orphaned `@media(max-width:1100px) and (min-width:851px)` block whose 4 rules are 3 dead + 1 live (§7 root cause).

## 3. Free win #2 — 24 dead declarations + 3 inert merges (~532 B) — **applied**

The first audit pass called this **35** single declarations. On re-inspection, **11 of those are not dead** — they live inside a *shared selector-list body* where a sibling alternative still needs the property. Example: `.history-restore, .history-delete { … color:#eef3ef … }` is one shared body; a later `.history-delete { color:#ff9a7a }` overrides it for `.history-delete` only, so `color:#eef3ef` is still live for `.history-restore`. Striking it would silently re-colour `.history-restore`. So **24 truly-dead declarations (232 bytes)** were removed, and the 11 shared-body declarations (189 bytes) were left in place.

Representative removals (each shadowed by a later same-property declaration, checked at the longhand level):
- `.pattern-face` / `.pattern-face.selected` stroke colours `#50635c` / `#ffb9a7` — a later shared `.pattern-face,.pattern-face.selected { stroke:none }` wins.
- `.seam` / `.seam.selected` `stroke-width:.008` / `.012` — later `.004` / `.007` win.

This does **not** fix the §5 bugs — the live `stroke:none` and `.004/.007` overrides are still in force; only their dead predecessors were deleted.

Full list of the 24, with line numbers: `_scratch/css_dupes.txt` (re-run after the edit; the 11 shared-body holdouts still appear there as "dead single declarations" — that is the weak per-alternative count, which the apply tool deliberately refuses).

**3 merges (300 bytes)** folded adjacent copies of a selector with disjoint properties and no interleaved competitor: `.import-studio.has-review`, `.piece-pattern-preview svg`, and — surfaced only after the first two folded, because folding them removed the one interleaving rule — `.piece-pattern-preview` itself. The audit's other 8 "C0" candidates were refused by the merge-safety guard in §4: `.orientation-label` is a shorthand/longhand trap (`border` vs `border-left`), and the rest are members of selector lists whose shared body would leak properties to the sibling selectors.

**Total §2 + §3 = 1,165 bytes removed (94,494 → 93,329 B), zero screenshots required.**

Arithmetic: 9 dead rules (633 b) + 24 dead declarations (232 b) + 3 merges (300 b) = **1,165 b**. The original 35-declaration figure (421 b) splits into 24 dead (232 b, removed) + 11 shared-body (189 b, refused).

> **Bonus find — 5 class names that are dead but still styled.** The dead-class tool still lists 5 names that appear in no `.ts`/`.tsx` anywhere (verified with the workspace search tool, not a shell grep — see the caveat below). They split into two shapes, and the tool declines both **by design**, not by accident:
>
> - `.allowance-input`, `.marking-guide`, `.size-guide` — only inside one `:is()` group at line 388, which mixes them with live names (`.marking-inspector`, `.measurement-card`, `.print-warning`).
> - `.replace-file` (line 72, as `.project-import-actions .replace-file { margin:0 }`) and `.measure-toggle` (line 108, as `.measurement-card .measure-toggle { … }`) — a descendant selector where the *live* class is the ancestor and the dead one is the subject.
>
> Removing either shape is safe for the same reason an `:is()` alternative is: the rule requires an element carrying the dead class, no such element is ever rendered, so the declaration block is unreachable. That's roughly 160 bytes and 5 fewer names to wonder about. It is **not** evidence that the earlier pass misfired — that tool deletes only rules whose *entire* selector is dead, which is the conservative and correct predicate for a first sweep; these five are the residue it deliberately left for a human. The `rules deleted: 0` line means "already applied", not "broken".
>
> Also worth knowing: `.fabric-guide`, `.rotate-axis-x` and `.save-status` are reported as deliberately *kept* — those class names are assembled at runtime (`class={`…${x}…`}`), invisible to static scanning. Which is the lesson in the caveat below: a "no matches" from a dumb text search proves nothing about a class name.

---

## 4. Why "provably dead" is a real claim, not a guess

A declaration is unreachable when:

1. a **later** rule exists with **the same selector** in **the same cascade context** (same `@media` condition, `@media print`, root), and
2. that later rule declares **the same property**, and
3. the earlier declaration is not `!important` while the later one is.

Identical selector + identical condition ⇒ identical set of matched elements ⇒ for that property the later value always wins ⇒ removing the earlier declaration cannot change any computed style, on any element, at any viewport.

Preconditions verified in this file (all three matter):

| Precondition | Occurrences (whole-file substring scan, `_scratch/peek_dead.mjs`) | Verdict |
|---|---|---|
| No `@layer` (layers reorder the cascade independent of source order) | `@layer` 0 | safe |
| No `@supports` (would make "context" capability-conditional) | `@supports` 0 | safe |
| No `revert` / `revert-layer` / `unset` / `initial` (a "winning" value that resolves *back* to the loser) | `revert` 0, `revert-layer` 0, `unset` 0, `initial` 0 | safe |
| `!important` handled, not ignored | 32 in the file. Exactly **1** dead declaration carries it (`.legend-selected-marking`, whose winning twin is `!important` too, so later still wins). **4** earlier-`!important` declarations were *refused* as dead — an early `!important` genuinely beats a later plain value for the same selector, so those stay put | checked |
| Selector lists resolved per-alternative (`.a,.b` counted for both) | 967 entries from 896 keys | checked |
| Grouping keyed on `(context, selector)`, never selector alone | §1 fix | checked |
| Selector-list bodies: a declaration is only dead if **every** alternative in the body is shadowed (`.a,.b { x }` → striking `x` needs a later `x` for both `.a` and `.b`) | 11 decls correctly refused on this basis | checked |
| "Same property" compared at the **longhand** level (`border` vs `border-left` are not the same property) | 1 merge (`.orientation-label`) refused on this basis | checked |

> **Tooling note, because it nearly poisoned this report:** `findstr` on Windows silently fails to match inside very long lines, and `App.css` has rules 200-400 chars per line (some far longer). `findstr /c:"70px"` reports *nothing* while a node scan finds 6 hits, including line 89 twice. Every absence claim in this report therefore comes from the node scan, not from `findstr`. If you re-run these checks by hand, use node — a `findstr` "no results" is not evidence of absence on this file.

---

## 5. The 39 real decisions — this is the sheet you asked to eyeball

These 29 groups are **live overrides**: the earlier value is a leftover, the later one is what you see today. Deleting the earlier copy is *visually* identical **only** because the later one already wins — which means the earlier rule documents an *intent someone had and abandoned*. Each line below is "was the old value a mistake, or is the new value one?"

Nothing in this table can be verified by a build, a test, or a linter. Only by looking.

| UI area | Selector | Old value (shadowed) | Value in force today |
|---|---|---|---|
| Editor nav rail (root) | `.editor-shell:not(.print-view)` | `grid-template-columns:96px …` | `48px …` |
| Editor nav rail (root) | `.editor-shell.info-hidden` | `96px 0 1fr` | `48px 0 1fr` |
| Editor nav rail (root) | `.editor-shell.print-view` | `96px 1fr` | `48px minmax(0,1fr)` |
| Editor nav rail (root) | `.editor-info-resizer` | `left:calc(96px + …)` | `left:calc(48px + …)` |
| Editor nav rail (1100-851px) | same three selectors | `82px` variants | `48px` variants |
| Editor nav rail (≤850px) | `.editor-brand`, `.editor-nav>a:not(.editor-brand)` | `70/68px`, `78/68px` | `48px` everywhere |
| Editor nav rail (root) | `.editor-nav>a:not(.editor-brand)` ×3 | `min-height:75px`, `padding:10px 4px` | `48px`, `padding:0` |
| Toolbar/legend | `.pattern-toolbar`, `.pattern-legend` | `justify-content:space-between`, `border-bottom:1px solid var(--line)` | `center` / `flex-start`, `0` |
| Pattern SVG | `.pattern-face`, `.pattern-face.selected`, `.markings-workspace.placing .pattern-face:hover` | strokes `#50635c`, `#ffb9a7`, `#9ed5c8` | **`stroke:none`** — pattern outlines are not drawn at all today |
| Seams | `.seam`, `.seam.selected` | `stroke-width:.008 / .012` | `.004 / .007` (half as thick) |
| Markings | `.markings-workspace` | radial vignette gradient | flat `#090e0c` |
| Markings legend | `.legend-marking`, `.legend-selected-marking` | `border-radius:50%`, `background:#72b8aa !important` | `2px !important`, `#e9b44c !important` |
| Markings list | `.marking-list img` | `42px` | `30px` |
| Import wizard | `.project-import-actions` ×4 props, `.primary` | `display:grid`, `margin-top:0`, `padding-top:0`, `gap:12px`, `min-width:0` | `flex`, `auto`, `22px`, `16px`, `190px` |
| 3D preview | `.preview-orbit:after` | `100px`, `border:1px solid #3f5f5a` | `45px`, `border:0` |
| Size preview | `.size-preview canvas` | `cursor:crosshair` | `cursor:auto` |
| Print | `.cover-sheet`, `.page-number`, `.tile-guides text` | `background:none`, `text-anchor:middle`, `fill:#333` | `#fffef9`, `end`, `#b34732` |
| History | `.history-delete` | `color:#eef3ef` | `#ff9a7a` |

**Three of these look like actual bugs, not leftovers** — worth deciding on their own merit, independent of any cleanup:

1. `.pattern-face { stroke:none }` kills the pattern-piece outline in the Pattern and Markings views, overriding three deliberate stroke colours. If pieces look borderless, this is why.
2. `.legend-marking { border-radius:2px !important }` cancels a `50%` (circle) intent one line earlier — a round/clear fight settled by `!important`.
3. `.seam` widths were halved twice (`.008 → .004`, `.012 → .007`): plausibly a deliberate thinning, or plausibly two rounds of "too thick" where one side overshot.

Rows 135 / 139 / 140 / 142 / 144 / 145 above are **shared selector-list bodies**, not dead code: the "old value" is still live for the sibling selector (`.pattern-toolbar` needs `border-bottom`, `.asset-library img` needs `42px`, `.history-restore` needs `color:#eef3ef`). They are overrides for the listed selector, but they are not deletable. Option A left every one of them alone — and left the three bugs above alone too: it removed only the dead predecessors (`.pattern-face` strokes, `.seam` widths), not the live `stroke:none` / `.004 / .007` overrides that *cause* the bugs.

## 6. The part that is *not* about values: 24 order-sensitive merges (3.5 KB)

C1 groups are the same selector declaring *different, non-overlapping* properties, with many competing rules in between — e.g. `.pattern-workspace` ×3 with **267** rules touching those same property names between the first and last copy; `.editor-info` ×3 with 237; `.editor-nav` ×2 with 233; `.dimension-inputs input` ×2 with 219.

Merging those copies means *moving declarations across 200+ cascade sites*. Each move can flip which selector wins for a partially-overlapping element. This is the class with the worst ratio: 3.5 KB of text for a full-layout regression sweep, and the "right" merge target is ambiguous (which of the 3 copies becomes the canonical one?). Four groups are nearly exempt from the problem — `.reset-correction`, `.piece-pattern-preview`, `.water::after` (1 competitor between the copies) and `.editor-brand .brand-mark` (2): if you ever want a taste of this class, those four are the only sane starting point. Separately, 1 group (class B) is a byte-identical copy with 19 competitors wedged between the twins — deleting "the duplicate" there *would* change rendering, which is exactly the trap §0's warning is about.

## 7. Root cause, if you want the duplication to stop *growing* — **done**

Every entry in §2 and the first 7 rows of §5 is the same story: **the nav rail width is hardcoded in 5 selectors × 3 contexts.** Nothing in the file says "the rail is 48px" once; instead each redesign re-declared the grid for `.editor-shell:not(.print-view)`, `.info-hidden`, `.print-view` and `.editor-info-resizer`.

One token collapses the whole class:

```css
:root { --nav-rail-width: 48px; }
/* then: grid-template-columns: var(--nav-rail-width) var(--editor-info-width) minmax(0,1fr) */
/*  and: left: calc(var(--nav-rail-width) + var(--editor-info-width) - 5px) */
```

After that, a future rail change is a one-line edit and *cannot* leave a stale layer behind. `--editor-info-width` already proves the pattern works in this file (declared line 184, consumed by the resizer). This is the only duplicate-related change with real functional value; it costs ~4 lines of edit and one responsive sweep (850 / 1000 / 1100 px).

---

## 8. Your options

| | Do | Gain | Change risk | Your QA time |
|---|---|---|---|---|
| **A** *(done)* | Delete §2 (9 rules) + §3 (24 dead decls + 3 inert merges) | **1,165 B** removed, and clears the 96px/82px fossil layers that actively mislead | **provable zero** (§4) | none — spot-check 3 screens if you want |
| **B** | A + collapse the orphaned `@media(max-width:1100px) and (min-width:851px)` block (256-261) and the duplicated ≤850px blocks into single ones | +260 b of already-dead text, −2 duplicate blocks; layout rules become findable (estimate, the win here is navigability not bytes) | small but real: 1 live decl (`.editor-info-content` padding, line 259) must survive the merge | one responsive sweep (3 widths) |
| **C** | A + resolve all 29 override groups in §5 (39 property decisions) | up to **+3.4 KB** beyond A (D-class wasted text is 3,752 b, less the 421 b A already removes) plus 3 probable **bugs** fixed (pattern stroke, legend radius, seam widths) | medium — each line is a judgement call, and 2 are `!important` fights | per-area: pattern, markings, import wizard, preview, print |
| **D** *(partly done — premise disproven, see §10)* | ~~split `App.css` per feature (`preview / pattern / print / import / shell`)~~ → **reduced to extracting only segments provable to be order-independent**; 2 of 6 candidates qualified | 3,539 B out of `App.css` into 2 named files; **CSS bundle byte-identical (82.68 kB)** | **provable zero** for what was taken; the full per-feature split was **rejected** as unsafe | none — bundle output is unchanged |
| **E** *(done)* | Do the §7 `--nav-rail-width` token only | kills the *cause*; no more rail fossils | tiny, 1 width value | done — token on `:root`, 12 rail sites now `var(--nav-rail-width)` |
| **F** | Nothing | 0 | 0 | 0 |

**What I would not do:** C1 (§6). 3.5 KB for a 200-cascade-site reshuffle with ambiguous merge targets.

**My pick: A now, then E, then D — in that order.** C is only worth doing while you're *already* looking at those screens for other reasons (the 3 suspected bugs in §5 are individually worth more than all the byte savings combined).

A is done. Post-apply audit: dead copies **9 → 0**, dead rules **0**, dead declarations **0 removed / 11 shared-body correctly refused**, duplicate groups **65 → 53**, file **94,494 → 93,329 B** (−1,165 B). The 11 shared-body declarations are the ones the apply tool refused on purpose (see §3/§4); every remaining group in §5/§6 is intentionally untouched.

**E is done** (§7 token): `--nav-rail-width: 48px` is now on `:root`, and the 12 hardcoded rail-width sites (shell grid templates ×7, resizer calc ×2, HUD calc ×2 across root / 1100-851 / 1000px contexts) all read `var(--nav-rail-width)`. A future rail change is now a one-line edit. File is 93,552 B after E.

**D is done, in reduced form — and the original plan for it was wrong.** See §10.

## 10. Why the per-feature split (D as originally written) was rejected

D assumed rules could be grouped per feature with *"order preserved per feature"*. Measured against the real file (`_scratch/option_d_probe.mjs`), that assumption does not hold:

| Measurement | Result | Meaning |
|---|---|---|
| Feature switches walking the file | **114** (a clean split would be ~5) | `App.css` is not feature-contiguous |
| Duplicate `(context, selector)` groups whose copies span >1 feature | **8** | grouping by feature reorders them and flips the winner |
| Properties written by more than one feature | **88 / 109** | features override each other constantly |

The 8 blocking groups — each a live override kept alive purely by source order:

```
.step, .eyebrow                                          preview + shell
.fabric-row, .fabric-remove, .add-fabric, .export-button  misc + pattern
.marking-inspector                                        pattern + print
.measurement-card (x3)                                    misc + print
```

A *contiguous* split (cut by byte span, concatenation byte-identical) is provably safe but buys little: at a 10-rule threshold it yields **20 files**, of which **222/874 rules (25%)** land in a file named after a different feature, and `misc` alone needs 7 numbered files. That moves the "where does this live" problem rather than solving it.

Two further constraints found while measuring:

1. **There are no section banners to cut on.** All 26 comments are inline explanations, not structural headers.
2. **A test reads `App.css` as source text** — `viewportTools.test.tsx:96` does `css.slice(css.indexOf('.viewport:after'), css.indexOf('.empty-preview'))`. Both anchors must stay in `App.css`, in order.

### What was actually taken

Only segments **proven order-independent** were extracted. The proof (`_scratch/option_d_reduced.mjs`) requires that no rule outside the segment (a) shares an exact `(context, selector)` key, or (b) competes at *equal specificity* on a property where both could match one element — comparing rightmost compounds and ancestor class sets, since `.microwave.active` and `.viewport-tool-button.active` can never be the same element. Of 6 foreign-free candidate segments, **2 qualified**:

| File | Rules | Bytes | Contents |
|---|---|---|---|
| `app/src/styles/export-dialog.css` | 23 | 2,327 | `.export-dialog*`, `.export-summary*`, plus its `@media(max-width:560px)` block |
| `app/src/styles/shortcuts.css` | 10 | 1,212 | `.shortcut-*` overlay (`KeyboardHelpOverlay.tsx`), `.fabric-drag`, `.fabric-row.drag-over` |

The other 4 were refused: `.fabric-*` and `.size-editor` segments have exact-key collisions (`.fabric-row`, `.measurement-card`, `.dimension-inputs`), and `.viewport-tools` collides on `top`/`right` with its own later copy.

`App.css` is now **90,085 B / 561 lines** (from 93,552 / 571) and begins with the two `@import`s. Proofs: extracted text is a pure move (no bytes altered), rule set identical (922 before and after), brace balance 0, and — the decisive check — the built bundle is **82.68 kB, byte-for-byte what it was before the split**, so the cascade is provably unchanged.

## 9. Reproduce / re-audit after any change

```bat
node _scratch\css_dupes.mjs        :: -> _scratch\css_dupes.txt  (inventory, Z/A/B/C/D lists, line numbers)
node _scratch\peek_dead.mjs        :: independent raw-line cross-check of the 9 dead rules + their winners
node _scratch\option_a.mjs         :: Option A applier — dry-run by default, --apply writes; must now report 0 whole dead rules / 0 dead decls / 0 merges
node _scratch\option_e.mjs         :: Option E applier — rewrote the 12 rail-width sites to var(--nav-rail-width); already applied, re-running is a no-op
node _scratch\css_prune.mjs        :: the dead-CLASS audit (Phase 2) - idempotent now: 0 bytes changed, 26/26 comment pairs, all proofs pass
git -C app diff --stat -- src/App.css
cd app && npm run build && npm run test && npm run lint
```

Method (why these numbers are trustworthy): a comment-masked brace-matching scanner walks `App.css`; each rule is split on top-level commas into per-alternative entries; `@media` / `@media print` become part of the group key so a root rule and its responsive override are never compared as duplicates; declarations are parsed with value + `!important`; then the §4 shadow test runs, plus a conservative "did any rule in between touch this property name" interleave test used to separate C0 from C1. Raw output: `_scratch/css_dupes.txt` (203 lines).

**Caveats, stated plainly.** `@keyframes`/`@font-face` bodies are skipped as opaque (8 blocks) — duplicate `@keyframes` names would *not* show up in these numbers, and I did not check them. Dynamic class names built by template strings are invisible to the *prune* audit (Phase 2), which is why that tool kept `button.suspend`, `.tool` etc. Two shell traps bit this report while it was being written, so avoid them: `findstr` silently fails to match inside long lines (it reported no `70px` in a file containing 6), and this project's helper `_scratch/grep.mjs` receives cmd.exe's quote characters *as part of the regex*, so `"a|b"` searches for a literal quoted `a` … `b"` and happily reports NO MATCHES for names that do exist. Use the workspace search tool, or node with a quoted script file, for any absence claim. Byte totals count source text only — they say nothing about transferred size (the file is gzip'd and served once).



