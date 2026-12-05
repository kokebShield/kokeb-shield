export interface LlmClassificationRequest {
  systemPrompt: string;
  userPrompt: string;
  timeoutMs: number;
}

export interface LlmClassificationResponse {
  rawText: string;
}

export interface LlmProvider {
  readonly name: string;
  classify(request: LlmClassificationRequest): Promise<LlmClassificationResponse>;
}

export class LlmTimeoutError extends Error {
  constructor(message = 'LLM request timed out') {
    super(message);
    this.name = 'LlmTimeoutError';
  }
}

export class LlmUnavailableError extends Error {
  constructor(message = 'LLM provider is unavailable') {
    super(message);
    this.name = 'LlmUnavailableError';
  }
}
