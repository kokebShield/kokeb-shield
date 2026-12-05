// OWNER: Jemmy | TASK: A8 | STATUS: implemented
import {
  API_BASE_PATH,
  API_ROUTES,
  AiClassifyResponseSchema,
  AlertCreateResponseSchema,
  ApiErrorSchema,
  HealthResponseSchema,
  PUBLIC_ROUTE_FIXTURES,
  PassportCreateResponseSchema,
  PassportMessageItemSchema,
  PassportMessageListResponseSchema,
  PassportRevokeResponseSchema,
  PassportStatusResponseSchema,
  ReceiptPublicKeyResponseSchema,
  ReceiptSignResponseSchema,
  ServiceDetailResponseSchema,
  ServiceListResponseSchema,
  SmsInboundResponseSchema,
  UssdResponseSchema,
  type AiClassifyRequest,
  type AiClassifyResponse,
  type AlertCreateRequest,
  type AlertCreateResponse,
  type ApiError,
  type HealthResponse,
  type PassportCreateRequest,
  type PassportCreateResponse,
  type PassportMessageItem,
  type PassportMessageListRequest,
  type PassportMessageListResponse,
  type PassportMessageSendRequest,
  type PassportRevokeRequest,
  type PassportRevokeResponse,
  type PassportStatusRequest,
  type PassportStatusResponse,
  type ReceiptPublicKeyResponse,
  type ReceiptSignRequest,
  type ReceiptSignResponse,
  type ServiceDetailResponse,
  type ServiceListQuery,
  type ServiceListResponse,
  type SmsInboundRequest,
  type SmsInboundResponse,
  type UssdRequest,
  type UssdResponse,
} from '@safe-path/shared';
import type { z } from 'zod';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

export interface ApiClientConfig {
  baseUrl?: string;
  mockMode?: boolean;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  onFallback?: (path: string) => void;
}

