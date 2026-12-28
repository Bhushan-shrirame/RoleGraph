import type { ModelInfo, ModelPricing } from '../types/llm';
import type { ProviderId } from '../types/factory';

export const SUGGESTED_GEMINI_MODELS: ModelInfo[] = [
  { id: 'gemini-4-carbon', displayName: 'Gemini 4 Carbon (Reasoning)', provider: 'gemini' },
  { id: 'gemini-4-neon', displayName: 'Gemini 4 Neon (Fast)', provider: 'gemini' },
  { id: 'gemini-helium', displayName: 'Gemini Helium', provider: 'gemini' },
  { id: 'gemini-3.5-flash-lite', displayName: 'Gemini 3.5 Flash Lite (Low Cost)', provider: 'gemini' },
];

export const SUGGESTED_CLAUDE_MODELS: ModelInfo[] = [
  { id: 'claude-fable-5-2', displayName: 'Claude Fable 5.2', provider: 'claude' },
  { id: 'claude-opus-5-6', displayName: 'Claude Opus 5.6', provider: 'claude' },
  { id: 'claude-sonnet-5-6', displayName: 'Claude Sonnet 5.6', provider: 'claude' },
  { id: 'claude-haiku-5-5', displayName: 'Claude Haiku 5.5', provider: 'claude' },
];

export const SUGGESTED_OPENAI_MODELS: ModelInfo[] = [
  { id: 'gpt-5', displayName: 'GPT-5', provider: 'openai' },
  { id: 'gpt-5-mini', displayName: 'GPT-5 Mini', provider: 'openai' },
  { id: 'o4-mini', displayName: 'o4-mini (Reasoning)', provider: 'openai' },
  { id: 'gpt-4.1', displayName: 'GPT-4.1', provider: 'openai' },
];

export const DEFAULT_PRICING_TABLE: ModelPricing[] = [
  { modelId: 'gemini-4-carbon', provider: 'gemini', inputPer1MUsd: 2.5, outputPer1MUsd: 10.0 },
  { modelId: 'gemini-4-neon', provider: 'gemini', inputPer1MUsd: 0.35, outputPer1MUsd: 1.4 },
  { modelId: 'gemini-helium', provider: 'gemini', inputPer1MUsd: 1.25, outputPer1MUsd: 5.0 },
  { modelId: 'gemini-3.5-flash-lite', provider: 'gemini', inputPer1MUsd: 0.08, outputPer1MUsd: 0.3 },
  { modelId: 'claude-fable-5-2', provider: 'claude', inputPer1MUsd: 5.0, outputPer1MUsd: 25.0 },
  { modelId: 'claude-opus-5-6', provider: 'claude', inputPer1MUsd: 15.0, outputPer1MUsd: 75.0 },
  { modelId: 'claude-sonnet-5-6', provider: 'claude', inputPer1MUsd: 3.0, outputPer1MUsd: 15.0 },
  { modelId: 'claude-haiku-5-5', provider: 'claude', inputPer1MUsd: 0.8, outputPer1MUsd: 4.0 },
  { modelId: 'gpt-5', provider: 'openai', inputPer1MUsd: 2.5, outputPer1MUsd: 10.0 },
  { modelId: 'gpt-5-mini', provider: 'openai', inputPer1MUsd: 0.3, outputPer1MUsd: 1.2 },
  { modelId: 'o4-mini', provider: 'openai', inputPer1MUsd: 1.1, outputPer1MUsd: 4.4 },
  { modelId: 'gpt-4.1', provider: 'openai', inputPer1MUsd: 2.0, outputPer1MUsd: 8.0 },
  { modelId: 'demo-simulator-v1', provider: 'demo', inputPer1MUsd: 0, outputPer1MUsd: 0 },
];

const PRICING_STORAGE_KEY = 'rolegraph:pricingTable';

export function loadPricingTable(): ModelPricing[] {
  try {
    const raw = localStorage.getItem(PRICING_STORAGE_KEY);
    if (!raw) return DEFAULT_PRICING_TABLE.map((p) => ({ ...p }));
    const parsed = JSON.parse(raw) as ModelPricing[];
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // fallback
  }
  return DEFAULT_PRICING_TABLE.map((p) => ({ ...p }));
}

export function savePricingTable(table: ModelPricing[]): void {
  try {
    localStorage.setItem(PRICING_STORAGE_KEY, JSON.stringify(table));
  } catch {
    // ignore
  }
}

export function estimateCostUsd(
  provider: ProviderId,
  modelId: string,
  tokensIn: number,
  tokensOut: number,
  table: ModelPricing[]
): number {
  if (provider === 'demo') return 0;
  const entry =
    table.find((p) => p.modelId === modelId && p.provider === provider) ??
    table.find((p) => p.provider === provider);
  if (!entry) return 0;
  return (tokensIn / 1_000_000) * entry.inputPer1MUsd + (tokensOut / 1_000_000) * entry.outputPer1MUsd;
}
