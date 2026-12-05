import {
  LlmTimeoutError,
  LlmUnavailableError,
  type LlmChatRequest,
  type LlmClassificationRequest,
  type LlmClassificationResponse,
  type LlmProvider,
} from './provider.js';

export interface GeminiProviderConfig {
  apiKey: string;
  model: string;
}

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
}

export class GeminiLlmProvider implements LlmProvider {
  readonly name = 'gemini';
  private readonly apiKey: string;
  private readonly model: string;

  constructor(config: GeminiProviderConfig) {
    this.apiKey = config.apiKey.trim();
    this.model = config.model.trim();
  }

  async classify(request: LlmClassificationRequest): Promise<LlmClassificationResponse> {
    return this.chat({
      systemPrompt: request.systemPrompt,
      messages: [{ role: 'user', content: request.userPrompt }],
      timeoutMs: request.timeoutMs,
      maxTokens: 1000,
    });
  }

  async chat(request: LlmChatRequest): Promise<LlmClassificationResponse> {
    if (!this.apiKey || !this.model) {
      throw new LlmUnavailableError('Google API key or AI_MODEL is not configured');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), request.timeoutMs);

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': this.apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: request.systemPrompt }],
          },
          contents: request.messages.map((m) => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: m.content }],
          })),
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: request.maxTokens ?? 1000,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (!response.ok) {
        throw new LlmUnavailableError(`Gemini API returned HTTP ${response.status}`);
      }

      const data = (await response.json()) as GeminiGenerateContentResponse;
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      return { rawText };
    } catch (err) {
      if (controller.signal.aborted) {
        throw new LlmTimeoutError();
      }
      if (err instanceof LlmUnavailableError) {
        throw err;
      }
      throw new LlmUnavailableError(err instanceof Error ? err.message : 'Gemini call failed');
    } finally {
      clearTimeout(timer);
    }
  }
}
