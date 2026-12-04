# CaixaOS — Finanças & Operações (PRD & Arquitetura)

> **Documento-mestre para desenvolvimento assistido por agentes (Google Antigravity).**
> Toda nova feature, migration ou tela deve respeitar rigorosamente as regras de negócio, a stack e os padrões definidos neste arquivo.

---

## 1. Visão Geral do Produto

O **CaixaOS** é um web-app de gestão financeira **Pessoal (PF)** e **Empresarial (PJ)** integrado ao controle de **contratos recorrentes** e **produção de projetos freelancer**, desenvolvido para prestadores de serviço.

### Problema que resolve
- Evita a mistura entre o caixa da empresa e as despesas pessoais, mantendo ambos acessíveis em um único painel com alternância instantânea.
- Conecta o andamento operacional de entregas (freelancers e mensalidades) diretamente ao fluxo de caixa realizado e projetado.
- Dá previsibilidade financeira real (30/60/90 dias), controlando MRR, parcelas futuras, faturas de cartão e margem líquida por projeto.

---

## 2. Stack Tecnológica & Infraestrutura

| Camada | Tecnologia Obrigatória | Observações |
| :--- | :--- | :--- |
| **Monorepo** | `/backend` + `/frontend` + `docker-compose.yml` | Estrutura limpa na raiz |
| **Backend** | **NestJS** + TypeScript | Arquitetura modular, validação com `class-validator` e DTOs tipados |
| **ORM & Banco** | **Prisma ORM** + **MySQL 8** | Migrations versionadas e seeds iniciais |
| **Frontend** | **React 19** + **Vite** + TypeScript | SPA rápida com React Router e TanStack Query |
| **UI & Gráficos** | **Tailwind CSS** + **shadcn/ui** + **Recharts** | Lucide Icons; números financeiros sempre com `tabular-nums` |
| **Autenticação** | JWT (`access_token` + `refresh_token`) | Hash de senhas com `bcrypt` ou `argon2` |
| **Ambiente Local** | **Docker Compose** | Container `mysql:8` com volume persistente |

---

## 3. Identidade Visual (Design System)

Baseada no logotipo oficial do **CaixaOS** (`caixaos-logo-dark.svg`, `caixaos-logo-light.svg` e `caixaos-icon.svg`):

- **Modo Padrão:** Dark Mode com suporte a Light Mode.
- **Paleta Principal:**
  - Fundo Dark Base: `#070D19` / `#0B132B`
  - Superfícies / Cards Dark: `#0F172A` com bordas sutis `#1E293B`
  - Gradiente da Marca: Verde-Esmeralda (`#10B981` / `#00E5A0`) → Ciano (`#06B6D4`) → Azul (`#2563EB`)
  - Semântica Financeira:
    - Entradas / Recebido / Margem Positiva: `#10B981`
    - Saídas / Atrasado / Alerta: `#F43F5E`
    - Previsto / Futuro: `#38BDF8`
    - Atenção / Em Renovação: `#F59E0B`
- **Tipografia:** Inter ou Plus Jakarta Sans; aplicar `font-variant-numeric: tabular-nums` em todas as tabelas, KPIs e valores monetários.

---

## 4. Regras de Negócio Inegociáveis

1. **Isolamento por Workspace (`BUSINESS` vs. `PERSONAL`):**
   - O sistema possui um seletor global no topo: **Empresa (PJ)**, **Pessoal (PF)** e **Consolidado**.
   - Contas bancárias, cartões, categorias e lançamentos pertencem obrigatoriamente a um `workspace_id`.
   - Módulos de **Contratos Recorrentes** e **Produção/Projetos** são exclusivos do workspace `BUSINESS`.

2. **Dinheiro SEMPRE em Centavos (`INT` / `BIGINT`):**
   - **NUNCA usar `FLOAT` ou `DOUBLE`** para valores monetários no banco ou em cálculos.
   - Persistir todos os valores em centavos (ex.: `R$ 1.500,00` = `150000`).
   - A formatação em BRL (`R$ 1.500,00`) ocorre exclusivamente na camada de apresentação (Frontend).

3. **Três Datas em Todo Lançamento:**
   - `competence_month` (`YYYY-MM`): mês contábil/gerencial a que o lançamento pertence.
   - `due_date` (`DATE`): data de vencimento / previsão.
   - `paid_at` (`DATETIME`, opcional): data em que o dinheiro realmente entrou ou saiu.
   - *Motivo:* garante que pagamentos atrasados não distorçam o fluxo de caixa projetado nem o histórico de competência.

4. **Ponte PJ → PF (Pró-labore / Retirada de Sócio):**
   - Ao registrar uma retirada de sócio, o backend cria **em uma única transação de banco (`prisma.$transaction`)**:
     - 1 lançamento de `EXPENSE` no workspace `BUSINESS`.
     - 1 lançamento de `INCOME` no workspace `PERSONAL`.
     - Ambos vinculados pelo mesmo `transfer_pair_id` (UUID).
   - Na visão **Consolidado**, lançamentos com `transfer_pair_id` são excluídos da soma de receitas/despesas globais para evitar dupla contagem.

