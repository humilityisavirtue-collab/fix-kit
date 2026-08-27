<script lang="ts">
  import type { Score } from '../../shared/types';

  let { score }: { score: Score } = $props();

  const gradeColors: Record<string, string> = {
    A: '#22c55e',
    B: '#3b82f6',
    C: '#f59e0b',
    D: '#f97316',
    F: '#ef4444',
  };

  let gradeColor = $derived(gradeColors[score.fixedGrade] || '#94a3b8');
  let improved = $derived(score.fixedGrade !== score.rawGrade);
</script>

<div class="score-section">
  <div class="grade-display">
    <span class="grade" style="color: {gradeColor}">{score.fixedGrade}</span>
    <span class="numeric">{score.fixed}/100</span>
  </div>

  {#if improved}
    <div class="improvement">
      <span class="raw-grade" style="color: {gradeColors[score.rawGrade]}">
        {score.rawGrade} ({score.raw})
      </span>
      <span class="arrow">→</span>
      <span class="fixed-grade" style="color: {gradeColor}">
        {score.fixedGrade} ({score.fixed})
      </span>
    </div>
  {/if}

  <div class="summary">
    {score.totalFindings} issue{score.totalFindings !== 1 ? 's' : ''} found,
    {score.fixedCount} fixed
  </div>
</div>

<style>
  .score-section {
    padding: 20px 16px;
    text-align: center;
    border-bottom: 1px solid #1e293b;
  }

  .grade-display {
    display: flex;
    align-items: baseline;
    justify-content: center;
    gap: 8px;
  }

  .grade {
    font-size: 56px;
    font-weight: 800;
    line-height: 1;
  }

  .numeric {
    font-size: 18px;
    color: #64748b;
    font-weight: 500;
  }

  .improvement {
    margin-top: 8px;
    font-size: 13px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
  }

  .raw-grade {
    text-decoration: line-through;
    opacity: 0.7;
  }

  .arrow {
    color: #64748b;
  }

  .summary {
    margin-top: 8px;
    font-size: 12px;
    color: #64748b;
  }
</style>
