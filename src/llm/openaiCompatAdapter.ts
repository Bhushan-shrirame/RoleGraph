import type {
  ConnectionResult,
  GenerateRequest,
  LLMProviderAdapter,
  ModelInfo,
  StreamEvent,
} from '../types/llm';
import { fetchWithRetry, isAuthStatus, isRetryableStatus } from './retry';

export interface OpenAICompatConfig {
  baseUrl: string;
  apiKey?: string;
}

const CONFIG_KEY = 'rolegraph:openaiCompatBaseUrl';

export function getOpenAICompatBaseUrl(): string {
  try {
    return localStorage.getItem(CONFIG_KEY) || 'http://localhost:11434/v1';
  } catch {
    return 'http://localhost:11434/v1';
  }
}

export function setOpenAICompatBaseUrl(url: string): void {
  try {
    localStorage.setItem(CONFIG_KEY, url.trim().replace(/\/+$/, ''));
  } catch {
    // ignore
  }
}

export class OpenAICompatAdapter implements LLMProviderAdapter {
  private baseUrl: string;
  private apiKey?: string;

  constructor(baseUrl: string, apiKey?: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.apiKey = apiKey;
  }

  private headers(): Record<string, string> {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.apiKey) h['Authorization'] = `Bearer ${this.apiKey}`;
    return h;
  }

  async testConnection(): Promise<ConnectionResult> {
    const start = performance.now();
    try {
      const res = await fetch(`${this.baseUrl}/models`, { headers: this.headers() });
      const latencyMs = Math.round(performance.now() - start);
      if (!res.ok) {
        return { ok: false, latencyMs, error: `HTTP ${res.status}: ${res.statusText}` };
      }
      const data = (await res.json()) as { data?: unknown[] };
      return { ok: true, latencyMs, modelsCount: data.data?.length ?? 0 };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Math.round(performance.now() - start),
        error: err instanceof Error ? err.message : 'Connection failed',
      };
    }
  }

  async listModels(): Promise<ModelInfo[]> {
    const res = await fetch(`${this.baseUrl}/models`, { headers: this.headers() });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { data?: Array<{ id: string }> };
    return (data.data ?? []).map((m) => ({
      id: m.id,
      displayName: m.id,
      provider: 'openai_compat' as const,
    }));
  }

  async *generate(req: GenerateRequest): AsyncIterable<StreamEvent> {
    const messages = [
      { role: 'system', content: req.system },
      ...req.messages.map((m) => {
        if (m.role === 'tool') {
          return {
            role: 'tool',
            tool_call_id: m.toolCallId || 'call_1',
            content: m.content,
          };
        }
        if (m.role === 'assistant' && m.toolCalls?.length) {
          return {
            role: 'assistant',
            content: m.content || null,
            tool_calls: m.toolCalls.map((tc) => ({
              id: tc.id,
              type: 'function',
              function: { name: tc.name, arguments: JSON.stringify(tc.arguments) },
            })),
          };
        }
        return { role: m.role, content: m.content };
      }),
    ];

    const body: Record<string, unknown> = {
      model: req.model,
      messages,
      max_tokens: req.maxTokens,
      stream: true,
    };

    if (req.tools && req.tools.length > 0) {
      body.tools = req.tools.map((t) => ({
        type: 'function',
        function: {
          name: t.name,
          description: t.description,
          parameters: t.parameters,
        },
      }));
    }

    if (req.outputSchema) {
      body.response_format = { type: 'json_object' };
    }

    let response: Response;
    try {
      response = await fetchWithRetry(
        `${this.baseUrl}/chat/completions`,
        {
          method: 'POST',
          headers: this.headers(),
          body: JSON.stringify(body),
        },
        { signal: req.signal }
      );
    } catch (err) {
      yield {
        type: 'error',
        error: err instanceof Error ? err.message : 'Network error',
        retryable: false,
      };
      return;
    }

    if (!response.ok) {
      const errText = await response.text().catch(() => response.statusText);
      yield {
        type: 'error',
        error: `HTTP ${response.status}: ${errText.slice(0, 240)}`,
        statusCode: response.status,
        retryable: !isAuthStatus(response.status) && isRetryableStatus(response.status),
      };
      return;
    }

    const reader = response.body?.getReader();
    if (!reader) {
      yield { type: 'error', error: 'Empty response stream' };
      return;
    }

    const decoder = new TextDecoder();
    let buffer = '';
    const toolBuffers: Record<number, { id: string; name: string; args: string }> = {};

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const jsonStr = trimmed.slice(5).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;

          try {
            const chunk = JSON.parse(jsonStr) as {
              choices?: Array<{
                delta?: {
                  content?: string;
                  tool_calls?: Array<{
                    index?: number;
                    id?: string;
                    function?: { name?: string; arguments?: string };
                  }>;
                };
              }>;
              usage?: { prompt_tokens?: number; completion_tokens?: number };
            };

            const delta = chunk.choices?.[0]?.delta;
            if (delta?.content) {
              yield { type: 'text', text: delta.content };
            }
            if (delta?.tool_calls) {
              for (const tc of delta.tool_calls) {
                const idx = tc.index ?? 0;
                if (!toolBuffers[idx]) {
                  toolBuffers[idx] = {
                    id: tc.id || crypto.randomUUID(),
                    name: tc.function?.name || '',
                    args: '',
                  };
                }
                if (tc.function?.name) toolBuffers[idx].name = tc.function.name;
                if (tc.function?.arguments) toolBuffers[idx].args += tc.function.arguments;
              }
            }
            if (chunk.usage) {
              yield {
                type: 'usage',
                tokensIn: chunk.usage.prompt_tokens ?? 0,
                tokensOut: chunk.usage.completion_tokens ?? 0,
              };
            }
          } catch {
            // skip malformed SSE
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    for (const tb of Object.values(toolBuffers)) {
      if (!tb.name) continue;
      let parsedArgs: Record<string, unknown> = {};
      try {
        parsedArgs = tb.args ? JSON.parse(tb.args) : {};
      } catch {
        parsedArgs = {};
      }
      yield {
        type: 'tool_call',
        toolCall: { id: tb.id, name: tb.name, arguments: parsedArgs },
      };
    }

    yield { type: 'done', finishReason: 'stop' };
  }
}