5. **Conciliação Automática de Projetos (Freelancers):**
   - Todo recebimento vinculado a um `project_id` atualiza automaticamente o cálculo de:
     - `Valor Já Recebido` = soma das transações `INCOME` com `status = PAID` daquele projeto.
     - `Saldo a Receber` = `total_value_cents - valor_ja_recebido`.
     - `Margem Líquida` = `total_value_cents - direct_cost_cents`.
     - `Status Financeiro`: `AWAITING_PAYMENT` (0 recebido), `PARTIAL` (parcial) ou `PAID` (quitado).

---

## 5. Modelagem de Dados (`schema.prisma` — MySQL 8)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "mysql"
  url      = env("DATABASE_URL")
}

enum WorkspaceType {
  BUSINESS
  PERSONAL
}

enum AccountType {
  CHECKING
  SAVINGS
  CASH
  INVESTMENT
  CREDIT_CARD
}

enum TransactionType {
  INCOME
  EXPENSE
  TRANSFER
}

enum TransactionStatus {
  PENDING
  PAID
  OVERDUE
  CANCELED
}

enum ContractStatus {
  ACTIVE
  PAUSED
  RENEWING
  CANCELED
}

enum ProjectStage {
  BRIEFING
  IN_PROGRESS
  REVIEW
  DELIVERED
  CANCELED
}

model User {
  id           String      @id @default(uuid())
  name         String
  email        String      @unique
  passwordHash String      @map("password_hash")
  createdAt    DateTime    @default(now()) @map("created_at")
  updatedAt    DateTime    @updatedAt @map("updated_at")
  workspaces   Workspace[]

  @@map("users")
}

model Workspace {
  id                 String              @id @default(uuid())
  userId             String              @map("user_id")
  name               String
  type               WorkspaceType
  createdAt          DateTime            @default(now()) @map("created_at")
  user               User                @relation(fields: [userId], references: [id], onDelete: Cascade)
  accounts           Account[]
  categories         Category[]
  contacts           Contact[]
  recurringContracts RecurringContract[]
  projects           Project[]
  transactions       Transaction[]

  @@map("workspaces")
}

model Account {
  id             String        @id @default(uuid())
  workspaceId    String        @map("workspace_id")
  name           String
  type           AccountType
  initialBalance Int           @default(0) @map("initial_balance_cents")
  creditLimit    Int?          @map("credit_limit_cents")
  closingDay     Int?          @map("closing_day")
  dueDay         Int?          @map("due_day")
  isActive       Boolean       @default(true) @map("is_active")
  createdAt      DateTime      @default(now()) @map("created_at")
  workspace      Workspace     @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  transactions   Transaction[]

  @@map("accounts")
}

model Category {
  id           String          @id @default(uuid())
  workspaceId  String          @map("workspace_id")
  name         String
  type         TransactionType
  color        String?         @default("#10B981")
  icon         String?
  workspace    Workspace       @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  transactions Transaction[]

  @@map("categories")
}

model Contact {
  id                 String              @id @default(uuid())
  workspaceId        String              @map("workspace_id")
  name               String
  document           String?             // CPF ou CNPJ
  email              String?
  phone              String?
  pixKey             String?             @map("pix_key")
  role               String              @default("CLIENT") // CLIENT | SUPPLIER | FREELANCER
  workspace          Workspace           @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  recurringContracts RecurringContract[]
  projects           Project[]
  transactions       Transaction[]

  @@map("contacts")
}

model RecurringContract {
  id                 String         @id @default(uuid())
  workspaceId        String         @map("workspace_id")
  contactId          String         @map("contact_id")
  title              String
  monthlyValueCents  Int            @map("monthly_value_cents")
  dueDay             Int            @map("due_day")
  startDate          DateTime       @map("start_date") @db.Date
  renewalDate        DateTime?      @map("renewal_date") @db.Date
  status             ContractStatus @default(ACTIVE)
  notes              String?        @db.Text
  createdAt          DateTime       @default(now()) @map("created_at")
  workspace          Workspace      @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  contact            Contact        @relation(fields: [contactId], references: [id])
  transactions       Transaction[]

  @@map("recurring_contracts")
}

model Project {
  id              String        @id @default(uuid())
  workspaceId     String        @map("workspace_id")
  contactId       String        @map("contact_id")
  code            String        // Ex: PRJ-001
  title           String
  stage           ProjectStage  @default(BRIEFING)
  totalValueCents Int           @map("total_value_cents")
  directCostCents Int           @default(0) @map("direct_cost_cents")
  deadline        DateTime?     @db.Date
  notes           String?       @db.Text
  createdAt       DateTime      @default(now()) @map("created_at")
  updatedAt       DateTime      @updatedAt @map("updated_at")
  workspace       Workspace     @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  contact         Contact       @relation(fields: [contactId], references: [id])
  transactions    Transaction[]

  @@unique([workspaceId, code])
  @@map("projects")
}

