import Anthropic from '@anthropic-ai/sdk';
import {
  LlmTimeoutError,
  LlmUnavailableError,
  type LlmClassificationRequest,
  type LlmClassificationResponse,
  type LlmProvider,
} from './provider.js';

export interface AnthropicProviderConfig {
  apiKey: string;
  model: string;
}

export class AnthropicLlmProvider implements LlmProvider {
  readonly name = 'anthropic';
  private readonly client: Anthropic | null;
  private readonly model: string;

  constructor(config: AnthropicProviderConfig) {
    this.model = config.model.trim();
    const key = config.apiKey.trim();
    this.client = key ? new Anthropic({ apiKey: key }) : null;
  }

  async classify(request: LlmClassificationRequest): Promise<LlmClassificationResponse> {
    if (!this.client || !this.model) {
      throw new LlmUnavailableError('Anthropic API key or AI_MODEL is not configured');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), request.timeoutMs);

    try {
      const response = await this.client.messages.create(
        {
          model: this.model,
          max_tokens: 300,
          system: request.systemPrompt,
          messages: [{ role: 'user', content: request.userPrompt }],
        },
        { signal: controller.signal },
      );

      const textBlock = response.content.find((block) => block.type === 'text');
      return { rawText: textBlock ? textBlock.text : '' };
    } catch (err) {
      if (controller.signal.aborted) {
        throw new LlmTimeoutError();
      }
      throw new LlmUnavailableError(err instanceof Error ? err.message : 'Anthropic call failed');
    } finally {
      clearTimeout(timer);
    }
  }
}
