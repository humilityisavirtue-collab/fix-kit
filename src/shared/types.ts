export type Severity = 'HIGH' | 'MEDIUM' | 'LOW' | 'OK';

export interface Finding {
  id: string;
  issue: string;
  severity: Severity;
  /**
   * The WCAG criterion this finding claims, or undefined for an ADVISORY
   * finding -- a real observation we deliberately do not dress as a
   * conformance claim. Must be a key of MEASURED_CRITERIA when present.
   */
  wcag?: string;
  desc: string;
  count?: number;
  /** Whether this finding was auto-fixed by the extension */
  fixed: boolean;
  /** CSS selector or description of affected elements */
  selector?: string;
}

export interface Score {
  raw: number;
  fixed: number;
  rawGrade: Grade;
  fixedGrade: Grade;
  totalFindings: number;
  fixedCount: number;
}

export type Grade = 'A' | 'B' | 'C' | 'D' | 'F';

export interface PageReport {
  url: string;
  timestamp: number;
  findings: Finding[];
  score: Score;
}

export interface ExtensionSettings {
  autoFix: boolean;
  showOverlays: boolean;
  /** BYOK API key for v2 AI features */
  aiApiKey?: string;
  aiProvider?: 'openai' | 'anthropic' | 'google';
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  autoFix: true,
  showOverlays: true,
};