model Transaction {
  id                  String             @id @default(uuid())
  workspaceId         String             @map("workspace_id")
  accountId           String             @map("account_id")
  categoryId          String?            @map("category_id")
  contactId           String?            @map("contact_id")
  recurringContractId String?            @map("recurring_contract_id")
  projectId           String?            @map("project_id")
  transferPairId      String?            @map("transfer_pair_id")
  type                TransactionType
  description         String
  amountCents         Int                @map("amount_cents")
  competenceMonth     String             @map("competence_month") // YYYY-MM
  dueDate             DateTime           @map("due_date") @db.Date
  paidAt              DateTime?          @map("paid_at")
  status              TransactionStatus  @default(PENDING)
  paymentMethod       String?            @map("payment_method") // PIX, BOLETO, CARD, TED
  nfIssued            Boolean            @default(false) @map("nf_issued")
  installmentNumber   Int?               @map("installment_number")
  installmentTotal    Int?               @map("installment_total")
  notes               String?            @db.Text
  createdAt           DateTime           @default(now()) @map("created_at")
  updatedAt           DateTime           @updatedAt @map("updated_at")

  workspace         Workspace          @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  account           Account            @relation(fields: [accountId], references: [id])
  category          Category?          @relation(fields: [categoryId], references: [id])
  contact           Contact?           @relation(fields: [contactId], references: [id])
  recurringContract RecurringContract? @relation(fields: [recurringContractId], references: [id])
  project           Project?           @relation(fields: [projectId], references: [id])

  @@index([workspaceId, competenceMonth])
  @@index([workspaceId, status, dueDate])
  @@map("transactions")
}
```

---

## 6. Padrão de API REST (`/api/v1`)

- **Auth:** `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `GET /auth/me`
- **Workspaces:** `GET /workspaces`, `PATCH /workspaces/:id`
- **Contas & Cartões:** `GET/POST/PATCH/DELETE /workspaces/:wsId/accounts`
- **Categorias & Contatos:** `GET/POST/PATCH/DELETE /workspaces/:wsId/categories`, `/contacts`
- **Lançamentos (Fluxo de Caixa):**
  - `GET /workspaces/:wsId/transactions` (filtros: `month`, `status`, `type`, `accountId`, `projectId`, `search`)
  - `POST /workspaces/:wsId/transactions` (suporta geração automática de parcelas quando `installmentTotal > 1`)
  - `PATCH /workspaces/:wsId/transactions/:id/pay` (baixa rápida com data e valor)
  - `POST /transfers/pro-labore` (cria par vinculado `BUSINESS` → `PERSONAL`)
- **Contratos Recorrentes (PJ):**
  - `GET/POST/PATCH/DELETE /workspaces/:wsId/contracts`
  - `POST /workspaces/:wsId/contracts/generate-month` (gera lançamentos `PENDING` do mês para contratos `ACTIVE` que ainda não foram faturados na competência)
- **Produção & Projetos (PJ):**
  - `GET/POST/PATCH/DELETE /workspaces/:wsId/projects` (retorna campos calculados: `receivedCents`, `remainingCents`, `netMarginCents`, `financialStatus`)
- **Dashboards:**
  - `GET /dashboard/summary?workspaceId=...&month=YYYY-MM` (KPIs, projeção 6 meses, distribuição por categoria, MRR/ARR e projetos ativos)

---

## 7. Plano de Execução por Fases (Guia para o Antigravity)

> **Instrução para o agente:** Execute uma fase por vez. Sempre gere o *Implementation Plan* antes de alterar arquivos e valide build/testes ao final de cada fase.

- **Fase 0 — Fundação:** Criar monorepo (`/backend`, `/frontend`), `docker-compose.yml` com MySQL 8, configurar Prisma com o schema acima, rodar migration inicial e criar seed com 2 workspaces padrão (`Empresa (PJ)` e `Pessoal (PF)`) + categorias básicas.
- **Fase 1 — Auth, Workspaces & Cadastros:** Implementar autenticação JWT, CRUD de Contas/Cartões, Categorias e Contatos (Clientes/Fornecedores) + layout base do Frontend com Sidebar, alternador de Workspace e logotipo **CaixaOS**.
- **Fase 2 — Motor Financeiro:** Implementar CRUD de Lançamentos, parcelamento automático, baixa rápida (`PENDING` → `PAID`), status automático de atraso (`OVERDUE`) e transferência inteligente de **Pró-labore (PJ → PF)**.
- **Fase 3 — Contratos Recorrentes & Produção (PJ):** Implementar gestão de contratos com cálculo de MRR/ARR, botão **"Gerar Mensalidades do Mês"** e tela de **Produção e Projetos** (lista + Kanban por estágio) com conciliação automática de recebimentos.
- **Fase 4 — Dashboards & Refinamento UX:** Construir Dashboard PJ, Dashboard PF e Visão Consolidada com gráficos Recharts (Fluxo Mensal Realizado vs. Projetado, Despesas por Categoria) e filtros rápidos.
- **Fase 5 — Importação & Produção:** Criar importador CSV (compatível com a planilha atual), validação E2E dos fluxos críticos e configuração de build para deploy.