import type {
  Account,
  AccountType,
  AuthResponse,
  Category,
  Contact,
  ContactRole,
  DashboardSummaryResponse,
  InstallmentMode,
  MeResponse,
  PaymentMethod,
  Transaction,
  TransactionStatus,
  TransactionType,
  Workspace,
} from '@/types/api';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? '/api/v1';

const ACCESS_TOKEN_KEY = 'caixaos_access_token';
const REFRESH_TOKEN_KEY = 'caixaos_refresh_token';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function getAccessToken(): string | null {
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function setAuthTokens(accessToken: string, refreshToken: string) {
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
}

export function clearAuthTokens() {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) {
          clearAuthTokens();
          return null;
        }
        const data = (await res.json()) as {
          accessToken: string;
          refreshToken: string;
        };
        setAuthTokens(data.accessToken, data.refreshToken);
        return data.accessToken;
      } catch {
        clearAuthTokens();
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }

  return refreshPromise;
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as {
      message?: string | string[];
      error?: string;
    };
    if (Array.isArray(body.message)) {
      return body.message.join('. ');
    }
    return body.message ?? body.error ?? `Erro HTTP ${response.status}`;
  } catch {
    return `Erro HTTP ${response.status}`;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean } = {},
): Promise<T> {
  const { skipAuth = false, headers, ...rest } = options;
  const token = skipAuth ? null : getAccessToken();

  const makeFetch = (authToken: string | null) =>
    fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...(headers ?? {}),
      },
    });

  let response = await makeFetch(token);

  if (response.status === 401 && !skipAuth && getRefreshToken()) {
    const nextToken = await refreshAccessToken();
    if (nextToken) {
      response = await makeFetch(nextToken);
    }
  }

  if (!response.ok) {
    throw new ApiError(await parseErrorMessage(response), response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export interface HealthResponse {
  status: string;
  service: string;
  database: string;
  seedSummary: {
    workspaces: number;
    categories: number;
  };
  timestamp: string;
}

export const authApi = {
  login: (payload: { email: string; password: string }) =>
    apiRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
      skipAuth: true,
    }),
  register: (payload: { name: string; email: string; password: string }) =>
    apiRequest<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
      skipAuth: true,
    }),
  me: () => apiRequest<MeResponse>('/auth/me'),
};

