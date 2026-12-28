import type {
  ConnectionResult,
  GenerateRequest,
  LLMProviderAdapter,
  ModelInfo,
  StreamEvent,
} from '../types/llm';
import { fetchWithRetry, isAuthStatus, isRetryableStatus } from './retry';
import { SUGGESTED_CLAUDE_MODELS } from './pricing';

const CLAUDE_BASE = 'https://api.anthropic.com/v1';

export class ClaudeAdapter implements LLMProviderAdapter {
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  private headers(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'x-api-key': this.apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    };
  }

  async testConnection(): Promise<ConnectionResult> {
    const start = performance.now();
    try {
      const res = await fetch(`${CLAUDE_BASE}/models`, {
        method: 'GET',
        headers: this.headers(),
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
      const data = (await res.json()) as { data?: unknown[] };
      return {
        ok: true,
        latencyMs,
        modelsCount: data.data?.length ?? 0,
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
    const res = await fetch(`${CLAUDE_BASE}/models`, {
      method: 'GET',
      headers: this.headers(),
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch Claude models (HTTP ${res.status})`);
    }
    const data = (await res.json()) as {
      data?: Array<{ id: string; display_name?: string }>;
    };
    const fetched: ModelInfo[] = (data.data ?? []).map((m) => ({
      id: m.id,
      displayName: m.display_name || m.id,
      provider: 'claude' as const,
    }));

    const byId = new Map<string, ModelInfo>();
    for (const m of SUGGESTED_CLAUDE_MODELS) byId.set(m.id, m);
    for (const m of fetched) byId.set(m.id, m);
    return Array.from(byId.values());
  }

  async *generate(req: GenerateRequest): AsyncIterable<StreamEvent> {
    const messages = req.messages.map((msg) => {
      if (msg.role === 'tool') {
        return {
          role: 'user',
          content: [
            {
              type: 'tool_result',
              tool_use_id: msg.toolCallId || 'tool-call',
              content: msg.content,
            },
          ],
        };
      }
      if (msg.role === 'assistant') {
        const blocks: Array<Record<string, unknown>> = [];
        if (msg.content) blocks.push({ type: 'text', text: msg.content });
        if (msg.toolCalls) {
          for (const tc of msg.toolCalls) {
            blocks.push({
              type: 'tool_use',
              id: tc.id,
              name: tc.name,
              input: tc.arguments,
            });
          }
        }
        return { role: 'assistant', content: blocks.length ? blocks : [{ type: 'text', text: '' }] };
      }
      return { role: 'user', content: msg.content };
    });

    const systemPrompt = req.outputSchema
      ? `${req.system}\n\nYou MUST respond with valid JSON matching this schema:\n${JSON.stringify(req.outputSchema)}`
      : req.system;

    const body: Record<string, unknown> = {
      model: req.model,
      max_tokens: req.maxTokens,
      system: systemPrompt,
      messages,
      stream: true,
    };

    if (req.tools && req.tools.length > 0) {
      body.tools = req.tools.map((t) => ({
        name: t.name,
        description: t.description,
        input_schema: t.parameters,
      }));
    }

    let response: Response;
    try {
      response = await fetchWithRetry(
        `${CLAUDE_BASE}/messages`,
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
        error: `Claude HTTP ${response.status}: ${errText.slice(0, 300)}`,
        statusCode: response.status,
        retryable: !isAuthStatus(response.status) && isRetryableStatus(response.status),
      };
      return;
    }

    const reader = response.body?.getReader();
    if (!reader) {
      yield { type: 'error', error: 'Empty response stream from Claude' };
      return;
    }

    const decoder = new TextDecoder();
    let buffer = '';
    let tokensIn = 0;
    let tokensOut = 0;
    let activeToolId: string | null = null;
    let activeToolName: string | null = null;
    let activeToolJson = '';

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
          if (!jsonStr) continue;

          try {
            const evt = JSON.parse(jsonStr) as {
              type: string;
              message?: { usage?: { input_tokens?: number } };
              usage?: { output_tokens?: number };
              content_block?: { type: string; id?: string; name?: string };
              delta?: { type: string; text?: string; partial_json?: string };
              error?: { message?: string };
            };

            if (evt.type === 'message_start' && evt.message?.usage?.input_tokens) {
              tokensIn = evt.message.usage.input_tokens;
            } else if (evt.type === 'content_block_start' && evt.content_block?.type === 'tool_use') {
              activeToolId = evt.content_block.id || crypto.randomUUID();
              activeToolName = evt.content_block.name || 'tool';
              activeToolJson = '';
            } else if (evt.type === 'content_block_delta') {
              if (evt.delta?.type === 'text_delta' && evt.delta.text) {
                yield { type: 'text', text: evt.delta.text };
              } else if (evt.delta?.type === 'input_json_delta' && evt.delta.partial_json) {
                activeToolJson += evt.delta.partial_json;
              }
            } else if (evt.type === 'content_block_stop' && activeToolName) {
              let parsedArgs: Record<string, unknown> = {};
              try {
                parsedArgs = activeToolJson ? JSON.parse(activeToolJson) : {};
              } catch {
                parsedArgs = {};
              }
              yield {
                type: 'tool_call',
                toolCall: {
                  id: activeToolId || crypto.randomUUID(),
                  name: activeToolName,
                  arguments: parsedArgs,
                },
              };
              activeToolId = null;
              activeToolName = null;
              activeToolJson = '';
            } else if (evt.type === 'message_delta' && evt.usage?.output_tokens) {
              tokensOut = evt.usage.output_tokens;
            } else if (evt.type === 'error') {
              yield { type: 'error', error: evt.error?.message || 'Claude stream error' };
            }
          } catch {
            // Skip malformed SSE line
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    if (tokensIn > 0 || tokensOut > 0) {
      yield { type: 'usage', tokensIn, tokensOut };
    }
    yield { type: 'done', finishReason: 'stop' };
  }
}
