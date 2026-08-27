import { describe, it, expect } from 'vitest';
import { Window } from 'happy-dom';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { scanPage } from './scanner';
import { applyFixes } from './fixer';
import { calculateScore } from './scorer';
import { MEASURED_CRITERIA } from '../shared/constants';
import type { Finding } from '../shared/types';

/**
 * CITATION HONESTY.
 *
 * Fix.Kit's product is a document a stranger forwards to their developer. A
 * WCAG citation we cannot defend is the one error class that converts
 * credibility into liability (spade, bus 432503c2): a dev who knows
 * accessibility hits a contrast criterion with no contrast measured and
 * discounts the whole report.
 *
 * So the invariant is not "the checks are good" -- it is narrower and
 * mechanically true or false: EVERY criterion we cite must appear in
 * MEASURED_CRITERIA, whose value says what the scanner actually measures for
 * it. That forces the next author to write the measurement down in the same
 * edit that adds the citation. It does NOT prove the measurement is correct;
 * it proves someone had to state one.
 */

/** Mount an HTML string as the global document (same shape as pipeline.test.ts). */
function mount(html: string) {
  const win = new Window({ url: 'https://example.com/' });
  win.document.write(html);
  (globalThis as any).window = win;
  (globalThis as any).document = win.document;
  try {
    Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true });
  } catch { /* read-only navigator is fine */ }
  return win.document;
}

/**
 * A page that trips BOTH advisory checks:
 *   - 6 elements carrying inline color   -> checkInlineColors (needs > 5)
 *   - ARIA present                       -> checkAria positive branch
 * Otherwise deliberately well-formed, so the advisory rows are the subject
 * rather than incidental wreckage.
 */
const ADVISORY_HTML = `<!doctype html>
<html lang="en">
<head><title>Advisory fixture</title><meta name="viewport" content="width=device-width"></head>
<body>
  <a href="#main" class="skip">Skip to content</a>
  <nav aria-label="Primary"><a href="/about">About the company</a></nav>
  <main id="main">
    <h1 style="color:#111">Heading one</h1>
    <p style="color:#222">Paragraph with an <a href="/pricing">itemised pricing page</a>.</p>
    <p style="color:#333">Second paragraph.</p>
    <p style="background-color:#eee">Third paragraph.</p>
    <p style="color:#444">Fourth paragraph.</p>
    <p style="color:#555">Fifth paragraph.</p>
  </main>
</body>
</html>`;

/**
 * TWO POPULATIONS. The advisory fixture above is deliberately well-formed, so
 * it emits almost nothing WITH a citation -- the first version of this file
 * ran the "every citation is declared" check against it alone and the
 * anti-vacuous guard caught it iterating an EMPTY list. A rule about citations
 * needs a page that produces citations, so demo/broken.html carries that arm.
 */
const SCANNER_SRC = () =>
  readFileSync(resolve(process.cwd(), 'src/content/scanner.ts'), 'utf-8');

/**
 * Citation sites in scanner.ts, counted per criterion, read from the SOURCE.
 * A corpus run cannot answer "how many checks cite this?" -- a fixture only
 * reaches the checks it happens to trip.
 *
 * ASSUMES LITERAL, ADJACENT ARGUMENTS: `finding(issue, 'HIGH', '1.1.1', ...)`.
 * A call refactored to pass the severity or criterion in a variable, or with a
 * comment wedged between the two, is INVISIBLE here (spade, bus 30dc0dd8).
 *
 * THE VARIABLE IS ADJACENCY, NOT LAYOUT -- club measured both (bus 2aeb01dc).
 * Flattening a finding() call onto one line keeps the two literals adjacent and
 * the extraction is unaffected: 23/23. Reformat freely. Only putting something
 * BETWEEN the severity and the criterion blinds it.
 *
 * That direction of failure is the dangerous one: an unseen citation LOWERS the
 * clause count this file demands, so the site rides uncovered and the suite
 * still passes. Failing open silently is the exact property that made the
 * per-criterion version wrong, so it is not left to a docstring --
 * `countsEveryCitationSite()` below is a second, differently-shaped instrument
 * that reds on precisely this drift.
 */
function citationSites(): Map<string, number> {
  const sites = new Map<string, number>();
  for (const m of SCANNER_SRC().matchAll(/'(?:HIGH|MEDIUM|LOW|OK)',\s*'(\d+(?:\.\d+)+)'/g)) {
    sites.set(m[1], (sites.get(m[1]) ?? 0) + 1);
  }
  return sites;
}

