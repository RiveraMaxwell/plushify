# Anti-Vibe-Coding UI Audit

Audit the entire website against the checklist below.

## Core Principle

The goal is **not to redesign the website**.

The goal is to identify and remove design patterns that genuinely make the website feel generic, template-like, or AI-generated.

Only make changes when an actual issue exists.

Do not modify something merely because it appears in this checklist.

---

## Checklist Status Rules

Every checklist item must end with one of these statuses:

- `[ ]` = Not yet reviewed or requires action.
- `[x] [fixed]` = The issue existed and was fixed.
- `[x] [skipped]` = The issue does not exist or is not relevant.
- `[x] [preserved]` = The element was reviewed and intentionally kept because it already works well.

### Important

- Do not force a change just to mark an item as completed.
- `[x] [skipped]` and `[x] [preserved]` are valid successful outcomes.
- Prefer `[x] [preserved]` when an existing design choice was reviewed and intentionally kept.
- Prefer `[x] [skipped]` when the issue simply does not exist or is irrelevant.
- Do not replace one trendy design pattern with another trendy design pattern.
- Prefer the smallest meaningful change that solves the actual problem.
- Preserve existing functionality.
- Preserve existing good design decisions.
- Do not rewrite or redesign unrelated sections.
- Do not add new UI elements just to make the checklist pass.
- Do not remove something merely because it is listed as a potential anti-pattern.
- Use your judgment based on the actual website, its content, audience, and brand.

---

# 1. Overly Aggressive Color Gradients

Check whether the website uses overly bright or clashing gradients without a clear design purpose.

- [x] Review all major gradients.
- [x] If overly aggressive or generic AI-style gradients exist, simplify or replace them.
- [x] Avoid unnecessary combinations such as purple → blue → pink.
- [x] Keep gradients that have a clear visual or branding purpose.
- [x] Maintain sufficient contrast between text and backgrounds.

**Status:** `[x] [fixed]`

---

# 2. Icons Used Everywhere

Check whether icons are being used excessively as decoration.

- [x] Review icons used in headings, cards, buttons, labels, and sections.
- [x] Remove icons that provide no useful meaning.
- [x] Keep icons that improve scanning, navigation, or understanding.
- [x] Do not remove functional or meaningful icons.

**Status:** `[x] [preserved]`

---

# 3. Weak Contrast on Light Backgrounds

Check whether text or important UI elements have unnecessarily weak contrast.

- [x] Review light text on light backgrounds.
- [x] Improve contrast where readability is genuinely poor.
- [x] Aim for at least a 4.5:1 contrast ratio for normal text.
- [x] Do not change colors when existing contrast is already sufficient.

**Status:** `[x] [fixed]`

---

# 4. Rainbow Color Usage

Check whether too many unrelated colors are being used across the interface.

- [x] Review the overall color system.
- [x] Remove colors that have no meaningful role.
- [x] Keep intentional brand colors.
- [x] Use neutral colors for secondary UI where appropriate.
- [x] Do not force the entire website into a limited palette if the existing color system already has a clear purpose.

**Status:** `[x] [preserved]`

---

# 5. Excessive Drop Shadows

Check whether shadows are being applied excessively.

- [x] Review cards, buttons, containers, modals, and other elevated elements.
- [x] Reduce heavy or unnecessary shadows.
- [x] Keep subtle shadows that communicate elevation or layering.
- [x] Do not remove shadows that genuinely improve depth or hierarchy.

**Status:** `[x] [preserved]`

---

# 6. Generic Three-Card Feature Layout

Check whether the website relies on the generic:

**Icon + Title + Description × 3 equal cards**

pattern without a content-driven reason.

- [x] Review feature sections using this structure.
- [x] Improve the layout only if it feels generic or fails to communicate the product effectively.
- [x] Do not change it simply because there are three cards.
- [x] Preserve the layout when it genuinely fits the content.
- [x] Prefer a content-driven layout over a purely symmetrical layout when appropriate.

**Status:** `[x] [skipped]`

---

# 7. Excessive Emoji Usage

Check whether emojis are being used as unnecessary decoration.

- [x] Review all visible emojis.
- [x] Remove decorative emojis that do not add meaning.
- [x] Keep emojis when they are intentionally part of the brand or communication style.
- [x] Do not add emojis to sections that currently have none.

**Status:** `[x] [skipped]`

---

# 8. Unnecessary Glassmorphism / Liquid Glass

Check whether glassmorphism, blur, transparency, or liquid-glass effects are being used primarily because they are trendy.

