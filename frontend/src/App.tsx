import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { ProtectedRoute } from '@/components/layout/ProtectedRoute';
import { AccountsPage } from '@/pages/AccountsPage';
import { CategoriesPage } from '@/pages/CategoriesPage';
import { ComingSoonPage } from '@/pages/ComingSoonPage';
import { ContactsPage } from '@/pages/ContactsPage';
import { LoginPage } from '@/pages/LoginPage';
import { OverviewPage } from '@/pages/OverviewPage';
import { RegisterPage } from '@/pages/RegisterPage';

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route index element={<OverviewPage />} />
          <Route path="/accounts" element={<AccountsPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/contacts" element={<ContactsPage />} />
          <Route
            path="/transactions"
            element={
              <ComingSoonPage
                title="Fluxo de Caixa"
                phase="Fase 2 · Motor Financeiro"
                description="Lançamentos com 3 datas (competência, vencimento e pagamento), parcelamento automático, baixa rápida e ponte de Pró-labore PJ → PF."
              />
            }
          />
          <Route
            path="/contracts"
            element={
              <ComingSoonPage
                title="Contratos Recorrentes (PJ)"
                phase="Fase 3 · Operações PJ"
                description="Controle de mensalidades, cálculo de MRR/ARR e geração automática de lançamentos do mês."
              />
            }
          />
          <Route
            path="/projects"
            element={
              <ComingSoonPage
                title="Produção & Projetos (PJ)"
                phase="Fase 3 · Operações PJ"
                description="Lista e Kanban de projetos freelancer com margem líquida e conciliação automática de recebimentos."
              />
            }
          />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
