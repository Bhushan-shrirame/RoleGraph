export type NodeStatus =
  | 'Idle'
  | 'Queued'
  | 'Working'
  | 'Waiting for Review'
  | 'Waiting for CEO'
  | 'Rework'
  | 'Completed'
  | 'Failed'
  | 'Escalated';

export type ToolName =
  | 'web_search'
  | 'file_read'
  | 'file_write'
  | 'terminal'
  | 'test_runner'
  | 'diff_viewer';

export type ProviderId = 'gemini' | 'claude' | 'openai' | 'openai_compat' | 'demo';

export type NodeRoleCategory =
  | 'researcher'
  | 'architect'
  | 'sde'
  | 'reviewer'
  | 'qa'
  | 'docs'
  | 'release'
  | 'custom';

export interface NodeConfig {
  id: string;
  name: string;
  roleTitle: string;
  category: NodeRoleCategory;
  avatar: string;
  color: string;
  systemPrompt: string;
  tools: ToolName[];
  inputs: string[];
  outputs: string[];
  allowedWritePaths: string[];
  provider?: ProviderId;
  model?: string;
  reportsTo?: string;
  rejectionTarget?: string;
  maxRetries: number;
  ceoGateAfter: boolean;
  position: { x: number; y: number };
  isReviewNode?: boolean;
  requiresCommandVerification?: boolean;
}

export interface EdgeCondition {
  type: 'always' | 'path_changed' | 'file_exists' | 'verdict_has_issues';
  pattern?: string;
}

export interface EdgeConfig {
  id: string;
  source: string;
  target: string;
  kind: 'forward' | 'rejection';
  condition?: EdgeCondition;
}

export interface RunLimits {
  tokenCap: number;
  costCapUsd: number;
  maxModelCalls: number;
  maxToolStepsPerNode: number;
  commandTimeoutMs: number;
}

export interface Factory {
  id: string;
  ownerId?: string;
  name: string;
  description: string;
  defaultProvider: ProviderId;
  defaultModel: string;
  nodes: NodeConfig[];
  edges: EdgeConfig[];
  limits: RunLimits;
  createdAt: number;
  updatedAt: number;
}
