import type { PageReport, ExtensionSettings } from '../shared/types';
import { BADGE_COLORS, STORAGE_KEY } from '../shared/constants';
import { DEFAULT_SETTINGS } from '../shared/types';
import { generateAltTexts } from '../ai/alt-text';

// In-memory store of reports per tab
const tabReports = new Map<number, PageReport>();
let settings: ExtensionSettings = { ...DEFAULT_SETTINGS };

// Load settings on startup
chrome.storage.local.get(STORAGE_KEY, (result) => {
  if (result[STORAGE_KEY]) {
    settings = { ...DEFAULT_SETTINGS, ...result[STORAGE_KEY] };
  }
});

// Listen for settings changes
chrome.storage.onChanged.addListener((changes) => {
  if (changes[STORAGE_KEY]) {
    settings = { ...DEFAULT_SETTINGS, ...(changes[STORAGE_KEY].newValue as Partial<ExtensionSettings>) };
  }
});

// Message handler
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  switch (msg.type) {
    case 'SCAN_COMPLETE': {
      const tabId = sender.tab?.id ?? msg.tabId;
      if (tabId != null) {
        tabReports.set(tabId, msg.report);
        updateBadge(tabId, msg.report);
      }
      sendResponse({ type: 'OK' });
      break;
    }

    case 'REQUEST_SETTINGS': {
      sendResponse({ type: 'SETTINGS', settings });
      break;
    }

    case 'GET_REPORT': {
      const report = tabReports.get(msg.tabId) ?? null;
      sendResponse({ type: 'REPORT', report });
      break;
    }

    case 'GET_SETTINGS': {
      sendResponse({ type: 'SETTINGS', settings });
      break;
    }

    case 'UPDATE_SETTINGS': {
      settings = { ...settings, ...msg.settings };
      chrome.storage.local.set({ [STORAGE_KEY]: settings });
      // Notify all tabs of settings change
      chrome.tabs.query({}, (tabs) => {
        for (const tab of tabs) {
          if (tab.id) {
            chrome.tabs.sendMessage(tab.id, {
              type: 'SETTINGS_UPDATE',
              settings,
            }).catch(() => {}); // Tab may not have content script
          }
        }
      });
      sendResponse({ type: 'OK' });
      break;
    }

    case 'RESCAN': {
      if (msg.tabId) {
        chrome.tabs.sendMessage(msg.tabId, { type: 'RESCAN' }).catch(() => {});
      }
      sendResponse({ type: 'OK' });
      break;
    }

    case 'GENERATE_ALT_TEXT': {
      // BYOK AI alt text — runs here because content scripts can't make
      // cross-origin requests; the SW can via host_permissions.
      if (!settings.aiApiKey || !settings.aiProvider) {
        sendResponse({ type: 'ERROR', message: 'AI alt text not configured (set provider + API key in settings)' });
        break;
      }
      generateAltTexts(msg.srcs, { provider: settings.aiProvider, apiKey: settings.aiApiKey })
        .then((results) => sendResponse({ type: 'ALT_TEXTS', results }))
        .catch((e) => sendResponse({ type: 'ERROR', message: e instanceof Error ? e.message : String(e) }));
      break;
    }
  }

  return true; // Keep message channel open for async
});

// Clean up on tab close
chrome.tabs.onRemoved.addListener((tabId) => {
  tabReports.delete(tabId);
});

// Update badge for a tab
function updateBadge(tabId: number, report: PageReport) {
  const grade = report.score.fixedGrade;
  const color = BADGE_COLORS[grade] || '#94a3b8';

  chrome.action.setBadgeText({ text: grade, tabId });
  chrome.action.setBadgeBackgroundColor({ color, tabId });
  chrome.action.setTitle({
    title: `Fix.Kit — Grade: ${grade} (${report.score.fixed}/100)\n${report.score.totalFindings} issues, ${report.score.fixedCount} fixed`,
    tabId,
  });
}
