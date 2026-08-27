import type { Finding } from '../shared/types';
import { BAD_LINK_TEXTS } from '../shared/constants';

/**
 * Apply deterministic fixes to the DOM. Returns updated findings with `fixed: true`
 * for any issues that were successfully remediated.
 */
export function applyFixes(findings: Finding[]): Finding[] {
  return findings.map(f => {
    const fixed = attemptFix(f);
    return fixed ? { ...f, fixed: true } : f;
  });
}

function attemptFix(f: Finding): boolean {
  switch (f.wcag) {
    case '3.1.1': return fixLang();
    case '2.4.2': return false; // Can't guess a title
    case '1.3.1': return fixByIssue(f);
    case '2.4.1': return fixByIssue(f);
    case '1.1.1': return fixImages();
    case '2.4.4': return fixLinks(f);
    case '4.1.2': return fixByIssue(f);
    case '1.4.2': return fixAutoplay();
    case '4.1.1': return false; // Duplicate IDs — too risky to rename
    case '2.4.3': return fixTabindex();
    case '1.4.10': return fixViewport();
    // NOTE: no '1.4.3' case. Fix.Kit does not measure contrast, so it no
    // longer cites Contrast (Minimum) at all — the inline-colour row is an
    // advisory with no citation and lands in `default` below. If a real
    // contrast check ever ships, it stays flag-only: an automated tool must
    // not repaint a customer's brand colours.
    default: return false;   // also every advisory finding (wcag undefined)
  }
}

function fixByIssue(f: Finding): boolean {
  if (f.issue.includes('First heading is')) return fixFirstHeading();
  if (f.issue.includes('Heading hierarchy skip')) return fixHeadingSkips();
  if (f.issue.includes('No headings found')) return false;
  if (f.issue.includes('skip navigation')) return fixSkipNav();
  if (f.issue.includes('form input')) return fixFormInputs();
  if (f.issue.includes('table')) return fixTables();
  if (f.issue.includes('iframe')) return fixIframes();
  if (f.issue.includes('button')) return fixEmptyButtons();
  if (f.issue.includes('No ARIA')) return fixAddLandmarks();
  return false;
}

// ── Fix 1: Missing lang ──

function fixLang(): boolean {
  const html = document.documentElement;
  if (html.getAttribute('lang')) return false;
  html.setAttribute('lang', navigator.language || 'en');
  html.setAttribute('data-fixkit-fixed', 'lang');
  return true;
}

// ── Fix 3: First heading not h1 ──

function fixFirstHeading(): boolean {
  const first = document.querySelector('h1, h2, h3, h4, h5, h6');
  if (!first) return false;
  const level = parseInt(first.tagName[1]);
  if (level === 1) return false;
  first.setAttribute('role', 'heading');
  first.setAttribute('aria-level', '1');
  first.setAttribute('data-fixkit-fixed', 'heading-level');
  return true;
}

// ── Fix 4: Heading hierarchy skips ──

function fixHeadingSkips(): boolean {
  const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6');
  if (headings.length < 2) return false;

  let fixed = false;
  let expectedMax = 1;

  headings.forEach(h => {
    const level = parseInt(h.tagName[1]);
    if (level > expectedMax + 1) {
      h.setAttribute('role', 'heading');
      h.setAttribute('aria-level', String(expectedMax + 1));
      h.setAttribute('data-fixkit-fixed', 'heading-skip');
      fixed = true;
      expectedMax = expectedMax + 1;
    } else {
      expectedMax = level;
    }
  });

  return fixed;
}

// ── Fix 6: Skip navigation ──

