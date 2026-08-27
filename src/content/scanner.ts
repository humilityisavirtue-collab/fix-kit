import type { Finding, Severity } from '../shared/types';
import { BAD_LINK_TEXTS } from '../shared/constants';

let findingCounter = 0;

function finding(
  issue: string,
  severity: Severity,
  wcag: string,
  desc: string,
  opts: { count?: number; selector?: string; fixed?: boolean } = {}
): Finding {
  return {
    id: `f-${++findingCounter}`,
    issue,
    severity,
    wcag,
    desc,
    count: opts.count,
    selector: opts.selector,
    fixed: opts.fixed ?? false,
  };
}

/**
 * An ADVISORY finding: a real, reportable observation that we do NOT claim as
 * a WCAG violation, because this scanner does not measure that criterion.
 *
 * The signal is kept and still scored -- deleting these rows would silently
 * move every score. What is removed is the false authority. See
 * MEASURED_CRITERIA in shared/constants.ts, and citations.test.ts.
 *
 * NOTE for anyone adding one: fixer.ts dispatches on `f.wcag`, so an advisory
 * finding routes to `default: return false` and is never auto-fixed. That is
 * correct for both of today's advisories, and a trap if you ever want an
 * advisory that DOES carry a fix -- decouple the dispatch key first, do not
 * re-add a citation to get the fix back.
 */
function advisory(
  issue: string,
  severity: Severity,
  desc: string,
  opts: { count?: number; selector?: string } = {}
): Finding {
  return {
    id: `f-${++findingCounter}`,
    issue,
    severity,
    desc,
    count: opts.count,
    selector: opts.selector,
    fixed: false,
  };
}

/** Run all 19 WCAG checks against the live DOM. Returns findings array. */
export function scanPage(): Finding[] {
  findingCounter = 0;
  const findings: Finding[] = [];

  // 1. Missing lang on <html>
  checkLang(findings);

  // 2. Missing/empty <title>
  checkTitle(findings);

  // 3 & 4 & 5. Heading hierarchy
  checkHeadings(findings);

  // 6. Skip navigation
  checkSkipNav(findings);

  // 7. Images missing alt
  checkImages(findings);

  // 8. Empty links
  checkEmptyLinks(findings);

  // 9. Vague link text
  checkVagueLinks(findings);

  // 10. Empty buttons
  checkEmptyButtons(findings);

  // 11. Unlabeled form inputs
  checkFormInputs(findings);

  // 12. Tables without <th>
  checkTables(findings);

  // 13. Iframes missing title
  checkIframes(findings);

  // 14. Autoplay media
  checkAutoplay(findings);

  // 15. Duplicate IDs
  checkDuplicateIds(findings);

  // 16. Positive tabindex
  checkTabindex(findings);

  // 17. Missing viewport meta
  checkViewport(findings);

  // 18. Excessive inline colors
  checkInlineColors(findings);

  // 19. No ARIA on complex pages
  checkAria(findings);

  return findings;
}

// ── Check 1: Lang attribute ──

function checkLang(findings: Finding[]) {
  const lang = document.documentElement.getAttribute('lang');
  if (!lang || !lang.trim()) {
    findings.push(finding(
      'Missing lang attribute on <html>',
      'HIGH', '3.1.1',
      'Screen readers need to know the page language.',
      { selector: 'html' }
    ));
  }
}

// ── Check 2: Title ──

function checkTitle(findings: Finding[]) {
  const title = document.title?.trim();
  if (!title) {
    findings.push(finding(
      'Missing or empty <title>',
      'HIGH', '2.4.2',
      'Page title is required for orientation.',
      { selector: 'head > title' }
    ));
  }
}

// ── Checks 3, 4, 5: Headings ──

function checkHeadings(findings: Finding[]) {
  const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6');
  if (headings.length === 0) {
    findings.push(finding(
      'No headings found on page',
      'MEDIUM', '1.3.1',
      'Headings provide structure for screen reader navigation.'
    ));
    return;
  }

  const levels = Array.from(headings).map(h => parseInt(h.tagName[1]));

  // Check 3: First heading not h1
  if (levels[0] !== 1) {
    findings.push(finding(
      `First heading is h${levels[0]}, not h1`,
      'MEDIUM', '1.3.1',
      'Page should start with h1.',
      { selector: headings[0].tagName.toLowerCase() }
    ));
  }

  // Check 4: Heading hierarchy skips
  const skips: string[] = [];
  for (let i = 1; i < levels.length; i++) {
    if (levels[i] > levels[i - 1] + 1) {
      skips.push(`h${levels[i - 1]} → h${levels[i]}`);
    }
  }
  if (skips.length > 0) {
    const display = skips.slice(0, 3).join(', ') + (skips.length > 3 ? '...' : '');
    findings.push(finding(
      `Heading hierarchy skip(s): ${display}`,
      'MEDIUM', '1.3.1',
      'Heading levels should not skip (e.g., h2 → h4).',
      { count: skips.length }
    ));
  }
}

// ── Check 6: Skip navigation ──

