import type { Finding } from '../shared/types';

const OVERLAY_CLASS = 'fixkit-overlay';
const TOOLTIP_CLASS = 'fixkit-tooltip';

const SEVERITY_COLORS = {
  HIGH: 'rgba(239, 68, 68, 0.3)',    // red
  MEDIUM: 'rgba(245, 158, 11, 0.3)', // amber
  LOW: 'rgba(59, 130, 246, 0.3)',     // blue
  OK: 'rgba(34, 197, 94, 0.2)',       // green
};

const SEVERITY_BORDERS = {
  HIGH: '#ef4444',
  MEDIUM: '#f59e0b',
  LOW: '#3b82f6',
  OK: '#22c55e',
};

/** Inject overlay CSS into the page */
export function injectOverlayStyles() {
  if (document.getElementById('fixkit-overlay-styles')) return;

  const style = document.createElement('style');
  style.id = 'fixkit-overlay-styles';
  style.textContent = `
    .${OVERLAY_CLASS} {
      outline-offset: 2px;
      position: relative;
    }
    .${TOOLTIP_CLASS} {
      display: none;
      position: absolute;
      bottom: 100%;
      left: 0;
      z-index: 999998;
      background: #1e293b;
      color: #f8fafc;
      padding: 6px 10px;
      border-radius: 4px;
      font-size: 12px;
      font-family: system-ui, -apple-system, sans-serif;
      line-height: 1.4;
      max-width: 300px;
      white-space: normal;
      pointer-events: none;
      box-shadow: 0 4px 6px rgba(0, 0, 0, 0.3);
    }
    .${TOOLTIP_CLASS}::after {
      content: '';
      position: absolute;
      top: 100%;
      left: 16px;
      border: 5px solid transparent;
      border-top-color: #1e293b;
    }
    .${OVERLAY_CLASS}:hover .${TOOLTIP_CLASS},
    .${OVERLAY_CLASS}:focus-within .${TOOLTIP_CLASS} {
      display: block;
    }
  `;
  document.head.appendChild(style);
}

/** Apply visual overlays to elements with unfixed findings */
export function applyOverlays(findings: Finding[]) {
  removeOverlays();
  injectOverlayStyles();

  for (const f of findings) {
    if (f.fixed || f.severity === 'OK' || !f.selector) continue;

    const elements = document.querySelectorAll(f.selector);
    elements.forEach(el => {
      el.classList.add(OVERLAY_CLASS);
      (el as HTMLElement).style.outline = `2px dashed ${SEVERITY_BORDERS[f.severity]}`;
      (el as HTMLElement).style.outlineOffset = '2px';
      (el as HTMLElement).style.backgroundColor = SEVERITY_COLORS[f.severity];

      // Add tooltip
      const tooltip = document.createElement('span');
      tooltip.className = TOOLTIP_CLASS;
      tooltip.textContent = f.wcag
        ? `[${f.severity}] ${f.issue} (WCAG ${f.wcag})`
        : `[${f.severity}] ${f.issue} (advisory)`;
      el.appendChild(tooltip);
    });
  }
}

/** Remove all overlays */
export function removeOverlays() {
  document.querySelectorAll(`.${OVERLAY_CLASS}`).forEach(el => {
    el.classList.remove(OVERLAY_CLASS);
    (el as HTMLElement).style.outline = '';
    (el as HTMLElement).style.outlineOffset = '';
    (el as HTMLElement).style.backgroundColor = '';
  });
  document.querySelectorAll(`.${TOOLTIP_CLASS}`).forEach(el => el.remove());
}
