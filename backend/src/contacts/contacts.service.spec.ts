import { ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { ContactsService } from './contacts.service';

describe('ContactsService', () => {
  let service: ContactsService;
  let prismaMock: any;
  let workspacesMock: any;

  beforeEach(() => {
    prismaMock = {
      contact: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      recurringContract: { count: jest.fn().mockResolvedValue(0) },
      project: { count: jest.fn().mockResolvedValue(0) },
      transaction: { count: jest.fn().mockResolvedValue(0) },
    };
    workspacesMock = {
      assertWorkspaceAccess: jest.fn().mockResolvedValue({ id: 'ws-1' }),
    };

    service = new ContactsService(
      prismaMock as unknown as PrismaService,
      workspacesMock as unknown as WorkspacesService,
    );
  });

  it('creates contact with normalized email and default CLIENT role', async () => {
    prismaMock.contact.create.mockImplementation(({ data }: any) =>
      Promise.resolve({ id: 'ct-1', ...data }),
    );

    const created = await service.create('user-1', 'ws-1', {
      name: 'Acme Ltda',
      email: 'Financeiro@ACME.com.br',
      pixKey: '12.345.678/0001-99',
    });

    expect(created.email).toBe('financeiro@acme.com.br');
    expect(created.role).toBe('CLIENT');
  });

  it('blocks deletion when contact has active projects or contracts', async () => {
    prismaMock.contact.findFirst.mockResolvedValue({ id: 'ct-1' });
    prismaMock.project.count.mockResolvedValue(1);

    await expect(service.remove('user-1', 'ws-1', 'ct-1')).rejects.toThrow(
      ConflictException,
    );
  });
});