function checkSkipNav(findings: Finding[]) {
  // Only flag on pages with substantial content
  if (document.body.innerText.split(/\s+/).length < 30) return;

  const links = document.querySelectorAll('a[href^="#"]');
  const first5 = Array.from(links).slice(0, 5);
  const hasSkip = first5.some(link => {
    const text = (link.textContent || '').toLowerCase();
    return text.includes('skip') || text.includes('main') || text.includes('content');
  });

  if (!hasSkip) {
    findings.push(finding(
      'No skip navigation link detected',
      'MEDIUM', '2.4.1',
      'Skip-to-content link helps keyboard users bypass repeated navigation.'
    ));
  }
}

// ── Check 7: Images missing alt ──

function checkImages(findings: Finding[]) {
  const imgs = document.querySelectorAll('img');
  const noAlt = Array.from(imgs).filter(img => !img.hasAttribute('alt'));
  if (noAlt.length > 0) {
    findings.push(finding(
      `${noAlt.length} image(s) missing alt attribute`,
      'HIGH', '1.1.1',
      'All images must have alt text (or alt="" for decorative).',
      { count: noAlt.length, selector: 'img:not([alt])' }
    ));
  }
}

// ── Check 8: Empty links ──

function checkEmptyLinks(findings: Finding[]) {
  const links = document.querySelectorAll('a');
  const empty = Array.from(links).filter(link => {
    const text = (link.textContent || '').trim();
    const ariaLabel = link.getAttribute('aria-label')?.trim();
    const ariaLabelledBy = link.getAttribute('aria-labelledby');
    const hasImg = link.querySelector('img[alt]');
    return !text && !ariaLabel && !ariaLabelledBy && !hasImg;
  });

  if (empty.length > 0) {
    findings.push(finding(
      `${empty.length} link(s) with no accessible text`,
      'HIGH', '2.4.4',
      'Links must have discernible text for screen readers.',
      { count: empty.length }
    ));
  }
}

// ── Check 9: Vague link text ──

function checkVagueLinks(findings: Finding[]) {
  const links = document.querySelectorAll('a');
  const vague = Array.from(links).filter(link => {
    const text = (link.textContent || '').trim().toLowerCase();
    return BAD_LINK_TEXTS.has(text);
  });

  if (vague.length > 0) {
    const examples = [...new Set(vague.map(l => (l.textContent || '').trim().toLowerCase()))].slice(0, 3);
    findings.push(finding(
      `${vague.length} link(s) with vague text: "${examples.join('", "')}"`,
      'MEDIUM', '2.4.4',
      'Link text should describe the destination, not "click here".',
      { count: vague.length }
    ));
  }
}

// ── Check 10: Empty buttons ──

function checkEmptyButtons(findings: Finding[]) {
  const buttons = document.querySelectorAll('button, [role="button"]');
  const empty = Array.from(buttons).filter(btn => {
    const text = (btn.textContent || '').trim();
    const ariaLabel = btn.getAttribute('aria-label')?.trim();
    const ariaLabelledBy = btn.getAttribute('aria-labelledby');
    const title = btn.getAttribute('title')?.trim();
    return !text && !ariaLabel && !ariaLabelledBy && !title;
  });

  if (empty.length > 0) {
    findings.push(finding(
      `${empty.length} button(s) with no accessible text`,
      'HIGH', '4.1.2',
      'Buttons must have discernible text or aria-label.',
      { count: empty.length }
    ));
  }
}

// ── Check 11: Unlabeled form inputs ──

function checkFormInputs(findings: Finding[]) {
  const inputs = document.querySelectorAll('input, select, textarea');
  const labelFors = new Set(
    Array.from(document.querySelectorAll('label[for]')).map(l => l.getAttribute('for'))
  );

  const unlabeled = Array.from(inputs).filter(inp => {
    const input = inp as HTMLInputElement;
    const type = input.type?.toLowerCase();
    if (['hidden', 'submit', 'button', 'image'].includes(type)) return false;
    const id = input.id;
    const ariaLabel = input.getAttribute('aria-label')?.trim();
    const ariaLabelledBy = input.getAttribute('aria-labelledby');
    // Check if wrapped in a <label>
    const parentLabel = input.closest('label');
    return !ariaLabel && !ariaLabelledBy && !parentLabel && !(id && labelFors.has(id));
  });

  if (unlabeled.length > 0) {
    findings.push(finding(
      `${unlabeled.length} form input(s) without labels`,
      'HIGH', '1.3.1',
      'Inputs need <label for="id">, aria-label, or aria-labelledby.',
      { count: unlabeled.length }
    ));
  }
}

// ── Check 12: Tables without <th> ──

function checkTables(findings: Finding[]) {
  const tables = document.querySelectorAll('table');
  const noHeaders = Array.from(tables).filter(t => {
    // Skip layout tables
    if (t.getAttribute('role') === 'presentation' || t.getAttribute('role') === 'none') return false;
    return t.querySelectorAll('th').length === 0;
  });

  if (noHeaders.length > 0) {
    findings.push(finding(
      `${noHeaders.length} table(s) without header cells (<th>)`,
      'MEDIUM', '1.3.1',
      'Data tables need <th> elements for screen reader context.',
      { count: noHeaders.length }
    ));
  }
}

