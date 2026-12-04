import { TransactionType } from '@prisma/client';

export interface DefaultCategoryDefinition {
  name: string;
  type: TransactionType;
  color: string;
  icon: string;
}

export const BUSINESS_DEFAULT_CATEGORIES: DefaultCategoryDefinition[] = [
  { name: 'Mensalidades / Contratos', type: TransactionType.INCOME, color: '#10B981', icon: 'repeat' },
  { name: 'Projetos Freelancer', type: TransactionType.INCOME, color: '#06B6D4', icon: 'briefcase' },
  { name: 'Consultoria & Outros', type: TransactionType.INCOME, color: '#38BDF8', icon: 'sparkles' },
  { name: 'Pró-labore / Retirada', type: TransactionType.EXPENSE, color: '#F59E0B', icon: 'arrow-right-left' },
  { name: 'Impostos & Contabilidade', type: TransactionType.EXPENSE, color: '#F43F5E', icon: 'landmark' },
  { name: 'Software & Ferramentas', type: TransactionType.EXPENSE, color: '#8B5CF6', icon: 'cpu' },
  { name: 'Custos Diretos de Projeto', type: TransactionType.EXPENSE, color: '#EC4899', icon: 'layers' },
  { name: 'Marketing & Comercial', type: TransactionType.EXPENSE, color: '#14B8A6', icon: 'megaphone' },
  { name: 'Operacional PJ', type: TransactionType.EXPENSE, color: '#64748B', icon: 'building-2' },
];

export const PERSONAL_DEFAULT_CATEGORIES: DefaultCategoryDefinition[] = [
  { name: 'Pró-labore / Retirada', type: TransactionType.INCOME, color: '#10B981', icon: 'wallet' },
  { name: 'Rendimentos & Outros', type: TransactionType.INCOME, color: '#38BDF8', icon: 'trending-up' },
  { name: 'Moradia', type: TransactionType.EXPENSE, color: '#F43F5E', icon: 'home' },
  { name: 'Alimentação', type: TransactionType.EXPENSE, color: '#F59E0B', icon: 'utensils' },
  { name: 'Transporte', type: TransactionType.EXPENSE, color: '#06B6D4', icon: 'car' },
  { name: 'Saúde', type: TransactionType.EXPENSE, color: '#EC4899', icon: 'heart-pulse' },
  { name: 'Educação', type: TransactionType.EXPENSE, color: '#8B5CF6', icon: 'graduation-cap' },
  { name: 'Lazer & Assinaturas', type: TransactionType.EXPENSE, color: '#38BDF8', icon: 'gamepad-2' },
  { name: 'Investimentos', type: TransactionType.EXPENSE, color: '#10B981', icon: 'piggy-bank' },
];