function fixSkipNav(): boolean {
  // Find the main content area
  const main = document.querySelector('main, [role="main"], #main, #content, .main-content');
  if (!main) {
    // No obvious main — add id to the first large content block
    const candidates = document.querySelectorAll('article, .content, .post, .page');
    if (candidates.length === 0) return false;
    candidates[0].id = candidates[0].id || 'fixkit-main-content';
  }

  const targetId = main?.id || (main ? 'fixkit-main-content' : 'fixkit-main-content');
  if (main && !main.id) main.id = targetId;

  // Create skip link
  const skip = document.createElement('a');
  skip.href = `#${targetId}`;
  skip.textContent = 'Skip to main content';
  skip.className = 'fixkit-skip-link';
  skip.setAttribute('data-fixkit-fixed', 'skip-nav');
  // Visually hidden until focused
  skip.style.cssText = `
    position: absolute; left: -9999px; top: auto; width: 1px; height: 1px;
    overflow: hidden; z-index: 999999;
  `;
  skip.addEventListener('focus', () => {
    skip.style.cssText = `
      position: fixed; top: 8px; left: 8px; z-index: 999999;
      background: #1e293b; color: #f8fafc; padding: 8px 16px;
      border-radius: 4px; font-size: 14px; font-family: system-ui;
      text-decoration: none; outline: 2px solid #3b82f6;
    `;
  });
  skip.addEventListener('blur', () => {
    skip.style.cssText = `
      position: absolute; left: -9999px; top: auto; width: 1px; height: 1px;
      overflow: hidden; z-index: 999999;
    `;
  });

  document.body.insertBefore(skip, document.body.firstChild);
  return true;
}

// ── Fix 7: Images missing alt ──

function fixImages(): boolean {
  const imgs = document.querySelectorAll('img:not([alt])');
  if (imgs.length === 0) return false;

  // Honesty rule: alt="" tells screen readers "decorative — skip me".
  // Setting it on an informative image HIDES content and fakes the score.
  // Only apply it where the evidence says decorative; everything else is
  // tagged for the AI pass and stays UNFIXED until real alt text exists.
  let unfixable = 0;

  imgs.forEach(img => {
    const image = img as HTMLImageElement;
    const inLink = image.closest('a');
    const src = image.getAttribute('src') || '';

    // Prefer intrinsic/declared size over clientWidth: a not-yet-rendered
    // image reports clientWidth 0, and treating "unknown size" as decorative
    // is the same dishonesty as faking alt="" — it hides real content. Only
    // KNOWN-small images count as decorative; unknown size → informative.
    const w = image.naturalWidth || parseInt(image.getAttribute('width') || '0', 10) || image.clientWidth;
    const h = image.naturalHeight || parseInt(image.getAttribute('height') || '0', 10) || image.clientHeight;
    const isSmall = w > 0 && h > 0 && w < 24 && h < 24;
    const looksDecorative = /\b(spacer|pixel|blank|1x1|tracking)\b/i.test(src);

    if (isSmall || looksDecorative) {
      image.setAttribute('alt', '');
      image.setAttribute('data-fixkit-fixed', 'decorative-alt');
    } else if (inLink?.textContent?.trim()) {
      // Image in a link with text — the link text already names the destination,
      // so the image is redundant for screen readers.
      image.setAttribute('alt', '');
      image.setAttribute('data-fixkit-fixed', 'link-img-alt');
    } else {
      // Informative image with no derivable text — needs REAL alt text.
      // Tag it for the AI pass (content/index.ts); do not fake a fix.
      image.setAttribute('data-fixkit-needs-alt', '1');
      unfixable++;
    }
  });

  // The finding counts as fixed only if every image got an honest fix.
  return unfixable === 0;
}

// ── Fix 8: Empty links ──

function fixLinks(f: Finding): boolean {
  if (f.issue.includes('no accessible text')) return fixEmptyLinks();
  if (f.issue.includes('vague text')) return fixVagueLinks();
  return false;
}

