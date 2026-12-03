# Creator Hub — Design Skills Pack (anti-slop + UI-fix playbook)

**Purpose.** The rebuild's single source of design truth, distilled from the real Claude skill files listed in §1. The coordinator follows this pack; where it conflicts with an earlier note, this pack wins. The user's locked system (palette, type, spacing, motion) is restated in §2 — the skills confirm most of it and correct three of its edges; those corrections are recorded there, not argued elsewhere.

**How to use it.** Work in this order:
1. **Hallmark Floor (§4.1)** — non-waivable. If a line breaks the Floor, rewrite the element.
2. **Impeccable craft floor (§4.2)** — the quality floor + absolute bans. Read immediately before any UI edit.
3. **Unslop passes (§4.3)** — the fix order: spacing → color → icons → copy → type → layout → details → visuals → motion.
4. **Vercel guidelines (§4.4)** — the pre-ship review checklist.
5. **Anthropic frontend-design (§4.5)** — direction and taste when a choice is free.
6. **Emil animate + fix-layout-shift (§4.6)** — motion decisions and shift hunting.
7. **Taste Skill / UI/UX Pro Max (§4.7)** — reference only; their toolchains are not installed here.

**What this pack is not.** It is not the skills themselves. The full skill files live at the URLs in §1; when a rule here is ambiguous, read the source file, don't guess. No skill's scripts are installed in this repo (no `impeccable` binary, no `gate.mjs`, no `sloplint`, no `search.py`, no `shifts.cjs`) — the rules are applied by hand and checked in a real browser.

---

## 1. Sources — fetched Dec 3, 2026 (raw files, read-only)

| # | Skill | Repo / path | Version | HEAD (main, Dec 3 2026) | Stars (live, Dec 3 2026) | License | Role in this pack |
|---|-------|-------------|---------|--------------------------|--------------------------|---------|-------------------|
| 1 | frontend-design | `anthropics/skills` — `skills/frontend-design/SKILL.md` | — (file stable since Sep 2026) | `6e83444f` | 203,820 (repo) | Apache-2.0 | Direction + taste |
| 2 | webapp-testing | `anthropics/skills` — `skills/webapp-testing/SKILL.md` | — | `6e83444f` | 203,820 (repo) | Apache-2.0 | Test protocol (§6) |
| 3 | web-design-guidelines | `vercel-labs/agent-skills` — `skills/web-design-guidelines/SKILL.md` + `references/command.md` | 1.1.0; rules pinned to `vercel-labs/web-interface-guidelines@434b7f9` (SHA-256 `d246b026…`) | `5a37a632` | 35,382 (repo) | MIT (per README) | Pre-ship review |
| 4 | impeccable | `pbakaus/impeccable` — `.claude/skills/impeccable/SKILL.md`, `reference/craft-floor.md`, `reference/operate.md`, `reference/critique-rubric.md` | 4.13.1 | `85c3eeb7` | 121,184 | Apache-2.0 | Quality floor, Operate mode, critique rubric |
| 5 | taste-skill | `Leonxlnx/taste-skill` — `skills/taste-skill/SKILL.md` | 2.5.1 | `952435f6` | 124,927 | MIT | Checklist reference (marketing-site parts do not apply; see §4.7) |
| 6 | hallmark | `Nutlope/hallmark` — `skills/hallmark/SKILL.md` | 2.0.0 | `04977e15` | 65,702 | — (see repo) | Non-waivable Floor |
| 7 | unslop | `heydamir/unslop` — `skills/unslop/SKILL.md` | — | `620163ee` | 25,455 | CC-BY-4.0 (credit @heydamir in any adaptation) | Fix passes + checklist |
| 8 | ui-ux-pro-max | `nextlevelbuilder/ui-ux-pro-max-skill` — `.claude/skills/ui-ux-pro-max/SKILL.md` | 2.15.0 | `9ef93c0d` | 157,876 | MIT | Priority table (its `search.py` database is not installed) |
| 9 | animate | `emilkowalski/skills` — `skills/animate/SKILL.md` | — | `f2a50de0` | 62,308 (repo) | MIT | Motion decisions |
| 10 | fix-layout-shift | `emilkowalski/skills` — `skills/fix-layout-shift/SKILL.md` | — | `f2a50de0` | 62,308 (repo) | MIT | Shift hunting + proof |

Install commands (for reference only — nothing is installed by this pack):
`npx skills add anthropics/skills`, `npx impeccable install`, `npx skills add https://github.com/Leonxlnx/taste-skill`,
`npx skills add vercel-labs/agent-skills`, `npx skills add nextlevelbuilder/ui-ux-pro-max-skill`.

