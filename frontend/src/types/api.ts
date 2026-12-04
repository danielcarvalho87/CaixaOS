export type WorkspaceType = 'BUSINESS' | 'PERSONAL';
export type WorkspaceScope = 'BUSINESS' | 'PERSONAL' | 'CONSOLIDATED';

export type AccountType =
  | 'CHECKING'
  | 'SAVINGS'
  | 'CASH'
  | 'INVESTMENT'
  | 'CREDIT_CARD';

export type TransactionType = 'INCOME' | 'EXPENSE' | 'TRANSFER';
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
