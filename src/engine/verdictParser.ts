import type { NodeVerdict, VerdictIssue } from '../types/run';

export interface VerdictParseResult {
  ok: boolean;
  verdict?: NodeVerdict;
  error?: string;
}

function extractJsonBlock(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

/**
 * Strictly parses a structured JSON verdict. Never infers a verdict from free text.
 */
export function parseStructuredVerdict(rawText: string): VerdictParseResult {
  if (!rawText || !rawText.trim()) {
    return { ok: false, error: 'Empty response; expected JSON verdict.' };
  }

  const candidate = extractJsonBlock(rawText);
  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate);
  } catch {
    return { ok: false, error: 'Response is not valid JSON.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Verdict must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.verdict !== 'approve' && obj.verdict !== 'reject') {
    return { ok: false, error: 'Verdict "verdict" field must be "approve" or "reject".' };
  }

  const issuesRaw = obj.issues;
  if (issuesRaw !== undefined && !Array.isArray(issuesRaw)) {
    return { ok: false, error: 'Verdict "issues" field must be an array.' };
  }

  const issues: VerdictIssue[] = (issuesRaw ?? []).map((item) => {
    const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const sev = rec.severity;
    const validSev =
      sev === 'critical' || sev === 'major' || sev === 'minor' || sev === 'info'
        ? sev
        : 'major';
    return {
      file: typeof rec.file === 'string' ? rec.file : 'unknown',
      severity: validSev,
      description: typeof rec.description === 'string' ? rec.description : String(rec.description ?? ''),
    };
  });

  const target = typeof obj.target === 'string' ? obj.target : undefined;

  return {
    ok: true,
    verdict: {
      verdict: obj.verdict,
      target,
      issues,
    },
  };
}
