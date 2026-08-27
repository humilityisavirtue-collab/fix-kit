# Fix.Kit — Accessibility Fixer

A Chrome extension that **detects and repairs accessibility issues on any page, live, as you browse** — then grades the result. Not a report generator: the fixes land in the DOM while you watch the grade change.

> **F → C, mechanically — 0/100 to 68/100, twelve fixes, no network.** Fix.Kit scans a page against 19 WCAG success criteria, applies every remediation it can defend, and shows both scores — what the page *was* and what it is now. It stops at 68 on purpose: the remaining gap is a missing page title, two images awaiting real alt text, and duplicate IDs too risky to rename — the exact issues it refuses to fake. Honest scoring is the point. (Measured on `demo/broken.html`; add a vision API key and the AI pass carries the images the rest of the way.)

## Why this exists

Most accessibility tooling stops at *detection*: a wall of violations, a PDF, a ticket backlog. The gap between "here are your 47 issues" and "a screen reader user can use this page today" stays open.

Fix.Kit closes the part of that gap that can be closed mechanically — and is honest about the part that can't.

## What it does

**Scan** — 19 checks against the live DOM, each mapped to a specific WCAG success criterion:

| Category | Checks | WCAG |
|----------|--------|------|
| Document | `lang` attribute, page title, viewport meta | 3.1.1, 2.4.2, 1.4.10 |
| Structure | heading presence, first-heading level, hierarchy skips, skip-nav link, ARIA landmarks | 1.3.1, 2.4.1, 4.1.2 |
| Images | missing `alt` | 1.1.1 |
| Links | empty links, vague text ("click here") | 2.4.4 |
| Controls | unlabeled buttons, unlabeled form inputs, positive `tabindex` | 4.1.2, 1.3.1, 2.4.3 |
| Content | headerless tables, untitled iframes, autoplay media, duplicate IDs, inline color soup | 1.3.1, 2.4.1, 1.4.2, 4.1.1, 1.4.3 |

**Fix** — deterministic DOM remediation for ~13 of the 19, applied instantly:

- Sets `lang` from the browser locale
- Injects a proper focus-revealed skip-to-content link
- Derives `aria-label`s for empty links/buttons from `title`, image alt, value, or destination
- Labels form inputs from placeholder, adjacent text, or name
- Promotes first-row cells to column headers on headerless data tables
- Titles iframes from their source ("YouTube video", "Google Maps"…)
- Kills autoplay, normalizes positive `tabindex` to 0, adds landmark roles
- Marks genuinely decorative images (spacers, tracking pixels, icons beside link text) `alt=""`

**Score** — severity-weighted 0–100 with letter grades, computed **twice**: raw (before fixes) and fixed (after). The toolbar badge shows the live grade. The delta is the product.

**AI alt text (BYOK)** — informative images with no derivable text can't be fixed deterministically, so Fix.Kit ships them to a vision model *you* configure — OpenAI, Anthropic, or Google, your key — and applies real, descriptive alt text. Capped at 10 images per page so your API bill can't run away. No key configured → those images are honestly reported as unfixed.

## What it refuses to fix — on purpose

The fixer's restraint is a feature, and the scoring never lies about it:

- **No invented page titles.** A wrong title is worse than a flagged missing one.
- **No renamed duplicate IDs.** Too likely to break the page's own scripts and label associations.
- **No fake `alt=""` on informative images.** Empty alt means *"decorative — skip me"* to a screen reader; slapping it on a real image hides content and games the score. Fix.Kit tags those images for the AI pass instead, and the finding stays **unfixed** until real alt text exists.
- **No contrast rewrites.** Inline color soup is flagged, not repainted.

A finding is only marked fixed when the remediation is complete and defensible. Partial fixes say so ("3 AI-fixed; 2 still missing alt").

## Architecture