/**
 * Cited findings counted by CALL SITE rather than by argument shape. Tokenised
 * on `findings.push(finding(` -- which survives any change to the arguments --
 * so it disagrees with citationSites() exactly when the criterion extraction
 * has gone blind.
 */
function citedCallSites(): number {
  return (SCANNER_SRC().match(/findings\.push\(finding\(/g) ?? []).length;
}

const CORPUS: Array<[string, string]> = [
  ['demo/broken.html', readFileSync(resolve(process.cwd(), 'demo/broken.html'), 'utf-8')],
  ['advisory fixture', ADVISORY_HTML],
];

describe('WCAG citation honesty', () => {
  it('every criterion the scanner cites is one it actually measures', () => {
    const cited: Finding[] = [];
    for (const [, html] of CORPUS) {
      mount(html);
      cited.push(...scanPage().filter(f => f.wcag));
    }

    // Anti-vacuous: a corpus that emitted no citations at all would pass the
    // assertion below for free. This has already fired once, on a fixture too
    // clean to cite anything.
    expect(cited.length).toBeGreaterThan(0);

    const undeclared = cited
      .filter(f => !(f.wcag! in MEASURED_CRITERIA))
      .map(f => `${f.wcag} <- "${f.issue}"`);

    expect(undeclared).toEqual([]);
  });

  it('MEASURED_CRITERIA and the scanner cite EXACTLY the same set', () => {
    /*
     * A CORPUS CANNOT ANSWER THIS, and the first version of this arm pretended
     * otherwise. It was named for stale-entry detection but its body checked
     * emitted-subset-of-declared -- the opposite containment -- so a planted
     * '2.2.2' entry sailed through green. A fixture only reaches the checks it
     * happens to trip (nothing here has autoplay media), so "the scanner never
     * emits this" is simply not a question a scan can answer.
     *
     * Second instrument: read the citations out of scanner.ts itself. That
     * covers all 20 findings regardless of what any fixture triggers, and it
     * makes the map's completeness checkable in BOTH directions.
     */
    const inSource = new Set(citationSites().keys());

    // Cross-instrument anti-vacuous guard: if the regex ever stops matching
    // (someone reformats the finding() calls), inSource goes empty and this
    // fails LOUDLY rather than declaring an empty set equal to an empty set.
    // The runtime corpus is the independent witness.
    const emitted = new Set<string>();
    for (const [, html] of CORPUS) {
      mount(html);
      for (const f of scanPage()) if (f.wcag) emitted.add(f.wcag);
    }
    expect(emitted.size).toBeGreaterThan(0);
    for (const c of emitted) {
      expect([...inSource], 'source scan missed a criterion the scanner emitted').toContain(c);
    }

    // THE INVARIANT, both directions.
    const stale = Object.keys(MEASURED_CRITERIA).filter(c => !inSource.has(c));
    expect(stale, 'declared in MEASURED_CRITERIA but never cited by scanner.ts').toEqual([]);

    const undeclared = [...inSource].filter(c => !(c in MEASURED_CRITERIA));
    expect(undeclared, 'cited by scanner.ts but absent from MEASURED_CRITERIA').toEqual([]);
  });

  /**
   * COMPLETENESS, one clause per citation site.
   *
   * The map is keyed by CRITERION; citations are made per CHECK. scanner.ts
   * cites 11 criteria from 18 sites, so four criteria are cited more than once
   * and a single justification silently covered every site sharing its key.
   * That is how 4.1.2's button clause came to vouch for the disputed no-ARIA
   * check 190 lines away (spade, bus 85aab55e) -- and neither corpus page
   * reaches that site, so nothing else in this file could have seen it.
   *
   * Counting sites in the source makes it mechanical: a new check citing an
   * existing criterion reds this arm until someone writes down what it
   * measures.
   */
  /**
   * THE EXTRACTOR MUST NOT GO BLIND WITHOUT SAYING SO.
   *
   * citationSites() reads argument shape; this reads call sites. Both count the
   * same population by different tokens, so they agree only while the
   * extraction has full recall. Refactor `'HIGH', '1.1.1'` into variables and
   * the criterion regex silently drops that site -- lowering the clause count
   * the suite demands, and passing. This arm reds instead.
   *
   * Spade raised this as a docstring line (bus 30dc0dd8). It is an assertion
   * because the failure is silent and in the permissive direction, which is the
   * same shape as the defect this whole file exists to stop.
   */
  it('the source extractor still sees every cited call site', () => {
    const extracted = [...citationSites().values()].reduce((a, b) => a + b, 0);
    const callSites = citedCallSites();

    expect(callSites).toBeGreaterThan(0);          // anti-vacuous
    expect(
      extracted,
      `citationSites() extracted ${extracted} citation(s) but scanner.ts makes ` +
      `${callSites} cited finding() call(s) — the criterion regex has gone blind ` +
      `on ${callSites - extracted} site(s), which LOWERS the clause count this ` +
      `suite requires. Check for a finding() call whose severity/criterion are ` +
      `no longer adjacent string literals.`,
    ).toBe(callSites);
  });

  it('declares one measurement per citation SITE, not per criterion', () => {
    const sites = citationSites();

    // Anti-vacuous: an empty extraction would satisfy the loop for free.
    expect(sites.size).toBeGreaterThan(0);
    const total = [...sites.values()].reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThan(sites.size);   // there ARE multi-site criteria

    for (const [criterion, n] of sites) {
      const clauses = MEASURED_CRITERIA[criterion];
      expect(clauses, `${criterion} is cited but not declared`).toBeDefined();
      expect(
        clauses.length,
        `${criterion} is cited from ${n} site(s) but the map declares ` +
        `${clauses.length} measurement(s) — a site is riding on another's justification`,
      ).toBe(n);
    }
  });

  it('a POSITIVE row never cites a criterion (presence is not conformance)', () => {
    mount(ADVISORY_HTML);
    const findings = scanPage();

    const positives = findings.filter(f => f.severity === 'OK');
    expect(positives.length).toBeGreaterThan(0);   // the fixture must produce one

    // WCAG 4.1.2 is Name, Role, Value. MISUSED ARIA actively fails it, so
    // "ARIA found" citing 4.1.2 is a green badge on the criterion it may be
    // violating. A positive may report an observation; it may not claim a
    // criterion is met.
    for (const p of positives) {
      expect(p.wcag, `positive row "${p.issue}" cites WCAG ${p.wcag}`).toBeFalsy();
    }
  });

  it('the inline-colour row is advisory: no contrast measured, so no 1.4.3', () => {
    mount(ADVISORY_HTML);
    const findings = scanPage();

    const inline = findings.find(f => f.issue.includes('inline color styles'));
    expect(inline, 'fixture must trip checkInlineColors').toBeDefined();

    // The scanner counts elements carrying an inline colour declaration. It
    // never computes luminance or a contrast ratio -- there is no such maths
    // in the file -- so it cannot cite Contrast (Minimum).
    expect(inline!.wcag).toBeFalsy();
    expect(inline!.severity).toBe('LOW');   // still scored: signal kept, authority removed
  });

  /**
   * THE SCORE MUST NOT MOVE. Removing a citation is a labelling change; if it
   * also changed a grade, every scan we have already shown a customer would
   * stop being comparable to itself (spade's constraint, bus 432503c2).
   *
   * Two mechanisms could have moved it, and both are checked here rather than
   * argued:
   *   1. scorer.ts reads f.severity and nothing else -- so the LOW still costs
   *      2 and the OK still costs 0.
   *   2. fixer.ts DISPATCHES ON f.wcag. An advisory finding therefore falls to
   *      `default: return false`. That is a no-op only because both of these
   *      rows already routed to an explicit `return false` ('1.4.3' flag-only;
   *      '4.1.2' -> fixByIssue, which matches no branch for "ARIA attributes
   *      found"). If either had carried a real fix, this arm would be red.
   */
  it('advisory rows still score, and were never auto-fixable anyway', () => {
    mount(ADVISORY_HTML);
    const scanned = scanPage();
    const fixed = applyFixes(scanned);

    const advisories = fixed.filter(f => !f.wcag);
    expect(advisories.length).toBe(2);      // inline colours + ARIA present

    for (const a of advisories) {
      expect(a.fixed, `advisory "${a.issue}" was auto-fixed`).toBe(false);
    }

    // The LOW advisory is still deducted: 100 - 2 = 98. If dropping the
    // citation had also dropped the row, this would read 100.
    const score = calculateScore(fixed);
    const lows = fixed.filter(f => f.severity === 'LOW' && !f.fixed).length;
    expect(lows).toBeGreaterThan(0);
    expect(score.fixed).toBeLessThan(100);

    // A positive contributes nothing, cited or not.
    expect(fixed.some(f => f.severity === 'OK')).toBe(true);
    expect(score.totalFindings).toBe(fixed.filter(f => f.severity !== 'OK').length);
  });
});
