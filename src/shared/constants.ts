export const BAD_LINK_TEXTS = new Set([
  'click here', 'here', 'read more', 'more', 'link', 'this',
  'learn more', 'click', 'go', 'details', 'info', 'continue',
]);

export const SEVERITY_WEIGHTS = {
  HIGH: 10,
  MEDIUM: 5,
  LOW: 2,
  OK: 0,
} as const;

export const GRADE_THRESHOLDS = {
  A: 90,
  B: 80,
  C: 65,
  D: 50,
} as const;

export const BADGE_COLORS: Record<string, string> = {
  A: '#22c55e', // green
  B: '#3b82f6', // blue
  C: '#f59e0b', // amber
  D: '#f97316', // orange
  F: '#ef4444', // red
};

export const STORAGE_KEY = 'fixkit_settings';

/**
 * The WCAG 2.1 criteria this scanner is entitled to cite, each mapped to WHAT
 * IT ACTUALLY MEASURES in the DOM.
 *
 * A citation is a claim a customer's developer will check. So an entry here is
 * not a restatement of the criterion's official name -- it is the measurement,
 * in the scanner, that backs the claim. If you cannot write one without hedging
 * ("may cause", "typically needs", "indicates"), you have an observation, not a
 * violation: emit it with `advisory()` instead, which carries no citation.
 *
 * ONE ENTRY PER CITATION SITE, NOT PER CRITERION. This started as a single
 * string per criterion and spade's independent derivation (bus 85aab55e) showed
 * why that could not hold: scanner.ts makes 18 citations against 11 criteria,
 * so four criteria are cited from more than one check. 4.1.2's lone value
 * described the button check and silently covered a second site 190 lines away
 * -- which happened to be the exact line I had declined to clear. The map read
 * as a clean bill of health for a check nobody had reviewed.
 *
 * The limit I first wrote for this map was "it does not prove the measurement
 * is correct". The real limit was one step larger: it did not prove the
 * measurement was COMPLETE. Arrays fix that mechanically -- citations.test.ts
 * counts the citation sites in scanner.ts and requires the same number of
 * clauses here, so a new check citing an existing criterion cannot inherit an
 * old justification for free.
 *
 * Enforced by src/content/citations.test.ts.
 *
 * WHAT THE ENFORCEMENT DOES **NOT** COVER, stated because an undocumented limit
 * on an honesty ledger is worse than no ledger: the tests prove every citation
 * site HAS a written measurement and that the counts match. THEY CANNOT PROVE
 * ANY CLAUSE IS TRUE. Club demonstrated it (bus 2aeb01dc, mutant M4) by
 * rewriting 2.4.2's clause to describe a <title> ELEMENT query -- a different
 * mechanism from the `document.title` property the code actually reads -- and
 * the suite stayed 23/23, EXIT=0.
 *
 * This is not hypothetical drift. Five of the eleven original clauses described
 * something NARROWER than the code performs, and no arm here could have caught
 * a single one; they were found by spade reading scanner.ts (bus 85aab55e). SO:
 * A CLAUSE IS ONLY AS GOOD AS THE LAST TIME SOMEONE OTHER THAN ITS AUTHOR READ
 * THE CHECK. Change a check, rewrite its clause, and get a second pair of eyes
 * on the pair -- the tests will not do it for you.
 */
export const MEASURED_CRITERIA: Record<string, string[]> = {
  '1.1.1': [
    'counts <img> with no alt attribute',
  ],
  '1.3.1': [
    'no headings anywhere on the page',
    'the first heading is not h1',
    'heading levels skip (e.g. h3 -> h6)',
    'counts input/select/textarea with no <label for>, aria-label or aria-labelledby, ' +
      'excluding type hidden/submit/button/image',
    'counts <table> with no <th>, excluding role="presentation" and role="none"',
  ],
  '1.4.2': [
    'counts <audio>/<video> carrying autoplay',
  ],
  '1.4.10': [
    'presence of <meta name="viewport">',
  ],
  '2.4.1': [
    'on pages of 30+ words, whether any of the FIRST FIVE a[href^="#"] has text ' +
      'containing "skip", "main" or "content". Low recall by construction: a nav ' +
      'link reading "Main menu" satisfies it.',
    'counts <iframe> with no title attribute',
  ],
  '2.4.2': [
    'document.title is absent or whitespace (the live DOM property, so a title ' +
      'set by script counts as present)',
  ],
  '2.4.3': [
    'counts elements with tabindex > 0',
  ],
  '2.4.4': [
    'counts <a> with no accessible text',
    'counts <a> whose text is in BAD_LINK_TEXTS',
  ],
  '3.1.1': [
    'the lang attribute on <html> is absent or whitespace',
  ],
  '4.1.1': [
    'counts id attributes appearing more than once',
  ],
  '4.1.2': [
    'counts button and [role="button"] with no accessible text, where text, ' +
      'aria-label, aria-labelledby AND title all count as accessible text',
    'DISPUTED -- DO NOT TREAT AS REVIEWED. Measures the ABSENCE of any aria-*/role ' +
      'attribute on a page over 200 words. That is not a measurement of Name, Role, ' +
      'Value: native semantic HTML satisfies 4.1.2 with zero ARIA. Held pending a ' +
      'product decision (spade recommends deleting the check outright; see the ' +
      '"No ARIA attributes detected" branch in scanner.ts checkAria). This clause ' +
      'exists so the map stops implying the site was cleared -- it was not.',
  ],
};