function buildServiceQuery(query?: Partial<ServiceListQuery>): string {
  if (!query) {
    return '';
  }
  const params = new URLSearchParams();
  if (query.type) params.set('type', query.type);
  if (query.region) params.set('region', query.region);
  if (query.language) params.set('language', query.language);
  if (query.capacity_status) params.set('capacity_status', query.capacity_status);
  if (query.page !== undefined) params.set('page', String(query.page));
  if (query.limit !== undefined) params.set('limit', String(query.limit));
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export function createApiClient(config: ApiClientConfig = {}) {
  const configuredBaseUrl = config.baseUrl ?? import.meta.env.VITE_API_BASE_URL ?? API_BASE_PATH;
  const baseUrl = configuredBaseUrl.replace(/\/$/, '');
  const mockMode =
    config.mockMode ??
    (typeof import.meta !== 'undefined' && import.meta.env?.['VITE_MOCK_MODE'] === 'true');
  const timeoutMs = config.timeoutMs ?? 5_000;
  const fetchFn = config.fetchImpl ?? globalThis.fetch;

  async function requestWithFallback<T>(
    path: string,
    init: RequestInit,
    schema: z.ZodType<T>,
    fallbackValue: T,
  ): Promise<T> {
    if (mockMode) {
      config.onFallback?.(path);
      return schema.parse(fallbackValue);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetchFn(`${baseUrl}${path}`, {
        ...init,
        credentials: 'omit',
        headers: {
          'content-type': 'application/json',
          ...(init.headers ?? {}),
        },
        signal: controller.signal,
      });

      if (response.status >= 500) {
        config.onFallback?.(path);
        return schema.parse(fallbackValue);
      }

      if (!response.ok) {
        const rawErr: unknown = await response.json().catch(() => null);
        const parsedErr = ApiErrorSchema.safeParse(rawErr);
        if (parsedErr.success) {
          const apiErr: ApiError = parsedErr.data;
          throw new ApiClientError(response.status, apiErr.error.code, apiErr.error.message);
        }
        throw new ApiClientError(response.status, 'REQUEST_ERROR', 'Request failed');
      }

      const json: unknown = await response.json();
      return schema.parse(json);
    } catch (error) {
      if (error instanceof ApiClientError) {
        throw error;
      }
      // Network failure, abort/timeout, or invalid JSON falls back to synthetic fixtures.
      config.onFallback?.(path);
      return schema.parse(fallbackValue);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    getHealth(): Promise<HealthResponse> {
      return requestWithFallback(
        API_ROUTES.HEALTH,
        { method: 'GET' },
        HealthResponseSchema,
        PUBLIC_ROUTE_FIXTURES.health,
      );
    },

    listServices(query?: Partial<ServiceListQuery>): Promise<ServiceListResponse> {
      const qs = buildServiceQuery(query);
      return requestWithFallback(
        `${API_ROUTES.SERVICES}${qs}`,
        { method: 'GET' },
        ServiceListResponseSchema,
        PUBLIC_ROUTE_FIXTURES.services,
      );
    },

    getServiceById(id: string): Promise<ServiceDetailResponse> {
      const matched =
        PUBLIC_ROUTE_FIXTURES.services.items.find((item) => item.id === id) ??
        PUBLIC_ROUTE_FIXTURES.serviceDetail.service;
      return requestWithFallback(
        API_ROUTES.SERVICE_BY_ID.replace(':id', encodeURIComponent(id)),
        { method: 'GET' },
        ServiceDetailResponseSchema,
        { service: matched },
      );
    },

    createPassport(payload: PassportCreateRequest): Promise<PassportCreateResponse> {
      return requestWithFallback(
        API_ROUTES.PASSPORTS,
        { method: 'POST', body: JSON.stringify(payload) },
        PassportCreateResponseSchema,
        PUBLIC_ROUTE_FIXTURES.passportCreate,
      );
    },

    checkPassportStatus(payload: PassportStatusRequest): Promise<PassportStatusResponse> {
      return requestWithFallback(
        API_ROUTES.PASSPORT_STATUS,
        { method: 'POST', body: JSON.stringify(payload) },
        PassportStatusResponseSchema,
        PUBLIC_ROUTE_FIXTURES.passportStatus,
      );
    },

    revokePassport(id: string, payload: PassportRevokeRequest): Promise<PassportRevokeResponse> {
      return requestWithFallback(
        API_ROUTES.PASSPORT_BY_ID.replace(':id', encodeURIComponent(id)),
        { method: 'DELETE', body: JSON.stringify(payload) },
        PassportRevokeResponseSchema,
        PUBLIC_ROUTE_FIXTURES.passportRevoke,
      );
    },

    listPassportMessages(
      payload: PassportMessageListRequest,
    ): Promise<PassportMessageListResponse> {
      return requestWithFallback(
        API_ROUTES.PASSPORT_MESSAGES_LIST,
        { method: 'POST', body: JSON.stringify(payload) },
        PassportMessageListResponseSchema,
        { items: [] },
      );
    },

    sendPassportMessage(payload: PassportMessageSendRequest): Promise<PassportMessageItem> {
      return requestWithFallback(
        API_ROUTES.PASSPORT_MESSAGES,
        { method: 'POST', body: JSON.stringify(payload) },
        PassportMessageItemSchema,
        {
          id: '00000000-0000-4000-8000-000000000099',
          passportId: '00000000-0000-4000-8000-000000000001',
          sender: 'survivor',
          serviceId: 'svc-synth-001',
          ciphertext: payload.ciphertext,
          iv: payload.iv,
          createdAt: new Date().toISOString(),
        },
      );
    },

    classifyAi(payload: AiClassifyRequest): Promise<AiClassifyResponse> {
      return requestWithFallback(
        API_ROUTES.AI_CLASSIFY,
        { method: 'POST', body: JSON.stringify(payload) },
        AiClassifyResponseSchema,
        PUBLIC_ROUTE_FIXTURES.aiClassify,
      );
    },

    signReceipt(payload: ReceiptSignRequest): Promise<ReceiptSignResponse> {
      return requestWithFallback(
        API_ROUTES.RECEIPTS_SIGN,
        { method: 'POST', body: JSON.stringify(payload) },
        ReceiptSignResponseSchema,
        PUBLIC_ROUTE_FIXTURES.receiptSign,
      );
    },

    getReceiptPublicKey(): Promise<ReceiptPublicKeyResponse> {
      return requestWithFallback(
        API_ROUTES.RECEIPTS_PUBLIC_KEY,
        { method: 'GET' },
        ReceiptPublicKeyResponseSchema,
        PUBLIC_ROUTE_FIXTURES.receiptPublicKey,
      );
    },

    sendUssd(payload: UssdRequest): Promise<UssdResponse> {
      return requestWithFallback(
        API_ROUTES.USSD,
        { method: 'POST', body: JSON.stringify(payload) },
        UssdResponseSchema,
        PUBLIC_ROUTE_FIXTURES.ussd,
      );
    },

    sendSmsInbound(payload: SmsInboundRequest): Promise<SmsInboundResponse> {
      return requestWithFallback(
        API_ROUTES.SMS_INBOUND,
        { method: 'POST', body: JSON.stringify(payload) },
        SmsInboundResponseSchema,
        PUBLIC_ROUTE_FIXTURES.smsInbound,
      );
    },

    sendAlert(payload: AlertCreateRequest): Promise<AlertCreateResponse> {
      return requestWithFallback(
        API_ROUTES.ALERTS,
        { method: 'POST', body: JSON.stringify(payload) },
        AlertCreateResponseSchema,
        PUBLIC_ROUTE_FIXTURES.alertCreate,
      );
    },
  };
}

export const apiClient = createApiClient();
