import { scanPage } from './scanner';
import { applyFixes } from './fixer';
import { calculateScore } from './scorer';
import { applyOverlays, removeOverlays } from './overlay';
import type { PageReport, ExtensionSettings } from '../shared/types';
import type { BackgroundMessage } from '../shared/messaging';

let currentReport: PageReport | null = null;
let settings: ExtensionSettings = { autoFix: true, showOverlays: true };

/** Run the full scan → fix → score → report pipeline */
function runPipeline() {
  // Scan
  let findings = scanPage();

  // Fix (if enabled)
  if (settings.autoFix) {
    findings = applyFixes(findings);
  }

  // Score
  const score = calculateScore(findings);

  // Overlays
  if (settings.showOverlays) {
    applyOverlays(findings);
  } else {
    removeOverlays();
  }

  // Build report
  currentReport = {
    url: window.location.href,
    timestamp: Date.now(),
    findings,
    score,
  };

  // Send to background
  chrome.runtime.sendMessage({
    type: 'SCAN_COMPLETE',
    report: currentReport,
  });

  // AI pass: images the deterministic fixer marked as needing REAL alt text
  if (settings.autoFix && settings.aiApiKey && settings.aiProvider) {
    void runAiAltPass();
  }
}

/**
 * Second pass: send images tagged data-fixkit-needs-alt to the background
 * for BYOK AI alt text. The missing-alt finding flips to fixed ONLY when no
 * image still needs alt — partial results update the description honestly.
 */
async function runAiAltPass() {
  const pending = Array.from(
    document.querySelectorAll<HTMLImageElement>('img[data-fixkit-needs-alt]')
  );
  if (pending.length === 0 || !currentReport) return;

  const bySrc = new Map<string, HTMLImageElement[]>();
  for (const img of pending) {
    const src = img.currentSrc || img.src;
    if (!src || src.startsWith('data:')) continue;
    const list = bySrc.get(src) ?? [];
    list.push(img);
    bySrc.set(src, list);
  }
  if (bySrc.size === 0) return;

  const response = await chrome.runtime.sendMessage({
    type: 'GENERATE_ALT_TEXT',
    srcs: [...bySrc.keys()],
  }).catch(() => null);

  if (!response || response.type !== 'ALT_TEXTS') return;

  let applied = 0;
  for (const result of response.results) {
    if (!result.alt) continue;
    for (const img of bySrc.get(result.src) ?? []) {
      img.setAttribute('alt', result.alt);
      img.removeAttribute('data-fixkit-needs-alt');
      img.setAttribute('data-fixkit-fixed', 'ai-alt');
      applied++;
    }
  }
  if (applied === 0) return;

  // Update the report honestly and re-score
  const stillNeeding = document.querySelectorAll('img[data-fixkit-needs-alt]').length;
  const findings = currentReport.findings.map(f => {
    if (f.wcag !== '1.1.1') return f;
    return {
      ...f,
      fixed: stillNeeding === 0,
      desc: stillNeeding === 0
        ? `${f.desc} All images now have alt text (${applied} AI-generated).`
        : `${f.desc} ${applied} AI-fixed; ${stillNeeding} still missing alt.`,
    };
  });

  currentReport = {
    ...currentReport,
    findings,
    score: calculateScore(findings),
  };

  chrome.runtime.sendMessage({ type: 'SCAN_COMPLETE', report: currentReport });
}

// Listen for messages from background/popup
chrome.runtime.onMessage.addListener((msg: BackgroundMessage, _sender, sendResponse) => {
  if (msg.type === 'SETTINGS_UPDATE') {
    settings = msg.settings;
    runPipeline();
    sendResponse({ type: 'OK' });
  } else if (msg.type === 'RESCAN') {
    runPipeline();
    sendResponse({ type: 'OK' });
  }
  return true;
});

// Request current settings, then run
chrome.runtime.sendMessage({ type: 'REQUEST_SETTINGS' }, (response) => {
  if (response?.settings) {
    settings = response.settings;
  }
  // Run after a short delay to let the page settle
  if (document.readyState === 'complete') {
    runPipeline();
  } else {
    window.addEventListener('load', () => runPipeline());
  }
});