function fixEmptyLinks(): boolean {
  const links = document.querySelectorAll('a');
  let fixed = false;

  links.forEach(link => {
    const text = (link.textContent || '').trim();
    const ariaLabel = link.getAttribute('aria-label')?.trim();
    const ariaLabelledBy = link.getAttribute('aria-labelledby');
    const hasImgAlt = link.querySelector('img[alt]');

    if (text || ariaLabel || ariaLabelledBy || hasImgAlt) return;

    // Try to derive label
    const href = link.getAttribute('href') || '';
    const img = link.querySelector('img');
    const title = link.getAttribute('title')?.trim();

    if (title) {
      link.setAttribute('aria-label', title);
    } else if (img?.getAttribute('alt')) {
      link.setAttribute('aria-label', img.getAttribute('alt')!);
    } else if (href && href !== '#') {
      // Derive from href — strip protocol and path cruft
      try {
        const url = new URL(href, window.location.origin);
        const label = url.hostname.replace('www.', '') + (url.pathname !== '/' ? url.pathname : '');
        link.setAttribute('aria-label', label);
      } catch {
        link.setAttribute('aria-label', href);
      }
    } else {
      return; // Can't fix
    }

    link.setAttribute('data-fixkit-fixed', 'empty-link');
    fixed = true;
  });

  return fixed;
}

// ── Fix 9: Vague link text ──

function fixVagueLinks(): boolean {
  const links = document.querySelectorAll('a');
  let fixed = false;

  links.forEach(link => {
    const text = (link.textContent || '').trim().toLowerCase();
    if (!BAD_LINK_TEXTS.has(text)) return;

    const href = link.getAttribute('href') || '';
    if (!href || href === '#') return;

    try {
      const url = new URL(href, window.location.origin);
      const dest = url.hostname.replace('www.', '');
      link.setAttribute('aria-label', `${link.textContent?.trim()} — ${dest}`);
      link.setAttribute('data-fixkit-fixed', 'vague-link');
      fixed = true;
    } catch {
      // Can't parse URL, skip
    }
  });

  return fixed;
}

// ── Fix 10: Empty buttons ──

function fixEmptyButtons(): boolean {
  const buttons = document.querySelectorAll('button, [role="button"]');
  let fixed = false;

  buttons.forEach(btn => {
    const text = (btn.textContent || '').trim();
    const ariaLabel = btn.getAttribute('aria-label')?.trim();
    const ariaLabelledBy = btn.getAttribute('aria-labelledby');
    const title = btn.getAttribute('title')?.trim();

    if (text || ariaLabel || ariaLabelledBy || title) return;

    // Derive from type, value, or child elements
    const input = btn as HTMLButtonElement;
    const type = input.type || 'button';
    const value = input.getAttribute('value')?.trim();
    const img = btn.querySelector('img[alt]');
    const svg = btn.querySelector('svg title');

    if (value) {
      btn.setAttribute('aria-label', value);
    } else if (img) {
      btn.setAttribute('aria-label', img.getAttribute('alt')!);
    } else if (svg) {
      btn.setAttribute('aria-label', svg.textContent?.trim() || type);
    } else {
      btn.setAttribute('aria-label', type === 'submit' ? 'Submit' : 'Button');
    }

    btn.setAttribute('data-fixkit-fixed', 'empty-button');
    fixed = true;
  });

  return fixed;
}

// ── Fix 11: Unlabeled form inputs ──

function fixFormInputs(): boolean {
  const inputs = document.querySelectorAll('input, select, textarea');
  const labelFors = new Set(
    Array.from(document.querySelectorAll('label[for]')).map(l => l.getAttribute('for'))
  );

  let fixed = false;

  inputs.forEach(inp => {
    const input = inp as HTMLInputElement;
    const type = input.type?.toLowerCase();
    if (['hidden', 'submit', 'button', 'image'].includes(type)) return;

    const id = input.id;
    const ariaLabel = input.getAttribute('aria-label')?.trim();
    const ariaLabelledBy = input.getAttribute('aria-labelledby');
    const parentLabel = input.closest('label');

    if (ariaLabel || ariaLabelledBy || parentLabel || (id && labelFors.has(id))) return;

    // Derive label from placeholder, name, or adjacent text
    const placeholder = input.getAttribute('placeholder')?.trim();
    const name = input.getAttribute('name')?.trim();
    const prevSibling = input.previousElementSibling;
    const adjacentText = prevSibling?.textContent?.trim();

    const label = placeholder
      || (adjacentText && adjacentText.length < 50 ? adjacentText : null)
      || name?.replace(/[_-]/g, ' ')
      || type;

    input.setAttribute('aria-label', label);
    input.setAttribute('data-fixkit-fixed', 'form-label');
    fixed = true;
  });

  return fixed;
}

