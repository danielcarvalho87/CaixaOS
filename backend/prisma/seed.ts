import { PrismaClient, WorkspaceType } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import {
  BUSINESS_DEFAULT_CATEGORIES,
  DefaultCategoryDefinition,
  PERSONAL_DEFAULT_CATEGORIES,
} from '../src/common/default-categories';

const prisma = new PrismaClient();

async function ensureWorkspace(userId: string, name: string, type: WorkspaceType) {
  const existing = await prisma.workspace.findFirst({
    where: { userId, type },
  });

  if (existing) {
    return existing;
  }

  return prisma.workspace.create({
    data: {
      userId,
      name,
      type,
    },
  });
}

async function ensureCategories(
  workspaceId: string,
  categories: DefaultCategoryDefinition[],
) {
  for (const category of categories) {
    const existing = await prisma.category.findFirst({
      where: {
        workspaceId,
        name: category.name,
        type: category.type,
      },
    });

    if (!existing) {
      await prisma.category.create({
        data: {
          workspaceId,
          name: category.name,
          type: category.type,
          color: category.color,
          icon: category.icon,
        },
      });
    }
  }
}

async function main() {
  const defaultEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@caixaos.local';
  const defaultPassword = process.env.SEED_ADMIN_PASSWORD ?? 'caixaos123';
  const passwordHash = await bcrypt.hash(defaultPassword, 10);

  const user = await prisma.user.upsert({
    where: { email: defaultEmail },
    update: {},
    create: {
      name: 'Administrador CaixaOS',
      email: defaultEmail,
      passwordHash,
    },
  });

  const businessWorkspace = await ensureWorkspace(
    user.id,
    'Empresa (PJ)',
    WorkspaceType.BUSINESS,
  );
  const personalWorkspace = await ensureWorkspace(
    user.id,
    'Pessoal (PF)',
    WorkspaceType.PERSONAL,
  );

  await ensureCategories(businessWorkspace.id, BUSINESS_DEFAULT_CATEGORIES);
  await ensureCategories(personalWorkspace.id, PERSONAL_DEFAULT_CATEGORIES);

  const [workspaceCount, categoryCount] = await Promise.all([
    prisma.workspace.count({ where: { userId: user.id } }),
    prisma.category.count({
      where: { workspaceId: { in: [businessWorkspace.id, personalWorkspace.id] } },
    }),
  ]);

  console.log(
    `[CaixaOS Seed] Concluído: usuário=${user.email}, workspaces=${workspaceCount}, categorias=${categoryCount}`,
  );
}

main()
  .catch((error) => {
    console.error('[CaixaOS Seed] Erro:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
