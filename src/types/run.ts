import type { Factory, NodeStatus, ProviderId } from './factory';

export interface VerdictIssue {
  file: string;
  severity: 'critical' | 'major' | 'minor' | 'info';
  description: string;
}

export interface NodeVerdict {
  verdict: 'approve' | 'reject';
  target?: string;
  issues: VerdictIssue[];
}

export interface TaskAssignment {
  id: string;
  title: string;
  assigneeNodeId: string;
  files: string[];
  description?: string;
}

export interface TasksManifest {
  tasks: TaskAssignment[];
}

export interface ArtifactFile {
  path: string;
  content: string;
  previousContent?: string;
  updatedAt: number;
  updatedByNodeId?: string;
}

export interface RunLogEntry {
  id: string;
  runId: string;
  timestamp: number;
  level: 'info' | 'warn' | 'error' | 'tool' | 'verdict' | 'gate' | 'handoff';
  nodeId?: string;
  nodeName?: string;
  message: string;
  detail?: string;
  provider?: ProviderId;
  model?: string;
  tokensIn?: number;
  tokensOut?: number;
  costUsd?: number;
  retryCount?: number;
}

export type PendingInteraction =
  | {
      type: 'ceo_gate';
      nodeId: string;
      nodeName: string;
      artifactPaths: string[];
      message: string;
    }
  | {
      type: 'escalation';
      edgeKey: string;
      fromNodeId: string;
      fromNodeName: string;
      toNodeId: string;
      toNodeName: string;
      retryCount: number;
      maxRetries: number;
      issues: VerdictIssue[];
    }
  | {
      type: 'limit_reached';
      limitType: 'tokens' | 'cost' | 'model_calls';
      current: number;
      cap: number;
    }
  | {
      type: 'model_unavailable';
      nodeId: string;
      nodeName: string;
      provider: ProviderId;
      model: string;
      error: string;
    }
  | {
      type: 'command_approval';
      nodeId: string;
      nodeName: string;
      command: string;
      cwd: string;
    };

export type RunStatus =
  | 'idle'
  | 'running'
  | 'paused'
  | 'waiting_ceo'
  | 'completed'
  | 'stopped'
  | 'failed';

export interface RunState {
  id: string;
  factoryId: string;
  ownerId?: string;
  factorySnapshot: Factory;
  mode: 'live' | 'demo';
  status: RunStatus;
  projectIdea: string;
  nodeStatuses: Record<string, NodeStatus>;
  completedNodeIds: string[];
  currentNodeId: string | null;
  reworkQueue: string[];
  retryCounts: Record<string, number>;
  knownIssues: VerdictIssue[];
  totalTokensIn: number;
  totalTokensOut: number;
  totalCostUsd: number;
  totalModelCalls: number;
  lastCommandExitCode: Record<string, number>;
  pendingInteraction: PendingInteraction | null;
  ceoGuidance: Record<string, string>;
  nodeSnapshots?: Record<string, ArtifactFile[]>;
  startedAt: number;
  endedAt?: number;
}