// ── Fix 12: Tables without headers ──

function fixTables(): boolean {
  const tables = document.querySelectorAll('table');
  let fixed = false;

  tables.forEach(table => {
    if (table.getAttribute('role') === 'presentation' || table.getAttribute('role') === 'none') return;
    if (table.querySelectorAll('th').length > 0) return;

    // Look at first row — if it's visually distinct, promote to column headers
    const firstRow = table.querySelector('tr');
    if (!firstRow) return;

    const cells = firstRow.querySelectorAll('td');
    if (cells.length === 0) return;

    cells.forEach(cell => {
      cell.setAttribute('role', 'columnheader');
      cell.setAttribute('data-fixkit-fixed', 'table-header');
    });
    fixed = true;
  });

  return fixed;
}

// ── Fix 13: Iframes missing title ──

function fixIframes(): boolean {
  const iframes = document.querySelectorAll('iframe:not([title])');
  let fixed = false;

  iframes.forEach(iframe => {
    if (iframe.getAttribute('title')?.trim()) return;

    const src = iframe.getAttribute('src') || '';
    let title = 'Embedded content';

    try {
      const url = new URL(src, window.location.origin);
      const domain = url.hostname.replace('www.', '');
      if (domain.includes('youtube')) title = 'YouTube video';
      else if (domain.includes('vimeo')) title = 'Vimeo video';
      else if (domain.includes('google.com/maps')) title = 'Google Maps';
      else if (domain.includes('twitter') || domain.includes('x.com')) title = 'Twitter embed';
      else title = `Content from ${domain}`;
    } catch {
      // Relative URL or unparseable
    }

    iframe.setAttribute('title', title);
    iframe.setAttribute('data-fixkit-fixed', 'iframe-title');
    fixed = true;
  });

  return fixed;
}

// ── Fix 14: Autoplay media ──

function fixAutoplay(): boolean {
  const media = document.querySelectorAll('video[autoplay], audio[autoplay]');
  if (media.length === 0) return false;

  media.forEach(el => {
    el.removeAttribute('autoplay');
    (el as HTMLMediaElement).pause();
    el.setAttribute('data-fixkit-fixed', 'autoplay-removed');
  });

  return true;
}

// ── Fix 16: Positive tabindex ──

function fixTabindex(): boolean {
  const els = document.querySelectorAll('[tabindex]');
  let fixed = false;

  els.forEach(el => {
    const val = parseInt(el.getAttribute('tabindex') || '0');
    if (val > 0) {
      el.setAttribute('tabindex', '0');
      el.setAttribute('data-fixkit-fixed', 'tabindex');
      fixed = true;
    }
  });

  return fixed;
}

// ── Fix 17: Missing viewport ──

function fixViewport(): boolean {
  if (document.querySelector('meta[name="viewport"]')) return false;

  const meta = document.createElement('meta');
  meta.name = 'viewport';
  meta.content = 'width=device-width, initial-scale=1';
  meta.setAttribute('data-fixkit-fixed', 'viewport');
  document.head.appendChild(meta);
  return true;
}

// ── Fix 19: Add ARIA landmarks ──

function fixAddLandmarks(): boolean {
  let fixed = false;

  // Add landmark roles to semantic elements that don't have them
  const nav = document.querySelector('nav:not([role])');
  if (nav) { nav.setAttribute('role', 'navigation'); fixed = true; }

  const main = document.querySelector('main:not([role])');
  if (main) { main.setAttribute('role', 'main'); fixed = true; }

  const header = document.querySelector('body > header:not([role]), #header:not([role])');
  if (header) { header.setAttribute('role', 'banner'); fixed = true; }

  const footer = document.querySelector('body > footer:not([role]), #footer:not([role])');
  if (footer) { footer.setAttribute('role', 'contentinfo'); fixed = true; }

  const aside = document.querySelector('aside:not([role])');
  if (aside) { aside.setAttribute('role', 'complementary'); fixed = true; }

  if (fixed) {
    document.body.setAttribute('data-fixkit-landmarks', 'true');
  }

  return fixed;
}
