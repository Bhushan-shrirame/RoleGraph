import type { ArtifactFile, RunLogEntry, RunState } from '../types/run';

export interface SignedAuditTrail {
  schema: 'rolegraph-audit-trail/v1';
  generatedAt: number;
  runId: string;
  factoryId: string;
  factoryName: string;
  mode: RunState['mode'];
  status: RunState['status'];
  prompt: string;
  totalTokensIn: number;
  totalTokensOut: number;
  totalCostUsd: number;
  totalModelCalls: number;
  nodeStatuses: RunState['nodeStatuses'];
  artifacts: Array<{
    path: string;
    bytes: number;
    sha256: string;
    updatedByNodeId?: string;
  }>;
  verdictAndCommandLogs: Array<{
    timestamp: number;
    level: RunLogEntry['level'];
    nodeName?: string;
    message: string;
  }>;
  manifestSha256: string;
}

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function buildSignedAuditTrail(
  run: RunState,
  logs: RunLogEntry[],
  artifacts: ArtifactFile[]
): Promise<SignedAuditTrail> {
  const hashedArtifacts = await Promise.all(
    artifacts.map(async (a) => ({
      path: a.path,
      bytes: new TextEncoder().encode(a.content).length,
      sha256: await sha256Hex(a.content),
      updatedByNodeId: a.updatedByNodeId,
    }))
  );

  const verdictAndCommandLogs = logs
    .filter((l) => l.level === 'verdict' || l.level === 'tool' || l.level === 'gate')
    .map((l) => ({
      timestamp: l.timestamp,
      level: l.level,
      nodeName: l.nodeName,
      message: l.message,
    }));

  const body = {
    schema: 'rolegraph-audit-trail/v1' as const,
    generatedAt: Date.now(),
    runId: run.id,
    factoryId: run.factoryId,
    factoryName: run.factorySnapshot.name,
    mode: run.mode,
    status: run.status,
    prompt: run.projectIdea,
    totalTokensIn: run.totalTokensIn,
    totalTokensOut: run.totalTokensOut,
    totalCostUsd: run.totalCostUsd,
    totalModelCalls: run.totalModelCalls,
    nodeStatuses: run.nodeStatuses,
    artifacts: hashedArtifacts,
    verdictAndCommandLogs,
  };

  const manifestSha256 = await sha256Hex(JSON.stringify(body));
  return { ...body, manifestSha256 };
}

export async function downloadSignedAuditTrail(
  run: RunState,
  logs: RunLogEntry[],
  artifacts: ArtifactFile[]
): Promise<void> {
  const trail = await buildSignedAuditTrail(run, logs, artifacts);
  const blob = new Blob([JSON.stringify(trail, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `rolegraph-audit-${run.id.slice(0, 8)}.audit.json`;
  a.click();
  URL.revokeObjectURL(url);
}
