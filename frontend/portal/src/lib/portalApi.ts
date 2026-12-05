import {
  API_BASE_PATH,
  API_ROUTES,
  STAFF_CSRF_HEADER,
  type AlertStatusUpdateResponse,
  type AuditResponse,
  type AuthRegisterOrganizationRequest,
  type AuthRegisterOrganizationResponse,
  type CapacityStatus,
  type CapacityUpdateResponse,
  type GapsResponse,
  type PassportMessageItem,
  type PassportMessageListResponse,
  type PassportStatus,
  type ReferralListResponse,
  type ReferralResponse,
  type ReferralStatusUpdateResponse,
  type ServiceCreateRequest,
  type ServiceDetailResponse,
  type ServiceListResponse,
  type ServiceUpdateRequest,
  type StaffAdminCreateUserRequest,
  type StaffAdminCreateUserResponse,
  type StaffAdminUpdateUserRequest,
  type StaffAdminUpdateUserResponse,
  type StaffAdminUsersResponse,
  type StaffAlertsResponse,
  type StaffPassportRedeemResponse,
  type StaffPassportStatusUpdateResponse,
  type StaffProfile,
  type StaffStreamEvent,
  ApiErrorSchema,
  type StaffIntakeResponse,
} from '@safe-path/shared';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? API_BASE_PATH).replace(/\/$/, '');

export class PortalApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'PortalApiError';
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  const isMutation = method === 'POST' || method === 'PATCH' || method === 'DELETE';

  const headers: Record<string, string> = {
    ...(init.body ? { 'content-type': 'application/json' } : {}),
    ...(isMutation ? { [STAFF_CSRF_HEADER]: '1' } : {}),
    ...((init.headers as Record<string, string> | undefined) ?? {}),
  };

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller !== null ? globalThis.setTimeout(() => controller.abort(), 8_000) : null;

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      method,
      credentials: 'include',
      headers,
      ...(controller ? { signal: controller.signal } : {}),
    });

    if (!response.ok) {
      const raw: unknown = await response.json().catch(() => null);
      const parsed = ApiErrorSchema.safeParse(raw);
      if (parsed.success) {
        throw new PortalApiError(
          response.status,
          parsed.data.error.code,
          parsed.data.error.message,
        );
      }
      throw new PortalApiError(response.status, 'REQUEST_ERROR', 'Request failed');
    }

    return (await response.json()) as T;
  } finally {
    if (timer !== null) {
      globalThis.clearTimeout(timer);
    }
  }
}

