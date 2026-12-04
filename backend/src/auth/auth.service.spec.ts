import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { WorkspaceType } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let prismaMock: any;
  let jwtMock: any;

  beforeEach(() => {
    prismaMock = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      workspace: {
        create: jest.fn(),
      },
      $transaction: jest.fn(),
    };

    jwtMock = {
      signAsync: jest
        .fn()
        .mockResolvedValueOnce('access-token-123')
        .mockResolvedValueOnce('refresh-token-456'),
      verifyAsync: jest.fn(),
    };

    const configMock = {
      get: jest.fn().mockReturnValue('test-secret'),
    } as unknown as ConfigService;

    service = new AuthService(
      prismaMock as unknown as PrismaService,
      jwtMock as unknown as JwtService,
      configMock,
    );
  });

  it('registers a new user with BUSINESS and PERSONAL workspaces in a transaction', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);
    const createdUser = {
      id: 'user-1',
      name: 'Daniel',
      email: 'daniel@caixaos.local',
      passwordHash: 'hashed',
      createdAt: new Date(),
    };
    const businessWs = {
      id: 'ws-pj',
      userId: 'user-1',
      name: 'Empresa (PJ)',
      type: WorkspaceType.BUSINESS,
    };
    const personalWs = {
      id: 'ws-pf',
      userId: 'user-1',
      name: 'Pessoal (PF)',
      type: WorkspaceType.PERSONAL,
    };

    prismaMock.$transaction.mockImplementation(async (fn: any) => {
      const tx = {
        user: { create: jest.fn().mockResolvedValue(createdUser) },
        workspace: {
          create: jest
            .fn()
            .mockResolvedValueOnce(businessWs)
            .mockResolvedValueOnce(personalWs),
        },
      };
      return fn(tx);
    });

    const result = await service.register({
      name: 'Daniel',
      email: 'Daniel@CaixaOS.local',
      password: 'secret-password',
    });

    expect(result.user.email).toBe('daniel@caixaos.local');
    expect((result.user as any).passwordHash).toBeUndefined();
    expect(result.workspaces).toHaveLength(2);
    expect(result.accessToken).toBe('access-token-123');
    expect(result.refreshToken).toBe('refresh-token-456');
  });

  it('rejects duplicate email on register', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: 'existing' });

    await expect(
      service.register({
        name: 'Dup',
        email: 'admin@caixaos.local',
        password: 'password123',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('authenticates valid credentials on login', async () => {
    const hash = await bcrypt.hash('caixaos123', 4);
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'user-1',
      name: 'Admin',
      email: 'admin@caixaos.local',
      passwordHash: hash,
      createdAt: new Date(),
      workspaces: [],
    });

    const result = await service.login({
      email: 'admin@caixaos.local',
      password: 'caixaos123',
    });

    expect(result.user.id).toBe('user-1');
    expect(result.accessToken).toBe('access-token-123');
  });

  it('rejects wrong password on login', async () => {
    const hash = await bcrypt.hash('caixaos123', 4);
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'admin@caixaos.local',
      passwordHash: hash,
      workspaces: [],
    });

    await expect(
      service.login({ email: 'admin@caixaos.local', password: 'wrong' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects access token passed to refresh endpoint', async () => {
    jwtMock.verifyAsync.mockResolvedValue({
      sub: 'user-1',
      email: 'admin@caixaos.local',
      tokenType: 'access',
    });

    await expect(
      service.refresh({ refreshToken: 'not-a-refresh-token' }),
    ).rejects.toThrow(UnauthorizedException);
  });
});
