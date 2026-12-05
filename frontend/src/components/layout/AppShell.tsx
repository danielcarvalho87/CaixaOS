import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  ArrowLeftRight,
  BarChart3,
  Briefcase,
  Building2,
  CreditCard,
  FolderKanban,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Repeat,
  Sun,
  Tags,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { cn } from '@/lib/utils';
import type { WorkspaceScope } from '@/types/api';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

const SCOPE_OPTIONS: {
  value: WorkspaceScope;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { value: 'BUSINESS', label: 'Empresa (PJ)', shortLabel: 'PJ', icon: Building2 },
  { value: 'PERSONAL', label: 'Pessoal (PF)', shortLabel: 'PF', icon: UserIcon },
  { value: 'CONSOLIDATED', label: 'Consolidado', shortLabel: 'Todos', icon: Layers },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const { darkMode, toggleTheme } = useTheme();
  const { scope, setScope, isPersonal } = useWorkspace();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const mainItems: NavItem[] = [
    { to: '/', label: 'Visão Geral', icon: LayoutDashboard },
    { to: '/transactions', label: 'Fluxo de Caixa', icon: ArrowLeftRight },
    { to: '/reports', label: 'Relatórios', icon: BarChart3 },
  ];

  // Regra de negócio 1: Contratos Recorrentes e Produção/Projetos são exclusivos do workspace BUSINESS
  const businessOpsItems: NavItem[] = [
    {
      to: '/contracts',
      label: 'Contratos Recorrentes',
      icon: Repeat,
      badge: 'Fase 3',
    },
    {
      to: '/projects',
      label: 'Produção & Projetos',
      icon: FolderKanban,
      badge: 'Fase 3',
    },
  ];

  const registryItems: NavItem[] = [
    { to: '/accounts', label: 'Contas & Cartões', icon: CreditCard },
    { to: '/categories', label: 'Categorias', icon: Tags },
    { to: '/contacts', label: 'Contatos', icon: Users },
  ];

  const renderNavList = (items: NavItem[]) => (
    <div className="space-y-1">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            onClick={() => setMobileMenuOpen(false)}
            className={({ isActive }) =>
              cn(
                'flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-primary/15 text-primary border border-primary/25'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground border border-transparent',
              )
            }
          >
            <span className="flex items-center gap-2.5">
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </span>
            {item.badge && (
              <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                {item.badge}
              </span>
            )}
          </NavLink>
        );
      })}
    </div>
  );

  const sidebarContent = (
    <div className="flex h-full flex-col bg-card">
      <div className="flex h-16 items-center justify-between border-b border-border px-5">
        <img
          src={darkMode ? '/brand/logo-white.png' : '/brand/logo-color.png'}
          alt="CaixaOS"
          className="h-8 w-auto object-contain"
        />
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Fechar menu"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        <div className="space-y-2">
          <p className="px-3 text-[11px] font-semibold tracking-wider text-muted-foreground/70 uppercase">
            Financeiro
          </p>
          {renderNavList(mainItems)}
        </div>

        {!isPersonal && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 px-3 text-[11px] font-semibold tracking-wider text-muted-foreground/70 uppercase">
              <Briefcase className="h-3 w-3 text-primary" />
              <span>Operações PJ</span>
            </div>
            {renderNavList(businessOpsItems)}
          </div>
        )}

        <div className="space-y-2">
          <p className="px-3 text-[11px] font-semibold tracking-wider text-muted-foreground/70 uppercase">
            Cadastros
          </p>
          {renderNavList(registryItems)}
        </div>
      </nav>

      <div className="border-t border-border p-3 space-y-2">
        <div className="rounded-lg border border-border bg-background/60 px-3 py-2.5">
          <p className="truncate text-sm font-medium text-foreground">
            {user?.name}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {user?.email}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            onClick={toggleTheme}
          >
            {darkMode ? (
              <>
                <Sun className="h-3.5 w-3.5" />
                Light
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5" />
                Dark
              </>
            )}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground hover:text-expense"
            onClick={logout}
          >
            <LogOut className="h-3.5 w-3.5" />
            Sair
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-border lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="h-full w-72 border-r border-border shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-background/85 px-4 backdrop-blur-md lg:px-8">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu"
            >
              <Menu className="h-4 w-4" />
            </Button>

            {/* Seletor Global de Workspace: Empresa (PJ) | Pessoal (PF) | Consolidado */}
            <div
              role="tablist"
              aria-label="Seletor de workspace"
              className="inline-flex items-center rounded-xl border border-border bg-card p-1"
            >
              {SCOPE_OPTIONS.map((option) => {
                const Icon = option.icon;
                const active = scope === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setScope(option.value)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
                      active
                        ? 'brand-gradient text-white shadow-sm'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{option.label}</span>
                    <span className="sm:hidden">{option.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="hidden items-center gap-2 text-xs text-muted-foreground md:flex">
            <span
              className={cn(
                'h-2 w-2 rounded-full',
                scope === 'BUSINESS'
                  ? 'bg-income'
                  : scope === 'PERSONAL'
                    ? 'bg-forecast'
                    : 'bg-warning',
              )}
            />
            <span>
              {scope === 'BUSINESS'
                ? 'Modo Empresarial (PJ)'
                : scope === 'PERSONAL'
                  ? 'Modo Pessoal (PF)'
                  : 'Visão Consolidada (PJ + PF)'}
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
