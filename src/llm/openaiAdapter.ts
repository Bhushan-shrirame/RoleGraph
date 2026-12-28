import type { ConnectionResult, GenerateRequest, LLMProviderAdapter, ModelInfo, StreamEvent } from '../types/llm';
import { OpenAICompatAdapter } from './openaiCompatAdapter';
import { SUGGESTED_OPENAI_MODELS } from './pricing';

const OPENAI_BASE_URL = 'https://api.openai.com/v1';

export class OpenAIAdapter implements LLMProviderAdapter {
  private inner: OpenAICompatAdapter;

  constructor(apiKey: string) {
    this.inner = new OpenAICompatAdapter(OPENAI_BASE_URL, apiKey);
  }

  testConnection(): Promise<ConnectionResult> {
    return this.inner.testConnection();
  }

  async listModels(): Promise<ModelInfo[]> {
    const fetched = await this.inner.listModels();
    const byId = new Map<string, ModelInfo>();
    for (const m of SUGGESTED_OPENAI_MODELS) byId.set(m.id, m);
    for (const m of fetched) byId.set(m.id, { ...m, provider: 'openai' });
    return Array.from(byId.values());
  }

  generate(req: GenerateRequest): AsyncIterable<StreamEvent> {
    return this.inner.generate(req);
  }
}
