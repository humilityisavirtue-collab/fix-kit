<script lang="ts">
  import ScoreGrade from './components/ScoreGrade.svelte';
  import IssueList from './components/IssueList.svelte';
  import Settings from './components/Settings.svelte';
  import type { PageReport, ExtensionSettings } from '../shared/types';
  import { DEFAULT_SETTINGS } from '../shared/types';

  let report = $state<PageReport | null>(null);
  let settings = $state<ExtensionSettings>({ ...DEFAULT_SETTINGS });
  let activeTab = $state<'issues' | 'settings'>('issues');
  let loading = $state(true);

  async function loadData() {
    loading = true;
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) return;

      const reportRes = await chrome.runtime.sendMessage({ type: 'GET_REPORT', tabId: tab.id });
      if (reportRes?.report) report = reportRes.report;

      const settingsRes = await chrome.runtime.sendMessage({ type: 'GET_SETTINGS' });
      if (settingsRes?.settings) settings = settingsRes.settings;
    } finally {
      loading = false;
    }
  }

  async function rescan() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;
    loading = true;
    await chrome.runtime.sendMessage({ type: 'RESCAN', tabId: tab.id });
    // Wait a moment for scan to complete, then reload
    setTimeout(loadData, 500);
  }

  async function updateSettings(partial: Partial<ExtensionSettings>) {
    settings = { ...settings, ...partial };
    await chrome.runtime.sendMessage({ type: 'UPDATE_SETTINGS', settings: partial });
  }

  // Load on mount
  loadData();
</script>

<div class="popup">
  <header class="header">
    <h1 class="title">
      <span class="logo">⚡</span> Fix.Kit
    </h1>
    <button class="rescan-btn" onclick={rescan} title="Re-scan page">↻</button>
  </header>

  {#if loading}
    <div class="loading">Scanning...</div>
  {:else if !report}
    <div class="empty">
      <p>No scan data for this page.</p>
      <p class="hint">Navigate to a web page and reload.</p>
    </div>
  {:else}
    <ScoreGrade score={report.score} />

    <nav class="tabs">
      <button
        class="tab"
        class:active={activeTab === 'issues'}
        onclick={() => activeTab = 'issues'}
      >
        Issues ({report.score.totalFindings})
      </button>
      <button
        class="tab"
        class:active={activeTab === 'settings'}
        onclick={() => activeTab = 'settings'}
      >
        Settings
      </button>
    </nav>

    <div class="tab-content">
      {#if activeTab === 'issues'}
        <IssueList findings={report.findings} />
      {:else}
        <Settings {settings} onUpdate={updateSettings} />
      {/if}
    </div>
  {/if}
</div>

<style>
  .popup {
    min-height: 300px;
    max-height: 500px;
    display: flex;
    flex-direction: column;
  }

  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 16px;
    border-bottom: 1px solid #1e293b;
    background: #0f172a;
  }

  .title {
    font-size: 16px;
    font-weight: 700;
    margin: 0;
    color: #f8fafc;
  }

  .logo {
    font-size: 18px;
  }

  .rescan-btn {
    background: none;
    border: 1px solid #334155;
    color: #94a3b8;
    font-size: 18px;
    cursor: pointer;
    padding: 4px 8px;
    border-radius: 4px;
    line-height: 1;
  }
  .rescan-btn:hover {
    background: #1e293b;
    color: #e2e8f0;
  }

  .loading, .empty {
    padding: 32px 16px;
    text-align: center;
    color: #64748b;
  }

  .hint {
    font-size: 12px;
    margin-top: 8px;
    color: #475569;
  }

  .tabs {
    display: flex;
    border-bottom: 1px solid #1e293b;
  }

  .tab {
    flex: 1;
    background: none;
    border: none;
    color: #64748b;
    padding: 8px 16px;
    font-size: 13px;
    cursor: pointer;
    border-bottom: 2px solid transparent;
  }
  .tab:hover {
    color: #94a3b8;
  }
  .tab.active {
    color: #e2e8f0;
    border-bottom-color: #3b82f6;
  }

  .tab-content {
    flex: 1;
    overflow-y: auto;
    max-height: 340px;
  }
</style>
