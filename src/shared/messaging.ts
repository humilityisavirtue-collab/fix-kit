import type { PageReport, ExtensionSettings } from './types';
import type { AltTextResult } from '../ai/alt-text';

/** Messages from content script to background */
export type ContentMessage =
  | { type: 'SCAN_COMPLETE'; tabId?: number; report: PageReport }
  | { type: 'REQUEST_SETTINGS' }
  | { type: 'GENERATE_ALT_TEXT'; srcs: string[] };

/** Messages from background to content script */
export type BackgroundMessage =
  | { type: 'SETTINGS_UPDATE'; settings: ExtensionSettings }
  | { type: 'RESCAN' };

/** Messages from popup to background */
export type PopupMessage =
  | { type: 'GET_REPORT'; tabId: number }
  | { type: 'GET_SETTINGS' }
  | { type: 'UPDATE_SETTINGS'; settings: Partial<ExtensionSettings> }
  | { type: 'RESCAN'; tabId: number };

/** Responses from background */
export type BackgroundResponse =
  | { type: 'REPORT'; report: PageReport | null }
  | { type: 'SETTINGS'; settings: ExtensionSettings }
  | { type: 'ALT_TEXTS'; results: AltTextResult[] }
  | { type: 'ERROR'; message: string }
  | { type: 'OK' };

export function sendToBackground(msg: ContentMessage | PopupMessage): Promise<BackgroundResponse> {
  return chrome.runtime.sendMessage(msg);
}

export function sendToTab(tabId: number, msg: BackgroundMessage): Promise<void> {
  return chrome.tabs.sendMessage(tabId, msg);
}
