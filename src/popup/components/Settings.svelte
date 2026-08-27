<script lang="ts">
  import type { ExtensionSettings } from '../../shared/types';

  let { settings, onUpdate }: {
    settings: ExtensionSettings;
    onUpdate: (partial: Partial<ExtensionSettings>) => void;
  } = $props();
</script>

<div class="settings">
  <label class="setting">
    <span class="setting-text">
      <span class="setting-label">Auto-fix issues</span>
      <span class="setting-desc">Automatically apply deterministic fixes when scanning</span>
    </span>
    <input
      type="checkbox"
      checked={settings.autoFix}
      onchange={(e) => onUpdate({ autoFix: (e.target as HTMLInputElement).checked })}
    />
  </label>

  <label class="setting">
    <span class="setting-text">
      <span class="setting-label">Show overlays</span>
      <span class="setting-desc">Highlight flagged elements on the page</span>
    </span>
    <input
      type="checkbox"
      checked={settings.showOverlays}
      onchange={(e) => onUpdate({ showOverlays: (e.target as HTMLInputElement).checked })}
    />
  </label>

  <div class="divider"></div>

  <div class="ai-section">
    <p class="section-title">AI Alt Text</p>
    <p class="section-desc">
      Bring your own API key to generate real alt text for images the
      deterministic fixer can't honestly fix. Max 10 images per page.
    </p>
    <select
      class="api-input"
      value={settings.aiProvider || ''}
      onchange={(e) => onUpdate({ aiProvider: ((e.target as HTMLSelectElement).value || undefined) as ExtensionSettings['aiProvider'] })}
    >
      <option value="">Provider — off</option>
      <option value="openai">OpenAI (gpt-4o-mini)</option>
      <option value="anthropic">Anthropic (Haiku 4.5)</option>
      <option value="google">Google (Gemini 2.0 Flash)</option>
    </select>
    <input
      type="password"
      class="api-input"
      placeholder="API key"
      value={settings.aiApiKey || ''}
      onchange={(e) => onUpdate({ aiApiKey: (e.target as HTMLInputElement).value.trim() || undefined })}
    />
    <p class="section-note">
      Key is stored locally (chrome.storage.local) and sent only to your chosen
      provider. Images on pages you visit are sent to that provider for captioning.
    </p>
  </div>
</div>

<style>
  .settings {
    padding: 12px 16px;
  }

  .setting {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 0;
    cursor: pointer;
    border-bottom: 1px solid #1e293b;
  }

  .setting-text {
    display: flex;
    flex-direction: column;
  }

  .setting-label {
    font-size: 13px;
    color: #e2e8f0;
    font-weight: 500;
  }

  .setting-desc {
    font-size: 11px;
    color: #64748b;
    margin-top: 2px;
  }

  .setting input[type="checkbox"] {
    accent-color: #3b82f6;
    width: 16px;
    height: 16px;
    flex-shrink: 0;
    margin-top: 2px;
  }

  .divider {
    height: 1px;
    background: #1e293b;
    margin: 8px 0;
  }

  .ai-section {
    padding: 8px 0;
  }

  .section-title {
    font-size: 13px;
    color: #e2e8f0;
    font-weight: 500;
    margin: 0 0 4px;
  }

  .section-desc {
    font-size: 11px;
    color: #64748b;
    margin: 0 0 8px;
  }

  .api-input {
    width: 100%;
    padding: 6px 10px;
    background: #1e293b;
    border: 1px solid #334155;
    border-radius: 4px;
    color: #e2e8f0;
    font-size: 12px;
    box-sizing: border-box;
    margin-bottom: 6px;
  }
  .api-input:focus {
    outline: none;
    border-color: #3b82f6;
  }

  .section-note {
    font-size: 10px;
    color: #64748b;
    margin: 2px 0 0;
    line-height: 1.4;
  }
</style>