export const workspacesApi = {
  list: () => apiRequest<Workspace[]>('/workspaces'),
  rename: (id: string, name: string) =>
    apiRequest<Workspace>(`/workspaces/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    }),
};

export interface AccountPayload {
  name: string;
  type: AccountType;
  initialBalance?: number;
  creditLimit?: number;
  closingDay?: number;
  dueDay?: number;
  isActive?: boolean;
}

export const accountsApi = {
  list: (workspaceId: string) =>
    apiRequest<Account[]>(`/workspaces/${workspaceId}/accounts`),
  create: (workspaceId: string, payload: AccountPayload) =>
    apiRequest<Account>(`/workspaces/${workspaceId}/accounts`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (
    workspaceId: string,
    id: string,
    payload: Partial<AccountPayload>,
  ) =>
    apiRequest<Account>(`/workspaces/${workspaceId}/accounts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  remove: (workspaceId: string, id: string) =>
    apiRequest<{ deleted: boolean; id: string }>(
      `/workspaces/${workspaceId}/accounts/${id}`,
      { method: 'DELETE' },
    ),
};

export interface CategoryPayload {
  name: string;
  type: TransactionType;
  color?: string;
  icon?: string;
}

export const categoriesApi = {
  list: (workspaceId: string, type?: TransactionType) =>
    apiRequest<Category[]>(
      `/workspaces/${workspaceId}/categories${type ? `?type=${type}` : ''}`,
    ),
  create: (workspaceId: string, payload: CategoryPayload) =>
    apiRequest<Category>(`/workspaces/${workspaceId}/categories`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (
    workspaceId: string,
    id: string,
    payload: Partial<CategoryPayload>,
  ) =>
    apiRequest<Category>(`/workspaces/${workspaceId}/categories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  remove: (workspaceId: string, id: string) =>
    apiRequest<{ deleted: boolean; id: string }>(
      `/workspaces/${workspaceId}/categories/${id}`,
      { method: 'DELETE' },
    ),
};

export interface ContactPayload {
  name: string;
  document?: string;
  email?: string;
  phone?: string;
  pixKey?: string;
  role?: ContactRole;
}

export const contactsApi = {
  list: (
    workspaceId: string,
    filters?: { role?: ContactRole; search?: string },
  ) => {
    const params = new URLSearchParams();
    if (filters?.role) params.set('role', filters.role);
    if (filters?.search?.trim()) params.set('search', filters.search.trim());
    const qs = params.toString();
    return apiRequest<Contact[]>(
      `/workspaces/${workspaceId}/contacts${qs ? `?${qs}` : ''}`,
    );
  },
  create: (workspaceId: string, payload: ContactPayload) =>
    apiRequest<Contact>(`/workspaces/${workspaceId}/contacts`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (
    workspaceId: string,
    id: string,
    payload: Partial<ContactPayload>,
  ) =>
    apiRequest<Contact>(`/workspaces/${workspaceId}/contacts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  remove: (workspaceId: string, id: string) =>
    apiRequest<{ deleted: boolean; id: string }>(
      `/workspaces/${workspaceId}/contacts/${id}`,
      { method: 'DELETE' },
    ),
};

export interface TransactionFilters {
  month?: string;
  status?: TransactionStatus;
  type?: TransactionType;
  accountId?: string;
  projectId?: string;
  search?: string;
}

export interface CreateTransactionPayload {
  accountId: string;
  categoryId?: string;
  contactId?: string;
  projectId?: string;
  type: TransactionType;
  description: string;
  amountCents: number;
  competenceMonth: string;
  dueDate: string;
  paidAt?: string;
  status?: TransactionStatus;
  paymentMethod?: PaymentMethod;
  nfIssued?: boolean;
  installmentTotal?: number;
  installmentMode?: InstallmentMode;
  notes?: string;
}

export interface UpdateTransactionPayload {
  accountId?: string;
  categoryId?: string | null;
  contactId?: string | null;
  projectId?: string | null;
  type?: TransactionType;
  description?: string;
  amountCents?: number;
  competenceMonth?: string;
  dueDate?: string;
  paidAt?: string | null;
  status?: TransactionStatus;
  paymentMethod?: PaymentMethod | null;
  nfIssued?: boolean;
  notes?: string | null;
}

export interface PayTransactionPayload {
  paidAt?: string;
  amountCents?: number;
  paymentMethod?: PaymentMethod;
  nfIssued?: boolean;
}

export interface ProLaborePayload {
  businessAccountId: string;
  personalAccountId: string;
  amountCents: number;
  competenceMonth: string;
  dueDate: string;
  paidAt?: string;
  status?: 'PAID' | 'PENDING';
  description?: string;
  paymentMethod?: PaymentMethod;
  businessCategoryId?: string;
  personalCategoryId?: string;
  notes?: string;
}

export const transactionsApi = {
  list: (workspaceId: string, filters?: TransactionFilters) => {
    const params = new URLSearchParams();
    if (filters?.month) params.set('month', filters.month);
    if (filters?.status) params.set('status', filters.status);
    if (filters?.type) params.set('type', filters.type);
    if (filters?.accountId) params.set('accountId', filters.accountId);
    if (filters?.projectId) params.set('projectId', filters.projectId);
    if (filters?.search?.trim()) params.set('search', filters.search.trim());
    const qs = params.toString();
    return apiRequest<Transaction[]>(
      `/workspaces/${workspaceId}/transactions${qs ? `?${qs}` : ''}`,
    );
  },
  create: (workspaceId: string, payload: CreateTransactionPayload) =>
    apiRequest<Transaction | Transaction[]>(
      `/workspaces/${workspaceId}/transactions`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  update: (
    workspaceId: string,
    id: string,
    payload: UpdateTransactionPayload,
  ) =>
    apiRequest<Transaction>(`/workspaces/${workspaceId}/transactions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  pay: (workspaceId: string, id: string, payload: PayTransactionPayload) =>
    apiRequest<Transaction>(
      `/workspaces/${workspaceId}/transactions/${id}/pay`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),
  remove: (workspaceId: string, id: string, deletePair = false) =>
    apiRequest<{ deleted: boolean; count: number; id: string }>(
      `/workspaces/${workspaceId}/transactions/${id}${deletePair ? '?deletePair=true' : ''}`,
      { method: 'DELETE' },
    ),
};

export const transfersApi = {
  createProLabore: (payload: ProLaborePayload) =>
    apiRequest<{
      transferPairId: string;
      businessTransaction: Transaction;
      personalTransaction: Transaction;
    }>('/transfers/pro-labore', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export const dashboardApi = {
  summary: (params: {
    workspaceId?: string;
    month: string;
    months?: 6 | 12;
  }) => {
    const qs = new URLSearchParams();
    if (params.workspaceId) qs.set('workspaceId', params.workspaceId);
    qs.set('month', params.month);
    if (params.months) qs.set('months', String(params.months));
    return apiRequest<DashboardSummaryResponse>(
      `/dashboard/summary?${qs.toString()}`,
    );
  },
};