```
src/
├── content/          runs in the page
│   ├── scanner.ts      19 WCAG checks → Finding[]
│   ├── fixer.ts        deterministic DOM remediation
│   ├── scorer.ts       severity-weighted raw + fixed scores, A–F
│   ├── overlay.ts      visual highlights on flagged elements
│   └── index.ts        pipeline: scan → fix → score → report → AI pass
├── background/       MV3 service worker
│   └── index.ts        per-tab reports, badge, settings fan-out, AI proxy
├── ai/               BYOK vision integration
│   ├── provider.ts     one request/response shape, three providers
│   └── alt-text.ts     image fetch → base64 → caption → cleaned alt
├── popup/            Svelte 5 UI
│   └── …               grade card, issue list, settings
└── shared/           types, constants, messaging, storage
```

**Stack:** Manifest V3 · TypeScript · Svelte 5 (runes) · Vite (custom plugin inlines chunk imports — MV3 content scripts can't use ES modules)

**Flow:** content script scans and fixes at `document_idle` → reports to the service worker → badge shows the grade. Images needing real alt text go content → worker → vision API → back, because only the worker can cross origins. One provider abstraction, three backends: every provider gets the same base64 image + prompt and returns a plain string.

## Install (dev / unpacked)

```bash
npm install
npm run build     # → dist/
```

1. `chrome://extensions` → enable **Developer mode**
2. **Load unpacked** → select `dist/`
3. Browse. The badge grades every page; click it for the breakdown.

> **Load `dist/`, never the repo root.** The root holds a `manifest.json` that is
> byte-identical to `dist/manifest.json` — because it is the *source* one, which
> `vite.config.ts` copies into `dist/` at build time. It looks loadable and isn't:
> icons live in `static/icons/` and are only copied to `dist/icons/` by the build,
> so loading the root fails with `Could not load icon 'icons/icon-16.png'`.
> Do not "fix" that by deleting the root manifest — it breaks `npm run build`.

> **`dist/` is gitignored, so a `git pull` never updates the extension.** Whatever
> you last built is what your browser runs. After changing anything under `src/`:
> `npm run build`, then hit **Reload** on the extension card in `chrome://extensions`.

Optional — AI alt text: popup → Settings → pick a provider, paste your API key.

```bash
npm run dev       # rebuild on change
npm run check     # typecheck
```

## Privacy

- **No telemetry, no backend, no accounts.** Scanning and fixing are 100% local.
- With AI alt text enabled: image bytes from pages you visit are sent **only to the provider you chose, with your key**, stored in `chrome.storage.local`. Feature off (default) → nothing leaves the browser.

## Honest limitations

- Fixes live in the **session DOM** — they repair the page *for you, now*. They don't patch the site's source, and they don't make anyone "ADA compliant." Compliance belongs in the codebase; Fix.Kit is triage and a demonstration of exactly which gaps are mechanical.
- Heuristic label derivation (placeholders, adjacent text, hrefs) is good, not perfect. That's why every automated fix is stamped `data-fixkit-fixed="<reason>"` — auditable in DevTools.
- Scores are a severity-weighted heuristic for *this tool's 19 checks*, not a WCAG conformance level.
- **Every WCAG criterion we cite has to be one we measure.** Rows we can't back with a measurement are labelled **Advisory** and carry no citation — they still count toward the score, they just don't claim a criterion. The ledger is `MEASURED_CRITERIA` in `src/shared/constants.ts`: one written-out measurement per citation *site*, enforced by `src/content/citations.test.ts`. It's a dev-time ledger, tree-shaken out of the shipped bundle.
  A report gets forwarded to someone's developer. A citation they can check and find hollow discredits the rest of the document, so this is the one place the tool is deliberately less impressive than it could be.
- **What that ledger does not prove.** The tests check that every citation site *has* a written measurement and that the counts line up. They cannot check that a measurement is **true** — a clause describing the wrong mechanism entirely passes green. Five of the original eleven turned out to describe something narrower than the code actually does, and they were caught by a person reading the checks, not by the suite. Treat a clause as good only as of the last time someone other than its author read the code beside it.

## Roadmap

- Contrast checking with computed styles (flag → suggest compliant pairs)
- Per-site fix memory (cache AI alt text, stop re-paying for the same image)
- Export findings as a remediation report for the site's actual developers
- Firefox port (MV3 WebExtensions)

---

*Fix.Kit is a personal project by Patrick "Kit" Malthaner — aerospace configuration-management brain applied to the web's most neglected requirement.*
