export type WorkspaceType = 'BUSINESS' | 'PERSONAL';
export type WorkspaceScope = 'BUSINESS' | 'PERSONAL' | 'CONSOLIDATED';

export type AccountType =
  | 'CHECKING'
  | 'SAVINGS'
  | 'CASH'
  | 'INVESTMENT'
  | 'CREDIT_CARD';

export type TransactionType = 'INCOME' | 'EXPENSE' | 'TRANSFER';
export type TransactionStatus = 'PENDING' | 'PAID' | 'OVERDUE' | 'CANCELED';
export type PaymentMethod = 'PIX' | 'BOLETO' | 'CARD' | 'TED' | 'CASH';
export type InstallmentMode = 'DIVIDE_TOTAL' | 'REPEAT_VALUE';
export type ContactRole = 'CLIENT' | 'SUPPLIER' | 'FREELANCER';

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface Workspace {
  id: string;
  userId: string;
  name: string;
  type: WorkspaceType;
  createdAt: string;
}

export interface AuthResponse {
  user: User;
  workspaces: Workspace[];
  accessToken: string;
  refreshToken: string;
}

export interface MeResponse extends User {
  workspaces: Workspace[];
}

export interface Account {
  id: string;
  workspaceId: string;
  name: string;
  type: AccountType;
  initialBalance: number;
  creditLimit: number | null;
  closingDay: number | null;
  dueDay: number | null;
  isActive: boolean;
  createdAt: string;
}

export interface Category {
  id: string;
  workspaceId: string;
  name: string;
  type: TransactionType;
  color: string | null;
  icon: string | null;
}

export interface Contact {
  id: string;
  workspaceId: string;
  name: string;
  document: string | null;
  email: string | null;
  phone: string | null;
  pixKey: string | null;
  role: ContactRole;
}

export interface Transaction {
  id: string;
  workspaceId: string;
  accountId: string;
  categoryId: string | null;
  contactId: string | null;
  recurringContractId: string | null;
  projectId: string | null;
  transferPairId: string | null;
  type: TransactionType;
  description: string;
  amountCents: number;
  competenceMonth: string;
  dueDate: string;
  paidAt: string | null;
  status: TransactionStatus;
  paymentMethod: PaymentMethod | null;
  nfIssued: boolean;
  installmentNumber: number | null;
  installmentTotal: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  account: { id: string; name: string; type: AccountType };
  category: {
    id: string;
    name: string;
    color: string | null;
    type: TransactionType;
  } | null;
  contact: { id: string; name: string; role: ContactRole } | null;
  project?: { id: string; code: string; title: string } | null;
}

export interface CategorySummaryItem {
  categoryId: string | null;
  name: string;
  color: string;
  paidCents: number;
  plannedCents: number;
  percentage: number;
}

export interface MonthlyCashflowPoint {
  month: string;
  incomePaidCents: number;
  incomePlannedCents: number;
  expensePaidCents: number;
  expensePlannedCents: number;
  netPaidCents: number;
  netPlannedCents: number;
}

export interface HorizonProjection {
  days: 30 | 60 | 90;
  expectedIncomeCents: number;
  expectedExpenseCents: number;
  projectedNetCents: number;
  projectedEndBalanceCents: number;
}

export interface AccountBalanceItem {
  id: string;
  name: string;
  type: AccountType;
  workspaceId: string;
  workspaceType: WorkspaceType;
  initialBalanceCents: number;
  paidIncomeCents: number;
  paidExpenseCents: number;
  currentBalanceCents: number;
  creditLimitCents: number | null;
  openInvoiceCents: number;
}

export interface DashboardSummaryResponse {
  scope: WorkspaceScope;
  month: string;
  kpis: {
    incomePaidCents: number;
    incomePlannedCents: number;
    expensePaidCents: number;
    expensePlannedCents: number;
    netPaidCents: number;
    netPlannedCents: number;
    overdueCount: number;
    overdueCents: number;
    currentBalanceCents: number;
    mrrCents: number;
    arrCents: number;
    activeProjectsCount: number;
    neutralizedProLaboreCents: number;
  };
  cashflowSeries: MonthlyCashflowPoint[];
  projection30_60_90: HorizonProjection[];
  expensesByCategory: CategorySummaryItem[];
  incomesByCategory: CategorySummaryItem[];
  accountBalances: AccountBalanceItem[];
}
