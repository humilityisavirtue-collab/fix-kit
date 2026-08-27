import type { Finding, Score, Grade } from '../shared/types';
import { SEVERITY_WEIGHTS, GRADE_THRESHOLDS } from '../shared/constants';

/**
 * Calculate raw and fixed scores from findings.
 * Raw = score before fixes. Fixed = score after fixes applied.
 */
export function calculateScore(findings: Finding[]): Score {
  const rawScore = scoreFindings(findings, false);
  const fixedScore = scoreFindings(findings, true);
  const fixedCount = findings.filter(f => f.fixed).length;

  return {
    raw: rawScore,
    fixed: fixedScore,
    rawGrade: gradeFromScore(rawScore),
    fixedGrade: gradeFromScore(fixedScore),
    totalFindings: findings.filter(f => f.severity !== 'OK').length,
    fixedCount,
  };
}

function scoreFindings(findings: Finding[], excludeFixed: boolean): number {
  let score = 100;

  for (const f of findings) {
    if (f.severity === 'OK') continue;
    if (excludeFixed && f.fixed) continue;

    const weight = SEVERITY_WEIGHTS[f.severity];
    score -= weight;
  }

  return Math.max(0, Math.min(100, score));
}

function gradeFromScore(score: number): Grade {
  if (score >= GRADE_THRESHOLDS.A) return 'A';
  if (score >= GRADE_THRESHOLDS.B) return 'B';
  if (score >= GRADE_THRESHOLDS.C) return 'C';
  if (score >= GRADE_THRESHOLDS.D) return 'D';
  return 'F';
}