// ── Check 13: Iframes missing title ──

function checkIframes(findings: Finding[]) {
  const iframes = document.querySelectorAll('iframe');
  const noTitle = Array.from(iframes).filter(f => !f.getAttribute('title')?.trim());

  if (noTitle.length > 0) {
    findings.push(finding(
      `${noTitle.length} iframe(s) missing title attribute`,
      'MEDIUM', '2.4.1',
      'Iframes need title to describe their content.',
      { count: noTitle.length }
    ));
  }
}

// ── Check 14: Autoplay media ──

function checkAutoplay(findings: Finding[]) {
  const media = document.querySelectorAll('video[autoplay], audio[autoplay]');
  if (media.length > 0) {
    findings.push(finding(
      `${media.length} media element(s) with autoplay`,
      'MEDIUM', '1.4.2',
      'Autoplay can disorient users, especially with screen readers.',
      { count: media.length }
    ));
  }
}

// ── Check 15: Duplicate IDs ──

function checkDuplicateIds(findings: Finding[]) {
  const allIds = document.querySelectorAll('[id]');
  const idMap = new Map<string, number>();
  allIds.forEach(el => {
    const id = el.id;
    if (id) idMap.set(id, (idMap.get(id) || 0) + 1);
  });

  const dupes = [...idMap.entries()].filter(([, count]) => count > 1);
  if (dupes.length > 0) {
    const examples = dupes.slice(0, 3).map(([id]) => id);
    const suffix = dupes.length > 3 ? '...' : '';
    findings.push(finding(
      `${dupes.length} duplicate ID(s): "${examples.join('", "')}"${suffix}`,
      'HIGH', '4.1.1',
      'Duplicate IDs break label associations and ARIA references.',
      { count: dupes.length }
    ));
  }
}

// ── Check 16: Positive tabindex ──

function checkTabindex(findings: Finding[]) {
  const els = document.querySelectorAll('[tabindex]');
  const positive = Array.from(els).filter(el => {
    const val = parseInt(el.getAttribute('tabindex') || '0');
    return val > 0;
  });

  if (positive.length > 0) {
    findings.push(finding(
      `${positive.length} element(s) with positive tabindex`,
      'MEDIUM', '2.4.3',
      'Positive tabindex disrupts natural tab order. Use 0 or -1 instead.',
      { count: positive.length }
    ));
  }
}

// ── Check 17: Missing viewport meta ──

function checkViewport(findings: Finding[]) {
  const viewport = document.querySelector('meta[name="viewport"]');
  if (!viewport) {
    findings.push(finding(
      'Missing viewport meta tag',
      'MEDIUM', '1.4.10',
      'Needed for responsive/mobile accessibility.',
      { selector: 'head' }
    ));
  }
}

// ── Check 18: Excessive inline colors ──

function checkInlineColors(findings: Finding[]) {
  const allEls = document.querySelectorAll('[style]');
  let colorCount = 0;
  allEls.forEach(el => {
    const style = el.getAttribute('style') || '';
    if (/\bcolor\s*:/i.test(style) || /\bbackground-color\s*:/i.test(style)) {
      colorCount++;
    }
  });

  if (colorCount > 5) {
    // ADVISORY, not WCAG 1.4.3. This counts elements carrying an inline colour
    // declaration; it never reads a computed style, resolves an effective
    // background, or calculates a luminance ratio. Citing Contrast (Minimum)
    // for a count of style attributes is a claim the report cannot defend.
    findings.push(advisory(
      `${colorCount} elements with inline color styles`,
      'LOW',
      'Inline colors are worth a look because they escape your stylesheet. ' +
      'This is not a contrast measurement — Fix.Kit did not test these against ' +
      'their backgrounds.',
      { count: colorCount }
    ));
  }
}

// ── Check 19: No ARIA on complex pages ──

function checkAria(findings: Finding[]) {
  const ariaEls = document.querySelectorAll('[aria-label], [aria-labelledby], [aria-describedby], [aria-hidden], [aria-live], [aria-expanded], [aria-controls], [role]');
  const wordCount = document.body.innerText.split(/\s+/).length;

  if (ariaEls.length > 0) {
    // ADVISORY, not WCAG 4.1.2. Presence of ARIA is not conformance with Name,
    // Role, Value — MISUSED ARIA actively fails it, so a page with 89 wrong
    // attributes would earn a green badge citing the criterion it breaks.
    // Fix.Kit checks none of these attributes for correctness. Count only.
    findings.push(advisory(
      `ARIA attributes found (${ariaEls.length})`,
      'OK',
      'Reported for context. Fix.Kit did not check whether these are used ' +
      'correctly — ARIA that is present but wrong is worse than none.',
      { count: ariaEls.length }
    ));
  } else if (wordCount > 200) {
    findings.push(finding(
      'No ARIA attributes detected on complex page',
      'MEDIUM', '4.1.2',
      'Complex pages typically need ARIA for full accessibility.'
    ));
  }
}