export const portalApi = {
  login(email: string, password: string): Promise<{ mfaRequired: boolean; staff: StaffProfile }> {
    return request(API_ROUTES.AUTH_LOGIN, {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  verifyMfa(code: string): Promise<{ authenticated: true; staff: StaffProfile }> {
    return request(API_ROUTES.AUTH_MFA, {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  },

  registerOrganization(
    payload: AuthRegisterOrganizationRequest,
  ): Promise<AuthRegisterOrganizationResponse> {
    return request(API_ROUTES.AUTH_REGISTER_ORG, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  logout(): Promise<{ ok: true }> {
    return request(API_ROUTES.AUTH_LOGOUT, { method: 'POST' });
  },

  getMe(): Promise<{ staff: StaffProfile }> {
    return request(API_ROUTES.AUTH_ME);
  },

  listServices(): Promise<ServiceListResponse> {
    return request(`${API_ROUTES.SERVICES}?limit=50`);
  },

  getServiceById(id: string): Promise<ServiceDetailResponse> {
    return request(API_ROUTES.SERVICE_BY_ID.replace(':id', encodeURIComponent(id)));
  },

  redeemPassport(code: string): Promise<StaffPassportRedeemResponse> {
    return request(API_ROUTES.STAFF_PASSPORT_REDEEM, {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  },

  listIntake(status?: PassportStatus): Promise<StaffIntakeResponse> {
    const qs = status ? `?status=${encodeURIComponent(status)}&limit=50` : '?limit=50';
    return request(`${API_ROUTES.STAFF_INTAKE}${qs}`);
  },

  updatePassportStatus(
    id: string,
    status: 'accepted' | 'referred' | 'closed',
  ): Promise<StaffPassportStatusUpdateResponse> {
    return request(API_ROUTES.STAFF_PASSPORT_STATUS.replace(':id', encodeURIComponent(id)), {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  listPassportMessages(id: string): Promise<PassportMessageListResponse> {
    return request(API_ROUTES.STAFF_PASSPORT_MESSAGES.replace(':id', encodeURIComponent(id)));
  },

  sendPassportMessage(id: string, ciphertext: string, iv: string): Promise<PassportMessageItem> {
    return request(API_ROUTES.STAFF_PASSPORT_MESSAGES.replace(':id', encodeURIComponent(id)), {
      method: 'POST',
      body: JSON.stringify({ ciphertext, iv }),
    });
  },

  listReferrals(): Promise<ReferralListResponse> {
    return request(API_ROUTES.STAFF_REFERRALS);
  },

  createReferral(passportId: string, toServiceId: string): Promise<ReferralResponse> {
    return request(API_ROUTES.STAFF_REFERRALS, {
      method: 'POST',
      body: JSON.stringify({ passportId, toServiceId }),
    });
  },

  updateReferralStatus(
    id: string,
    status: 'accepted' | 'declined' | 'completed',
  ): Promise<ReferralStatusUpdateResponse> {
    return request(API_ROUTES.STAFF_REFERRAL_STATUS.replace(':id', encodeURIComponent(id)), {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  updateCapacity(capacity_status: CapacityStatus): Promise<CapacityUpdateResponse> {
    return request(API_ROUTES.STAFF_SERVICE_CAPACITY, {
      method: 'PATCH',
      body: JSON.stringify({ capacity_status }),
    });
  },

  getGaps(region?: string): Promise<GapsResponse> {
    const qs = region?.trim() ? `?region=${encodeURIComponent(region.trim())}` : '';
    return request(`${API_ROUTES.STAFF_GAPS}${qs}`);
  },

  getAudit(page = 1, limit = 25): Promise<AuditResponse> {
    return request(`${API_ROUTES.STAFF_AUDIT}?page=${page}&limit=${limit}`);
  },

  listAlerts(status?: string): Promise<StaffAlertsResponse> {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return request(`${API_ROUTES.STAFF_ALERTS}${qs}`);
  },

  updateAlertStatus(
    id: string,
    status: 'acknowledged' | 'resolved',
  ): Promise<AlertStatusUpdateResponse> {
    return request(API_ROUTES.STAFF_ALERT_STATUS.replace(':id', encodeURIComponent(id)), {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  listAdminUsers(): Promise<StaffAdminUsersResponse> {
    return request(API_ROUTES.STAFF_ADMIN_USERS);
  },

  createAdminUser(payload: StaffAdminCreateUserRequest): Promise<StaffAdminCreateUserResponse> {
    return request(API_ROUTES.STAFF_ADMIN_USERS, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateAdminUser(
    id: string,
    payload: StaffAdminUpdateUserRequest,
  ): Promise<StaffAdminUpdateUserResponse> {
    return request(API_ROUTES.STAFF_ADMIN_USER_BY_ID.replace(':id', encodeURIComponent(id)), {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  createAdminService(payload: ServiceCreateRequest): Promise<ServiceDetailResponse> {
    return request(API_ROUTES.STAFF_ADMIN_SERVICES, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateAdminService(id: string, payload: ServiceUpdateRequest): Promise<ServiceDetailResponse> {
    return request(API_ROUTES.STAFF_ADMIN_SERVICE_BY_ID.replace(':id', encodeURIComponent(id)), {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  subscribeStream(onEvent: (evt: StaffStreamEvent) => void): () => void {
    const isMockMode =
      typeof import.meta !== 'undefined' && import.meta.env?.['VITE_MOCK_MODE'] === 'true';
    if (isMockMode || typeof EventSource === 'undefined') {
      return () => undefined;
    }
    const source = new EventSource(`${API_BASE_PATH}${API_ROUTES.STAFF_STREAM}`, {
      withCredentials: true,
    });
    const handler = (rawEvent: MessageEvent<string>) => {
      try {
        onEvent(JSON.parse(rawEvent.data) as StaffStreamEvent);
      } catch {
        // Ignore malformed SSE event.
      }
    };
    source.addEventListener('passport.updated', handler as EventListener);
    source.addEventListener('referral.created', handler as EventListener);
    source.addEventListener('alert.created', handler as EventListener);
    return () => {
      source.close();
    };
  },
};
