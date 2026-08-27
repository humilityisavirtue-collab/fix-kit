<script lang="ts">
  import type { Finding, Severity } from '../../shared/types';

  let { findings }: { findings: Finding[] } = $props();

  const severityOrder: Severity[] = ['HIGH', 'MEDIUM', 'LOW', 'OK'];
  const severityLabels: Record<Severity, string> = {
    HIGH: 'Critical',
    MEDIUM: 'Moderate',
    LOW: 'Minor',
    OK: 'Positive',
  };
  const severityColors: Record<Severity, string> = {
    HIGH: '#ef4444',
    MEDIUM: '#f59e0b',
    LOW: '#3b82f6',
    OK: '#22c55e',
  };

  let grouped = $derived(
    severityOrder
      .map(sev => ({
        severity: sev,
        label: severityLabels[sev],
        color: severityColors[sev],
        items: findings.filter(f => f.severity === sev),
      }))
      .filter(g => g.items.length > 0)
  );
</script>

<div class="issue-list">
  {#each grouped as group}
    <div class="group">
      <div class="group-header">
        <span class="severity-dot" style="background: {group.color}"></span>
        <span class="severity-label">{group.label}</span>
        <span class="severity-count">{group.items.length}</span>
      </div>

      {#each group.items as item}
        <div class="issue" class:fixed={item.fixed}>
          <div class="issue-text">
            {#if item.fixed}
              <span class="fixed-badge">FIXED</span>
            {/if}
            {item.issue}
          </div>
          <div class="issue-meta">
            {#if item.wcag}
              WCAG {item.wcag}
            {:else}
              Advisory
            {/if}
            {#if item.count && item.count > 1}
              &middot; {item.count} instances
            {/if}
          </div>
          <div class="issue-desc">{item.desc}</div>
        </div>
      {/each}
    </div>
  {/each}

  {#if findings.length === 0}
    <div class="empty">No issues detected. Nice work!</div>
  {/if}
</div>

<style>
  .issue-list {
    padding: 8px 0;
  }

  .group {
    margin-bottom: 4px;
  }

  .group-header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 16px 4px;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #94a3b8;
    font-weight: 600;
  }

  .severity-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .severity-count {
    margin-left: auto;
    background: #1e293b;
    padding: 1px 6px;
    border-radius: 8px;
    font-size: 10px;
  }

  .issue {
    padding: 8px 16px 8px 32px;
    border-bottom: 1px solid #1e293b;
  }
  .issue:last-child {
    border-bottom: none;
  }
  .issue.fixed {
    opacity: 0.6;
  }

  .issue-text {
    font-size: 13px;
    color: #e2e8f0;
    line-height: 1.4;
  }

  .fixed-badge {
    display: inline-block;
    background: #166534;
    color: #86efac;
    font-size: 9px;
    font-weight: 700;
    padding: 1px 5px;
    border-radius: 3px;
    margin-right: 4px;
    vertical-align: middle;
    letter-spacing: 0.03em;
  }

  .issue-meta {
    font-size: 11px;
    color: #64748b;
    margin-top: 2px;
  }

  .issue-desc {
    font-size: 11px;
    color: #475569;
    margin-top: 2px;
    line-height: 1.3;
  }

  .empty {
    padding: 24px 16px;
    text-align: center;
    color: #22c55e;
    font-size: 14px;
  }
</style>
