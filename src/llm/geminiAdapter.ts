import type {
  ConnectionResult,
  GenerateRequest,
  LLMProviderAdapter,
  ModelInfo,
  StreamEvent,
} from '../types/llm';
import { fetchWithRetry, isAuthStatus, isRetryableStatus } from './retry';
import { SUGGESTED_GEMINI_MODELS } from './pricing';

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';

export class GeminiAdapter implements LLMProviderAdapter {
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async testConnection(): Promise<ConnectionResult> {
    const start = performance.now();
    try {
      const res = await fetch(`${GEMINI_BASE}/models?key=${encodeURIComponent(this.apiKey)}`, {
        method: 'GET',
      });
      const latencyMs = Math.round(performance.now() - start);
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        return {
          ok: false,
          latencyMs,
          error: `HTTP ${res.status}: ${body.slice(0, 180) || res.statusText}`,
        };
      }
      const data = (await res.json()) as { models?: unknown[] };
      return {
        ok: true,
        latencyMs,
        modelsCount: data.models?.length ?? 0,
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Math.round(performance.now() - start),
        error: err instanceof Error ? err.message : 'Network error',
      };
    }
  }

  async listModels(): Promise<ModelInfo[]> {
    const res = await fetch(`${GEMINI_BASE}/models?key=${encodeURIComponent(this.apiKey)}`, {
      method: 'GET',
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch Gemini models (HTTP ${res.status})`);
    }
    const data = (await res.json()) as {
      models?: Array<{
        name: string;
        displayName?: string;
        description?: string;
        inputTokenLimit?: number;
        supportedGenerationMethods?: string[];
      }>;
    };

    const fetched: ModelInfo[] = (data.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m) => ({
        id: m.name.replace(/^models\//, ''),
        displayName: m.displayName || m.name.replace(/^models\//, ''),
        provider: 'gemini' as const,
        description: m.description,
        contextWindow: m.inputTokenLimit,
      }));

    const byId = new Map<string, ModelInfo>();
    for (const m of SUGGESTED_GEMINI_MODELS) byId.set(m.id, m);
    for (const m of fetched) byId.set(m.id, m);
    return Array.from(byId.values());
  }

  async *generate(req: GenerateRequest): AsyncIterable<StreamEvent> {
    const contents = req.messages.map((msg) => {
      if (msg.role === 'tool') {
        return {
          role: 'user',
          parts: [
            {
              functionResponse: {
                name: msg.toolName || 'tool',
                response: { result: msg.content },
              },
            },
          ],
        };
      }
      if (msg.role === 'assistant') {
        const parts: Array<Record<string, unknown>> = [];
        if (msg.content) parts.push({ text: msg.content });
        if (msg.toolCalls) {
          for (const tc of msg.toolCalls) {
            parts.push({ functionCall: { name: tc.name, args: tc.arguments } });
          }
        }
        return { role: 'model', parts: parts.length ? parts : [{ text: '' }] };
      }
      return { role: 'user', parts: [{ text: msg.content }] };
    });

    const body: Record<string, unknown> = {
      systemInstruction: { parts: [{ text: req.system }] },
      contents,
      generationConfig: {
        maxOutputTokens: req.maxTokens,
        ...(req.outputSchema
          ? {
              responseMimeType: 'application/json',
              responseSchema: req.outputSchema,
            }
          : {}),
      },
    };

    if (req.tools && req.tools.length > 0) {
      body.tools = [
        {
          functionDeclarations: req.tools.map((t) => ({
            name: t.name,
            description: t.description,
            parameters: t.parameters,
          })),
        },
      ];
    }

    const url = `${GEMINI_BASE}/models/${encodeURIComponent(req.model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(this.apiKey)}`;
    let response: Response;
    try {
      response = await fetchWithRetry(
        url,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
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
        error: `Gemini HTTP ${response.status}: ${errText.slice(0, 300)}`,
        statusCode: response.status,
        retryable: !isAuthStatus(response.status) && isRetryableStatus(response.status),
      };
      return;
    }

    const reader = response.body?.getReader();
    if (!reader) {
      yield { type: 'error', error: 'Empty response stream from Gemini' };
      return;
    }

    const decoder = new TextDecoder();
    let buffer = '';
    let lastTokensIn = 0;
    let lastTokensOut = 0;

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
              candidates?: Array<{
                content?: {
                  parts?: Array<{
                    text?: string;
                    functionCall?: { name: string; args?: Record<string, unknown> };
                  }>;
                };
                finishReason?: string;
              }>;
              usageMetadata?: {
                promptTokenCount?: number;
                candidatesTokenCount?: number;
              };
            };

            const parts = chunk.candidates?.[0]?.content?.parts ?? [];
            for (const part of parts) {
              if (part.text) {
                yield { type: 'text', text: part.text };
              }
              if (part.functionCall) {
                yield {
                  type: 'tool_call',
                  toolCall: {
                    id: crypto.randomUUID(),
                    name: part.functionCall.name,
                    arguments: part.functionCall.args ?? {},
                  },
                };
              }
            }

            if (chunk.usageMetadata) {
              const tIn = chunk.usageMetadata.promptTokenCount ?? lastTokensIn;
              const tOut = chunk.usageMetadata.candidatesTokenCount ?? lastTokensOut;
              if (tIn !== lastTokensIn || tOut !== lastTokensOut) {
                lastTokensIn = tIn;
                lastTokensOut = tOut;
              }
            }
          } catch {
            // Skip malformed SSE line
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    if (lastTokensIn > 0 || lastTokensOut > 0) {
      yield { type: 'usage', tokensIn: lastTokensIn, tokensOut: lastTokensOut };
    }
    yield { type: 'done', finishReason: 'stop' };
  }
}

export async function runGeminiGroundedSearch(
  apiKey: string,
  query: string,
  model = 'gemini-4-neon'
): Promise<string> {
  const url = `${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: query }] }],
      tools: [{ google_search: {} }],
    }),
  });
  if (!res.ok) {
    throw new Error(`Grounded search HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('\n') ?? '';
  return text || 'No grounded search results returned.';
}