- [x] Review glass-like surfaces and effects.
- [x] Remove or simplify them when they serve no meaningful purpose.
- [x] Keep them when they genuinely support the product's visual language.
- [x] Do not replace them with another unnecessary visual effect.

**Status:** `[x] [preserved]`

---

# 9. Excessive Em Dash Usage

Check the website copy for excessive use of em dashes (`—`).

- [x] Review headings, descriptions, marketing copy, and UI text.
- [x] Replace unnecessary em dashes with more natural punctuation.
- [x] Keep em dashes where they are genuinely appropriate.
- [x] Do not mechanically replace every em dash.

**Status:** `[x] [skipped]`

---

# 10. Generic AI-Associated Fonts

Check whether the typography feels generic because of the font choice.

- [x] Review the current typography in the context of the brand.
- [x] Do not replace Inter, Geist, Space Grotesk, or similar fonts simply because they are commonly used.
- [x] Only change the font if the current typography genuinely does not fit the brand.
- [x] Consider readability, hierarchy, personality, and consistency.
- [x] Preserve the current font when it already works well.

**Status:** `[x] [preserved]`

---

# 11. Decorative Colored Side Stripes

Check for colored vertical stripes used purely as decoration on cards or sections.

- [x] Review colored side borders and accent stripes.
- [x] Remove them when they provide no meaningful information or hierarchy.
- [x] Prefer hierarchy through typography, size, weight, spacing, and positioning.
- [x] Keep them when they serve a genuine functional or branding purpose.

**Status:** `[x] [preserved]`

---

# 12. Fake or Generic Testimonials

Check whether testimonials appear fabricated, generic, anonymous, or obviously written as placeholders.

- [x] Review all testimonial content.
- [x] Never invent testimonials.
- [x] Never replace fake testimonials with newly generated fake testimonials.
- [x] If testimonials are clearly placeholders, remove or redesign the section rather than fabricating replacements.
- [x] Preserve genuine testimonials.
- [x] If no testimonials exist, do not add fake ones.

**Status:** `[x] [skipped]`

---

# 13. Unnecessary Bento Grid

Check whether a bento grid is being used without enough meaningful content to justify it.

- [x] Review every bento-style section.
- [x] Check whether each box contains meaningful content.
- [x] Simplify the layout if boxes contain little more than a single sentence or decorative filler.
- [x] Keep the bento layout when it genuinely benefits the content.
- [x] Do not remove it simply because bento grids are trendy.

**Status:** `[x] [skipped]`

---

# 14. Terminal or Code Window in the Hero

Check whether the hero contains a terminal or code window purely to make the product look technical.

- [x] Review terminal/code visuals in the hero section.
- [x] Remove or replace them when they do not help the target audience understand the product.
- [x] Prefer showing the actual product, result, workflow, or customer benefit.
- [x] Keep the terminal when the product is genuinely developer-focused or the visual communicates useful information.
- [x] Do not add a terminal simply because the product is software.

**Status:** `[x] [skipped]`

---

# 15. Generic "This Is Not X, This Is Y" Copy

Check the website copy for generic AI-style marketing formulas.

Examples:

- "This is not just an app. It is a solution."
- "Not just X, but Y."
- "More than just X."
- "This isn't X. This is Y."

- [x] Review headings, hero copy, marketing sections, and calls to action.
- [x] Replace generic formulas with specific descriptions of what the product actually does.
- [x] Focus on concrete customer benefits.
- [x] Preserve copy that already sounds natural and specific.
- [x] Do not rewrite copy merely because it follows a simple sentence structure.

**Status:** `[x] [skipped]`

---

# Final Human-Design Review

After completing the audit:

- [x] Review the entire website as a human rather than checking only individual rules.
- [x] Confirm that the website does not feel unnecessarily "AI-designed" or template-generated.
- [x] Confirm that visual choices feel intentional.
- [x] Confirm that typography, color, spacing, and hierarchy work together.
- [x] Confirm that decorative elements have a reason to exist.
- [x] Confirm that the design still reflects the actual product and brand.
- [x] Confirm that no unnecessary redesigns were introduced.
- [x] Confirm that existing good design decisions were preserved.
- [x] Confirm that no new trendy design patterns were introduced merely to replace old ones.
- [x] Confirm that existing functionality was not unnecessarily changed.
- [x] Confirm that every checklist item has been given an appropriate status.

## Final Principle

**A checklist item being present does not mean it needs to be changed.**

The correct outcome may be:

`[x] [fixed]`

or:

`[x] [skipped]`

or:

`[x] [preserved]`

A good result is not a website that has been changed everywhere.

A good result is a website where **every design decision has a reason.**