import type { ProviderId } from './factory';

export interface ConnectionResult {
  ok: boolean;
  latencyMs?: number;
  error?: string;
  modelsCount?: number;
}

export interface ModelInfo {
  id: string;
  displayName: string;
  provider: ProviderId;
  description?: string;
  contextWindow?: number;
}

export interface ModelPricing {
  modelId: string;
  provider: ProviderId;
  inputPer1MUsd: number;
  outputPer1MUsd: number;
}

export interface ToolSpec {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface Message {
  role: 'user' | 'assistant' | 'tool';
  content: string;
  toolCallId?: string;
  toolName?: string;
  toolCalls?: ToolCall[];
}

export type StreamEvent =
  | { type: 'text'; text: string }
  | { type: 'tool_call'; toolCall: ToolCall }
  | { type: 'usage'; tokensIn: number; tokensOut: number }
  | { type: 'done'; finishReason?: string }
  | { type: 'error'; error: string; statusCode?: number; retryable?: boolean };

export interface GenerateRequest {
  system: string;
  messages: Message[];
  model: string;
  tools?: ToolSpec[];
  outputSchema?: object;
  maxTokens: number;
  signal: AbortSignal;
}

export interface LLMProviderAdapter {
  testConnection(): Promise<ConnectionResult>;
  listModels(): Promise<ModelInfo[]>;
  generate(req: GenerateRequest): AsyncIterable<StreamEvent>;
}
