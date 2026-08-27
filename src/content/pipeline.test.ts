import { describe, it, expect } from 'vitest';
import { Window } from 'happy-dom';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { scanPage } from './scanner';
import { applyFixes } from './fixer';
import { calculateScore } from './scorer';

const brokenHtml = readFileSync(resolve(process.cwd(), 'demo/broken.html'), 'utf-8');

/** Mount an HTML string as the global document so the content-script
 *  modules (which reference the global `document`) run against it. */
function mount(html: string) {
  const win = new Window({ url: 'https://example.com/' });
  win.document.write(html);
  (globalThis as any).window = win;
  (globalThis as any).document = win.document;
  // Node exposes a read-only `navigator` global — defineProperty, don't assign.
  // (fixLang only reads navigator.language, and falls back to 'en' regardless.)
  try {
    Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true });
  } catch { /* read-only navigator with .language is fine */ }
  return win.document;
}

const GRADE_ORDER = ['F', 'D', 'C', 'B', 'A'];

describe('scan → fix → score pipeline (demo/broken.html)', () => {
  it('scanner flags the expected violations', () => {
    mount(brokenHtml);
    const findings = scanPage();
    const wcags = new Set(findings.map(f => f.wcag));

    expect(wcags.has('3.1.1')).toBe(true);   // missing lang
    expect(wcags.has('2.4.2')).toBe(true);   // missing title
    expect(wcags.has('1.1.1')).toBe(true);   // images missing alt
    expect(wcags.has('2.4.4')).toBe(true);   // empty/vague links
    expect(wcags.has('1.4.10')).toBe(true);  // missing viewport
    expect(wcags.has('2.4.3')).toBe(true);   // positive tabindex
    expect(wcags.has('4.1.1')).toBe(true);   // duplicate ids

    const realIssues = findings.filter(f => f.severity !== 'OK');
    expect(realIssues.length).toBeGreaterThanOrEqual(8);
  });

  it('applying fixes raises the grade', () => {
    mount(brokenHtml);
    const score = calculateScore(applyFixes(scanPage()));

    expect(score.fixed).toBeGreaterThan(score.raw);
    expect(score.fixedCount).toBeGreaterThan(0);
    expect(GRADE_ORDER.indexOf(score.fixedGrade))
      .toBeGreaterThan(GRADE_ORDER.indexOf(score.rawGrade));
  });

  it('does NOT fake-fix informative images (honesty invariant)', () => {
    const doc = mount(brokenHtml);
    const fixed = applyFixes(scanPage());

    const imgFinding = fixed.find(f => f.wcag === '1.1.1');
    expect(imgFinding).toBeDefined();
    expect(imgFinding!.fixed).toBe(false); // hero + logo need REAL alt text

    // the informative hero image must be tagged for the AI pass, NOT given alt=""
    const hero = doc.querySelector('img[width="720"]')!;
    expect(hero.getAttribute('alt')).toBeNull();
    expect(hero.getAttribute('data-fixkit-needs-alt')).toBe('1');
  });

  it('applies the deterministic fixes it can defend', () => {
    const doc = mount(brokenHtml);
    applyFixes(scanPage());

    expect(doc.documentElement.getAttribute('lang')).toBeTruthy();                     // 3.1.1
    expect(doc.querySelector('meta[name="viewport"]')).not.toBeNull();                  // 1.4.10
    expect(doc.querySelector('a[data-fixkit-fixed="skip-nav"]')).not.toBeNull();        // 2.4.1
    expect(doc.querySelector('iframe[title]')).not.toBeNull();                          // 2.4.1
    expect(doc.querySelector('a[href="/order.html"]')!.getAttribute('tabindex')).toBe('0'); // 2.4.3
    expect(doc.querySelector('input[type="email"]')!.getAttribute('aria-label')).toBeTruthy(); // 1.3.1
  });

  it('respects restraint: no invented title, no renamed duplicate IDs', () => {
    const doc = mount(brokenHtml);
    const fixed = applyFixes(scanPage());

    expect(fixed.find(f => f.wcag === '2.4.2')?.fixed).toBe(false); // title not guessed
    expect(fixed.find(f => f.wcag === '4.1.1')?.fixed).toBe(false); // dup ids not renamed
    expect(doc.querySelectorAll('#section').length).toBe(2);        // both left intact
  });
});