**Skipped with reason.** `shadcn` skill (React-only; this prototype is vanilla HTML/CSS/JS). `huashu-design` (Chinese-language, marketing-page system; not applicable to an Operate-mode app). `designer-skills` (critique-only, 2.9k stars, adds nothing over Impeccable's rubric). Impeccable `critique-rubric.md` tail (lines 549–876, scoring tables/personas) was not fetched — the cognitive-load checklist and Nielsen heuristics in lines 0–549 carry the usable substance.

---

## 2. The locked Creator Hub system — restated, with skill corrections

The user's locked system stands. The skills confirm it except for the three corrections below.

| Axis | Locked rule | Skill verdict |
|------|-------------|---------------|
| Palette | ONLY Deep Ocean `#123B40`, Aqua Splash `#85CED1`, Cloud White `#F5F8F7`, Graphite `#20282C`, Muted Teal `#397D80`. One accent, no gradients. | **Confirmed.** No violet anywhere (Taste: "never violet"); no purple-blue gradient (Hallmark Floor 11, Unslop, Impeccable). Muted Teal is the single accent; Aqua Splash is a highlight tint / accent text on Deep Ocean only (contrast: Aqua on Deep Ocean 6.81:1; Muted Teal on Cloud White 4.45:1 — large text/UI only, never small body text). |
| Type | Newsreader serif + Inter. Headlines ≥64px where they lead. Type scale 1.333 from 17px. Measure 66ch. | **Confirmed with one correction.** 66ch sits inside Impeccable's 65–75ch body measure; display cap 6rem covers ≥64px heads. **Correction:** 1.333 is a *display* ratio. App-UI text (labels, buttons, body inside app surfaces) uses the tighter Operate ratio 1.125–1.2 (Impeccable operate.md) — a 1.333 step between every UI label is noise, not hierarchy. |
| Spacing | 8px unit. Section padding only {32, 48, 64, 96, 128}. | **Confirmed, with a scope note.** 8px is a multiple of Unslop's 4px grid, so it complies. But {32…128} is the *section* scale. Cards pad 20–24, page edges 24–32, sidebar rows 32–36 tall with 2–4 gaps (Unslop §1). Do not pad cards at 32+. |
| Motion | Headings-only, 560ms easeOutExpo. Honor reduced motion. | **Corrected.** 560ms is allowed ONLY for heading/display entrances. All interactive feedback (buttons, dropdowns, toasts, toggles, menus, tabs) is 150–250ms (Emil, Impeccable operate). Never `ease-in` on UI; never `transition: all`; `transform`/`opacity` only. Reduced-motion variant ships with every animation, never as a follow-up. See §5.4. |
| Layout | LinkedIn structure (feed, profiles, network, messaging, Deal Room, admin) + premium editorial skin. Both Creator and Business layouts. | **Confirmed.** Operate mode: standard nav patterns (top bar + side nav, tabs) are a virtue here, not a cliché. The two layouts share tokens and differ in structure, never in tokens. |

**Three corrections the skills force on earlier notes:**
1. **The "one italic word" trick is BANNED.** An earlier scrape described the new AI look as "cream + serif + one italic word + terracotta". Hallmark Floor rule 3 bans one italic word inside a roman heading; Anthropic frontend-design lists single-word accenting as a top tell of a generated page. Do not use it anywhere.
2. **Eyebrow/kicker labels are BANNED.** Impeccable craft-floor makes the eyebrow a ban ("no brief earns it back"); Hallmark Floor rule 9 bans eyebrows and tracked-caps labels. The prototype's `FOR BUSINESSES` / `FOR CREATORS` style eyebrows must be deleted; the heading carries its own weight.
3. **The old warm-paper/amber hub system matches Anthropic's #1 AI cluster** (warm cream `#F4F1EA` + serif display + terracotta accent). It must not leak into this rebuild. The Deep Ocean/Aqua palette is the direction; the warm system stays with the 10 hubs.

---

## 3. Direction for this rebuild (write it down before building)

From Unslop §Direction + Anthropic §Ground your designs. Five lines, derived from the product, never from trends:

- **Product.** Creator Hub is a professional network where businesses hire creative talent directly — creators find paid briefs, businesses shortlist and agree terms, both track the work in the Deal Room. No escrow, no payouts, no campaign execution.
- **Character.** Calm, exact, a little warm. (Not "clean, modern, premium" — those describe every template.)
- **World.** A hiring desk and a noticeboard: paper, ink, ledger lines, stamped approvals. That world sets the tint of the neutrals and the editorial serif; it does not set decoration.
- **Moments.** One or two per surface, from what the product shows: the Deal Room handshake/approval moment, and the brief card's rate + terms set beautifully. Nothing else gets rich color.
- **Signature.** One small detail only this product would have, used consistently: the Digital Handshake mark on agreed terms. One detail, not five.

**Template check (Unslop checklist, last line).** Swap the product name for another product's. If the screen still fits, push the direction harder in the copy, the visual, and the signature detail.

**Mirror test (Hallmark §2).** Would a neighbouring prompt in the same category get this exact combination? If yes, change one decision and say which.

---

## 4. The rules, distilled

### 4.1 Hallmark Floor — 16 rules, none waivable

1. Every colour and every font goes through a token declared at `:root`. No literal colour or `font-family` past the token block.
2. Never `transition: all`. Never animate `width`, `height`, `top`, `left`.
3. Never one italic word inside a roman heading.
4. `overflow-x: clip` on both `html` and `body`. Never `hidden`, never `100vw`.
5. Image-bearing grid tracks use `minmax(0, 1fr)`; display heads carry `overflow-wrap: break-word; min-width: 0`.
6. Every interactive element has `:focus-visible`, appearing instantly.
7. Every animation has a `prefers-reduced-motion: reduce` fallback; content is visible with scripting off.
8. Never an invented metric, testimonial, logo wall, or case-study count.
9. Never an eyebrow; never a label in tracked capitals or small caps. Labels, captions, table heads, tags, nav links are the body face, a step smaller, sentence or lower case, untracked.
10. Never middle-dot-joined meta strings (`A · B · C`), arrows glued to link text, or decorative status dots.
11. Never a purple-to-blue gradient, a card inside a card, an emoji as an icon, or a hand-drawn browser/OS window.
12. The hero's headline, one sentence, and primary action are all visible at 1280×800 without scrolling. (Applies to auth/landing pages; on app home, the first screen says what the surface is and shows its one action.)
13. About 80 words on any one screen; the hero's text is the headline, one sentence, and its actions.
14. The container is capped and centred: at 1920 the gutters grow, the measure and the grids do not.
15. One primary button style, one container width, one column gap below the hero, one radius per nesting level, never more centred heading groups than left-aligned ones.
16. **Sweep before handoff:** run the checklist in §7 and fix every FAIL. A fabricated pass is itself slop.

### 4.2 Impeccable craft floor — verify before handing back

**Verify (each is a check on the built result, not an intention):**
- **Contrast:** body and placeholder text ≥4.5:1, large text ≥3:1. On coloured surfaces tint secondary text from that hue or the foreground; never gray.
- **Depth:** shadows carry an offset and a soft blur. A zero-offset coloured halo is decoration.
- **Spacing:** tight groups, generous separation, more space above a heading than below it. Read the computed values.
- **Type:** body measure 65–75ch, display max 6rem, tracking floor −0.04em, balanced headings, obvious scale and weight steps. Run the real copy at every breakpoint and fix what overflows.
- **Motion:** one authored moment, not scattered effects and not one identical entrance on every section. Exponential ease-out from an already-visible default.
- **States:** hover, disabled, loading, error, empty — on every control. Plus real content, working controls, responsive composition, keyboard focus.
- **Browser surfaces:** theme what you did not draw — text selection, caret, custom scrollbars, focus rings, underline offset, tabular numerals in data. This is the cheapest signal a page was built rather than assembled, and the one models skip most reliably.
- **Copy:** the product's own language. Controls name their action; errors name the problem and the recovery.
- **Coverage:** every brief requirement present and findable within seconds.

**Refuse (the category's defaults, not bans — the brief's own words can earn any of them except the eyebrow; reaching for one when the axis is free means rewriting the element):**
- Same-size cards of icon + heading + text as the page structure. Cards are the lazy container; nested cards are always wrong.
- The hero-metric template: big number, small label, supporting stats, accent.
- A kicker/eyebrow above a heading — **this one is a ban, not a default.**
- Section numbers (01 / 02 / 03) unless the sequence itself carries information the reader needs.
- A modal for a task that needs neither interruption nor protected focus.
- Gradient text. Glass and blur as decoration. A bar down one side of a rounded box (use a full border, a tint, or a leading icon/label).
- Hard offset shadows (`box-shadow: 4px 4px 0`) outside a world that is actually neobrutalist.
- Sparklines, progress rings, and soft-shadowed rounded rectangles standing in for content.
- Monospace as a costume for "technical" rather than for code, data, or measurement.
- A system display face (Impact, Arial Black, platform sans) as the display voice. Source and self-host a face whose character matches.
- Unicode glyphs or emoji standing in for an icon system. Icons are drawn, from one real library or authored SVG, in one consistent stroke and weight.
- Geometric masks standing in for organic contours.
- Light or dark picked by category. Pick it from the use scene: who, where, under what ambient light.

**Operate mode (this product is Operate, not Persuade — Impeccable `operate.md`):**
- The product slop test is earned familiarity: a category-fluent user must trust the interface immediately. Failure here is strangeness without purpose — over-decorated buttons, mismatched form controls, gratuitous motion, display fonts where labels should be, invented affordances for standard tasks. The tool disappears into the task.
- One family is often right for product UI. Fixed rem scale, not fluid. Tighter scale ratio 1.125–1.2.
- Restrained by default. Accent only for primary actions, current selection, state indicators — never decoration. A second neutral layer for sidebars, toolbars, panels.
- Every interactive component has default, hover, focus, active, disabled, loading, error. Don't ship with half of these.
- Skeleton states for loading, not spinners in the middle of content. Empty states that teach the interface, not "nothing here."
- Consistent affordances. Same button shape. Same form-control vocabulary. Same icon style.
- Overlays escape their container — a dropdown inside `overflow: hidden/auto` gets clipped; use `<dialog>`, the popover API, `position: fixed`, or a portal.
- 150–250ms on most transitions. Motion conveys state, not decoration. No orchestrated page-load sequences.
- Product constraints (do not do these): decorative motion that doesn't convey state; inconsistent component vocabulary; display fonts in labels/buttons/data; reinventing standard affordances for flavor; heavy color or full-saturation accents on inactive states; modal as first thought — exhaust inline/progressive alternatives first.
- Product permissions (allowed here, not on brand surfaces): system fonts and familiar sans defaults; standard nav patterns (top bar + side nav, breadcrumbs, tabs); density; consistency over surprise.

### 4.3 Unslop — the nine passes, in order

Finish a pass across the whole screen before starting the next. Spacing first (everything reads differently once the rhythm is right). Copy before type and layout (headline length decides size and position). Visuals and motion last (they must fit a screen that already works without them).

1. **Spacing.** 4px grid (8px unit complies). Same thing, same size: all rows in a list share one height and one gap; all cards in a row share one padding. Space shows grouping: space inside a group is smaller than space between groups. Things line up: icons in one column, labels start on one line, numbers align right in one column. Padding follows density: compact panels/sidebars ~16, cards 20–24, page edges 24–32. Navigation is the densest part: rows 32–36 tall, 2–4 between, icons in one column, labels on one line; a section label sits closer to its own items than to the section above (24 above, 8 below). Remove one-off values that break the rhythm (`mt-[13px]`, `py-[11px]`).
2. **Color.** One tinted neutral ramp; background, surfaces, borders, text all from it. In app surfaces the backgrounds stay neutral — the world shows in the accent, the charts, and the moments, not in the surfaces. Three text roles: primary, secondary, muted. One accent in the chrome, used rarely (primary action, selection, the one number that matters). Accent with text on it reaches 4.5:1; accent as text needs the same. Semantic colors only carry meaning, toned down. Remove hue gradients, gradient text, coloured glows/shadows, radial washes, blobs, neon borders. Borders are quiet hairlines (text colour at 6–10% opacity). Depth on dark themes comes from surface steps and hairlines, not shadows. A gradient is allowed only as a small tone shift inside one neutral — never from one hue to another.
3. **Icons.** Every emoji-as-icon becomes a line icon from one set (Lucide if the project has none). One size and one stroke everywhere: 16 or 18px, 1.5 stroke. Icons take their text role's colour, never their own. Icon box same width in every row, gap to label fixed at 8 or 10. Drop icons that add nothing.
4. **Copy.** Headlines say what the product does for whom, in plain words, and could not fit another product. No exclamation marks. No greeting headlines ("Welcome back, …!"). Short labels (`Search`, not `Search anything…`). A change says what it compares to (`+12% vs last month`). Headlines, labels, buttons, captions end without a period. No hype words (supercharge, seamless, unlock, magic, revolutionize, game-changing) and no `AI-powered` on everything. Claims that cannot be checked are removed unless the user confirms they are real — list them in the report. Mock data looks real, never `[X]` or `123,456`. `PRO` / `New ✨` / `Beta 🚀` badges go away unless genuinely needed, and then they are quiet text.
5. **Type.** One family for the interface + at most one partner (mono for figures/meta, or a display face for large headlines). A few sizes from a scale, weights 400 and 500, 600 at most for rare emphasis — no 700–900 headings, no gradient text. Hierarchy from size and colour, not weight. Sentence case everywhere (`Navigation`, not `NAVIGATION`). Small text never gets negative tracking. Numbers use `tabular-nums` and one format across the screen. No italic for emphasis.
6. **Layout.** Keep the sections and their order; inside a section, alignment and proportions may change when that makes the screen clearer. App shells fill the viewport: sidebar 240–280, fluid content capped ~1440–1600, page as long as its content. **Never shrink an app into a narrow centred column** (this is the Home spacing fix: the content must fill to its cap, not stop short leaving a dead band). Long headlines align left; centred text only for one or two short lines. One primary action + at most one secondary next to it. Navigation stays quiet: logo, links, one button; Log in is a quiet text link. Compose the first screen as a whole — no dead empty band. On small screens everything stacks in reading order, headline drops to the mobile size, the visual comes after the actions; dense previews get simpler, never zoomed down; no text below 11px.
7. **Details.** Nested radius: inner = outer − padding between them, never less than 4. Controls 8–10, cards 12–16, panels 14–20. Not everything is a pill. Counts and meta become quiet text, often mono and muted, not glowing pills. Charts sit on a muted grid with muted mono labels; one accent per chart; one main chart is clearly the biggest thing — anything else showing data is smaller and different in kind (ranked list, short table), never a second chart of the same size. Stat cards are numbers: label, big figure, change with what it compares to — no sparklines, tallies, mini bars, or filler icons. Vary the sizes: equal-width cards with the same content read as a template (three or four compact stats above one wide chart, or a wide chart next to a narrow list). Active state is a small surface step with a hairline highlight, not a gradient with a glow. Hover and focus states exist and stay inside the palette. The logo is the product name in the main family plus a simple mark — no gradient wordmark, no sparkle tile.
8. **Visuals.** Decorative filler goes (glossy blobs, orbs, floating cubes, glowing grids). App screens almost never need generated images — their moments come from the product itself: a chart drawn with care, figures set beautifully, real content, a status that feels alive. Generate images only for empty states, onboarding, and marketing moments, or when asked. A physical thing the product deals with is usually better built in code with real materials.
9. **Motion.** Remove looping motion (pulse/ping on non-live things, shimmer, breathing glows, floating elements, parallax). Remove `transition-all`, bouncy springs, `hover:scale` on cards, anything moving more than a few pixels on hover. Keep motion that explains something: hover is a quick colour/surface change, press is a tiny scale down, a menu fades and rises a few pixels from where it opens, a changed number tweens. Name the transitioned properties (`transition-colors`, `transition-[transform,opacity]`). Never animate width/height/top/left/margins/large blurs. One easing curve and a few durations. At most one entrance on load — a short fade and rise for the main content with a small stagger, not every card flying in from a different side.

**Do not (Unslop):** rename the product; change what the product is; replace removed decoration with new decoration; swap one trend for another (glass, grain, noise, neon, bento grids); invent features, claims, or data; fall back to the same look for every product.

### 4.4 Vercel Web Interface Guidelines — the pre-ship review

Apply to every file before handoff. Output findings as `file:line`, terse, no preamble.

- **Accessibility.** Icon-only buttons need `aria-label`. Form controls need `<label>` or `aria-label`. Interactive elements need keyboard handlers. `<button>` for actions, `<a>` for navigation (never `<div onClick>`). Images need `alt` (or `alt=""` if decorative); decorative icons `aria-hidden="true"`. Async updates (toasts, validation) need `aria-live="polite"`. Semantic HTML before ARIA. Headings hierarchical `<h1>`–`<h6>`; include a skip link. `scroll-margin-top` on heading anchors.
- **Focus.** Visible focus on every interactive element (`:focus-visible`, never `outline: none` without a replacement). Prefer `:focus-visible` over `:focus`. Group focus with `:focus-within`. Sticky headers/overlays must not cover the focused element.
- **Forms — directly fixes the live search-box email glitch.** Inputs need `autocomplete` and a meaningful `name`. Use the correct `type` (`email`, `tel`, `url`, `number`, `search`) and `inputmode`. **The search box is `type="search"`, `name="q"`, `autocomplete="off"` — a search field must never hold or restore the user's email.** Never block paste. Labels clickable. Disable spellcheck on emails/codes/usernames. Checkbox/radio label + control share one hit target. Submit stays enabled until the request starts; spinner during request. Errors inline next to fields; focus the first error on submit. Placeholders end with `…` and show an example pattern. Warn before navigation with unsaved changes.
- **Animation.** Honor `prefers-reduced-motion`. Animate `transform`/`opacity` only. Never `transition: all` — list properties. Correct `transform-origin`. Animations interruptible. Autoplay motion >5s needs pause/stop/hide controls.
- **Typography.** `…` not `...`. Curly quotes, not straight. Non-breaking spaces (`10&nbsp;MB`, brand names). Loading states end with `…`. `font-variant-numeric: tabular-nums` for number columns. `text-wrap: balance` / `text-pretty` on headings.
- **Content.** Text containers handle long content (`truncate`, `line-clamp-*`, `break-words`). Flex children need `min-w-0`. Handle empty states — never render broken UI for empty strings/arrays. Anticipate short, average, and very long user-generated content.
- **Images.** Explicit `width` and `height` (prevents CLS). Below-fold: `loading="lazy"`. Above-fold: `fetchpriority="high"`.
- **Performance.** Lists >50 items: virtualize (`content-visibility: auto`). No layout reads in render. Batch DOM reads/writes. Prefer uncontrolled inputs. `<link rel="preconnect">` for asset domains. Critical fonts preloaded with `font-display: swap`. Prefer `<video autoplay muted loop playsinline>` over animated GIF, with a still alternative.
- **Navigation & state.** URL reflects state (filters, tabs, pagination, expanded panels). Links use `<a>` (Cmd/Ctrl+click, middle-click support). Deep-link all stateful UI. Destructive actions need a confirmation modal or undo window — never immediate.
- **Touch.** `touch-action: manipulation`. `overscroll-behavior: contain` in modals/drawers. During drag: disable text selection, `inert` on dragged elements. Gestures need tap/click and keyboard alternatives. `autoFocus` sparingly, desktop only, never on mobile.
- **Layout.** Full-bleed layouts need `env(safe-area-inset-*)`. Avoid unwanted scrollbars: fix content overflow, don't just hide it. Flex/grid over JS measurement.
- **Dark mode.** `color-scheme: dark` on `<html>` for dark themes. `<meta name="theme-color">` matches the page background.
- **Locale.** Dates/times and numbers/currency via `Intl.*`, never hardcoded formats. Brand names and code tokens wrapped with `translate="no"`.
- **Hover.** Buttons/links need a `hover:` state. Interactive states increase contrast: hover/active/focus more prominent than rest.
- **Copy.** Active voice. Title Case for headings/buttons (Chicago style). Numerals for counts ("8 deployments"). Specific button labels ("Save API Key", not "Continue"). Error messages include the fix/next step, not just the problem. Second person; avoid first person.
- **Anti-patterns (flag on sight):** `user-scalable=no`; `onPaste` + `preventDefault`; `transition: all`; `outline-none` without focus replacement; inline `onClick` navigation without `<a>`; `<div>`/`<span>` with click handlers; images without dimensions; large `.map()` without virtualization; form inputs without labels; icon buttons without `aria-label`; hardcoded date/number formats; unjustified `autoFocus`; animated GIF where video fits; gesture-only actions.

### 4.5 Anthropic frontend-design — direction when a choice is free

- Approach as a design lead whose client already rejected cliché proposals: make deliberate, opinionated choices about palette, type, and layout that are specific to this brief; take aesthetic risk if justified.
- Ground every choice in the subject matter: this is a hiring marketplace for creative work — people, portfolios, briefs, agreements. A design for it must not look like a design for a finance dashboard.
- The hero is the first thing viewers see: open with the most characteristic thing in the subject's world. A big number with a small label, supporting stats, and a gradient accent is the default treatment — only use it if it is truly the best option. (For this rebuild: it is not. See §4.2 Refuse.)
- Typography carries the personality. One family or two, clearly distinct if two. Choose deliberately, not the default families. Set a clear type scale with intentional weights, widths, spacing. Line lengths under 80 characters; serif body gets slightly more line-height than sans.
- **Avoid these tells:** accenting a single word/phrase in a headline; all-caps labels; unnecessary typographic labels above content.
- Visual structure is information: outlines, borders, numbering, eyebrows, dividers, labels encode information about the content. Numbered markers (01/02/03) only when the content actually is a sequence.
- Motion: use non-triggered motion sparingly, one orchestrated moment, not scattered effects. Fade-and-slide-up on every section and hover transitions on every card are the generic default. Motion that answers an action (opening, expanding, confirming) is welcome when it shows what changed.
- Copy: words exist to make the product easier to understand and use. Name things by what users understand, not how the system is built ("a user manages notifications, not webhook config"). Specific and legible beats clever. Active voice; a CTA says exactly what happens ("Save changes", not "Submit"); an action keeps the same name through the whole flow (the button that says "Publish" produces a toast that says "Published"). Treat failure and emptiness as moments for direction: explain what went wrong and how to fix it, in the interface's voice; errors never apologize and are never vague. Empty screens are invitations to act. Plain verbs, sentence case, no filler; each written element does exactly one job.
- **Process: plan, review, build, critique.** First write a short design plan — a compact token system (colour 4–6 named hex values, typefaces and roles, layout concept with ASCII wireframes, principles). Review the plan against the brief: if any part reads like the generic default you would produce for any similar page, revise it and say what changed and why. Only then write code. Watch CSS specificity (type selectors vs element selectors cancelling each other, especially padding/margin between sections).
- **Restraint:** spend boldness in one place. One memorable element; everything around it quiet and disciplined; cut decoration that does not serve the brief. Build to a quality floor without announcing it: responsive to mobile, visible keyboard focus, reduced motion respected, visually accessible, harmonious palette. Critique your own work as you build from screenshots. Chanel's rule: before leaving the house, remove one accessory.
- **AI-cluster warning (calibration, verbatim from the skill):** AI-generated design right now clusters around (1) warm cream `#F4F1EA` + serif display + terracotta `#D97757`; (2) near-black + one acid-green/vermilion accent; (3) broadsheet hairlines, zero radius, dense columns; (4) the SaaS-card kit (identical rounded cards, one radius, same soft shadow, gradient washes); (5) template chrome (tracked-out ALL-CAPS eyebrow above every heading; `A · B · C` meta strings; `WORD — fragment` labels; tinted near-black; monospace data labels; `→` on links/buttons). All are legitimate for some briefs but are defaults, not choices. Where the brief leaves an axis free, do not spend that freedom on one of these defaults.

### 4.6 Emil Kowalski — motion + layout shift

**Animate (the build sequence, in order — do not skip ahead):**
1. **Should it animate at all?** Frequency decides: 100+/day (keyboard shortcuts, palette toggles) → never animate. Tens/day (hovers, list nav) → near-imperceptible or nothing. Occasional (modals, drawers, toasts) → standard animation. Rare/first-time (onboarding, success) → the delight budget lives here. Keyboard-initiated actions are a disqualifier. If it fails the gate, say so and ship the non-motion alternative.
2. **Name the purpose** (one word): feedback, spatial consistency, state indication, preventing a jarring change, explanation (marketing/onboarding only), delight (rare tier only). Can't name it → don't build it.
3. **Cheapest tool that works:** CSS transition (hover/press/state) → `@starting-style` (mount entry) → CSS animation (predetermined, must stay smooth under load) → WAAPI → Motion library (springs, layout, exit, gestures only). Don't install a motion library for a fade.
4. **Properties:** `transform` and `opacity` only (`clip-path` is the sanctioned fourth; `height` tolerated only for accordions). Never `scale(0)` — start `scale(0.9–0.97)` + `opacity: 0`. `transform-origin` at the trigger for popovers/menus/tooltips; modals exempt. Never drive a child's transform from a parent's CSS variable.
5. **Easing and duration:** entering/exiting → `ease-out`; moving/morphing → `ease-in-out`; hover/colour → `ease`; constant motion → `linear`. **Never `ease-in` on UI.** Built-in easings are too weak; use `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` and `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`. Durations: button press 100–160ms; tooltips/popovers 125–200ms; dropdowns/selects 150–250ms; modals/drawers 200–500ms. **UI animations stay under 300ms** (modals/drawers/sheets/toasts excepted). The rebuild's 560ms easeOutExpo is a heading-entrance curve only — it never applies to interactive feedback. Springs (`{ type: "spring", duration: 0.5, bounce: 0.2 }`) only for drag-with-momentum, interruptible gestures, or decorative tracking; bounce 0.1–0.3.
6. **Interruption and exit:** transitions, not keyframes, for anything triggerable rapidly (toasts, toggles). Springs for gestures. Exit the way it entered. Asymmetric timing where the user decides (slow deliberate phase, snappy system response).
7. **Reduced motion + hover gating ship with the animation.** `prefers-reduced-motion: reduce` → same timing, opacity only, drop transform motion. Hover motion only inside `@media (hover: hover) and (pointer: fine)`.

**Never ship (automatic block):** `transition: all`; `scale(0)` entrance; `ease-in` on UI; built-in `ease-out` on a deliberate animation; animation on a 100+/day action; UI duration over 300ms with no reason; `transform-origin: center` on a trigger-anchored popover; keyframes on toasts/toggles; animating width/height/margin/padding/top/left; ungated `:hover` motion; missing reduced-motion handling; everything entering at once (use 30–80ms stagger if anything staggers at all).

**Fix-layout-shift (the protocol):**
- Test slow, cold, two widths every time: throttled network (Slow 4G or slower), cache disabled, 390px and 1440px. A pass without throttling proves nothing.
- Fix the cause, not the symptom: reserved space, explicit dimensions, matched font metrics, fixed-width numbers (`tabular-nums`), a skeleton the same size as the content. Never hide, fade, or delay content to mask a shift. A fade on moving content is a slower jump.
- Expected movement is not a shift: content moving because the user asked, right as they ask (accordion, expanding row), is the interface responding. A shift is data arriving, a font swapping, a banner appearing, a response landing a second after the click.
- Check after interaction too: form errors pushing the submit button down; buttons resizing when their label changes (Save → Saving…, Copy → Copied!); counters/timestamps updating; hover making links bold/bordered/bigger; dialogs/menus making the page jump when the scrollbar disappears; infinite lists moving content under the reader; toasts/banners arriving late.
- Every fix gets before/after proof under the same throttling. Group shifts by cause — twelve shifted rows on six pages are often one shared component without dimensions, and one fix.
- Report format: one row per cause, worst first — severity (Mis-tap / Jump / Jitter), where, what moved, cause, fix with `file:line`, before/after.

### 4.7 Reference only — what applies, what does not

**Taste Skill 2.5.1.** Built for marketing/company sites with a Node/Chrome toolchain (deal scripts, photo dealing, `gate.mjs`). Its toolchain is not installed and its photo/shader/scene system does not apply to an Operate-mode app. What does apply: the nine house rules in spirit (every visual renders at 1440/1024/768/390; equal left/right edges; hover micro-interactions with 2px lift / 1.02–1.03 photo zoom / buttons step on hover and press on click; no tilt/carousels/timed tabs; one hero entrance + one or two dealt moments; real icons; never violet; no invented reviews/quotes/figures; copy written first with a noun in every heading, buttons as verb + object, nothing invented but a coined brand name; sections one or two screens tall with no neighbour's heading peeking in; keyboard/head rules; one system — one button pair, one card style, one radius scale, one link look; at most two hero actions; links land, forms send, errors under their own field; 44px tap targets, nothing past the screen at 320; the finish gate: fix every FAIL, run until `GATE: PASS`, waive false FAILs in writing with a reason, never by gaming the check).

**UI/UX Pro Max 2.15.0.** A searchable database (80 styles, 194 palettes, 74 font pairings, 141 UX guidelines, 25 chart types, 23 stacks). Its `search.py` is not installed, so treat it as a lookup reference, not a rulebook. What carries over is its priority table: (1) Accessibility CRITICAL — 4.5:1, alt text, keyboard nav, aria-labels; (2) Touch CRITICAL — 44×44px minimum, 8px+ spacing, loading feedback; (3) Performance HIGH — CLS < 0.1, lazy loading, reserved space; (4) Style — match product type, SVG icons, no emoji; (5) Layout — mobile-first, no horizontal scroll, no fixed-px containers, never disable zoom; (6) Typography & color — base 16px, line-height 1.5, semantic tokens, no raw hex in components, no text under 12px body; (7) Animation — context-aware timing, motion conveys meaning, never animate width/height, always reduced-motion; (8) Forms — visible labels, error near field, helper text, progressive disclosure; (9) Navigation — predictable back, deep linking, bottom nav ≤5; (10) Charts — legends, tooltips, accessible colours, never colour alone. And its honesty rule: never present a 0-result search as if it returned data; say explicitly when guidance came from built-in defaults, not a database match.

**Impeccable critique rubric (summary).** Score every view with the 8-item cognitive-load checklist (single focus; chunking ≤4 per group; grouping; visual hierarchy; one thing at a time; minimal choices ≤4 visible options per decision; working memory — nothing the user must remember from a previous screen; progressive disclosure). 0–1 failures = low load; 2–3 = moderate; 4+ = critical. Working-memory rule: ≤4 items at any decision point (5–7 pushes the boundary; 8+ overloads). Then score Nielsen's 10 heuristics 0–4 (visibility of system status; match with the real world; user control and freedom; consistency and standards; error prevention; recognition rather than recall; flexibility and efficiency; aesthetic and minimalist design; error recovery; help and documentation). A 4 means genuinely excellent, not "good enough."

---

## 5. Creator Hub applications — the rules mapped to this rebuild

### 5.1 The audit defects, answered by the pack

| Live audit defect (Dec 3) | Pack rule that fixes it |
|---|---|
| Footer links dead/mis-wired; "Your network" stats dead | §4.2 Coverage + §4.3: every control works or is removed; no dead buttons, no fake links. A link that lands nowhere is deleted, not disabled. |
| `--aqua-600` / `--aqua-800` undefined (broken avatars) | §4.1 rule 1: every colour through a `:root` token; no literal colour past the token block. |
| Verified-badge contradiction; "Identity not verified" vs "Verified" | §4.3 Copy: claims that cannot be checked are removed; one wording everywhere. |
| Reaction counts don't increment; repost flickers 42/43 | §4.6 fix-layout-shift: numbers in one format with `tabular-nums`; a changed number tweens, it never flickers. State changes are real state, not decoration. |
| Maya Ruiz "$200/video · $780 for 3" (should be $600) | §4.3 Copy: facts agree everywhere; one fact, one wording. |
| "3 decisions waiting" vs "Needs a decision 1"; "Capacity 4 of 3"; "1 comments" | §4.4 Copy: numerals, specific labels; §4.2 Coverage: numbers are computed once, from one source. |
| Demo identity (Demo Brand/Creator, avatar "YO", brand name never the signed-in name) | §4.2 Coverage + §4.3: real content, real names; no placeholder identity. The signed-in user's name and plan appear everywhere the identity appears. |
| Global search ignores the query; hashtags do nothing; composer buttons are demo toasts | §4.2 States + §4.4 Navigation: every control does its named job or is removed. A button that shows a demo toast is a dead control. |
| Plans dead-ends ("Payment setup is unavailable", "No real invoice") | §4.2 States + plan gating: a locked feature shows the upgrade path with a real next step, never a dead end. Empty states teach the interface. |
| Onboarding with no validation; Skip jumps a step | §4.4 Forms: inline errors, focus first error, no silent jumps. §4.2: destructive/confusing flows get confirmation or a guard. |
| Floating messaging panel overlaps content | §4.2 Operate: overlays escape their container (`<dialog>`/popover/`position: fixed`/portal); check overlap at every width. |
| ~30–35% empty space below Plans/Notifications; empty views | §4.3 Layout: compose the first screen as a whole, no dead empty band; empty states teach and invite action. §4.7 Taste: no section half empty. |
| Search box shows the user's email | §4.4 Forms: `type="search"`, `name="q"`, `autocomplete="off"`; never restore login state into a search field. |
| Home content stops short, dead band on the right | §4.3 Layout: app shell fills the viewport; content capped ~1440–1600, never a narrow centred column. |

### 5.2 Deal Room, both layouts, plan gating

- **Deal Room** is an Operate surface: density is fine, consistency is a virtue, the tool disappears into the task. Private per account (each user sees only their own deals, approvals, personal data). Its one moment is the handshake/approval; everything else is quiet chrome.
- **Creator vs Business layouts** share tokens, type, and components; they differ in structure and in what they show. Never change a token to fix a layout problem (layout fixes stay in layout code).
- **Plan gating:** features change by plan (Free vs Pro; Single Campaign vs Agency Seat). A locked feature is visible with its upgrade path and the exact thing it unlocks — never a dead button, never a fake control, never a silent no-op. The current plan is shown honestly on Plans; plan names, prices, and limits agree everywhere (one source of truth).
- **Admin console** is also Operate: same rules, denser tables allowed, tabular numerals everywhere, destructive actions get confirmation or an undo window.

### 5.3 Auth pages

- Labels on every field; correct `type` (`email`, `password`); `autocomplete` set properly (`email`, `current-password`, `new-password`); `autocomplete="off"` on non-auth fields only.
- Errors inline next to the field, naming the problem and the recovery ("That email and password don't match an account. Check both and try again, or reset your password." — good; "Something went wrong" — banned).
- Submit stays enabled until the request starts; spinner during the request. No double-submit.
- No social-login buttons unless configured. Never fake a login, never store or display passwords.

### 5.4 Motion — the rebuild's locked rule, reconciled

- Headings/display entrances: 560ms easeOutExpo, transform/opacity only, once on load, from an already-visible default. One authored moment per view.
- Everything interactive: 150–250ms, `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, transform/opacity only.
- No entrance on every section, no scroll-reveal on cards, no parallax on text, no looping motion, no `hover:scale` on cards, no bouncy springs, no `transition: all`.
- Every animation ships with its `prefers-reduced-motion` variant (same timing, opacity only) and its hover gating (`@media (hover: hover) and (pointer: fine)`).
- Gate every motion decision through Emil's two questions: how often does the user see this (100+/day → no motion), and what is its purpose in one word (if you can't name it, don't build it).

---

## 6. Testing protocol (Anthropic webapp-testing + fix-layout-shift, adapted)

The rebuild is static HTML/CSS/JS served over HTTP (never `file://`). No Playwright install is assumed in this environment; where a browser tool is available, use it — otherwise run the same protocol by hand in a real browser and record what you did.

1. **Serve it.** `python3 -m http.server` (or the project's static server) from the rebuild root; test the served pages, not the files.
2. **Reconnaissance, then action.** Open each view, wait for network idle, screenshot, inspect the DOM, identify selectors from the rendered state, then exercise the controls. Never inspect the DOM before the page has settled.
3. **Widths:** 390, 768, 1024, 1440. At each width: every button, link, form, tab, modal, and menu in BOTH layouts (Creator and Business). Console errors = fail. Horizontal scroll = fail. Overflow at 320 = fail (walk the page at 320 for overflow, collide, tap-size).
4. **Shift hunt (fix-layout-shift):** throttle to Slow 4G, cache disabled, 390 + 1440. Record every shift with what moved, when, and its cause; fix the cause (reserved space, explicit dimensions, `tabular-nums`, skeleton same size as content); prove it with before/after under the same throttling. Then check post-interaction shifts: form errors, label-changing buttons, updating counters, hover states, dialogs + scrollbar, infinite lists, late toasts/banners.
5. **State sweep:** every control in default, hover, focus, active, disabled, loading, error, and empty states. Every form with a valid submit, an invalid submit, and an empty submit. Every destructive action: confirmation or undo must exist.
6. **Content check:** real copy at every breakpoint; long names, long brief titles, and empty strings render without breaking the layout (`truncate`/`line-clamp`/`break-words`, `min-w-0` on flex children).
7. **Report format:** one row per defect, worst first — where, what, cause, fix with `file:line`, before/after evidence. Then the cognitive-load score (8 items) and the Nielsen 0–4 scores per view. Then what could not be checked.

---

## 7. Pre-delivery checklist (all must pass)

- [ ] Hallmark Floor: 16/16, no waivers except ones recorded with a real reason.
- [ ] Tokens: every colour/font through `:root`; no literal values past the token block; no undefined tokens.
- [ ] No eyebrow labels; no single italic word in a heading; no tracked all-caps labels; no middle-dot meta strings; no arrow-glued links.
- [ ] No gradients of any kind; no gradient text; no glass/blur decoration; no glow; no hard offset shadows.
- [ ] No equal-size icon+heading+text card grids; no hero-metric template; no card-in-card; no sparklines/progress rings as content.
- [ ] No invented numbers, testimonials, metrics, or claims. Every figure on screen is real or removed.
- [ ] Spacing: all values on the 4px grid; same things same size; tight groups, generous separation; more space above headings than below.
- [ ] Type: Newsreader + Inter only; display scale 1.333, UI scale ≤1.2; sentence case; weights 400/500 (600 rare); `tabular-nums` on all figures; measure 66ch.
- [ ] Motion: headings-only 560ms easeOutExpo; interactive 150–250ms; transform/opacity only; no `transition: all`; reduced-motion variant on every animation; no entrance on every section.
- [ ] Forms: every control labelled; correct `type`/`name`/`autocomplete`; search is `type="search" name="q" autocomplete="off"`; errors inline with the fix; submit + spinner behaviour correct.
- [ ] States: every control has default/hover/focus/active/disabled/loading/error/empty. No dead buttons, no demo toasts, no fake links.
- [ ] Navigation: URL reflects state (filters, tabs, Deal Room selection); every link is a real `<a>`; destructive actions confirm or undo.
- [ ] Accessibility: skip link; hierarchical headings; `aria-label` on icon-only buttons; `aria-live="polite"` on toasts/validation; visible `:focus-visible` everywhere; 44px minimum touch targets with 8px separation.
- [ ] Layout: no horizontal scroll at any width; content fills to its 1440–1600 cap; no dead empty bands; sidebar 240–280; equal left/right edges.
- [ ] Performance: images have width/height; below-fold lazy; CLS < 0.1; no layout reads in render.
- [ ] Content: real names, real plans, real prices; Deal Room private per account; plan gating shows upgrade paths, never dead ends.
- [ ] Tested at 390/768/1024/1440 in both layouts; shift hunt done slow + cold; console clean; defect report written with `file:line` fixes.
- [ ] Template check passed: swapping the product name for another product's would break the screen.
- [ ] Mirror test passed: a neighbouring prompt would not get this exact combination.

---

## 8. Sources index (for the coordinator — read the source file when a rule is ambiguous)

- Anthropic frontend-design: https://raw.githubusercontent.com/anthropics/skills/main/skills/frontend-design/SKILL.md
- Anthropic webapp-testing: https://raw.githubusercontent.com/anthropics/skills/main/skills/webapp-testing/SKILL.md
- Vercel web-design-guidelines SKILL.md: https://raw.githubusercontent.com/vercel-labs/agent-skills/main/skills/web-design-guidelines/SKILL.md
- Vercel command.md (the rules): https://raw.githubusercontent.com/vercel-labs/agent-skills/main/skills/web-design-guidelines/references/command.md
- Impeccable SKILL.md: https://raw.githubusercontent.com/pbakaus/impeccable/main/.claude/skills/impeccable/SKILL.md
- Impeccable craft-floor.md: https://raw.githubusercontent.com/pbakaus/impeccable/main/.claude/skills/impeccable/reference/craft-floor.md
- Impeccable operate.md: https://raw.githubusercontent.com/pbakaus/impeccable/main/.claude/skills/impeccable/reference/operate.md
- Impeccable critique-rubric.md: https://raw.githubusercontent.com/pbakaus/impeccable/main/.claude/skills/impeccable/reference/critique-rubric.md
- Taste Skill SKILL.md: https://raw.githubusercontent.com/Leonxlnx/taste-skill/main/skills/taste-skill/SKILL.md
- Hallmark SKILL.md: https://raw.githubusercontent.com/Nutlope/hallmark/main/skills/hallmark/SKILL.md
- Unslop SKILL.md: https://raw.githubusercontent.com/heydamir/unslop/main/skills/unslop/SKILL.md
- UI/UX Pro Max SKILL.md: https://raw.githubusercontent.com/nextlevelbuilder/ui-ux-pro-max-skill/main/.claude/skills/ui-ux-pro-max/SKILL.md
- Emil animate SKILL.md: https://raw.githubusercontent.com/emilkowalski/skills/main/skills/animate/SKILL.md
- Emil fix-layout-shift SKILL.md: https://raw.githubusercontent.com/emilkowalski/skills/main/skills/fix-layout-shift/SKILL.md

*Attribution: Unslop is CC-BY-4.0 by Damir Sokolovsky (@heydamir) — keep the credit in any adaptation. All other skills are used under their stated licenses; this pack paraphrases and cites, it does not redistribute their files.*
