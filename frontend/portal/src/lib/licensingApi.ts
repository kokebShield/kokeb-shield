import {
  API_BASE_PATH,
  API_ROUTES,
  STAFF_CSRF_HEADER,
  type CreateOrganizationRequest,
  type FeatureItem,
  type OrganizationDetail,
  type OrganizationSummary,
  type PaymentMethod,
  type PaymentSummary,
  type PlanItem,
  type UpsertPlanRequest,
} from '@safe-path/shared';

export interface BankAccountItem {
  id: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  branch: string;
}

export interface PaymentInitiationResponse {
  paymentId: string;
  amountEtb: number;
  initiation: {
    providerReference: string;
    mode: 'mock' | 'live';
    nextAction: 'mock_checkout' | 'redirect' | 'push_prompt' | 'bank_instructions';
    redirectUrl?: string;
    pushPrompt?: string;
    instructions?: string;
  };
  bankAccounts?: BankAccountItem[];
}

function getApiBase(): string {
  const configured =
    typeof import.meta !== 'undefined'
      ? (import.meta.env?.['VITE_API_BASE_URL'] as string | undefined)
      : undefined;
  return configured ? configured.replace(/\/$/, '') : '';
}

async function apiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    headers.set(STAFF_CSRF_HEADER, '1');
  }
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller !== null ? globalThis.setTimeout(() => controller.abort(), 8_000) : null;

  try {
    const res = await fetch(`${getApiBase()}${API_BASE_PATH}${path}`, {
      ...init,
      credentials: 'include',
      headers,
      ...(controller ? { signal: controller.signal } : {}),
    });
    const text = await res.text();
    const payload = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    if (!res.ok) {
      const errObj = payload['error'] as { message?: string } | undefined;
      throw new Error(errObj?.message ?? `Request failed (${res.status})`);
    }
    return payload as T;
  } finally {
    if (timer !== null) {
      globalThis.clearTimeout(timer);
    }
  }
}

export const licensingApi = {
  changePassword(currentPassword: string, newPassword: string) {
    return apiJson<{ ok: true }>(API_ROUTES.AUTH_CHANGE_PASSWORD, {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },
  listOrganizations() {
    return apiJson<{ organizations: OrganizationSummary[] }>(API_ROUTES.ADMIN_ORGANIZATIONS);
  },
  createOrganization(input: CreateOrganizationRequest) {
    return apiJson<{
      organization: OrganizationSummary;
      temporaryPassword: string;
      totpSecret: string;
    }>(API_ROUTES.ADMIN_ORGANIZATIONS, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  getOrganizationDetail(id: string) {
    return apiJson<OrganizationDetail>(
      API_ROUTES.ADMIN_ORGANIZATION_BY_ID.replace(':id', encodeURIComponent(id)),
    );
  },
  updateOrganizationStatus(id: string, status: 'active' | 'suspended', reason: string) {
    return apiJson<{ ok: true }>(
      API_ROUTES.ADMIN_ORGANIZATION_STATUS.replace(':id', encodeURIComponent(id)),
      { method: 'PATCH', body: JSON.stringify({ status, reason }) },
    );
  },
  extendLicence(id: string, days: number, reason: string) {
    return apiJson<{ endsAt: string }>(
      API_ROUTES.ADMIN_ORGANIZATION_EXTEND.replace(':id', encodeURIComponent(id)),
      { method: 'POST', body: JSON.stringify({ days, reason }) },
    );
  },
  toggleFeature(id: string, featureKey: string, enabled: boolean, reason: string) {
    return apiJson<{ ok: true }>(
      API_ROUTES.ADMIN_ORGANIZATION_FEATURE.replace(':id', encodeURIComponent(id)).replace(
        ':featureKey',
        encodeURIComponent(featureKey),
      ),
      { method: 'PATCH', body: JSON.stringify({ enabled, reason }) },
    );
  },
  listPlansAdmin() {
    return apiJson<{ plans: PlanItem[]; features: FeatureItem[] }>(API_ROUTES.ADMIN_PLANS);
  },
  upsertPlanAdmin(input: UpsertPlanRequest) {
    return apiJson<{ plan: PlanItem }>(API_ROUTES.ADMIN_PLANS, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  getOrgLicence() {
    return apiJson<OrganizationDetail>(API_ROUTES.ORG_LICENCE);
  },
  listOrgPlans() {
    return apiJson<{ plans: PlanItem[]; features: FeatureItem[] }>(API_ROUTES.ORG_PLANS);
  },
  initiateOrgPayment(planId: string, method: PaymentMethod) {
    return apiJson<PaymentInitiationResponse>(API_ROUTES.ORG_PAYMENT_INITIATE, {
      method: 'POST',
      body: JSON.stringify({ planId, method }),
    });
  },
  verifyOrgPayment(reference: string, mockOutcome: 'paid' | 'failed') {
    return apiJson<{ status: string; alreadyProcessed: boolean }>(
      API_ROUTES.ORG_PAYMENT_VERIFY.replace(':reference', encodeURIComponent(reference)),
      { method: 'POST', body: JSON.stringify({ mockOutcome }) },
    );
  },
  uploadBankProof(
    reference: string,
    input: {
      transactionNumber: string;
      transferDate: string;
      mimeType: string;
      fileBase64: string;
    },
  ) {
    return apiJson<{ ok: true; status: string }>(
      API_ROUTES.ORG_PAYMENT_BANK_PROOF.replace(':reference', encodeURIComponent(reference)),
      { method: 'POST', body: JSON.stringify(input) },
    );
  },
  getReceiptPdfUrl(reference: string) {
    return `${getApiBase()}${API_BASE_PATH}${API_ROUTES.ORG_PAYMENT_RECEIPT_PDF.replace(
      ':reference',
      encodeURIComponent(reference),
    )}`;
  },
  getReceiptFileUrl(reference: string) {
    return `${getApiBase()}${API_BASE_PATH}${API_ROUTES.ORG_PAYMENT_RECEIPT_FILE.replace(
      ':reference',
      encodeURIComponent(reference),
    )}`;
  },
  listPaymentsAdmin(filters: {
    organizationId?: string;
    method?: string;
    status?: string;
    from?: string;
    to?: string;
  }) {
    const params = new URLSearchParams();
    if (filters.organizationId) params.set('organizationId', filters.organizationId);
    if (filters.method) params.set('method', filters.method);
    if (filters.status) params.set('status', filters.status);
    if (filters.from) params.set('from', filters.from);
    if (filters.to) params.set('to', filters.to);
    const q = params.toString();
    return apiJson<{ payments: PaymentSummary[] }>(
      `${API_ROUTES.ADMIN_PAYMENTS}${q ? `?${q}` : ''}`,
    );
  },
  verifyBankPaymentAdmin(paymentId: string, decision: 'approve' | 'reject', reason: string) {
    return apiJson<{ ok: true }>(
      API_ROUTES.ADMIN_PAYMENT_VERIFY.replace(':id', encodeURIComponent(paymentId)),
      { method: 'POST', body: JSON.stringify({ decision, reason }) },
    );
  },
  refundPaymentAdmin(paymentId: string, reason: string) {
    return apiJson<{ ok: true }>(
      API_ROUTES.ADMIN_PAYMENT_REFUND.replace(':id', encodeURIComponent(paymentId)),
      { method: 'POST', body: JSON.stringify({ reason }) },
    );
  },
  createBankAccountAdmin(input: {
    bankName: string;
    accountName: string;
    accountNumber: string;
    branch: string;
  }) {
    return apiJson<{ account: BankAccountItem }>(API_ROUTES.ADMIN_BANK_ACCOUNTS, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
};
